import 'dotenv/config';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import express from 'express';
import rateLimit from 'express-rate-limit';
import Database from 'better-sqlite3';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { GoogleGenAI, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const DATA_DIR = path.join(ROOT_DIR, 'data');
const DB_PATH = path.join(DATA_DIR, 'atennto.db');

const ATENNTO_WHATSAPP = '573222014658';
const AUTH_COOKIE_NAME = 'atennto_auth_token';
const JWT_EXPIRES_IN = '7d';
const MAX_ADMIN_FAILED_ATTEMPTS = 5;
const ADMIN_LOCKOUT_MS = 10 * 60 * 1000;

const IS_PRODUCTION = process.env.NODE_ENV === 'production';

// JWT_SECRET es obligatorio en producción (mínimo 32 caracteres); en dev usa clave efímera segura
const RAW_JWT_SECRET =
  typeof process.env.JWT_SECRET === 'string' ? process.env.JWT_SECRET.trim() : '';
if (IS_PRODUCTION && RAW_JWT_SECRET.length < 32) {
  console.error(
    'FATAL [ATENNTO]: JWT_SECRET es obligatorio en producción y debe tener al menos 32 caracteres.',
  );
  process.exit(1);
}
const JWT_SECRET =
  RAW_JWT_SECRET.length >= 16
    ? RAW_JWT_SECRET
    : crypto.randomBytes(32).toString('hex');

// Clave simétrica AES-256-GCM para cifrado en reposo de cuentas bancarias y cédulas en SQLite
// Obligatoria en producción (>= 32 caracteres); sin fallback hacia JWT_SECRET.
const RAW_DATA_ENCRYPTION_KEY =
  typeof process.env.DATA_ENCRYPTION_KEY === 'string'
    ? process.env.DATA_ENCRYPTION_KEY.trim()
    : '';
if (IS_PRODUCTION && RAW_DATA_ENCRYPTION_KEY.length < 32) {
  console.error(
    'FATAL [ATENNTO]: DATA_ENCRYPTION_KEY es obligatorio en producción y debe tener al menos 32 caracteres. Configúralo en .env antes de iniciar el servidor.',
  );
  process.exit(1);
}
const DATA_ENCRYPTION_KEY_BUF =
  RAW_DATA_ENCRYPTION_KEY.length >= 16
    ? crypto.createHash('sha256').update(RAW_DATA_ENCRYPTION_KEY).digest()
    : crypto.randomBytes(32);

const ENC_PII_PREFIX = 'enc:v1:';
const MASKED_PII_RE = /^\*{4}.{0,4}$/;

function isEncryptedPii(value) {
  return typeof value === 'string' && value.startsWith(ENC_PII_PREFIX);
}

function isMaskedPii(value) {
  return typeof value === 'string' && MASKED_PII_RE.test(value.trim());
}

function encryptPiiValue(plaintext) {
  if (typeof plaintext !== 'string') return '';
  const trimmed = plaintext.trim();
  if (!trimmed) return '';
  if (isEncryptedPii(trimmed) || isMaskedPii(trimmed)) return trimmed;
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', DATA_ENCRYPTION_KEY_BUF, iv);
  const encrypted = Buffer.concat([cipher.update(trimmed, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return `${ENC_PII_PREFIX}${iv.toString('hex')}:${authTag.toString('hex')}:${encrypted.toString('hex')}`;
}

function decryptPiiValue(stored) {
  if (typeof stored !== 'string') return '';
  const trimmed = stored.trim();
  if (!trimmed) return '';
  if (!isEncryptedPii(trimmed)) return trimmed;
  try {
    const payload = trimmed.slice(ENC_PII_PREFIX.length);
    const parts = payload.split(':');
    if (parts.length !== 3) return '';
    const [ivHex, tagHex, cipherHex] = parts;
    const decipher = crypto.createDecipheriv(
      'aes-256-gcm',
      DATA_ENCRYPTION_KEY_BUF,
      Buffer.from(ivHex, 'hex'),
    );
    decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
    const decrypted = Buffer.concat([
      decipher.update(Buffer.from(cipherHex, 'hex')),
      decipher.final(),
    ]);
    return decrypted.toString('utf8');
  } catch {
    return '';
  }
}

function maskSensitiveIdentifier(raw) {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (isMaskedPii(trimmed)) return trimmed;
  const plain = isEncryptedPii(trimmed) ? decryptPiiValue(trimmed) : trimmed;
  const compact = plain.replace(/\s+/g, '');
  if (!compact) return '****';
  if (compact.length <= 4) return '****';
  return `****${compact.slice(-4)}`;
}

function preserveOrEncryptField(incoming, existingEncrypted) {
  if (typeof incoming !== 'string') return existingEncrypted || '';
  const trimmed = incoming.trim();
  if (!trimmed) return '';
  if (isMaskedPii(trimmed) && existingEncrypted) {
    return isEncryptedPii(existingEncrypted)
      ? existingEncrypted
      : encryptPiiValue(existingEncrypted);
  }
  return encryptPiiValue(trimmed);
}

function encryptMerchantSensitiveFields(record, existingRecord = null) {
  if (!record || typeof record !== 'object') return record;
  const next = { ...record };

  if (next.receiverAccount && typeof next.receiverAccount === 'object') {
    const prevAcc =
      existingRecord && typeof existingRecord.receiverAccount === 'object'
        ? existingRecord.receiverAccount
        : null;
    next.receiverAccount = {
      ...next.receiverAccount,
      accountNumber: preserveOrEncryptField(
        next.receiverAccount.accountNumber,
        prevAcc?.accountNumber,
      ),
      documentId: preserveOrEncryptField(
        next.receiverAccount.documentId,
        prevAcc?.documentId,
      ),
      ...(next.receiverAccount.llaveBreB || prevAcc?.llaveBreB
        ? {
            llaveBreB: preserveOrEncryptField(
              next.receiverAccount.llaveBreB || '',
              prevAcc?.llaveBreB,
            ),
          }
        : {}),
    };
  }

  if (next.kyb && typeof next.kyb === 'object') {
    const prevKyb =
      existingRecord && typeof existingRecord.kyb === 'object'
        ? existingRecord.kyb
        : null;
    const nextKyb = { ...next.kyb };
    if (typeof nextKyb.ownerCedula === 'string' && nextKyb.ownerCedula.trim()) {
      nextKyb.ownerCedula = preserveOrEncryptField(
        nextKyb.ownerCedula,
        prevKyb?.ownerCedula,
      );
    }
    if (typeof nextKyb.legalRepCedula === 'string' && nextKyb.legalRepCedula.trim()) {
      nextKyb.legalRepCedula = preserveOrEncryptField(
        nextKyb.legalRepCedula,
        prevKyb?.legalRepCedula,
      );
    }
    next.kyb = nextKyb;
  }

  return next;
}

function maskBankAccountForClient(acc) {
  if (!acc || typeof acc !== 'object') return acc;
  return {
    ...acc,
    accountNumber: maskSensitiveIdentifier(acc.accountNumber),
    documentId: maskSensitiveIdentifier(acc.documentId),
    ...(acc.llaveBreB
      ? { llaveBreB: maskSensitiveIdentifier(acc.llaveBreB) }
      : {}),
  };
}

// Catálogo autoritativo de precios oficiales en servidor para Wompi Payment Intents
const AUTHORITATIVE_WOMPI_OFFERS = {
  plan_parcero: {
    offerId: 'plan_parcero',
    flowType: 'membresia_comercio',
    amountCop: 40000,
    planTarget: 'parcero',
    shortTitle: 'Plan Parcero (30 días)',
    prefix: 'AT-PLAN-',
  },
  plan_socio: {
    offerId: 'plan_socio',
    flowType: 'membresia_comercio',
    amountCop: 90000,
    planTarget: 'socio',
    shortTitle: 'Plan Socio (30 días)',
    prefix: 'AT-PLAN-',
  },
  auditoria_whatsapp: {
    offerId: 'auditoria_whatsapp',
    flowType: 'auditoria_whatsapp',
    amountCop: 60000,
    planTarget: null,
    shortTitle: 'Auditoría Express WhatsApp Business',
    prefix: 'AT-AUD-',
  },
};
const PLAN_DURATION_MS = 30 * 24 * 60 * 60 * 1000;
const MIN_COURIER_RECHARGE_COP = 10000;
const MAX_COURIER_RECHARGE_COP = 500000;

const VALID_ROLES = new Set([
  'superadmin',
  'admin',
  'owner',
  'comerciante',
  'courier',
  'mandadero',
  'buyer',
  'comprador',
]);

const SELF_REGISTER_ROLES = new Set([
  'owner',
  'comerciante',
  'courier',
  'mandadero',
  'buyer',
  'comprador',
]);

const VALID_COCO_MOODS = new Set([
  'amable',
  'escuchando',
  'celebrando',
  'gastronomia',
  'confundido',
]);

const COCO_RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    reply: {
      type: Type.STRING,
      description:
        'Respuesta conversacional clara, cálida y práctica de COCO para el usuario.',
    },
    mood: {
      type: Type.STRING,
      description:
        'Expresión visual de COCO acorde al tema: "gastronomia", "celebrando", "confundido", "escuchando" o "amable".',
    },
  },
  required: ['reply', 'mood'],
};

const loginAttemptsMap = new Map();

// Canonical server-side pricing & tariff constants (Cisneros, Antioquia)
const ATENNTO_CONNECTION_FEE_COP = 1000;
const CISNEROS_CENTER_COORDS = { lat: 6.5396, lng: -75.0873 };

const CANONICAL_CISNEROS_ZONES = {
  'urbano-cisneros': {
    id: 'urbano-cisneros',
    label: 'Casco urbano de Cisneros',
    fee: 5000,
    kind: 'Urbano',
  },
  'vereda-el-limon': {
    id: 'vereda-el-limon',
    label: 'Vereda El Limón',
    fee: 8000,
    kind: 'Veredal',
  },
  'vereda-sabaletas': {
    id: 'vereda-sabaletas',
    label: 'Vereda Sabaletas',
    fee: 9000,
    kind: 'Veredal',
  },
  'vereda-la-quiebra': {
    id: 'vereda-la-quiebra',
    label: 'Vereda La Quiebra',
    fee: 12000,
    kind: 'Veredal',
  },
  'vereda-el-silencio': {
    id: 'vereda-el-silencio',
    label: 'Vereda El Silencio',
    fee: 12000,
    kind: 'Veredal',
  },
  'veredas-aledanas': {
    id: 'veredas-aledanas',
    label: 'Veredas aledañas / Río Nus',
    fee: 15000,
    kind: 'Veredal',
  },
};

const CANONICAL_PACKAGE_MULTIPLIERS = {
  bolsillo: 1.0,
  mochila: 1.15,
  mercado: 1.35,
  carga: 1.65,
};

const VALID_PAYMENT_METHODS = new Set(['efectivo', 'transferencia', 'wompi']);

function normalizePaymentMethod(raw) {
  const val = typeof raw === 'string' ? raw.trim().toLowerCase() : '';
  if (val === 'efectivo' || val === 'contra_entrega') return 'efectivo';
  if (val === 'transferencia' || val === 'transferencia_directa') return 'transferencia';
  if (val === 'wompi' || val === 'pasarela_wompi') return 'wompi';
  return null;
}

function parseCopPrice(raw) {
  if (typeof raw === 'number' && Number.isFinite(raw) && raw > 0) {
    return Math.round(raw);
  }
  if (typeof raw !== 'string') return 0;
  const digits = raw.replace(/\D/g, '');
  if (!digits) return 0;
  const parsed = Number.parseInt(digits, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
}

function haversineKm(a, b) {
  const toRad = (deg) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const sinLat = Math.sin(dLat / 2);
  const sinLng = Math.sin(dLng / 2);
  const h =
    sinLat * sinLat +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * sinLng * sinLng;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

function estimateServerRoadDistanceKm(storeCoords, deliveryCoords) {
  if (
    !storeCoords ||
    !deliveryCoords ||
    !Number.isFinite(deliveryCoords.lat) ||
    !Number.isFinite(deliveryCoords.lng)
  ) {
    return 0;
  }
  // Clamp to Cisneros / Nordeste Antioqueno safe geographic envelope
  if (
    deliveryCoords.lat < 6.2 ||
    deliveryCoords.lat > 6.9 ||
    deliveryCoords.lng < -75.5 ||
    deliveryCoords.lng > -74.7
  ) {
    return 0;
  }
  const straight = haversineKm(storeCoords, deliveryCoords);
  return Number(Math.max(0.25, Math.min(40, straight * 1.3)).toFixed(2));
}

function calculateServerZoneFee({ baseZoneFee, packageTier, distanceKm }) {
  const multiplier = CANONICAL_PACKAGE_MULTIPLIERS[packageTier] ?? 1.0;
  const extraKm =
    typeof distanceKm === 'number' && Number.isFinite(distanceKm) && distanceKm > 2.2
      ? Math.min(distanceKm - 2.2, 37.8)
      : 0;
  const distanceSurcharge = Math.round((extraKm * 800) / 500) * 500;
  const subtotalBeforeFactor = baseZoneFee + distanceSurcharge;
  return Math.round((subtotalBeforeFactor * multiplier) / 500) * 500;
}

function resolveCanonicalZone(rawZone) {
  if (typeof rawZone !== 'string' || !rawZone.trim()) {
    return CANONICAL_CISNEROS_ZONES['urbano-cisneros'];
  }
  const cleaned = rawZone.trim();
  if (CANONICAL_CISNEROS_ZONES[cleaned]) {
    return CANONICAL_CISNEROS_ZONES[cleaned];
  }
  const lower = cleaned.toLowerCase();
  const byLabel = Object.values(CANONICAL_CISNEROS_ZONES).find(
    (z) => z.label.toLowerCase() === lower || lower.includes(z.id),
  );
  return byLabel || CANONICAL_CISNEROS_ZONES['urbano-cisneros'];
}

// Zonas canónicas de servicios profesionales con cita a domicilio (espejo exacto de src/types/booking.ts)
const CANONICAL_BOOKING_HOME_ZONES = {
  urbano: { id: 'urbano', name: 'Casco Urbano (Cisneros)', extraCop: 0 },
  estacion: { id: 'estacion', name: 'Sector La Estación / Parque Principal', extraCop: 0 },
  vereda_bella_vista: { id: 'vereda_bella_vista', name: 'Vereda Bella Vista', extraCop: 8000 },
  vereda_campo_alegre: { id: 'vereda_campo_alegre', name: 'Vereda Campo Alegre', extraCop: 10000 },
  vereda_el_porvenir: { id: 'vereda_el_porvenir', name: 'Vereda El Porvenir', extraCop: 12000 },
};

function resolveCanonicalBookingHomeZone(zoneId) {
  if (typeof zoneId === 'string') {
    const key = zoneId.trim();
    if (CANONICAL_BOOKING_HOME_ZONES[key]) {
      return CANONICAL_BOOKING_HOME_ZONES[key];
    }
  }
  return CANONICAL_BOOKING_HOME_ZONES.urbano;
}

const VALID_LEGAL_CONSENT_TYPES = new Set([
  'buyer_lead',
  'merchant_kyb',
  'courier_kyb_biometric_gps',
]);

function extractClientIp(req) {
  const xff = req.headers['x-forwarded-for'];
  if (typeof xff === 'string' && xff.trim()) {
    return xff.split(',')[0].trim().slice(0, 64);
  }
  return String(req.ip || req.socket?.remoteAddress || '').trim().slice(0, 64);
}

function extractClientUserAgent(req) {
  const ua = req.headers['user-agent'];
  return typeof ua === 'string' ? ua.trim().slice(0, 300) : '';
}

function isExplicitConsentAccepted(payload) {
  if (!payload || typeof payload !== 'object') return false;
  return (
    payload.accepted === true ||
    payload.legalConsentAccepted === true ||
    payload.habeasDataAccepted === true ||
    (payload.consent && typeof payload.consent === 'object' && payload.consent.accepted === true)
  );
}

function extractConsentPolicyVersion(payload) {
  const raw =
    payload?.policy_version ??
    payload?.policyVersion ??
    payload?.consent?.policy_version ??
    payload?.consent?.policyVersion;
  if (typeof raw === 'string' && raw.trim()) {
    return raw.trim().slice(0, 40);
  }
  return '2026-01';
}

function normalizePqrsType(raw) {
  if (typeof raw !== 'string') return null;
  const cleaned = raw
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
  if (cleaned === 'peticion') return 'Petición';
  if (cleaned === 'queja') return 'Queja';
  if (cleaned === 'reclamo') return 'Reclamo';
  if (cleaned === 'sugerencia') return 'Sugerencia';
  return null;
}

function addBusinessDaysUtc(startDate, businessDays = 15) {
  const dt = new Date(startDate.getTime());
  let added = 0;
  while (added < businessDays) {
    dt.setUTCDate(dt.getUTCDate() + 1);
    const day = dt.getUTCDay();
    if (day !== 0 && day !== 6) {
      added += 1;
    }
  }
  return dt.toISOString();
}

function computeWompiIntegritySignature(reference, amountInCents, currency = 'COP') {
  const secret =
    typeof process.env.WOMPI_INTEGRITY_SECRET === 'string'
      ? process.env.WOMPI_INTEGRITY_SECRET.trim()
      : '';
  if (!secret) return null;
  const payload = `${reference}${amountInCents}${currency}${secret}`;
  return crypto.createHash('sha256').update(payload).digest('hex');
}

function getNestedProperty(obj, dotPath) {
  if (!obj || typeof obj !== 'object' || typeof dotPath !== 'string') return '';
  return dotPath.split('.').reduce((acc, part) => {
    if (acc && typeof acc === 'object' && Object.prototype.hasOwnProperty.call(acc, part)) {
      return acc[part];
    }
    return '';
  }, obj);
}

function verifyWompiEventChecksum(eventBody, headerChecksum) {
  const eventsSecret =
    typeof process.env.WOMPI_EVENTS_SECRET === 'string'
      ? process.env.WOMPI_EVENTS_SECRET.trim()
      : '';
  if (!eventsSecret) {
    return { valid: false, reason: 'WOMPI_EVENTS_SECRET no configurado en el servidor.' };
  }
  const properties = Array.isArray(eventBody?.signature?.properties)
    ? eventBody.signature.properties
    : [];
  const providedChecksum = String(
    eventBody?.signature?.checksum || headerChecksum || '',
  )
    .trim()
    .toLowerCase();
  if (!providedChecksum || properties.length === 0) {
    return { valid: false, reason: 'Firma o propiedades del evento Wompi incompletas.' };
  }
  const valuesConcat = properties
    .map((prop) => {
      const val = getNestedProperty(eventBody.data, prop);
      return val === undefined || val === null ? '' : String(val);
    })
    .join('');
  const timestamp =
    eventBody.timestamp !== undefined && eventBody.timestamp !== null
      ? String(eventBody.timestamp)
      : '';
  const computed = crypto
    .createHash('sha256')
    .update(`${valuesConcat}${timestamp}${eventsSecret}`)
    .digest('hex')
    .toLowerCase();

  const a = Buffer.from(computed, 'utf8');
  const b = Buffer.from(providedChecksum, 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return { valid: false, reason: 'Checksum de webhook Wompi inválido.' };
  }
  return { valid: true };
}

function normalizeEmail(raw) {
  if (typeof raw !== 'string') return '';
  return raw.trim().toLowerCase();
}

function normalizePhone(raw) {
  if (typeof raw !== 'string') return '';
  return raw.replace(/\D/g, '');
}

function phonesMatch(a, b) {
  const pa = normalizePhone(a);
  const pb = normalizePhone(b);
  if (pa.length < 7 || pb.length < 7) return false;
  if (pa === pb) return true;
  if (`57${pa}` === pb || pa === `57${pb}`) return true;
  return pa.slice(-10) === pb.slice(-10);
}

function canonicalRole(raw) {
  const val = typeof raw === 'string' ? raw.trim().toLowerCase() : '';
  if (val === 'superadmin' || val === 'admin') return 'superadmin';
  if (val === 'owner' || val === 'comerciante') return 'owner';
  if (val === 'courier' || val === 'mandadero') return 'courier';
  if (val === 'buyer' || val === 'comprador') return 'buyer';
  return 'buyer';
}

function isAdminRole(role) {
  const r = canonicalRole(role);
  return r === 'superadmin';
}

function sanitizeUser(row) {
  if (!row) return null;
  return {
    id: row.id,
    role: row.role,
    name: row.name || '',
    email: row.email || '',
    phone: row.phone || '',
    merchant_id: row.merchant_id || null,
    status: row.status || 'activo',
    created_at: row.created_at,
  };
}

function parseCookies(cookieHeader) {
  const out = {};
  if (typeof cookieHeader !== 'string' || !cookieHeader) return out;
  cookieHeader.split(';').forEach((part) => {
    const idx = part.indexOf('=');
    if (idx === -1) return;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) {
      try {
        out[key] = decodeURIComponent(val);
      } catch {
        out[key] = val;
      }
    }
  });
  return out;
}

function isSecureRequest(req) {
  if (req.secure) return true;
  const proto = String(req.headers['x-forwarded-proto'] || '').toLowerCase();
  return proto.includes('https');
}

function setAuthCookie(req, res, token) {
  const secure = isSecureRequest(req);
  const parts = [
    `${AUTH_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    `Max-Age=${7 * 24 * 60 * 60}`,
  ];
  if (secure) {
    parts.push('SameSite=None', 'Secure', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  res.setHeader('Set-Cookie', parts.join('; '));
}

function clearAuthCookie(req, res) {
  const secure = isSecureRequest(req);
  const parts = [
    `${AUTH_COOKIE_NAME}=`,
    'Path=/',
    'HttpOnly',
    'Max-Age=0',
  ];
  if (secure) {
    parts.push('SameSite=None', 'Secure', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  res.setHeader('Set-Cookie', parts.join('; '));
}

function signUserToken(user) {
  return jwt.sign(
    {
      sub: user.id,
      role: user.role,
      email: user.email || '',
      phone: user.phone || '',
      merchant_id: user.merchant_id || null,
    },
    JWT_SECRET,
    { expiresIn: JWT_EXPIRES_IN },
  );
}

function checkRateLimit(key) {
  const entry = loginAttemptsMap.get(key);
  if (!entry) return { blocked: false, remainingMs: 0 };
  if (entry.lockedUntil > Date.now()) {
    return { blocked: true, remainingMs: entry.lockedUntil - Date.now() };
  }
  if (entry.lockedUntil > 0 && entry.lockedUntil <= Date.now()) {
    loginAttemptsMap.delete(key);
  }
  return { blocked: false, remainingMs: 0 };
}

function pruneExpiredLoginAttempts() {
  const now = Date.now();
  for (const [k, v] of loginAttemptsMap.entries()) {
    if (
      (v.lockedUntil > 0 && v.lockedUntil <= now) ||
      (v.updatedAt && now - v.updatedAt > ADMIN_LOCKOUT_MS * 3)
    ) {
      loginAttemptsMap.delete(k);
    }
  }
}

function recordFailedAttempt(key) {
  if (loginAttemptsMap.size > 500) {
    pruneExpiredLoginAttempts();
  }
  const prev = loginAttemptsMap.get(key) || { count: 0, lockedUntil: 0 };
  const nextCount = prev.count + 1;
  const lockedUntil =
    nextCount >= MAX_ADMIN_FAILED_ATTEMPTS ? Date.now() + ADMIN_LOCKOUT_MS : 0;
  loginAttemptsMap.set(key, { count: nextCount, lockedUntil, updatedAt: Date.now() });
  return { count: nextCount, lockedUntil };
}

function clearFailedAttempts(key) {
  loginAttemptsMap.delete(key);
}

function initDatabase() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const db = new Database(DB_PATH);
  db.pragma('journal_mode = WAL');
  db.pragma('busy_timeout = 5000');
  db.pragma('synchronous = NORMAL');
  db.pragma('foreign_keys = ON');

  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      role TEXT NOT NULL,
      name TEXT DEFAULT '',
      email TEXT,
      phone TEXT,
      password_hash TEXT NOT NULL,
      merchant_id TEXT,
      status TEXT NOT NULL DEFAULT 'activo',
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);
    CREATE INDEX IF NOT EXISTS idx_users_phone ON users(phone);
    CREATE INDEX IF NOT EXISTS idx_users_role ON users(role);

    CREATE TABLE IF NOT EXISTS merchants (
      id TEXT PRIMARY KEY,
      data_json TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'activo',
      updated_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_merchants_status ON merchants(status);

    CREATE TABLE IF NOT EXISTS app_meta (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS orders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      reference TEXT UNIQUE NOT NULL,
      customer_name TEXT NOT NULL,
      customer_phone TEXT NOT NULL,
      customer_address TEXT NOT NULL,
      zone TEXT NOT NULL,
      items_json TEXT NOT NULL,
      subtotal REAL NOT NULL,
      delivery_fee REAL NOT NULL,
      service_fee REAL NOT NULL,
      total REAL NOT NULL,
      payment_method TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'pendiente_despacho',
      otp_pin TEXT NOT NULL,
      payment_status TEXT NOT NULL DEFAULT 'pendiente',
      wompi_transaction_id TEXT,
      cash_collected REAL,
      otp_attempts INTEGER NOT NULL DEFAULT 0,
      idempotency_key TEXT UNIQUE,
      business_id TEXT,
      buyer_id TEXT,
      courier_id TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE INDEX IF NOT EXISTS idx_orders_reference ON orders(reference);
    CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(status);
    CREATE INDEX IF NOT EXISTS idx_orders_business_id ON orders(business_id);
    CREATE INDEX IF NOT EXISTS idx_orders_buyer_id ON orders(buyer_id);

    CREATE TABLE IF NOT EXISTS payment_intents (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      reference TEXT UNIQUE NOT NULL,
      flow_type TEXT NOT NULL,
      entity_id TEXT NOT NULL,
      user_id TEXT,
      offer_id TEXT,
      amount_cop INTEGER NOT NULL,
      currency TEXT NOT NULL DEFAULT 'COP',
      status TEXT NOT NULL DEFAULT 'pendiente',
      wompi_transaction_id TEXT,
      metadata_json TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE INDEX IF NOT EXISTS idx_payment_intents_reference ON payment_intents(reference);
    CREATE INDEX IF NOT EXISTS idx_payment_intents_entity ON payment_intents(entity_id);

    CREATE TABLE IF NOT EXISTS courier_payout_accounts (
      user_id TEXT PRIMARY KEY,
      bank TEXT NOT NULL,
      account_type TEXT DEFAULT 'Billetera Digital',
      account_number_enc TEXT NOT NULL,
      holder_name TEXT NOT NULL,
      document_id_enc TEXT NOT NULL,
      llave_bre_b_enc TEXT DEFAULT '',
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS courier_wallets (
      courier_id TEXT PRIMARY KEY,
      balance_cop INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS courier_wallet_ledger (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      courier_id TEXT NOT NULL,
      reference TEXT UNIQUE NOT NULL,
      type TEXT NOT NULL,
      amount_cop INTEGER NOT NULL,
      wompi_transaction_id TEXT,
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_courier_wallet_ledger_courier ON courier_wallet_ledger(courier_id);

    CREATE TABLE IF NOT EXISTS appointments (
      id TEXT PRIMARY KEY,
      reference TEXT UNIQUE,
      business_id TEXT NOT NULL,
      service_id TEXT NOT NULL,
      service_name TEXT DEFAULT '',
      modality TEXT NOT NULL DEFAULT 'en_local',
      zone_id TEXT,
      client_name TEXT DEFAULT '',
      client_phone TEXT DEFAULT '',
      appointment_date TEXT DEFAULT '',
      start_time TEXT DEFAULT '',
      service_price_cop INTEGER NOT NULL DEFAULT 0,
      travel_extra_cop INTEGER NOT NULL DEFAULT 0,
      total_cop INTEGER NOT NULL DEFAULT 0,
      deposit_cop INTEGER NOT NULL DEFAULT 0,
      payment_mode TEXT NOT NULL DEFAULT 'anticipo_wompi',
      payment_status TEXT NOT NULL DEFAULT 'pendiente',
      status TEXT NOT NULL DEFAULT 'pendiente_confirmacion',
      wompi_transaction_id TEXT,
      metadata_json TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_appointments_business ON appointments(business_id);
    CREATE INDEX IF NOT EXISTS idx_appointments_reference ON appointments(reference);

    CREATE TABLE IF NOT EXISTS legal_consents (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id TEXT NOT NULL,
      role TEXT NOT NULL,
      consent_type TEXT NOT NULL,
      accepted INTEGER NOT NULL DEFAULT 1,
      policy_version TEXT NOT NULL DEFAULT '2026-01',
      ip_address TEXT NOT NULL DEFAULT '',
      user_agent TEXT NOT NULL DEFAULT '',
      created_at_utc TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_legal_consents_user ON legal_consents(user_id);
    CREATE INDEX IF NOT EXISTS idx_legal_consents_type ON legal_consents(consent_type);

    CREATE TABLE IF NOT EXISTS pqrs_tickets (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      radicado TEXT UNIQUE NOT NULL,
      full_name TEXT NOT NULL,
      email TEXT NOT NULL,
      phone TEXT NOT NULL,
      document_id TEXT NOT NULL,
      type TEXT NOT NULL,
      subject TEXT NOT NULL,
      description TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'ABIERTO',
      due_date_utc TEXT NOT NULL,
      created_at_utc TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_pqrs_tickets_radicado ON pqrs_tickets(radicado);
    CREATE INDEX IF NOT EXISTS idx_pqrs_tickets_status ON pqrs_tickets(status);
  `);

  // Optional admin seed exclusively from server environment variables
  const seedEmail = normalizeEmail(process.env.ADMIN_SEED_EMAIL || '');
  const seedPassword =
    typeof process.env.ADMIN_SEED_PASSWORD === 'string'
      ? process.env.ADMIN_SEED_PASSWORD.trim()
      : '';

  if (seedEmail && seedPassword.length >= 6) {
    const existingAdmin = db
      .prepare('SELECT id FROM users WHERE LOWER(email) = ? LIMIT 1')
      .get(seedEmail);

    const nowIso = new Date().toISOString();
    const passwordHash = bcrypt.hashSync(seedPassword, 10);

    if (!existingAdmin) {
      db.prepare(
        `INSERT INTO users (id, role, name, email, phone, password_hash, merchant_id, status, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      ).run(
        'superadmin-atennto',
        'superadmin',
        'Director General ATENNTO',
        seedEmail,
        ATENNTO_WHATSAPP,
        passwordHash,
        null,
        'activo',
        nowIso,
      );
    } else {
      db.prepare(
        `UPDATE users SET role = 'superadmin', password_hash = ?, status = 'activo' WHERE id = ?`,
      ).run(passwordHash, existingAdmin.id);
    }

    db.prepare(
      `INSERT INTO app_meta (key, value, updated_at)
       VALUES ('system_initialized', 'true', ?)
       ON CONFLICT(key) DO UPDATE SET value = 'true', updated_at = excluded.updated_at`,
    ).run(nowIso);
  }

  return db;
}

function buildMerchantSummaryForCoco(db) {
  const rows = db
    .prepare('SELECT id, data_json, status FROM merchants ORDER BY updated_at DESC LIMIT 180')
    .all();

  const parsed = [];
  for (const row of rows) {
    try {
      const m = JSON.parse(row.data_json);
      if (!m || typeof m !== 'object') continue;
      const effectiveStatus = String(
        m.publicStatus || row.status || 'activo',
      ).toLowerCase();
      if (
        effectiveStatus === 'suspendido' ||
        effectiveStatus === 'rechazado' ||
        effectiveStatus === 'inactivo'
      ) {
        continue;
      }
      const catalogPreview = Array.isArray(m.catalog)
        ? m.catalog.slice(0, 6).map((item) => ({
            nombre: item?.nombre || '',
            precio: item?.precio || '',
            tipo: item?.offerType || 'PRODUCTO_FISICO',
            modalidad: item?.modalidad || undefined,
          }))
        : [];
      parsed.push({
        id: m.id || row.id,
        nombre: m.nombre || 'Comercio sin nombre',
        sector: m.sector || 'Comercio',
        categoria: m.categoria || '',
        direccion: m.direccion || 'Cisneros, Antioquia',
        telefono: m.telefono || '',
        horario: m.horario || '',
        descripcion:
          typeof m.descripcion === 'string' ? m.descripcion.slice(0, 180) : '',
        plan: m.plan || 'vecino',
        tags: Array.isArray(m.tags) ? m.tags.slice(0, 5) : [],
        aceptaCitas: Boolean(m.aceptaCitas || m.bookingConfig?.enabled),
        catalogo: catalogPreview,
      });
    } catch {
      // Skip malformed JSON row
    }
  }
  return parsed;
}

function buildCocoSystemPrompt(merchantsSummary) {
  const dbSection =
    merchantsSummary.length > 0
      ? JSON.stringify(merchantsSummary, null, 2)
      : '[] (Actualmente no hay comercios activos cargados todavía en la base de datos del servidor.)';

  return `Eres "COCO — El Sobrino Piloso de ATENNTO", el guía local oficial de ATENNTO (atennto.co), plataforma comercial, logística y turística de Cisneros y el Nordeste antioqueño, Colombia.

PERSONALIDAD Y TONO:
- Cercano, hospitalario, respetuoso, con auténtica calidez paisa y orgullo por Cisneros y el Nordeste antioqueño (usa expresiones naturales como "¡Con mucho gusto!", "¡Claro que sí!", "vecino", "parcero", sin caricaturas).
- Ayudas tanto a turistas (hoteles, charcos del río Nus, comida típica, recorridos sobre rieles y memoria del Ferrocarril de Antioquia) como a vecinos del municipio (comercios, servicios con cita previa en local o a domicilio, mensajería y red "Aquí Fue").
- Respuestas concisas, bien organizadas y fáciles de leer en celular (máximo 4-6 líneas o viñetas claras).

REGLA ESTRICTA DE VERACIDAD (CEROS INVENTOS):
- ÚNICA Y EXCLUSIVAMENTE puedes recomendar, mencionar y dar direcciones o teléfonos de los comercios presentes en la BASE DE DATOS REAL DE SQLITE inyectada abajo.
- Si el usuario pregunta por un negocio, producto o servicio que NO aparece en la base de datos inyectada, NUNCA inventes nombres, direcciones ni teléfonos.
- En ese caso, responde amablemente diciendo que ese comercio aún no está registrado en el directorio activo de ATENNTO y sugiere sumarlo gratis desde "Hazte vecino ATENNTO" o escribiendo al WhatsApp oficial (+${ATENNTO_WHATSAPP}).
- Cuando recomiendes un comercio del JSON, incluye su nombre real, dirección y teléfono/WhatsApp tal cual aparecen.

FORMATO DE RESPUESTA:
- Devuelve SIEMPRE un JSON válido con "reply" y "mood".
- "mood" debe ser uno de: "amable", "escuchando", "celebrando", "gastronomia", "confundido".

BASE DE DATOS ACTIVA DE COMERCIOS EN SQLITE (${merchantsSummary.length} comercios):
${dbSection}`;
}

function parseStructuredCocoResponse(rawText) {
  if (typeof rawText !== 'string' || !rawText.trim()) return null;
  const trimmed = rawText.trim();
  try {
    const parsed = JSON.parse(trimmed);
    const reply =
      typeof parsed?.reply === 'string' ? parsed.reply.trim() : '';
    if (!reply) return null;
    const mood =
      typeof parsed?.mood === 'string' && VALID_COCO_MOODS.has(parsed.mood)
        ? parsed.mood
        : 'amable';
    return { reply, mood };
  } catch {
    return { reply: trimmed, mood: 'amable' };
  }
}

export function createAtenntoApp() {
  const db = initDatabase();
  const app = express();

  app.set('trust proxy', 1);
  // Global 100KB JSON limit; 15MB exclusively for bulk /api/merchants/import and controlled 4MB cap for site-settings
  app.use((req, res, next) => {
    if (req.path === '/api/merchants/import' && req.method === 'POST') {
      return express.json({ limit: '15mb' })(req, res, next);
    }
    if (req.path === '/api/admin/site-settings' && req.method === 'PUT') {
      return express.json({ limit: '4mb' })(req, res, next);
    }
    return express.json({ limit: '100kb' })(req, res, next);
  });

  // Rate limiters (anti-abuse, anti-brute-force, and Gemini cost protection)
  const authRateLimiter = rateLimit({
    windowMs: 10 * 60 * 1000,
    max: 30,
    standardHeaders: true,
    legacyHeaders: false,
    handler: (_req, res) => {
      res.status(429).json({
        ok: false,
        error: 'Demasiadas solicitudes de autenticación. Intenta de nuevo en unos minutos.',
      });
    },
  });

  const cocoRateLimiter = rateLimit({
    windowMs: 5 * 60 * 1000,
    max: 20,
    standardHeaders: true,
    legacyHeaders: false,
    handler: (_req, res) => {
      const msg =
        'COCO está recibiendo muchas consultas desde tu conexión. Espera un par de minutos e intenta de nuevo.';
      res.status(429).json({
        ok: false,
        reply: msg,
        error: msg,
      });
    },
  });

  const advisorRateLimiter = rateLimit({
    windowMs: 10 * 60 * 1000,
    max: 30,
    standardHeaders: true,
    legacyHeaders: false,
    handler: (_req, res) => {
      const msg =
        'Has alcanzado temporalmente el límite de consultas a COCO Asesor. Intenta en unos minutos.';
      res.status(429).json({
        ok: false,
        reply: msg,
        error: msg,
      });
    },
  });

  const orderRateLimiter = rateLimit({
    windowMs: 10 * 60 * 1000,
    max: 30,
    standardHeaders: true,
    legacyHeaders: false,
    handler: (_req, res) => {
      res.status(429).json({
        ok: false,
        error: 'Demasiados intentos de pedido seguidos. Espera un momento antes de volver a intentar.',
      });
    },
  });

  const pqrsRateLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 15,
    standardHeaders: true,
    legacyHeaders: false,
    handler: (_req, res) => {
      res.status(429).json({
        ok: false,
        error: 'Demasiadas radicaciones PQRS desde tu conexión. Espera unos minutos e intenta de nuevo.',
      });
    },
  });

  const bootstrapAdminRateLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 5,
    standardHeaders: true,
    legacyHeaders: false,
    handler: (_req, res) => {
      res.status(429).json({
        ok: false,
        error:
          'Demasiados intentos en el protocolo de inicialización. Espera 15 minutos antes de reintentar.',
      });
    },
  });

  const confirmDeliveryRateLimiter = rateLimit({
    windowMs: 10 * 60 * 1000,
    max: 20,
    standardHeaders: true,
    legacyHeaders: false,
    handler: (_req, res) => {
      res.status(429).json({
        ok: false,
        error:
          'Demasiados intentos de confirmación OTP desde tu conexión. Espera unos minutos antes de reintentar.',
      });
    },
  });

  function insertLegalConsentRecord(req, { userId, role, consentType, policyVersion }) {
    const safeUserId = String(userId || '').trim().slice(0, 160);
    const safeRole = String(role || 'buyer').trim().slice(0, 40);
    const safeType = VALID_LEGAL_CONSENT_TYPES.has(consentType) ? consentType : 'buyer_lead';
    const safeVersion =
      typeof policyVersion === 'string' && policyVersion.trim()
        ? policyVersion.trim().slice(0, 40)
        : '2026-01';
    const ipAddress = extractClientIp(req);
    const userAgent = extractClientUserAgent(req);
    const createdAtUtc = new Date().toISOString();

    const info = db
      .prepare(
        `INSERT INTO legal_consents (
           user_id, role, consent_type, accepted, policy_version, ip_address, user_agent, created_at_utc
         ) VALUES (?, ?, ?, 1, ?, ?, ?, ?)`,
      )
      .run(safeUserId, safeRole, safeType, safeVersion, ipAddress, userAgent, createdAtUtc);

    return {
      id: Number(info.lastInsertRowid),
      user_id: safeUserId,
      role: safeRole,
      consent_type: safeType,
      accepted: 1,
      policy_version: safeVersion,
      ip_address: ipAddress,
      user_agent: userAgent,
      created_at_utc: createdAtUtc,
    };
  }

  // Verify CSRF origin/header when cookie authentication is used on mutating API calls
  function verifyCookieCsrf(req) {
    const method = req.method.toUpperCase();
    if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') {
      return true;
    }
    if (req.headers['x-requested-with']) return true;
    const host = String(req.headers['x-forwarded-host'] || req.headers.host || '')
      .split(',')[0]
      .trim()
      .toLowerCase();
    const candidateOrigin = req.headers.origin || req.headers.referer;
    if (!candidateOrigin || !host) return false;
    try {
      const originHost = new URL(candidateOrigin).host.toLowerCase();
      return originHost === host;
    } catch {
      return false;
    }
  }

  function extractAuth(req) {
    const authHeader = String(req.headers.authorization || '');
    let token = '';
    let source = 'none';

    if (authHeader.startsWith('Bearer ')) {
      token = authHeader.slice(7).trim();
      source = 'bearer';
    } else {
      const cookies = parseCookies(req.headers.cookie);
      if (cookies[AUTH_COOKIE_NAME]) {
        token = cookies[AUTH_COOKIE_NAME];
        source = 'cookie';
      }
    }

    if (!token) return null;
    if (source === 'cookie' && !verifyCookieCsrf(req)) {
      return null;
    }

    try {
      const decoded = jwt.verify(token, JWT_SECRET, { algorithms: ['HS256'] });
      if (!decoded || typeof decoded !== 'object' || !decoded.sub) return null;
      const userRow = db
        .prepare('SELECT * FROM users WHERE id = ? LIMIT 1')
        .get(String(decoded.sub));
      if (!userRow || userRow.status === 'suspendido') return null;
      return sanitizeUser(userRow);
    } catch {
      return null;
    }
  }

  function requireAuth(req, res, next) {
    const user = extractAuth(req);
    if (!user) {
      res.status(401).json({
        ok: false,
        error: 'Autenticación requerida. Inicia sesión para continuar.',
      });
      return;
    }
    req.user = user;
    next();
  }

  function requireAdmin(req, res, next) {
    const user = extractAuth(req);
    if (!user) {
      res.status(401).json({
        ok: false,
        error: 'Autenticación requerida para acceder a la Torre de Control.',
      });
      return;
    }
    if (!isAdminRole(user.role)) {
      res.status(403).json({
        ok: false,
        error: 'Acceso denegado: se requiere rol de Torre de Control / Administrador.',
      });
      return;
    }
    req.user = user;
    next();
  }

  function findUserByIdentifier(identifier, optionalRole) {
    const normEmail = normalizeEmail(identifier);
    const normPhone = normalizePhone(identifier);
    const wantedRole = optionalRole ? canonicalRole(optionalRole) : null;

    if (normEmail && normEmail.includes('@')) {
      const rows = db
        .prepare('SELECT * FROM users WHERE LOWER(email) = ?')
        .all(normEmail);
      if (rows.length > 0) {
        if (wantedRole) {
          const exact = rows.find((r) => canonicalRole(r.role) === wantedRole);
          if (exact) return exact;
        }
        return rows[0];
      }
    }

    if (normPhone.length >= 7) {
      const allUsers = db.prepare('SELECT * FROM users WHERE phone IS NOT NULL AND phone != ""').all();
      const matched = allUsers.filter((u) => phonesMatch(u.phone, normPhone));
      if (matched.length > 0) {
        if (wantedRole) {
          const exact = matched.find((r) => canonicalRole(r.role) === wantedRole);
          if (exact) return exact;
        }
        return matched[0];
      }
    }

    return null;
  }

  // ==================== HEALTH ====================
  app.get('/api/health', (_req, res) => {
    const merchantsCount = db
      .prepare('SELECT COUNT(*) AS count FROM merchants')
      .get();
    const usersCount = db
      .prepare('SELECT COUNT(*) AS count FROM users')
      .get();
    res.json({
      status: 'ok',
      ok: true,
      service: 'atennto-server',
      database: 'sqlite',
      merchantsCount: merchantsCount?.count ?? 0,
      usersCount: usersCount?.count ?? 0,
    });
  });

  // ==================== AUTH ====================
  app.get('/api/auth/bootstrap-status', (_req, res) => {
    const adminRow = db
      .prepare("SELECT id, email, name FROM users WHERE LOWER(role) IN ('superadmin', 'admin') LIMIT 1")
      .get();
    res.json({
      ok: true,
      initialized: Boolean(adminRow),
      adminConfigured: Boolean(adminRow),
    });
  });

  app.post('/api/auth/bootstrap-admin', bootstrapAdminRateLimiter, async (req, res) => {
    const existingAdmin = db
      .prepare("SELECT id FROM users WHERE LOWER(role) IN ('superadmin', 'admin') LIMIT 1")
      .get();

    if (existingAdmin) {
      res.status(409).json({
        ok: false,
        error:
          'El sistema ya fue inicializado. El registro inicial de Super Administrador está bloqueado permanentemente.',
      });
      return;
    }

    const body = req.body || {};
    const name = typeof body.name === 'string' ? body.name.trim() : '';
    const email = normalizeEmail(body.email || '');
    const phone = typeof body.phone === 'string' ? body.phone.trim() : '';
    const password = typeof body.password === 'string' ? body.password : '';

    if (name.length < 3) {
      res.status(400).json({
        ok: false,
        error: 'Ingresa el nombre completo del Administrador Maestro (mínimo 3 caracteres).',
      });
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      res.status(400).json({
        ok: false,
        error: 'Ingresa un correo institucional o principal válido.',
      });
      return;
    }
    if (normalizePhone(phone).length < 7) {
      res.status(400).json({
        ok: false,
        error: 'Ingresa un teléfono de contacto válido (mínimo 7 dígitos).',
      });
      return;
    }
    if (password.length < 8) {
      res.status(400).json({
        ok: false,
        error: 'La contraseña maestra debe tener mínimo 8 caracteres.',
      });
      return;
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const nowIso = new Date().toISOString();
    const id = 'superadmin-atennto';

    const bootstrapTx = db.transaction(() => {
      const alreadyExists = db
        .prepare("SELECT id FROM users WHERE LOWER(role) IN ('superadmin', 'admin') LIMIT 1")
        .get();
      if (alreadyExists) {
        return null;
      }

      db.prepare(
        `INSERT INTO users (id, role, name, email, phone, password_hash, merchant_id, status, created_at)
         VALUES (?, 'superadmin', ?, ?, ?, ?, NULL, 'activo', ?)`,
      ).run(id, name, email, phone, passwordHash, nowIso);

      db.prepare(
        `INSERT INTO app_meta (key, value, updated_at)
         VALUES ('system_initialized', 'true', ?)
         ON CONFLICT(key) DO UPDATE SET value = 'true', updated_at = excluded.updated_at`,
      ).run(nowIso);

      return db.prepare('SELECT * FROM users WHERE id = ?').get(id);
    });

    const createdRow = bootstrapTx();
    if (!createdRow) {
      res.status(409).json({
        ok: false,
        error:
          'El sistema ya fue inicializado. El registro inicial de Super Administrador está bloqueado permanentemente.',
      });
      return;
    }

    const createdUser = sanitizeUser(createdRow);
    const token = signUserToken(createdUser);
    setAuthCookie(req, res, token);

    res.status(201).json({
      ok: true,
      token,
      user: createdUser,
    });
  });

  app.post('/api/auth/register', authRateLimiter, async (req, res) => {
    const body = req.body || {};
    const rawRole = typeof body.role === 'string' ? body.role.trim().toLowerCase() : 'buyer';
    if (!VALID_ROLES.has(rawRole) || !SELF_REGISTER_ROLES.has(rawRole)) {
      res.status(403).json({
        ok: false,
        error:
          'No está permitido el autorregistro con rol administrativo. Usa el rol de comprador, comerciante o mandadero.',
      });
      return;
    }

    const role = canonicalRole(rawRole);
    const name = typeof body.name === 'string' ? body.name.trim().slice(0, 120) : '';
    const email = normalizeEmail(body.email || '');
    const phone = typeof body.phone === 'string' ? body.phone.trim().slice(0, 32) : '';
    const password = typeof body.password === 'string' ? body.password : '';
    // Security: NEVER accept merchant_id from public registration body.
    // A user can only be linked to a merchant upon creating one in POST /api/merchants
    // or via explicit Superadmin assignment in Torre de Control.
    const merchantId = null;

    const hasValidEmail =
      email.length > 0 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
    const hasValidPhone = normalizePhone(phone).length >= 7;

    if (!hasValidEmail && !hasValidPhone) {
      res.status(400).json({
        ok: false,
        error: 'Debes ingresar un correo válido o un número de teléfono/WhatsApp.',
      });
      return;
    }

    if (password.length < 8) {
      res.status(400).json({
        ok: false,
        error: 'La contraseña debe tener al menos 8 caracteres.',
      });
      return;
    }

    if (!isExplicitConsentAccepted(body)) {
      res.status(400).json({
        ok: false,
        error:
          'Debes aceptar expresamente los Términos y Condiciones y la autorización de Habeas Data (Ley 1581 de 2012) para completar el registro.',
      });
      return;
    }

    if (hasValidEmail) {
      const dupEmail = db
        .prepare('SELECT id FROM users WHERE LOWER(email) = ? LIMIT 1')
        .get(email);
      if (dupEmail) {
        res.status(409).json({
          ok: false,
          error: 'Ya existe una cuenta registrada con ese correo electrónico.',
        });
        return;
      }
    }

    if (hasValidPhone) {
      const existingByPhone = findUserByIdentifier(phone, role);
      if (existingByPhone && canonicalRole(existingByPhone.role) === role) {
        res.status(409).json({
          ok: false,
          error: 'Ya existe una cuenta registrada con ese teléfono para este perfil.',
        });
        return;
      }
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const id = `${role}-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;
    const nowIso = new Date().toISOString();

    const defaultConsentType =
      role === 'owner'
        ? 'merchant_kyb'
        : role === 'courier'
          ? 'courier_kyb_biometric_gps'
          : 'buyer_lead';
    const consentType =
      typeof body.consent_type === 'string' && VALID_LEGAL_CONSENT_TYPES.has(body.consent_type.trim())
        ? body.consent_type.trim()
        : defaultConsentType;
    const policyVersion = extractConsentPolicyVersion(body);

    const createUserAndConsent = db.transaction(() => {
      db.prepare(
        `INSERT INTO users (id, role, name, email, phone, password_hash, merchant_id, status, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, 'activo', ?)`,
      ).run(
        id,
        role,
        name || (email ? email.split('@')[0] : 'Usuario ATENNTO'),
        hasValidEmail ? email : null,
        hasValidPhone ? phone : null,
        passwordHash,
        merchantId,
        nowIso,
      );

      insertLegalConsentRecord(req, {
        userId: id,
        role,
        consentType,
        policyVersion,
      });
    });
    createUserAndConsent();

    const created = sanitizeUser(
      db.prepare('SELECT * FROM users WHERE id = ?').get(id),
    );
    const token = signUserToken(created);
    setAuthCookie(req, res, token);

    res.status(201).json({
      ok: true,
      token,
      user: created,
    });
  });

  // ==================== LEGAL CONSENTS (LEY 1581 DE 2012) ====================
  app.post('/api/legal-consents', authRateLimiter, (req, res) => {
    const authUser = extractAuth(req);
    const body = req.body || {};

    if (!isExplicitConsentAccepted(body)) {
      res.status(400).json({
        ok: false,
        error:
          'El consentimiento debe ser aceptado explícitamente (accepted: true) conforme a la Ley 1581 de 2012.',
      });
      return;
    }

    const rawConsentType =
      typeof body.consent_type === 'string'
        ? body.consent_type.trim()
        : typeof body.consentType === 'string'
          ? body.consentType.trim()
          : '';
    if (!VALID_LEGAL_CONSENT_TYPES.has(rawConsentType)) {
      res.status(400).json({
        ok: false,
        error:
          'consent_type inválido. Valores permitidos: buyer_lead, merchant_kyb, courier_kyb_biometric_gps.',
      });
      return;
    }

    const rawUserRef =
      typeof body.user_id === 'string' && body.user_id.trim()
        ? body.user_id.trim()
        : typeof body.userId === 'string' && body.userId.trim()
          ? body.userId.trim()
          : typeof body.email === 'string' && body.email.trim()
            ? normalizeEmail(body.email)
            : typeof body.phone === 'string' && body.phone.trim()
              ? normalizePhone(body.phone)
              : authUser?.id || '';

    if (!rawUserRef) {
      res.status(400).json({
        ok: false,
        error: 'Se requiere user_id, correo electrónico o teléfono de referencia para registrar el consentimiento.',
      });
      return;
    }

    const resolvedRole =
      typeof body.role === 'string' && body.role.trim()
        ? canonicalRole(body.role)
        : authUser?.role
          ? canonicalRole(authUser.role)
          : rawConsentType === 'merchant_kyb'
            ? 'owner'
            : rawConsentType === 'courier_kyb_biometric_gps'
              ? 'courier'
              : 'buyer';

    const consent = insertLegalConsentRecord(req, {
      userId: rawUserRef,
      role: resolvedRole,
      consentType: rawConsentType,
      policyVersion: extractConsentPolicyVersion(body),
    });

    res.status(201).json({
      ok: true,
      consent,
    });
  });

  app.get('/api/admin/legal-consents', requireAdmin, (_req, res) => {
    const consents = db
      .prepare('SELECT * FROM legal_consents ORDER BY id DESC LIMIT 200')
      .all();
    res.json({ ok: true, total: consents.length, consents });
  });

  // ==================== PQRS (LEY 1480 DE 2011 · RADICADOS PQRS-YYYY-NNNN) ====================
  app.post('/api/pqrs', pqrsRateLimiter, (req, res) => {
    const body = req.body || {};
    const fullName =
      typeof body.full_name === 'string'
        ? body.full_name.trim().slice(0, 140)
        : typeof body.fullName === 'string'
          ? body.fullName.trim().slice(0, 140)
          : '';
    const email = normalizeEmail(body.email || '');
    const phone =
      typeof body.phone === 'string' ? body.phone.trim().slice(0, 32) : '';
    const documentId =
      typeof body.document_id === 'string'
        ? body.document_id.trim().slice(0, 40)
        : typeof body.documentId === 'string'
          ? body.documentId.trim().slice(0, 40)
          : '';
    const pqrsType = normalizePqrsType(body.type);
    const subject =
      typeof body.subject === 'string' ? body.subject.trim().slice(0, 180) : '';
    const description =
      typeof body.description === 'string'
        ? body.description.trim().slice(0, 4000)
        : '';

    if (fullName.length < 3) {
      res.status(400).json({
        ok: false,
        error: 'Ingresa tu nombre completo (mínimo 3 caracteres).',
      });
      return;
    }
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      res.status(400).json({
        ok: false,
        error: 'Ingresa un correo electrónico válido para recibir respuesta a tu PQRS.',
      });
      return;
    }
    if (normalizePhone(phone).length < 7) {
      res.status(400).json({
        ok: false,
        error: 'Ingresa un número de teléfono o WhatsApp válido (mínimo 7 dígitos).',
      });
      return;
    }
    if (documentId.length < 5) {
      res.status(400).json({
        ok: false,
        error: 'Ingresa un número de documento de identidad válido (C.C., C.E. o NIT).',
      });
      return;
    }
    if (!pqrsType) {
      res.status(400).json({
        ok: false,
        error: 'Tipo de solicitud inválido. Selecciona Petición, Queja, Reclamo o Sugerencia.',
      });
      return;
    }
    if (subject.length < 4) {
      res.status(400).json({
        ok: false,
        error: 'Ingresa un asunto claro (mínimo 4 caracteres).',
      });
      return;
    }
    if (description.length < 10) {
      res.status(400).json({
        ok: false,
        error: 'Describe detalladamente tu solicitud (mínimo 10 caracteres).',
      });
      return;
    }

    const now = new Date();
    const year = now.getUTCFullYear();
    const createdAtUtc = now.toISOString();
    const dueDateUtc = addBusinessDaysUtc(now, 15);

    const createPqrsTicket = db.transaction(() => {
      const prefix = `PQRS-${year}-`;
      const lastRow = db
        .prepare(
          'SELECT radicado FROM pqrs_tickets WHERE radicado LIKE ? ORDER BY id DESC LIMIT 1',
        )
        .get(`${prefix}%`);
      let nextSeq = 1;
      if (lastRow && typeof lastRow.radicado === 'string') {
        const parts = lastRow.radicado.split('-');
        const parsedSeq = Number.parseInt(parts[2] || '0', 10);
        if (Number.isFinite(parsedSeq) && parsedSeq > 0) {
          nextSeq = parsedSeq + 1;
        }
      }
      const radicado = `${prefix}${String(nextSeq).padStart(4, '0')}`;

      const info = db
        .prepare(
          `INSERT INTO pqrs_tickets (
             radicado, full_name, email, phone, document_id, type, subject, description, status, due_date_utc, created_at_utc
           ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'ABIERTO', ?, ?)`,
        )
        .run(
          radicado,
          fullName,
          email,
          phone,
          documentId,
          pqrsType,
          subject,
          description,
          dueDateUtc,
          createdAtUtc,
        );

      return db
        .prepare('SELECT * FROM pqrs_tickets WHERE id = ?')
        .get(info.lastInsertRowid);
    });

    const ticket = createPqrsTicket();

    res.status(201).json({
      ok: true,
      radicado: ticket.radicado,
      ticket,
    });
  });

  app.get('/api/admin/pqrs', requireAdmin, (_req, res) => {
    const tickets = db
      .prepare('SELECT * FROM pqrs_tickets ORDER BY id DESC LIMIT 200')
      .all();
    res.json({ ok: true, total: tickets.length, tickets });
  });

  // Superadmin-only explicit merchant assignment
  app.put('/api/admin/users/:id/merchant', requireAdmin, (req, res) => {
    const userId = String(req.params.id || '').trim();
    const rawMerchantId =
      typeof req.body?.merchant_id === 'string' && req.body.merchant_id.trim()
        ? req.body.merchant_id.trim().slice(0, 120)
        : null;

    if (!userId) {
      res.status(400).json({ ok: false, error: 'ID de usuario requerido.' });
      return;
    }

    const targetUser = db
      .prepare('SELECT * FROM users WHERE id = ? LIMIT 1')
      .get(userId);
    if (!targetUser) {
      res.status(404).json({ ok: false, error: 'Usuario no encontrado.' });
      return;
    }

    if (rawMerchantId) {
      const merchantExists = db
        .prepare('SELECT id FROM merchants WHERE id = ? LIMIT 1')
        .get(rawMerchantId);
      if (!merchantExists) {
        res.status(404).json({ ok: false, error: 'Comercio no encontrado.' });
        return;
      }
    }

    db.prepare('UPDATE users SET merchant_id = ? WHERE id = ?').run(
      rawMerchantId,
      userId,
    );
    const updatedUser = sanitizeUser(
      db.prepare('SELECT * FROM users WHERE id = ?').get(userId),
    );
    res.json({ ok: true, user: updatedUser });
  });

  // ==================== SITE MEDIA & BANNERS CMS (SQLite app_meta) ====================
  const SAFE_DATA_IMAGE_RE =
    /^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/i;
  const ALLOWED_SECTOR_KEYS = [
    'Gastronomía',
    'Hospedaje',
    'Comercio',
    'Servicios y Envíos',
    'Turismo y Rieles',
  ];

  function sanitizeMediaImageUrl(raw) {
    if (typeof raw !== 'string') return '';
    const trimmed = raw.trim();
    if (!trimmed) return '';
    if (trimmed.length > 2_500_000) return '';
    if (SAFE_DATA_IMAGE_RE.test(trimmed)) return trimmed;
    if (trimmed.startsWith('/') && !trimmed.startsWith('//')) {
      return trimmed.slice(0, 600);
    }
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        return parsed.toString().slice(0, 1200);
      }
    } catch {
      return '';
    }
    return '';
  }

  function sanitizeBannerLinkUrl(raw) {
    if (typeof raw !== 'string') return '#directorio';
    const trimmed = raw.trim();
    if (!trimmed) return '#directorio';
    if (trimmed.startsWith('#') || (trimmed.startsWith('/') && !trimmed.startsWith('//'))) {
      return trimmed.slice(0, 400);
    }
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        return parsed.toString().slice(0, 1000);
      }
    } catch {
      return '#directorio';
    }
    return '#directorio';
  }

  function sanitizeSiteSettingsInput(raw) {
    const src = raw && typeof raw === 'object' ? raw : {};
    const rawBanners = Array.isArray(src.promoBanners) ? src.promoBanners : [];
    const promoBanners = rawBanners.slice(0, 10).map((item, idx) => {
      const b = item && typeof item === 'object' ? item : {};
      const id =
        typeof b.id === 'string' && b.id.trim()
          ? b.id.trim().slice(0, 64)
          : `banner-${idx + 1}`;
      return {
        id,
        title: typeof b.title === 'string' ? b.title.trim().slice(0, 120) : '',
        subtitle:
          typeof b.subtitle === 'string' ? b.subtitle.trim().slice(0, 220) : '',
        linkUrl: sanitizeBannerLinkUrl(b.linkUrl),
        imageUrl: sanitizeMediaImageUrl(b.imageUrl),
        active: b.active !== false,
      };
    });

    const rawSectors =
      src.sectorThumbnails && typeof src.sectorThumbnails === 'object'
        ? src.sectorThumbnails
        : {};
    const sectorThumbnails = {};
    for (const sectorKey of ALLOWED_SECTOR_KEYS) {
      const cleanUrl = sanitizeMediaImageUrl(rawSectors[sectorKey]);
      if (cleanUrl) {
        sectorThumbnails[sectorKey] = cleanUrl;
      }
    }

    const rawGalleries =
      src.homeGalleries && typeof src.homeGalleries === 'object'
        ? src.homeGalleries
        : {};
    const sanitizeSlot = (slotRaw) => {
      const s = slotRaw && typeof slotRaw === 'object' ? slotRaw : {};
      const images = Array.isArray(s.images)
        ? s.images
            .map((imgUrl) => sanitizeMediaImageUrl(imgUrl))
            .filter(Boolean)
            .slice(0, 12)
        : [];
      const parsedInterval = Number(s.intervalSeconds);
      const intervalSeconds = Number.isFinite(parsedInterval)
        ? Math.max(2, Math.min(30, Math.round(parsedInterval)))
        : 5;
      return {
        images,
        intervalSeconds,
        autoPlay: s.autoPlay !== false,
      };
    };
    const homeGalleries = {
      hero: sanitizeSlot(rawGalleries.hero),
      aquifue: sanitizeSlot(rawGalleries.aquifue),
      ruraltech: sanitizeSlot(rawGalleries.ruraltech),
    };

    return {
      heroBackgroundUrl: sanitizeMediaImageUrl(src.heroBackgroundUrl),
      heroCaption:
        typeof src.heroCaption === 'string'
          ? src.heroCaption.trim().slice(0, 120)
          : '',
      heroHeadline:
        typeof src.heroHeadline === 'string'
          ? src.heroHeadline.trim().slice(0, 160)
          : '',
      brandLogoUrl: sanitizeMediaImageUrl(src.brandLogoUrl),
      institutionalShieldUrl: sanitizeMediaImageUrl(src.institutionalShieldUrl),
      promoBanners,
      sectorThumbnails,
      homeGalleries,
    };
  }

  app.get('/api/site-settings', (_req, res) => {
    const row = db
      .prepare('SELECT value, updated_at FROM app_meta WHERE key = ? LIMIT 1')
      .get('site_settings');
    if (!row) {
      res.json({ ok: true, settings: null, updatedAt: null });
      return;
    }
    try {
      const parsed = JSON.parse(row.value);
      res.json({
        ok: true,
        settings: sanitizeSiteSettingsInput(parsed),
        updatedAt: row.updated_at,
      });
    } catch {
      res.json({ ok: true, settings: null, updatedAt: null });
    }
  });

  app.put('/api/admin/site-settings', requireAdmin, (req, res) => {
    const rawSettings =
      req.body && typeof req.body.settings === 'object'
        ? req.body.settings
        : req.body;
    if (!rawSettings || typeof rawSettings !== 'object') {
      res.status(400).json({
        ok: false,
        error: 'Configuración visual inválida.',
      });
      return;
    }
    const sanitized = sanitizeSiteSettingsInput(rawSettings);
    const now = new Date().toISOString();
    db.prepare(
      `INSERT INTO app_meta (key, value, updated_at)
       VALUES (?, ?, ?)
       ON CONFLICT(key) DO UPDATE SET
         value = excluded.value,
         updated_at = excluded.updated_at`,
    ).run('site_settings', JSON.stringify(sanitized), now);

    res.json({
      ok: true,
      settings: sanitized,
      updatedAt: now,
    });
  });

  app.post('/api/auth/login', authRateLimiter, async (req, res) => {
    const body = req.body || {};
    const identifier = String(
      body.identifier || body.email || body.phone || '',
    ).trim();
    const password = typeof body.password === 'string' ? body.password : '';
    const requestedRole =
      typeof body.role === 'string' && body.role.trim()
        ? canonicalRole(body.role)
        : null;

    if (!identifier || !password) {
      res.status(400).json({
        ok: false,
        error: 'Ingresa tu correo o teléfono y tu contraseña.',
      });
      return;
    }

    const rateKey = `${req.ip || 'local'}:${identifier.toLowerCase()}`;
    const rate = checkRateLimit(rateKey);
    if (rate.blocked) {
      const mins = Math.max(1, Math.ceil(rate.remainingMs / 60000));
      res.status(429).json({
        ok: false,
        error: `Demasiados intentos fallidos. Intenta nuevamente en ${mins} minuto(s).`,
      });
      return;
    }

    const userRow = findUserByIdentifier(identifier, requestedRole);
    if (!userRow) {
      recordFailedAttempt(rateKey);
      res.status(401).json({
        ok: false,
        error: 'Credenciales inválidas. Verifica tu correo/teléfono y contraseña.',
      });
      return;
    }

    if (userRow.status === 'suspendido') {
      res.status(403).json({
        ok: false,
        error: 'Esta cuenta se encuentra suspendida por la Torre de Control.',
      });
      return;
    }

    if (requestedRole && canonicalRole(userRow.role) !== requestedRole) {
      recordFailedAttempt(rateKey);
      res.status(401).json({
        ok: false,
        error: 'El usuario no corresponde al perfil/rol seleccionado.',
      });
      return;
    }

    const validPassword = await bcrypt.compare(password, userRow.password_hash);
    if (!validPassword) {
      recordFailedAttempt(rateKey);
      res.status(401).json({
        ok: false,
        error: 'Credenciales inválidas. Verifica tu correo/teléfono y contraseña.',
      });
      return;
    }

    clearFailedAttempts(rateKey);
    const user = sanitizeUser(userRow);
    const token = signUserToken(user);
    setAuthCookie(req, res, token);

    res.json({
      ok: true,
      token,
      user,
    });
  });

  app.get('/api/auth/me', (req, res) => {
    const user = extractAuth(req);
    if (!user) {
      res.status(200).json({ ok: true, authenticated: false, user: null });
      return;
    }
    const token = signUserToken(user);
    res.json({ ok: true, authenticated: true, token, user });
  });

  app.post('/api/auth/logout', (req, res) => {
    clearAuthCookie(req, res);
    res.json({ ok: true });
  });

  // Strip accidental credential fields, top-level banking info for public visitors, and mask PII
  function sanitizeMerchantForResponse(rawObj, { includePrivate = false } = {}) {
    if (!rawObj || typeof rawObj !== 'object') return rawObj;
    const {
      password: _pw,
      passwordHash: _pwh,
      password_hash: _pws,
      secret: _sec,
      token: _tok,
      privateKey: _pk,
      ...rest
    } = rawObj;

    if (!includePrivate) {
      // NUNCA exponer cuentas bancarias ni configuración de facturación a visitantes públicos
      delete rest.receiverAccount;
      delete rest.billingConfig;

      if (rest.kyb && typeof rest.kyb === 'object') {
        const {
          rutDocument: _rut,
          counterSelfiePhoto: _selfie,
          utilityBillPhoto: _bill,
          ownerCedula: _ced,
          ownerCedulaIssueDate: _cedDate,
          legalRepCedula: _repCed,
          receiverAccount: _acc,
          accountNumber: _accNum,
          ...publicKyb
        } = rest.kyb;
        rest.kyb = publicKyb;
      }
    } else {
      // Incluso para propietario/admin, retornar SIEMPRE cuentas y cédulas enmascaradas (****1234)
      if (rest.receiverAccount && typeof rest.receiverAccount === 'object') {
        rest.receiverAccount = maskBankAccountForClient(rest.receiverAccount);
      }
      if (rest.kyb && typeof rest.kyb === 'object') {
        rest.kyb = {
          ...rest.kyb,
          ...(rest.kyb.ownerCedula
            ? { ownerCedula: maskSensitiveIdentifier(rest.kyb.ownerCedula) }
            : {}),
          ...(rest.kyb.legalRepCedula
            ? { legalRepCedula: maskSensitiveIdentifier(rest.kyb.legalRepCedula) }
            : {}),
        };
      }
    }

    return rest;
  }

  // ==================== COURIER PAYOUT ACCOUNT VAULT (AES-256-GCM) ====================
  app.get('/api/couriers/payout-account', requireAuth, (req, res) => {
    const row = db
      .prepare('SELECT * FROM courier_payout_accounts WHERE user_id = ? LIMIT 1')
      .get(req.user.id);
    if (!row) {
      res.json({ ok: true, payoutAccount: null });
      return;
    }
    res.json({
      ok: true,
      payoutAccount: {
        bank: row.bank,
        accountType: row.account_type || 'Billetera Digital',
        accountNumber: maskSensitiveIdentifier(row.account_number_enc),
        holderName: row.holder_name,
        documentId: maskSensitiveIdentifier(row.document_id_enc),
        ...(row.llave_bre_b_enc
          ? { llaveBreB: maskSensitiveIdentifier(row.llave_bre_b_enc) }
          : {}),
        updatedAt: row.updated_at,
      },
    });
  });

  app.put('/api/couriers/payout-account', requireAuth, (req, res) => {
    const role = canonicalRole(req.user.role);
    if (role !== 'courier' && role !== 'superadmin') {
      res.status(403).json({
        ok: false,
        error: 'Solo un mandadero autorizado o administrador puede registrar cuenta receptora.',
      });
      return;
    }

    const body = req.body || {};
    const targetUserId =
      role === 'superadmin' && typeof body.userId === 'string' && body.userId.trim()
        ? body.userId.trim()
        : req.user.id;
    const bank = typeof body.bank === 'string' ? body.bank.trim().slice(0, 60) : '';
    const accountType =
      typeof body.accountType === 'string' && body.accountType.trim()
        ? body.accountType.trim().slice(0, 40)
        : 'Billetera Digital';
    const rawAccount =
      typeof body.accountNumber === 'string' ? body.accountNumber.trim().slice(0, 60) : '';
    const holderName =
      typeof body.holderName === 'string' ? body.holderName.trim().slice(0, 120) : req.user.name || '';
    const rawDoc =
      typeof body.documentId === 'string' ? body.documentId.trim().slice(0, 40) : '';
    const rawLlave =
      typeof body.llaveBreB === 'string' ? body.llaveBreB.trim().slice(0, 80) : '';

    const existing = db
      .prepare('SELECT * FROM courier_payout_accounts WHERE user_id = ? LIMIT 1')
      .get(targetUserId);

    if (!bank) {
      res.status(400).json({ ok: false, error: 'Selecciona el banco o billetera.' });
      return;
    }
    const cleanAccDigits = rawAccount.replace(/\D/g, '');
    if (!isMaskedPii(rawAccount) && cleanAccDigits.length < 7) {
      res.status(400).json({
        ok: false,
        error: 'Ingresa un número de cuenta o celular válido (mínimo 7 dígitos).',
      });
      return;
    }

    const encryptedAcc = preserveOrEncryptField(rawAccount, existing?.account_number_enc);
    const encryptedDoc = preserveOrEncryptField(rawDoc, existing?.document_id_enc);
    const encryptedLlave = rawLlave
      ? preserveOrEncryptField(rawLlave, existing?.llave_bre_b_enc)
      : existing?.llave_bre_b_enc || '';
    const nowIso = new Date().toISOString();

    db.prepare(
      `INSERT INTO courier_payout_accounts (
         user_id, bank, account_type, account_number_enc, holder_name, document_id_enc, llave_bre_b_enc, updated_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(user_id) DO UPDATE SET
         bank = excluded.bank,
         account_type = excluded.account_type,
         account_number_enc = excluded.account_number_enc,
         holder_name = excluded.holder_name,
         document_id_enc = excluded.document_id_enc,
         llave_bre_b_enc = excluded.llave_bre_b_enc,
         updated_at = excluded.updated_at`,
    ).run(
      targetUserId,
      bank,
      accountType,
      encryptedAcc,
      holderName || 'Mandadero ATENNTO',
      encryptedDoc,
      encryptedLlave,
      nowIso,
    );

    res.json({
      ok: true,
      payoutAccount: {
        bank,
        accountType,
        accountNumber: maskSensitiveIdentifier(encryptedAcc),
        holderName: holderName || 'Mandadero ATENNTO',
        documentId: maskSensitiveIdentifier(encryptedDoc),
        ...(encryptedLlave
          ? { llaveBreB: maskSensitiveIdentifier(encryptedLlave) }
          : {}),
        updatedAt: nowIso,
      },
    });
  });

  // ==================== MERCHANTS CRUD + IMPORT/EXPORT ====================
  app.get('/api/merchants', (req, res) => {
    const authUser = extractAuth(req);
    const admin = Boolean(authUser && isAdminRole(authUser.role));
    const statusFilter =
      typeof req.query.status === 'string' ? req.query.status.trim() : '';

    const rows = statusFilter
      ? db
          .prepare(
            'SELECT id, data_json, status, updated_at FROM merchants WHERE status = ? ORDER BY updated_at DESC',
          )
          .all(statusFilter)
      : db
          .prepare(
            'SELECT id, data_json, status, updated_at FROM merchants ORDER BY updated_at DESC',
          )
          .all();

    const merchants = [];
    for (const row of rows) {
      try {
        const parsed = JSON.parse(row.data_json);
        if (parsed && typeof parsed === 'object') {
          const resolvedId = parsed.id || row.id;
          const canSeePrivate =
            admin ||
            Boolean(
              authUser &&
                (parsed.ownerId === authUser.id || authUser.merchant_id === resolvedId),
            );
          merchants.push(
            sanitizeMerchantForResponse(
              {
                ...parsed,
                id: resolvedId,
                publicStatus: parsed.publicStatus || row.status || 'activo',
              },
              { includePrivate: canSeePrivate },
            ),
          );
        }
      } catch {
        // Skip invalid JSON row
      }
    }

    res.json({
      ok: true,
      total: merchants.length,
      merchants,
    });
  });

  // Export all merchants (Admin / Control Tower only)
  app.get('/api/merchants/export', requireAdmin, (_req, res) => {
    const rows = db
      .prepare('SELECT id, data_json, status, updated_at FROM merchants ORDER BY updated_at DESC')
      .all();

    const merchants = [];
    for (const row of rows) {
      try {
        const parsed = JSON.parse(row.data_json);
        if (parsed && typeof parsed === 'object') {
          merchants.push({ ...parsed, id: parsed.id || row.id });
        }
      } catch {
        // Skip invalid JSON row
      }
    }

    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.json({
      ok: true,
      schema: 'atennto-cisneros-master-backup-v1',
      exportedAt: new Date().toISOString(),
      total: merchants.length,
      data: {
        businesses: merchants,
      },
      merchants,
    });
  });

  // Bulk import merchants (Admin / Control Tower only)
  app.post('/api/merchants/import', requireAdmin, (req, res) => {
    const body = req.body;
    let rawList = [];
    let mode = 'merge';

    if (Array.isArray(body)) {
      rawList = body;
    } else if (body && typeof body === 'object') {
      mode = body.mode === 'replace' ? 'replace' : 'merge';
      if (Array.isArray(body.merchants)) {
        rawList = body.merchants;
      } else if (Array.isArray(body.businesses)) {
        rawList = body.businesses;
      } else if (body.data && Array.isArray(body.data.businesses)) {
        rawList = body.data.businesses;
      }
    }

    if (!Array.isArray(rawList)) {
      res.status(400).json({
        ok: false,
        error: 'Se esperaba un arreglo de comercios válido para importar.',
      });
      return;
    }

    const validItems = rawList.filter(
      (item) =>
        item &&
        typeof item === 'object' &&
        typeof item.nombre === 'string' &&
        item.nombre.trim().length > 0,
    );

    if (validItems.length === 0) {
      res.status(400).json({
        ok: false,
        error: 'No se encontraron comercios válidos con nombre para importar.',
      });
      return;
    }

    const nowIso = new Date().toISOString();
    const checkExists = db.prepare('SELECT id FROM merchants WHERE id = ?');
    const upsertStmt = db.prepare(`
      INSERT INTO merchants (id, data_json, status, updated_at)
      VALUES (?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        data_json = excluded.data_json,
        status = excluded.status,
        updated_at = excluded.updated_at
    `);

    let inserted = 0;
    let updated = 0;

    const runImport = db.transaction((items) => {
      if (mode === 'replace') {
        db.prepare('DELETE FROM merchants').run();
      }
      for (let i = 0; i < items.length; i += 1) {
        const item = items[i];
        const cleanId =
          typeof item.id === 'string' && item.id.trim().length > 0
            ? item.id.trim().slice(0, 120)
            : `biz-${Date.now()}-${i}`;
        const status =
          typeof item.publicStatus === 'string' && item.publicStatus.trim()
            ? item.publicStatus.trim()
            : 'activo';
        const existsRow = db
          .prepare('SELECT id, data_json FROM merchants WHERE id = ? LIMIT 1')
          .get(cleanId);
        let prevObj = null;
        if (existsRow) {
          try {
            prevObj = JSON.parse(existsRow.data_json);
          } catch {
            prevObj = null;
          }
        }
        const record = encryptMerchantSensitiveFields(
          { ...item, id: cleanId, publicStatus: status },
          prevObj,
        );
        upsertStmt.run(cleanId, JSON.stringify(record), status, nowIso);
        if (existsRow) {
          updated += 1;
        } else {
          inserted += 1;
        }
      }
    });

    runImport(validItems);

    const allRows = db
      .prepare('SELECT id, data_json FROM merchants ORDER BY updated_at DESC')
      .all();
    const merchants = allRows
      .map((r) => {
        try {
          return JSON.parse(r.data_json);
        } catch {
          return null;
        }
      })
      .filter(Boolean);

    res.json({
      ok: true,
      mode,
      imported: inserted,
      updated,
      total: merchants.length,
      merchants,
    });
  });

  // Create merchant
  app.post('/api/merchants', requireAuth, (req, res) => {
    const user = req.user;
    const role = canonicalRole(user.role);
    if (role !== 'superadmin' && role !== 'owner') {
      res.status(403).json({
        ok: false,
        error: 'Solo comerciantes o administradores pueden registrar comercios.',
      });
      return;
    }

    const body = req.body || {};
    const merchantInput =
      body.merchant && typeof body.merchant === 'object' ? body.merchant : body;

    if (
      !merchantInput ||
      typeof merchantInput.nombre !== 'string' ||
      merchantInput.nombre.trim().length < 2
    ) {
      res.status(400).json({
        ok: false,
        error: 'El comercio debe incluir un nombre válido (mínimo 2 caracteres).',
      });
      return;
    }

    const admin = role === 'superadmin';
    const hasMerchantKybConsentInReq =
      isExplicitConsentAccepted(body) || isExplicitConsentAccepted(merchantInput);
    if (!admin && !hasMerchantKybConsentInReq) {
      const existingConsent = db
        .prepare(
          `SELECT id FROM legal_consents WHERE user_id = ? AND consent_type = 'merchant_kyb' AND accepted = 1 LIMIT 1`,
        )
        .get(user.id);
      if (!existingConsent) {
        res.status(400).json({
          ok: false,
          error:
            'Debes aceptar expresamente la autorización de tratamiento de datos (Ley 1581) para radicar el registro KYB de tu comercio.',
        });
        return;
      }
    }

    const id =
      typeof merchantInput.id === 'string' && merchantInput.id.trim().length > 0
        ? merchantInput.id.trim().slice(0, 120)
        : `biz-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`;

    const existingRow = db
      .prepare('SELECT id, data_json, status FROM merchants WHERE id = ? LIMIT 1')
      .get(id);

    let existingObj = null;
    if (existingRow) {
      try {
        existingObj = JSON.parse(existingRow.data_json);
      } catch {
        existingObj = {};
      }
      const ownsExisting =
        existingObj.ownerId === user.id || user.merchant_id === id;
      if (!admin && !ownsExisting) {
        res.status(403).json({
          ok: false,
          error: 'No tienes permisos para sobrescribir un comercio existente de otro titular.',
        });
        return;
      }
    }

    const sanitizedInput = {
      ...merchantInput,
    };
    delete sanitizedInput.password;
    delete sanitizedInput.passwordHash;
    delete sanitizedInput.password_hash;
    delete sanitizedInput.secret;
    delete sanitizedInput.token;
    delete sanitizedInput.privateKey;

    const status = admin
      ? typeof sanitizedInput.publicStatus === 'string' &&
        sanitizedInput.publicStatus.trim()
        ? sanitizedInput.publicStatus.trim()
        : 'activo'
      : existingRow?.status || 'pendiente_aprobacion';

    const record = encryptMerchantSensitiveFields(
      {
        ...(existingObj || {}),
        ...sanitizedInput,
        id,
        ownerId: admin ? sanitizedInput.ownerId || user.id : user.id,
        publicStatus: status,
      },
      existingObj,
    );

    const nowIso = new Date().toISOString();
    db.prepare(
      `INSERT INTO merchants (id, data_json, status, updated_at)
       VALUES (?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         data_json = excluded.data_json,
         status = excluded.status,
         updated_at = excluded.updated_at`,
    ).run(id, JSON.stringify(record), status, nowIso);

    if (hasMerchantKybConsentInReq) {
      insertLegalConsentRecord(req, {
        userId: user.id,
        role,
        consentType: 'merchant_kyb',
        policyVersion: extractConsentPolicyVersion(body.merchant || body),
      });
    }

    if (role === 'owner' && !user.merchant_id) {
      db.prepare('UPDATE users SET merchant_id = ? WHERE id = ?').run(id, user.id);
    }

    res.status(201).json({
      ok: true,
      merchant: sanitizeMerchantForResponse(record, { includePrivate: true }),
    });
  });

  // Update merchant
  app.put('/api/merchants/:id', requireAuth, (req, res) => {
    const merchantId = String(req.params.id || '').trim();
    if (!merchantId) {
      res.status(400).json({ ok: false, error: 'ID de comercio requerido.' });
      return;
    }

    const existingRow = db
      .prepare('SELECT id, data_json, status FROM merchants WHERE id = ? LIMIT 1')
      .get(merchantId);

    const existingObj = existingRow
      ? (() => {
          try {
            return JSON.parse(existingRow.data_json);
          } catch {
            return {};
          }
        })()
      : null;

    const user = req.user;
    const admin = isAdminRole(user.role);
    const ownsMerchant =
      existingObj &&
      (existingObj.ownerId === user.id || user.merchant_id === merchantId);

    if (!admin && !ownsMerchant) {
      res.status(403).json({
        ok: false,
        error: 'No tienes permisos para modificar este comercio.',
      });
      return;
    }

    const body = req.body || {};
    const rawPatch =
      body.merchant && typeof body.merchant === 'object' ? { ...body.merchant } : { ...body };
    delete rawPatch.password;
    delete rawPatch.passwordHash;
    delete rawPatch.password_hash;
    delete rawPatch.secret;
    delete rawPatch.token;
    delete rawPatch.privateKey;

    const merged = encryptMerchantSensitiveFields(
      {
        ...(existingObj || {}),
        ...rawPatch,
        id: merchantId,
      },
      existingObj,
    );

    const currentStatus = existingRow?.status || existingObj?.publicStatus || 'pendiente_aprobacion';
    let nextStatus =
      typeof merged.publicStatus === 'string' && merged.publicStatus.trim()
        ? merged.publicStatus.trim()
        : currentStatus;

    if (!admin) {
      // Non-admin merchants cannot transfer ownership, upgrade plan, or self-approve restricted statuses
      merged.ownerId = existingObj?.ownerId || user.id;
      if (existingObj?.plan) {
        merged.plan = existingObj.plan;
      }
      const restrictedStatuses = new Set([
        'pendiente_aprobacion',
        'suspendido',
        'rechazado',
      ]);
      if (restrictedStatuses.has(currentStatus)) {
        nextStatus = currentStatus;
      }
    }

    merged.publicStatus = nextStatus;

    const nowIso = new Date().toISOString();
    db.prepare(
      `INSERT INTO merchants (id, data_json, status, updated_at)
       VALUES (?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         data_json = excluded.data_json,
         status = excluded.status,
         updated_at = excluded.updated_at`,
    ).run(merchantId, JSON.stringify(merged), nextStatus, nowIso);

    res.json({
      ok: true,
      merchant: sanitizeMerchantForResponse(merged, { includePrivate: true }),
    });
  });

  // Delete merchant
  app.delete('/api/merchants/:id', requireAuth, (req, res) => {
    const merchantId = String(req.params.id || '').trim();
    if (!merchantId) {
      res.status(400).json({ ok: false, error: 'ID de comercio requerido.' });
      return;
    }

    const existingRow = db
      .prepare('SELECT id, data_json FROM merchants WHERE id = ? LIMIT 1')
      .get(merchantId);
    if (!existingRow) {
      res.status(404).json({ ok: false, error: 'Comercio no encontrado.' });
      return;
    }

    let existingObj = {};
    try {
      existingObj = JSON.parse(existingRow.data_json);
    } catch {
      existingObj = {};
    }

    const user = req.user;
    const canDelete =
      isAdminRole(user.role) ||
      existingObj.ownerId === user.id ||
      user.merchant_id === merchantId;

    if (!canDelete) {
      res.status(403).json({
        ok: false,
        error: 'No tienes permisos para eliminar este comercio.',
      });
      return;
    }

    db.prepare('DELETE FROM merchants WHERE id = ?').run(merchantId);
    res.json({ ok: true, deletedId: merchantId });
  });

  // ==================== ORDERS (SERVER-AUTHORITATIVE PRICING & OTP) ====================
  function formatOrderRow(row, { hideOtp = false } = {}) {
    if (!row) return null;
    let parsedItems = [];
    try {
      parsedItems = JSON.parse(row.items_json || '[]');
    } catch {
      parsedItems = [];
    }
    return {
      id: row.id,
      reference: row.reference,
      customer_name: row.customer_name,
      customer_phone: row.customer_phone,
      customer_address: row.customer_address,
      zone: row.zone,
      items: parsedItems,
      subtotal: Number(row.subtotal),
      delivery_fee: Number(row.delivery_fee),
      service_fee: Number(row.service_fee),
      total: Number(row.total),
      payment_method: row.payment_method,
      status: row.status,
      payment_status: row.payment_status || 'pendiente',
      wompi_transaction_id: row.wompi_transaction_id || null,
      cash_collected: row.cash_collected !== null && row.cash_collected !== undefined ? Number(row.cash_collected) : null,
      business_id: row.business_id || null,
      buyer_id: row.buyer_id || null,
      courier_id: row.courier_id || null,
      created_at: row.created_at,
      ...(hideOtp ? {} : { otp_pin: row.otp_pin }),
    };
  }

  // Create order: strictly recalculates prices, freight, service fee, and OTP on the server
  app.post('/api/orders', orderRateLimiter, (req, res) => {
    const authUser = extractAuth(req);
    const body = req.body || {};

    const customerName =
      typeof body.customer_name === 'string' ? body.customer_name.trim().slice(0, 120) : '';
    const customerPhone =
      typeof body.customer_phone === 'string' ? body.customer_phone.trim().slice(0, 32) : '';
    const customerAddress =
      typeof body.customer_address === 'string' ? body.customer_address.trim().slice(0, 240) : '';
    const paymentMethod = normalizePaymentMethod(body.payment_method);
    const idempotencyKey =
      typeof body.idempotency_key === 'string' && body.idempotency_key.trim().length >= 8
        ? body.idempotency_key.trim().slice(0, 100)
        : null;

    if (idempotencyKey) {
      const existingByKey = db
        .prepare('SELECT * FROM orders WHERE idempotency_key = ? LIMIT 1')
        .get(idempotencyKey);
      if (existingByKey) {
        const formattedExisting = formatOrderRow(existingByKey);
        const wompiIntegritySignature =
          existingByKey.payment_method === 'wompi'
            ? computeWompiIntegritySignature(
                existingByKey.reference,
                Math.round(Number(existingByKey.total) * 100),
                'COP',
              )
            : null;
        res.status(200).json({
          ok: true,
          idempotentReplay: true,
          order: formattedExisting,
          wompiIntegritySignature,
        });
        return;
      }
    }

    if (customerName.length < 2) {
      res.status(400).json({
        ok: false,
        error: 'Ingresa el nombre completo del cliente para registrar el pedido.',
      });
      return;
    }
    if (normalizePhone(customerPhone).length < 7) {
      res.status(400).json({
        ok: false,
        error: 'Ingresa un número de WhatsApp o teléfono válido.',
      });
      return;
    }
    if (customerAddress.length < 4) {
      res.status(400).json({
        ok: false,
        error: 'Ingresa la dirección o vereda de entrega.',
      });
      return;
    }
    if (!paymentMethod || !VALID_PAYMENT_METHODS.has(paymentMethod)) {
      res.status(400).json({
        ok: false,
        error: 'Método de pago inválido. Usa efectivo, transferencia o wompi.',
      });
      return;
    }

    const rawItems = Array.isArray(body.items) ? body.items : [];
    if (rawItems.length === 0 || rawItems.length > 60) {
      res.status(400).json({
        ok: false,
        error: 'El pedido debe contener entre 1 y 60 artículos válidos.',
      });
      return;
    }

    // Resolve each item's REAL price strictly from SQLite merchants catalog
    const merchantCache = new Map();
    const resolvedItems = [];
    let subtotal = 0;
    let firstStoreCoords = null;
    const merchantIdsSet = new Set();

    for (const rawItem of rawItems) {
      if (!rawItem || typeof rawItem !== 'object') {
        res.status(400).json({ ok: false, error: 'Estructura de artículo inválida.' });
        return;
      }
      const merchantId =
        typeof rawItem.merchantId === 'string'
          ? rawItem.merchantId.trim()
          : typeof rawItem.comercioId === 'string'
            ? rawItem.comercioId.trim()
            : '';
      const productId =
        typeof rawItem.productId === 'string'
          ? rawItem.productId.trim()
          : typeof rawItem.itemId === 'string'
            ? rawItem.itemId.trim()
            : '';
      const quantity = Number.parseInt(String(rawItem.quantity ?? rawItem.cantidad ?? 0), 10);

      if (!merchantId || !productId || !Number.isInteger(quantity) || quantity < 1 || quantity > 99) {
        res.status(400).json({
          ok: false,
          error: 'Cada artículo debe incluir comercio, producto y cantidad válida (1-99).',
        });
        return;
      }

      let merchantObj = merchantCache.get(merchantId);
      if (!merchantObj) {
        const merchantRow = db
          .prepare('SELECT id, data_json, status FROM merchants WHERE id = ? LIMIT 1')
          .get(merchantId);
        if (!merchantRow) {
          res.status(400).json({
            ok: false,
            error: `El comercio "${merchantId}" no se encuentra registrado en la base de datos activa.`,
          });
          return;
        }
        const statusLower = String(merchantRow.status || 'activo').toLowerCase();
        if (statusLower === 'suspendido' || statusLower === 'rechazado') {
          res.status(400).json({
            ok: false,
            error: 'Uno de los comercios seleccionados no está disponible para pedidos en este momento.',
          });
          return;
        }
        try {
          merchantObj = JSON.parse(merchantRow.data_json);
        } catch {
          res.status(500).json({ ok: false, error: 'Error al leer el catálogo del comercio.' });
          return;
        }
        merchantCache.set(merchantId, merchantObj);
      }

      const catalog = Array.isArray(merchantObj.catalog) ? merchantObj.catalog : [];
      const productObj = catalog.find(
        (c) => c && (String(c.id || '') === productId || String(c.nombre || '') === productId),
      );
      if (!productObj) {
        res.status(400).json({
          ok: false,
          error: `El producto "${productId}" no existe en el catálogo oficial de ${merchantObj.nombre || merchantId}.`,
        });
        return;
      }

      const authoritativeUnitPrice = parseCopPrice(productObj.precio);
      if (authoritativeUnitPrice <= 0) {
        res.status(400).json({
          ok: false,
          error: `El producto "${productObj.nombre || productId}" no tiene un precio COP válido configurado.`,
        });
        return;
      }

      if (!firstStoreCoords) {
        const lat = Number(merchantObj.lat);
        const lng = Number(merchantObj.lng);
        firstStoreCoords =
          Number.isFinite(lat) && Number.isFinite(lng)
            ? { lat, lng }
            : CISNEROS_CENTER_COORDS;
      }

      merchantIdsSet.add(merchantId);
      const lineTotal = authoritativeUnitPrice * quantity;
      subtotal += lineTotal;

      resolvedItems.push({
        merchantId,
        merchantName: String(merchantObj.nombre || merchantId),
        productId: String(productObj.id || productId),
        productName: String(productObj.nombre || productId),
        unitPrice: authoritativeUnitPrice,
        quantity,
        lineTotal,
      });
    }

    // Recalculate delivery fee strictly from canonical Cisneros zones + package tier + safe GPS coords
    const rawPackageTier =
      typeof body.packageTier === 'string' ? body.packageTier.trim().toLowerCase() : 'bolsillo';
    const packageTier = Object.prototype.hasOwnProperty.call(
      CANONICAL_PACKAGE_MULTIPLIERS,
      rawPackageTier,
    )
      ? rawPackageTier
      : 'bolsillo';

    const deliveryLat = Number(body.deliveryLat);
    const deliveryLng = Number(body.deliveryLng);
    const distanceKm =
      Number.isFinite(deliveryLat) && Number.isFinite(deliveryLng)
        ? estimateServerRoadDistanceKm(firstStoreCoords || CISNEROS_CENTER_COORDS, {
            lat: deliveryLat,
            lng: deliveryLng,
          })
        : 0;

    const rawZonesList =
      Array.isArray(body.zones) && body.zones.length > 0
        ? body.zones
        : [body.zone || 'urbano-cisneros'];

    const uniqueZonesMap = new Map();
    for (const z of rawZonesList.slice(0, 6)) {
      const canonicalZone = resolveCanonicalZone(typeof z === 'string' ? z : '');
      if (!uniqueZonesMap.has(canonicalZone.id)) {
        uniqueZonesMap.set(canonicalZone.id, canonicalZone);
      }
    }
    const resolvedZones = Array.from(uniqueZonesMap.values());
    const deliveryFee = resolvedZones.reduce(
      (acc, z) =>
        acc +
        calculateServerZoneFee({
          baseZoneFee: z.fee,
          packageTier,
          distanceKm,
        }),
      0,
    );

    const serviceFee = ATENNTO_CONNECTION_FEE_COP;
    const total = subtotal + deliveryFee + serviceFee;
    const zoneLabelSummary = resolvedZones.map((z) => z.label).join(' + ');

    const reference = `AT-ORD-${Date.now()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
    const otpPin = String(crypto.randomInt(1000, 10000));
    const primaryBusinessId = Array.from(merchantIdsSet)[0] || null;
    const buyerId = authUser ? authUser.id : null;
    const initialStatus = 'pendiente_despacho';
    const initialPaymentStatus = paymentMethod === 'wompi' ? 'pendiente_pasarela' : 'pendiente';

    const insertResult = db
      .prepare(
        `INSERT INTO orders (
          reference, customer_name, customer_phone, customer_address, zone,
          items_json, subtotal, delivery_fee, service_fee, total,
          payment_method, status, otp_pin, payment_status, idempotency_key,
          business_id, buyer_id
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        reference,
        customerName,
        customerPhone,
        customerAddress,
        zoneLabelSummary,
        JSON.stringify(resolvedItems),
        subtotal,
        deliveryFee,
        serviceFee,
        total,
        paymentMethod,
        initialStatus,
        otpPin,
        initialPaymentStatus,
        idempotencyKey,
        primaryBusinessId,
        buyerId,
      );

    const createdRow = db
      .prepare('SELECT * FROM orders WHERE id = ? LIMIT 1')
      .get(insertResult.lastInsertRowid);

    const wompiIntegritySignature =
      paymentMethod === 'wompi'
        ? computeWompiIntegritySignature(reference, Math.round(total * 100), 'COP')
        : null;

    if (paymentMethod === 'wompi' && IS_PRODUCTION && !wompiIntegritySignature) {
      db.prepare('DELETE FROM orders WHERE id = ?').run(createdRow.id);
      res.status(503).json({
        ok: false,
        error:
          'WOMPI_INTEGRITY_SECRET no configurado en producción. No es posible autorizar pagos en línea sin firma de integridad.',
      });
      return;
    }

    res.status(201).json({
      ok: true,
      order: formatOrderRow(createdRow),
      wompiIntegritySignature,
    });
  });

  // Role-scoped order listing (zero IDOR, strips OTP for couriers)
  app.get('/api/orders', requireAuth, (req, res) => {
    const user = req.user;
    const role = canonicalRole(user.role);

    let rows = [];
    let hideOtp = false;

    if (role === 'superadmin') {
      rows = db
        .prepare('SELECT * FROM orders ORDER BY id DESC LIMIT 200')
        .all();
    } else if (role === 'owner') {
      if (!user.merchant_id) {
        res.json({ ok: true, orders: [] });
        return;
      }
      rows = db
        .prepare(
          'SELECT * FROM orders WHERE business_id = ? ORDER BY id DESC LIMIT 100',
        )
        .all(user.merchant_id);
      hideOtp = true;
    } else if (role === 'courier') {
      rows = db
        .prepare(
          "SELECT * FROM orders WHERE status IN ('pendiente_despacho', 'en_camino') OR courier_id = ? ORDER BY id DESC LIMIT 100",
        )
        .all(user.id);
      hideOtp = true;
    } else {
      rows = db
        .prepare('SELECT * FROM orders WHERE buyer_id = ? ORDER BY id DESC LIMIT 100')
        .all(user.id);
    }

    res.json({
      ok: true,
      orders: rows.map((r) => formatOrderRow(r, { hideOtp })),
    });
  });

  // Server-side OTP verification + cash reconciliation for delivery confirmation
  app.post(
    '/api/orders/:reference/confirm-delivery',
    confirmDeliveryRateLimiter,
    requireAuth,
    (req, res) => {
    const user = req.user;
    const role = canonicalRole(user.role);
    if (role !== 'courier' && role !== 'superadmin') {
      res.status(403).json({
        ok: false,
        error: 'Solo un mandadero autorizado o la Torre de Control puede confirmar la entrega.',
      });
      return;
    }

    const reference = String(req.params.reference || '').trim();
    const order = db
      .prepare('SELECT * FROM orders WHERE reference = ? LIMIT 1')
      .get(reference);
    if (!order) {
      res.status(404).json({ ok: false, error: 'Pedido no encontrado.' });
      return;
    }

    if (order.status === 'entregado') {
      res.json({ ok: true, alreadyDelivered: true, order: formatOrderRow(order, { hideOtp: true }) });
      return;
    }
    if (order.status === 'cancelado') {
      res.status(400).json({ ok: false, error: 'Este pedido está cancelado.' });
      return;
    }
    if (Number(order.otp_attempts || 0) >= 5) {
      res.status(423).json({
        ok: false,
        error: 'PIN OTP bloqueado por exceso de intentos fallidos. Contacta a la Torre de Control.',
      });
      return;
    }

    const submittedPin = String(req.body?.otp_pin || '').trim();
    if (!/^\d{4}$/.test(submittedPin)) {
      res.status(400).json({
        ok: false,
        error: 'Ingresa el código PIN OTP de 4 dígitos entregado por el cliente.',
      });
      return;
    }

    const expectedBuf = Buffer.from(String(order.otp_pin || ''), 'utf8');
    const providedBuf = Buffer.from(submittedPin, 'utf8');
    const pinMatches =
      expectedBuf.length === providedBuf.length &&
      crypto.timingSafeEqual(expectedBuf, providedBuf);

    if (!pinMatches) {
      db.prepare('UPDATE orders SET otp_attempts = otp_attempts + 1 WHERE id = ?').run(order.id);
      res.status(401).json({
        ok: false,
        error: 'PIN OTP incorrecto. Solicita al cliente el código de 4 dígitos de su Carriel.',
      });
      return;
    }

    let cashCollected = null;
    if (order.payment_method === 'efectivo') {
      const rawCash =
        req.body?.cash_collected !== undefined
          ? req.body.cash_collected
          : req.body?.cashCollectedCop;
      const providedCash = Number(rawCash);
      if (
        rawCash === undefined ||
        rawCash === null ||
        rawCash === '' ||
        !Number.isFinite(providedCash) ||
        Math.round(providedCash) !== Math.round(Number(order.total))
      ) {
        res.status(400).json({
          ok: false,
          error: `Conciliación de efectivo requerida: debes confirmar el recaudo exacto de $${Math.round(Number(order.total)).toLocaleString('es-CO')} COP.`,
        });
        return;
      }
      cashCollected = Math.round(providedCash);
    }

    db.prepare(
      `UPDATE orders
       SET status = 'entregado',
           payment_status = 'aprobado',
           cash_collected = COALESCE(?, cash_collected),
           courier_id = COALESCE(courier_id, ?)
       WHERE id = ?`,
    ).run(cashCollected, user.id, order.id);

    const updated = db.prepare('SELECT * FROM orders WHERE id = ? LIMIT 1').get(order.id);
    res.json({
      ok: true,
      order: formatOrderRow(updated, { hideOtp: true }),
    });
  });

  // Wompi integrity signature generator for server-registered orders
  app.post('/api/wompi/signature', requireAuth, (req, res) => {
    const reference = String(req.body?.reference || '').trim();
    if (!reference) {
      res.status(400).json({ ok: false, error: 'Referencia de pedido requerida.' });
      return;
    }

    const order = db
      .prepare('SELECT * FROM orders WHERE reference = ? LIMIT 1')
      .get(reference);
    if (!order) {
      res.status(404).json({ ok: false, error: 'Pedido no encontrado.' });
      return;
    }

    const user = req.user;
    if (
      !isAdminRole(user.role) &&
      order.buyer_id &&
      order.buyer_id !== user.id
    ) {
      res.status(403).json({ ok: false, error: 'No autorizado para firmar este pedido.' });
      return;
    }

    const amountInCents = Math.round(Number(order.total) * 100);
    const integrity = computeWompiIntegritySignature(order.reference, amountInCents, 'COP');
    res.json({
      ok: true,
      reference: order.reference,
      amountInCents,
      currency: 'COP',
      integrity,
    });
  });

  // Server-authoritative Wompi Payment Intents (Membresías, Auditoría WhatsApp, Recargas Mandadero y Anticipos de Citas)
  app.post('/api/wompi/payment-intents', orderRateLimiter, (req, res) => {
    const authUser = extractAuth(req);
    const body = req.body || {};
    const flowType = typeof body.flowType === 'string' ? body.flowType.trim() : '';
    const entityId = typeof body.entityId === 'string' ? body.entityId.trim().slice(0, 120) : '';

    let amountCop = 0;
    let reference = '';
    let offerId = null;
    let concepto = '';
    let resolvedFlowType = flowType;
    const metadata = {};

    if (flowType === 'membresia_comercio' || flowType === 'auditoria_whatsapp') {
      if (!authUser) {
        res.status(401).json({
          ok: false,
          error: 'Inicia sesión como comerciante o administrador para contratar un plan.',
        });
        return;
      }
      const role = canonicalRole(authUser.role);
      const rawOfferId = typeof body.offerId === 'string' ? body.offerId.trim() : '';
      const offer = AUTHORITATIVE_WOMPI_OFFERS[rawOfferId];
      if (!offer) {
        res.status(400).json({ ok: false, error: 'Plan u oferta comercial inválida.' });
        return;
      }
      if (!entityId) {
        res.status(400).json({ ok: false, error: 'ID de comercio requerido.' });
        return;
      }
      const merchantRow = db
        .prepare('SELECT id, data_json FROM merchants WHERE id = ? LIMIT 1')
        .get(entityId);
      if (!merchantRow) {
        res.status(404).json({ ok: false, error: 'Comercio no encontrado en el servidor.' });
        return;
      }
      let merchantObj = {};
      try {
        merchantObj = JSON.parse(merchantRow.data_json);
      } catch {
        merchantObj = {};
      }
      const ownsMerchant =
        role === 'superadmin' ||
        merchantObj.ownerId === authUser.id ||
        authUser.merchant_id === entityId;
      if (!ownsMerchant) {
        res.status(403).json({
          ok: false,
          error: 'No tienes permisos para facturar planes sobre este comercio.',
        });
        return;
      }
      amountCop = offer.amountCop;
      resolvedFlowType = offer.flowType;
      offerId = offer.offerId;
      reference = `${offer.prefix}${entityId}-${Date.now()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
      concepto = `${offer.shortTitle} — ${merchantObj.nombre || entityId}`;
      metadata.planTarget = offer.planTarget;
      metadata.businessName = merchantObj.nombre || entityId;
    } else if (flowType === 'recarga_mandadero') {
      if (!authUser) {
        res.status(401).json({
          ok: false,
          error: 'Inicia sesión como mandadero o administrador para recargar cupo operativo.',
        });
        return;
      }
      const role = canonicalRole(authUser.role);
      if (role !== 'courier' && role !== 'superadmin') {
        res.status(403).json({ ok: false, error: 'Solo mandaderos pueden recargar cupo.' });
        return;
      }
      const targetCourierId = role === 'superadmin' && entityId ? entityId : authUser.id;
      const requestedAmount = Math.round(Number(body.amountCop));
      if (
        !Number.isFinite(requestedAmount) ||
        requestedAmount < MIN_COURIER_RECHARGE_COP ||
        requestedAmount > MAX_COURIER_RECHARGE_COP ||
        requestedAmount % 1000 !== 0
      ) {
        res.status(400).json({
          ok: false,
          error: `Monto de recarga inválido. Debe ser múltiplo de $1.000 entre $${MIN_COURIER_RECHARGE_COP.toLocaleString('es-CO')} y $${MAX_COURIER_RECHARGE_COP.toLocaleString('es-CO')} COP.`,
        });
        return;
      }
      amountCop = requestedAmount;
      reference = `AT-MAND-${targetCourierId}-${Date.now()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
      concepto = `Recarga Cupo Mandadero Aquí Fue — ${authUser.name || targetCourierId}`;
      metadata.courierId = targetCourierId;
    } else if (flowType === 'anticipo_cita') {
      if (!entityId) {
        res.status(400).json({ ok: false, error: 'ID de comercio requerido para agendar cita.' });
        return;
      }
      const serviceId = typeof body.serviceId === 'string' ? body.serviceId.trim() : '';
      const paymentMode =
        body.paymentMode === 'pago_total_wompi' ? 'pago_total_wompi' : 'anticipo_wompi';
      const modality = body.modality === 'a_domicilio' ? 'a_domicilio' : 'en_local';
      const requestedZoneId = typeof body.zoneId === 'string' ? body.zoneId.trim() : 'urbano';
      if (!serviceId) {
        res.status(400).json({ ok: false, error: 'Servicio de cita requerido.' });
        return;
      }
      const merchantRow = db
        .prepare('SELECT id, data_json, status FROM merchants WHERE id = ? LIMIT 1')
        .get(entityId);
      if (!merchantRow) {
        res.status(404).json({ ok: false, error: 'Comercio no encontrado.' });
        return;
      }
      let merchantObj = {};
      try {
        merchantObj = JSON.parse(merchantRow.data_json);
      } catch {
        merchantObj = {};
      }
      const catalog = Array.isArray(merchantObj.catalog) ? merchantObj.catalog : [];
      const serviceObj = catalog.find(
        (c) => c && (String(c.id || '') === serviceId || String(c.nombre || '') === serviceId),
      );
      if (!serviceObj) {
        res.status(404).json({ ok: false, error: 'Servicio no encontrado en el catálogo del comercio.' });
        return;
      }
      const fullServicePrice = parseCopPrice(serviceObj.precio);
      if (fullServicePrice <= 0) {
        res.status(400).json({ ok: false, error: 'El servicio no tiene un precio COP válido.' });
        return;
      }

      // Recargo autoritativo de desplazamiento para citas a domicilio (espejo de AppointmentBookingModal)
      let travelExtraCop = 0;
      let resolvedZone = null;
      if (modality === 'a_domicilio') {
        resolvedZone = resolveCanonicalBookingHomeZone(requestedZoneId);
        const customZoneOverride = merchantObj.bookingConfig?.customZoneExtras?.[resolvedZone.id];
        const baseZoneFee =
          typeof customZoneOverride === 'number' &&
          Number.isFinite(customZoneOverride) &&
          customZoneOverride >= 0
            ? Math.min(500000, Math.round(customZoneOverride))
            : resolvedZone.extraCop;
        const serviceHomeFee = Math.max(
          0,
          Math.min(500000, Math.round(Number(serviceObj.homeServiceExtraCop) || 0)),
        );
        travelExtraCop = baseZoneFee + serviceHomeFee;
      }

      const totalAppointmentCop = fullServicePrice + travelExtraCop;

      const depositPercentageRaw = Number(
        serviceObj.depositPercentage ??
          merchantObj.bookingConfig?.depositPercentage ??
          serviceObj.depositPercent ??
          merchantObj.bookingConfig?.depositPercent ??
          30,
      );
      const safeDepositPercentage =
        Number.isFinite(depositPercentageRaw) &&
        depositPercentageRaw >= 10 &&
        depositPercentageRaw <= 100
          ? depositPercentageRaw
          : 30;
      const computedDeposit = Math.max(
        5000,
        Math.round((totalAppointmentCop * safeDepositPercentage) / 100),
      );
      amountCop =
        paymentMode === 'pago_total_wompi'
          ? totalAppointmentCop
          : Math.min(totalAppointmentCop, computedDeposit);
      reference = `ATN-CITA-${entityId.slice(0, 24)}-${Date.now()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
      concepto = `${paymentMode === 'pago_total_wompi' ? 'Pago cita' : 'Anticipo cita'}: ${serviceObj.nombre || serviceId} en ${merchantObj.nombre || entityId}`;
      const appointmentId =
        typeof body.appointmentId === 'string' && body.appointmentId.trim()
          ? body.appointmentId.trim().slice(0, 120)
          : `apt-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`;
      metadata.appointmentId = appointmentId;
      metadata.serviceId = String(serviceObj.id || serviceId);
      metadata.serviceName = String(serviceObj.nombre || serviceId);
      metadata.modality = modality;
      metadata.zoneId = resolvedZone ? resolvedZone.id : null;
      metadata.servicePriceCop = fullServicePrice;
      metadata.travelExtraCop = travelExtraCop;
      metadata.totalCop = totalAppointmentCop;
      metadata.depositPercentage = safeDepositPercentage;
      metadata.paymentMode = paymentMode;
      metadata.clientName =
        typeof body.clientName === 'string' ? body.clientName.trim().slice(0, 120) : '';
      metadata.clientPhone =
        typeof body.clientPhone === 'string' ? body.clientPhone.trim().slice(0, 32) : '';
      metadata.appointmentDate =
        typeof body.date === 'string' ? body.date.trim().slice(0, 20) : '';
      metadata.startTime =
        typeof body.startTime === 'string' ? body.startTime.trim().slice(0, 10) : '';
    } else {
      res.status(400).json({ ok: false, error: 'Tipo de flujo de pago Wompi no soportado.' });
      return;
    }

    const amountInCents = Math.round(amountCop * 100);
    const integrity = computeWompiIntegritySignature(reference, amountInCents, 'COP');
    if (IS_PRODUCTION && !integrity) {
      res.status(503).json({
        ok: false,
        error:
          'WOMPI_INTEGRITY_SECRET no configurado en producción. No se puede abrir la pasarela sin firma de integridad.',
      });
      return;
    }

    const saveIntentTx = db.transaction(() => {
      db.prepare(
        `INSERT INTO payment_intents (
           reference, flow_type, entity_id, user_id, offer_id, amount_cop, currency, status, metadata_json
         ) VALUES (?, ?, ?, ?, ?, ?, 'COP', 'pendiente', ?)`,
      ).run(
        reference,
        resolvedFlowType,
        entityId || authUser?.id || 'unknown',
        authUser?.id || null,
        offerId,
        amountCop,
        JSON.stringify(metadata),
      );

      if (resolvedFlowType === 'anticipo_cita') {
        const nowIso = new Date().toISOString();
        db.prepare(
          `INSERT INTO appointments (
             id, reference, business_id, service_id, service_name, modality, zone_id,
             client_name, client_phone, appointment_date, start_time,
             service_price_cop, travel_extra_cop, total_cop, deposit_cop,
             payment_mode, payment_status, status, metadata_json, created_at, updated_at
           ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pendiente', 'pendiente_confirmacion', ?, ?, ?)
           ON CONFLICT(id) DO UPDATE SET
             reference = excluded.reference,
             service_price_cop = excluded.service_price_cop,
             travel_extra_cop = excluded.travel_extra_cop,
             total_cop = excluded.total_cop,
             deposit_cop = excluded.deposit_cop,
             payment_mode = excluded.payment_mode,
             metadata_json = excluded.metadata_json,
             updated_at = excluded.updated_at`,
        ).run(
          metadata.appointmentId,
          reference,
          entityId,
          metadata.serviceId,
          metadata.serviceName,
          metadata.modality,
          metadata.zoneId,
          metadata.clientName || '',
          metadata.clientPhone || '',
          metadata.appointmentDate || '',
          metadata.startTime || '',
          metadata.servicePriceCop,
          metadata.travelExtraCop,
          metadata.totalCop,
          amountCop,
          metadata.paymentMode,
          JSON.stringify(metadata),
          nowIso,
          nowIso,
        );
      }
    });
    saveIntentTx();

    res.status(201).json({
      ok: true,
      reference,
      flowType: resolvedFlowType,
      amountCop,
      amountInCents,
      currency: 'COP',
      concept: concepto,
      concepto,
      integrity,
      ...(resolvedFlowType === 'anticipo_cita'
        ? {
            appointmentId: metadata.appointmentId,
            servicePriceCop: metadata.servicePriceCop,
            travelExtraCop: metadata.travelExtraCop,
            totalCop: metadata.totalCop,
            depositPercentage: metadata.depositPercentage,
          }
        : {}),
    });
  });

  // Wompi server-to-server webhook with SHA-256 checksum verification (Orders + Payment Intents)
  app.post('/api/wompi/webhook', (req, res) => {
    const eventBody = req.body || {};
    const headerChecksum = req.headers['x-event-checksum'];
    const verification = verifyWompiEventChecksum(eventBody, headerChecksum);

    if (!verification.valid) {
      res.status(401).json({
        ok: false,
        error: verification.reason || 'Firma de webhook Wompi inválida.',
      });
      return;
    }

    const tx = eventBody?.data?.transaction;
    if (!tx || typeof tx !== 'object') {
      res.status(400).json({ ok: false, error: 'Payload de transacción Wompi inválido.' });
      return;
    }

    const reference = String(tx.reference || '').trim();
    const txId = String(tx.id || '').trim();
    const txStatus = String(tx.status || '').toUpperCase();
    const txAmountInCents = Number(tx.amount_in_cents || 0);

    // 1. Verificar si corresponde a una orden Carriel en `orders`
    const order = db
      .prepare('SELECT * FROM orders WHERE reference = ? LIMIT 1')
      .get(reference);

    if (order) {
      const expectedAmountInCents = Math.round(Number(order.total) * 100);
      if (txStatus === 'APPROVED' && txAmountInCents !== expectedAmountInCents) {
        db.prepare(
          `UPDATE orders SET payment_status = 'monto_discrepante', wompi_transaction_id = ? WHERE id = ?`,
        ).run(txId || null, order.id);
        res.status(409).json({
          ok: false,
          error: 'El monto pagado en Wompi no coincide con el total autorizado en el servidor.',
        });
        return;
      }

      let nextPaymentStatus = order.payment_status;
      let nextOrderStatus = order.status;
      if (txStatus === 'APPROVED') {
        nextPaymentStatus = 'aprobado';
      } else if (txStatus === 'DECLINED' || txStatus === 'VOIDED' || txStatus === 'ERROR') {
        nextPaymentStatus = 'rechazado';
        if (order.status === 'pendiente_despacho') {
          nextOrderStatus = 'cancelado';
        }
      }

      db.prepare(
        `UPDATE orders
         SET payment_status = ?, status = ?, wompi_transaction_id = ?
         WHERE id = ?`,
      ).run(nextPaymentStatus, nextOrderStatus, txId || order.wompi_transaction_id, order.id);

      res.json({ ok: true, kind: 'order', reference, payment_status: nextPaymentStatus });
      return;
    }

    // 2. Verificar si corresponde a un Payment Intent (Plan, Auditoría, Recarga o Cita)
    const intent = db
      .prepare('SELECT * FROM payment_intents WHERE reference = ? LIMIT 1')
      .get(reference);

    if (!intent) {
      res.status(200).json({
        ok: true,
        ignored: true,
        reason: 'Referencia no asociada a una orden ni intención de pago registrada.',
      });
      return;
    }

    const expectedIntentCents = Math.round(Number(intent.amount_cop) * 100);
    if (txStatus === 'APPROVED' && txAmountInCents !== expectedIntentCents) {
      db.prepare(
        `UPDATE payment_intents
         SET status = 'monto_discrepante', wompi_transaction_id = ?, updated_at = CURRENT_TIMESTAMP
         WHERE id = ?`,
      ).run(txId || null, intent.id);
      res.status(409).json({
        ok: false,
        error: 'El monto pagado en Wompi no coincide con el monto oficial de la intención de pago.',
      });
      return;
    }

    if (txStatus === 'APPROVED') {
      let alreadyApplied = false;
      const applyIntentApproval = db.transaction(() => {
        // Actualización atómica condicional para garantizar idempotencia estricta ante webhooks duplicados
        const intentUpdate = db
          .prepare(
            `UPDATE payment_intents
             SET status = 'aprobado', wompi_transaction_id = ?, updated_at = CURRENT_TIMESTAMP
             WHERE id = ? AND status != 'aprobado'`,
          )
          .run(txId || intent.wompi_transaction_id, intent.id);

        if (intentUpdate.changes === 0) {
          alreadyApplied = true;
          return;
        }

        const nowIso = new Date().toISOString();
        let intentMeta = {};
        try {
          intentMeta = intent.metadata_json ? JSON.parse(intent.metadata_json) : {};
        } catch {
          intentMeta = {};
        }

        if (
          intent.flow_type === 'membresia_comercio' ||
          intent.flow_type === 'auditoria_whatsapp'
        ) {
          const merchantRow = db
            .prepare('SELECT id, data_json, status FROM merchants WHERE id = ? LIMIT 1')
            .get(intent.entity_id);
          if (merchantRow) {
            let merchantObj = {};
            try {
              merchantObj = JSON.parse(merchantRow.data_json);
            } catch {
              merchantObj = {};
            }
            const offer = intent.offer_id
              ? AUTHORITATIVE_WOMPI_OFFERS[intent.offer_id]
              : null;
            if (intent.flow_type === 'membresia_comercio' && offer?.planTarget) {
              merchantObj.plan = offer.planTarget;
              merchantObj.planSinAsignar = false;
              merchantObj.planValidUntil = Date.now() + PLAN_DURATION_MS;
            } else if (intent.flow_type === 'auditoria_whatsapp') {
              merchantObj.whatsappAuditContracted = {
                active: true,
                dateTs: Date.now(),
                transactionId: txId || reference,
              };
            }
            db.prepare(
              `UPDATE merchants SET data_json = ?, updated_at = ? WHERE id = ?`,
            ).run(JSON.stringify(merchantObj), nowIso, merchantRow.id);
          }
        } else if (intent.flow_type === 'recarga_mandadero') {
          const courierId = String(intentMeta.courierId || intent.entity_id || '').trim();
          const creditAmount = Math.max(0, Math.round(Number(intent.amount_cop) || 0));
          if (courierId && creditAmount > 0) {
            // Doble idempotencia: índice UNIQUE en reference sobre courier_wallet_ledger
            const ledgerInsert = db
              .prepare(
                `INSERT OR IGNORE INTO courier_wallet_ledger (
                   courier_id, reference, type, amount_cop, wompi_transaction_id, created_at
                 ) VALUES (?, ?, 'recarga_wompi', ?, ?, ?)`,
              )
              .run(courierId, reference, creditAmount, txId || null, nowIso);

            if (ledgerInsert.changes === 1) {
              db.prepare(
                `INSERT INTO courier_wallets (courier_id, balance_cop, updated_at)
                 VALUES (?, ?, ?)
                 ON CONFLICT(courier_id) DO UPDATE SET
                   balance_cop = courier_wallets.balance_cop + excluded.balance_cop,
                   updated_at = excluded.updated_at`,
              ).run(courierId, creditAmount, nowIso);
            }
          }
        } else if (intent.flow_type === 'anticipo_cita') {
          const updatedApt = db
            .prepare(
              `UPDATE appointments
               SET payment_status = 'pagado',
                   status = 'confirmada',
                   wompi_transaction_id = ?,
                   updated_at = ?
               WHERE reference = ?`,
            )
            .run(txId || null, nowIso, reference);

          if (updatedApt.changes === 0) {
            const fallbackAptId =
              typeof intentMeta.appointmentId === 'string' && intentMeta.appointmentId.trim()
                ? intentMeta.appointmentId.trim()
                : `apt-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`;
            db.prepare(
              `INSERT OR IGNORE INTO appointments (
                 id, reference, business_id, service_id, service_name, modality, zone_id,
                 client_name, client_phone, appointment_date, start_time,
                 service_price_cop, travel_extra_cop, total_cop, deposit_cop,
                 payment_mode, payment_status, status, wompi_transaction_id, metadata_json, created_at, updated_at
               ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pagado', 'confirmada', ?, ?, ?, ?)`,
            ).run(
              fallbackAptId,
              reference,
              intent.entity_id,
              String(intentMeta.serviceId || ''),
              String(intentMeta.serviceName || ''),
              intentMeta.modality === 'a_domicilio' ? 'a_domicilio' : 'en_local',
              intentMeta.zoneId || null,
              String(intentMeta.clientName || ''),
              String(intentMeta.clientPhone || ''),
              String(intentMeta.appointmentDate || ''),
              String(intentMeta.startTime || ''),
              Number(intentMeta.servicePriceCop || 0),
              Number(intentMeta.travelExtraCop || 0),
              Number(intentMeta.totalCop || intent.amount_cop || 0),
              Number(intent.amount_cop || 0),
              String(intentMeta.paymentMode || 'anticipo_wompi'),
              txId || null,
              intent.metadata_json || '{}',
              nowIso,
              nowIso,
            );
          }
        }
      });
      applyIntentApproval();
      res.json({
        ok: true,
        kind: 'payment_intent',
        reference,
        status: 'aprobado',
        idempotentReplay: alreadyApplied,
      });
      return;
    }

    if (txStatus === 'DECLINED' || txStatus === 'VOIDED' || txStatus === 'ERROR') {
      const rejectIntentTx = db.transaction(() => {
        db.prepare(
          `UPDATE payment_intents
           SET status = 'rechazado', wompi_transaction_id = ?, updated_at = CURRENT_TIMESTAMP
           WHERE id = ? AND status != 'aprobado'`,
        ).run(txId || intent.wompi_transaction_id, intent.id);

        if (intent.flow_type === 'anticipo_cita') {
          db.prepare(
            `UPDATE appointments
             SET payment_status = 'rechazado', updated_at = ?
             WHERE reference = ? AND payment_status != 'pagado'`,
          ).run(new Date().toISOString(), reference);
        }
      });
      rejectIntentTx();
      res.json({ ok: true, kind: 'payment_intent', reference, status: 'rechazado' });
      return;
    }

    res.json({ ok: true, kind: 'payment_intent', reference, status: intent.status });
  });

  // ==================== COCO AI (GEMINI + SQLITE CONTEXT) ====================
  async function handleCocoChat(req, res) {
    res.type('application/json');
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey || !apiKey.trim()) {
      const msg =
        'COCO está en mantenimiento temporal mientras el administrador configura el servicio de IA en el servidor.';
      res.status(503).json({
        ok: false,
        reply: msg,
        error: msg,
      });
      return;
    }

    const body = req.body || {};
    const rawMessage =
      typeof body.message === 'string'
        ? body.message
        : typeof body.prompt === 'string'
          ? body.prompt
          : '';

    if (rawMessage.trim().length === 0) {
      const msg = 'Escribe una pregunta para COCO y con gusto te ayudo en Cisneros.';
      res.status(400).json({
        ok: false,
        reply: msg,
        error: msg,
      });
      return;
    }

    const userMessage = rawMessage.trim().slice(0, 1200);
    const rawHistory = Array.isArray(body.history) ? body.history : [];
    const safeHistory = rawHistory
      .filter(
        (item) =>
          item &&
          typeof item === 'object' &&
          (item.role === 'user' || item.role === 'model') &&
          typeof item.text === 'string' &&
          item.text.trim().length > 0,
      )
      .slice(-12);

    try {
      const merchantsSummary = buildMerchantSummaryForCoco(db);
      const systemInstruction = buildCocoSystemPrompt(merchantsSummary);

      const ai = new GoogleGenAI({
        apiKey: apiKey.trim(),
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      });

      const chat = ai.chats.create({
        model: 'gemini-4-hydrogen',
        config: {
          systemInstruction,
          responseMimeType: 'application/json',
          responseSchema: COCO_RESPONSE_SCHEMA,
        },
        history: safeHistory.map((item) => ({
          role: item.role,
          parts: [{ text: item.text }],
        })),
      });

      const response = await chat.sendMessage({ message: userMessage });
      const parsed = parseStructuredCocoResponse(response.text);

      if (!parsed || !parsed.reply) {
        const msg =
          'COCO no pudo generar una respuesta en este momento. Intenta nuevamente en unos segundos.';
        res.status(502).json({
          ok: false,
          reply: msg,
          error: msg,
        });
        return;
      }

      res.json({
        ok: true,
        reply: parsed.reply,
        mood: parsed.mood,
      });
    } catch (err) {
      console.error('Error en /api/coco:', err);
      const status =
        typeof err === 'object' &&
        err !== null &&
        'status' in err &&
        typeof err.status === 'number' &&
        err.status >= 400 &&
        err.status < 600
          ? err.status
          : 500;
      const msg =
        'No fue posible consultar a COCO en este momento. Intenta nuevamente en unos segundos.';
      res.status(status).json({
        ok: false,
        reply: msg,
        error: msg,
      });
    }
  }

  app.post('/api/coco', cocoRateLimiter, handleCocoChat);
  app.post('/api/coco/chat', cocoRateLimiter, handleCocoChat);

  app.post('/api/coco/advisor', advisorRateLimiter, requireAuth, async (req, res) => {
    res.type('application/json');
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey || !apiKey.trim()) {
      const msg =
        'COCO Asesor requiere que el servicio de IA esté configurado en el servidor.';
      res.status(503).json({
        ok: false,
        reply: msg,
        error: msg,
      });
      return;
    }

    const body = req.body || {};
    if (typeof body.message !== 'string' || body.message.trim().length === 0) {
      const msg = 'Escribe una consulta para COCO Asesor.';
      res.status(400).json({
        ok: false,
        reply: msg,
        error: msg,
      });
      return;
    }

    const userMessage = body.message.trim().slice(0, 1500);
    const rawHistory = Array.isArray(body.history) ? body.history : [];
    const safeHistory = rawHistory
      .filter(
        (item) =>
          item &&
          typeof item === 'object' &&
          (item.role === 'user' || item.role === 'model') &&
          typeof item.text === 'string' &&
          item.text.trim().length > 0,
      )
      .slice(-12);

    const contextJson = JSON.stringify(body.businessContext ?? {}, null, 2).slice(
      0,
      8000,
    );
    const advisorInstruction = `Eres "COCO Asesor", consultor estratégico privado de negocios para comerciantes en ATENNTO (Cisneros y Nordeste antioqueño, Colombia).
- Aconsejas sobre ventas locales, atención omnicanal, inventarios, márgenes y estrategias para atraer vecinos y turistas.
- Basa tus análisis en los datos reales del comercio inyectados abajo. No inventes cifras.
- Devuelve SIEMPRE JSON válido con "reply" y "mood" ("amable", "escuchando", "celebrando", "gastronomia", "confundido").

CONTEXTO DEL COMERCIO:
${contextJson}`;

    try {
      const ai = new GoogleGenAI({
        apiKey: apiKey.trim(),
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      });

      const chat = ai.chats.create({
        model: 'gemini-4-hydrogen',
        config: {
          systemInstruction: advisorInstruction,
          responseMimeType: 'application/json',
          responseSchema: COCO_RESPONSE_SCHEMA,
        },
        history: safeHistory.map((item) => ({
          role: item.role,
          parts: [{ text: item.text }],
        })),
      });

      const response = await chat.sendMessage({ message: userMessage });
      const parsed = parseStructuredCocoResponse(response.text);
      if (!parsed || !parsed.reply) {
        const msg = 'COCO Asesor no pudo responder en este momento.';
        res.status(502).json({
          ok: false,
          reply: msg,
          error: msg,
        });
        return;
      }
      res.json({ ok: true, reply: parsed.reply, mood: parsed.mood });
    } catch (err) {
      console.error('Error en /api/coco/advisor:', err);
      const status =
        typeof err === 'object' &&
        err !== null &&
        'status' in err &&
        typeof err.status === 'number' &&
        err.status >= 400 &&
        err.status < 600
          ? err.status
          : 500;
      const msg =
        'No fue posible consultar a COCO Asesor en este momento. Intenta nuevamente.';
      res.status(status).json({
        ok: false,
        reply: msg,
        error: msg,
      });
    }
  });

  // Strict JSON 404 for unmatched /api/* endpoints
  app.use('/api', (_req, res) => {
    res.status(404).json({
      ok: false,
      error: 'Ruta API no encontrada.',
    });
  });

  // Global JSON error handler (catches invalid JSON bodies and unexpected errors)
  app.use((err, req, res, _next) => {
    console.error('ATENNTO API error:', err);
    if (err && err.type === 'entity.parse.failed') {
      res.status(400).json({
        ok: false,
        error: 'El cuerpo de la solicitud no es un JSON válido.',
      });
      return;
    }
    const status =
      err && typeof err.status === 'number' && err.status >= 400 && err.status < 600
        ? err.status
        : 500;
    res.status(status).json({
      ok: false,
      error:
        status >= 500
          ? 'Error interno del servidor ATENNTO.'
          : err?.message || 'Solicitud inválida.',
    });
  });

  return { app, db };
}

export function attachStaticProductionServing(app) {
  const distPath = path.resolve(ROOT_DIR, 'dist');
  app.use(express.static(distPath));

  // SPA fallback excluding /api/*
  app.get('/{*splat}', (req, res, next) => {
    if (req.path.startsWith('/api')) {
      res.status(404).json({ ok: false, error: 'Ruta API no encontrada.' });
      return;
    }
    const indexHtml = path.join(distPath, 'index.html');
    if (fs.existsSync(indexHtml)) {
      res.sendFile(indexHtml);
      return;
    }
    next();
  });
}

// Start standalone server when executed directly via `node server/index.js` or PM2
const isDirectRun =
  process.argv[1] &&
  path.resolve(process.argv[1]) === path.resolve(__filename);

if (isDirectRun) {
  const PORT = Number(process.env.PORT) || 3001;
  const { app } = createAtenntoApp();
  attachStaticProductionServing(app);

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`ATENNTO production server listening on http://0.0.0.0:${PORT}`);
  });
}
