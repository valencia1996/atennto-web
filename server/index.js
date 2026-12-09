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
const DATA_ENCRYPTION_KEY_ID =
  typeof process.env.DATA_ENCRYPTION_KEY_ID === 'string' &&
  process.env.DATA_ENCRYPTION_KEY_ID.trim()
    ? process.env.DATA_ENCRYPTION_KEY_ID.trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 16) || 'k1'
    : 'k1';

const DATA_ENCRYPTION_KEY_BUF =
  RAW_DATA_ENCRYPTION_KEY.length >= 16
    ? crypto.createHash('sha256').update(RAW_DATA_ENCRYPTION_KEY).digest()
    : crypto.randomBytes(32);

// Llaves anteriores opcionales para rotación segura sin perder descifrado (formato: "k0:secreto0,k1:secreto1" o DATA_ENCRYPTION_KEY_PREV)
const DATA_ENCRYPTION_KEYRING = new Map();
DATA_ENCRYPTION_KEYRING.set(DATA_ENCRYPTION_KEY_ID, DATA_ENCRYPTION_KEY_BUF);
if (
  typeof process.env.DATA_ENCRYPTION_KEY_PREV === 'string' &&
  process.env.DATA_ENCRYPTION_KEY_PREV.trim().length >= 16
) {
  DATA_ENCRYPTION_KEYRING.set(
    'prev',
    crypto.createHash('sha256').update(process.env.DATA_ENCRYPTION_KEY_PREV.trim()).digest(),
  );
}
if (
  typeof process.env.DATA_ENCRYPTION_KEYS === 'string' &&
  process.env.DATA_ENCRYPTION_KEYS.trim()
) {
  for (const entry of process.env.DATA_ENCRYPTION_KEYS.split(',')) {
    const idx = entry.indexOf(':');
    if (idx <= 0) continue;
    const kid = entry.slice(0, idx).trim();
    const secret = entry.slice(idx + 1).trim();
    if (kid && secret.length >= 16 && !DATA_ENCRYPTION_KEYRING.has(kid)) {
      DATA_ENCRYPTION_KEYRING.set(
        kid,
        crypto.createHash('sha256').update(secret).digest(),
      );
    }
  }
}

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
  return `${ENC_PII_PREFIX}${DATA_ENCRYPTION_KEY_ID}:${iv.toString('hex')}:${authTag.toString('hex')}:${encrypted.toString('hex')}`;
}

function tryDecryptWithKey(keyBuf, ivHex, tagHex, cipherHex) {
  const decipher = crypto.createDecipheriv(
    'aes-256-gcm',
    keyBuf,
    Buffer.from(ivHex, 'hex'),
  );
  decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(cipherHex, 'hex')),
    decipher.final(),
  ]);
  return decrypted.toString('utf8');
}

function decryptPiiValue(stored) {
  if (typeof stored !== 'string') return '';
  const trimmed = stored.trim();
  if (!trimmed) return '';
  if (!isEncryptedPii(trimmed)) return trimmed;
  try {
    const payload = trimmed.slice(ENC_PII_PREFIX.length);
    const parts = payload.split(':');
    let kid = null;
    let ivHex = '';
    let tagHex = '';
    let cipherHex = '';
    if (parts.length === 4) {
      [kid, ivHex, tagHex, cipherHex] = parts;
    } else if (parts.length === 3) {
      [ivHex, tagHex, cipherHex] = parts;
    } else {
      return '';
    }

    const candidateKeys = [];
    if (kid && DATA_ENCRYPTION_KEYRING.has(kid)) {
      candidateKeys.push(DATA_ENCRYPTION_KEYRING.get(kid));
    }
    for (const kBuf of DATA_ENCRYPTION_KEYRING.values()) {
      if (!candidateKeys.includes(kBuf)) candidateKeys.push(kBuf);
    }

    for (const keyBuf of candidateKeys) {
      try {
        return tryDecryptWithKey(keyBuf, ivHex, tagHex, cipherHex);
      } catch {
        // Probar siguiente llave del keyring
      }
    }
    return '';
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

function scrubEncryptedValuesDeep(value) {
  if (typeof value === 'string') {
    return isEncryptedPii(value) ? maskSensitiveIdentifier(value) : value;
  }
  if (Array.isArray(value)) {
    return value.map((item) => scrubEncryptedValuesDeep(item));
  }
  if (value && typeof value === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(value)) {
      out[k] = scrubEncryptedValuesDeep(v);
    }
    return out;
  }
  return value;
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
  'buyer_booking_habeas',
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
    CREATE TABLE IF NOT EXISTS merchants (
      id TEXT PRIMARY KEY,
      data_json TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'activo',
      version INTEGER NOT NULL DEFAULT 1,
      deleted_at TEXT DEFAULT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_merchants_status ON merchants(status);

    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      role TEXT NOT NULL,
      name TEXT DEFAULT '',
      email TEXT,
      phone TEXT,
      password_hash TEXT NOT NULL,
      merchant_id TEXT REFERENCES merchants(id) ON DELETE SET NULL,
      status TEXT NOT NULL DEFAULT 'activo',
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);
    CREATE INDEX IF NOT EXISTS idx_users_phone ON users(phone);
    CREATE INDEX IF NOT EXISTS idx_users_role ON users(role);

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
      business_id TEXT REFERENCES merchants(id) ON DELETE SET NULL,
      buyer_id TEXT REFERENCES users(id) ON DELETE SET NULL,
      courier_id TEXT REFERENCES users(id) ON DELETE SET NULL,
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
      user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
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
      user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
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
      business_id TEXT NOT NULL REFERENCES merchants(id) ON DELETE RESTRICT,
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

    CREATE TABLE IF NOT EXISTS audit_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id TEXT NOT NULL DEFAULT 'system',
      user_role TEXT NOT NULL DEFAULT 'system',
      action TEXT NOT NULL,
      entity_type TEXT NOT NULL,
      entity_id TEXT NOT NULL,
      before_json TEXT,
      after_json TEXT,
      ip_address TEXT NOT NULL DEFAULT '',
      created_at_utc TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_audit_logs_entity ON audit_logs(entity_type, entity_id);
    CREATE INDEX IF NOT EXISTS idx_audit_logs_created ON audit_logs(created_at_utc);

    CREATE TABLE IF NOT EXISTS couriers (
      id TEXT PRIMARY KEY,
      user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
      data_json TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'pendiente_aprobacion',
      in_service INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_couriers_status ON couriers(status);
    CREATE INDEX IF NOT EXISTS idx_couriers_user_id ON couriers(user_id);

    CREATE TABLE IF NOT EXISTS order_merchant_splits (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
      order_reference TEXT NOT NULL,
      business_id TEXT NOT NULL REFERENCES merchants(id) ON DELETE RESTRICT,
      merchant_name TEXT NOT NULL DEFAULT '',
      items_json TEXT NOT NULL,
      subtotal REAL NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'pendiente_despacho',
      payment_status TEXT NOT NULL DEFAULT 'pendiente',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_order_splits_order ON order_merchant_splits(order_id);
    CREATE INDEX IF NOT EXISTS idx_order_splits_business ON order_merchant_splits(business_id);
    CREATE INDEX IF NOT EXISTS idx_order_splits_reference ON order_merchant_splits(order_reference);

    CREATE TABLE IF NOT EXISTS wompi_processed_events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      wompi_transaction_id TEXT NOT NULL,
      idempotency_key TEXT UNIQUE NOT NULL,
      reference TEXT NOT NULL,
      event_status TEXT NOT NULL,
      flow_kind TEXT NOT NULL,
      processed_at_utc TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_wompi_events_tx ON wompi_processed_events(wompi_transaction_id);
  `);

  // Migración segura en caliente para bases SQLite preexistentes (version + deleted_at + route_stage + buyer_id)
  const merchantCols = db.prepare('PRAGMA table_info(merchants)').all();
  const merchantColNames = new Set(merchantCols.map((c) => c.name));
  if (!merchantColNames.has('version')) {
    db.exec('ALTER TABLE merchants ADD COLUMN version INTEGER NOT NULL DEFAULT 1;');
  }
  if (!merchantColNames.has('deleted_at')) {
    db.exec('ALTER TABLE merchants ADD COLUMN deleted_at TEXT DEFAULT NULL;');
  }
  db.exec('CREATE INDEX IF NOT EXISTS idx_merchants_deleted_at ON merchants(deleted_at);');

  const orderCols = db.prepare('PRAGMA table_info(orders)').all();
  const orderColNames = new Set(orderCols.map((c) => c.name));
  if (!orderColNames.has('route_stage')) {
    db.exec('ALTER TABLE orders ADD COLUMN route_stage TEXT DEFAULT NULL;');
  }
  if (!orderColNames.has('courier_name')) {
    db.exec('ALTER TABLE orders ADD COLUMN courier_name TEXT DEFAULT NULL;');
  }

  const appointmentCols = db.prepare('PRAGMA table_info(appointments)').all();
  const appointmentColNames = new Set(appointmentCols.map((c) => c.name));
  if (!appointmentColNames.has('buyer_id')) {
    db.exec('ALTER TABLE appointments ADD COLUMN buyer_id TEXT DEFAULT NULL;');
  }

  // Optional admin seed exclusively from server environment variables
  const seedEmail = normalizeEmail(process.env.ADMIN_SEED_EMAIL || '');
  const seedPassword =
    typeof process.env.ADMIN_SEED_PASSWORD === 'string'
      ? process.env.ADMIN_SEED_PASSWORD.trim()
      : '';

  if (seedEmail && seedPassword.length >= 6) {
    const seedAdminTx = db.transaction(() => {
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
    });
    seedAdminTx();
  }

  return db;
}

function buildMerchantSummaryForCoco(db) {
  const rows = db
    .prepare(
      'SELECT id, data_json, status FROM merchants WHERE deleted_at IS NULL ORDER BY updated_at DESC LIMIT 180',
    )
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
  // Global 100KB JSON limit; 15MB exclusively for bulk /api/merchants/import and controlled caps for batch-update/site-settings
  app.use((req, res, next) => {
    if (req.path === '/api/merchants/import' && req.method === 'POST') {
      return express.json({ limit: '15mb' })(req, res, next);
    }
    if (
      (req.path === '/api/merchants/batch-update' ||
        req.path === '/api/admin/owners/generate-launch') &&
      req.method === 'POST'
    ) {
      return express.json({ limit: '2mb' })(req, res, next);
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

  function insertServerAuditLog(
    req,
    { action, entityType, entityId, beforeData = null, afterData = null },
  ) {
    const actor = req?.user || null;
    const userId = String(actor?.id || 'system').slice(0, 120);
    const userRole = String(actor?.role ? canonicalRole(actor.role) : 'system').slice(0, 40);
    const safeAction = String(action || 'UNKNOWN_ACTION').slice(0, 100);
    const safeEntityType = String(entityType || 'system').slice(0, 60);
    const safeEntityId = String(entityId || 'unknown').slice(0, 140);
    const ipAddress = req ? extractClientIp(req) : '';
    const createdAtUtc = new Date().toISOString();

    const serializeSafe = (val) => {
      if (val === null || val === undefined) return null;
      try {
        const str = JSON.stringify(val);
        return str.length > 16000 ? `${str.slice(0, 16000)}...` : str;
      } catch {
        return null;
      }
    };

    db.prepare(
      `INSERT INTO audit_logs (
         user_id, user_role, action, entity_type, entity_id, before_json, after_json, ip_address, created_at_utc
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      userId,
      userRole,
      safeAction,
      safeEntityType,
      safeEntityId,
      serializeSafe(beforeData),
      serializeSafe(afterData),
      ipAddress,
      createdAtUtc,
    );
  }

  function normalizeMerchantLookupKey(name, phone) {
    const normName = String(name || '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, ' ')
      .trim();
    const normPhone = normalizePhone(phone || '').slice(-10);
    if (!normName) return '';
    return normPhone.length >= 7 ? `${normName}|${normPhone}` : normName;
  }

  function mergeMerchantPreservingCriticalMetadata(prevObj, incomingItem, cleanId, status) {
    const prev = prevObj && typeof prevObj === 'object' ? prevObj : null;
    const incoming = incomingItem && typeof incomingItem === 'object' ? { ...incomingItem } : {};
    delete incoming.password;
    delete incoming.passwordHash;
    delete incoming.password_hash;
    delete incoming.secret;
    delete incoming.token;
    delete incoming.privateKey;
    delete incoming.version;
    delete incoming.updatedAt;

    const merged = {
      ...(prev || {}),
      ...incoming,
      id: cleanId,
      publicStatus: status,
    };

    if (prev) {
      // Preservar estrictamente campos privados, catálogos, fotos y configuraciones críticas si el import los omite o los envía vacíos
      const incomingHasReceiver =
        incoming.receiverAccount &&
        typeof incoming.receiverAccount === 'object' &&
        Object.values(incoming.receiverAccount).some(
          (v) => typeof v === 'string' && v.trim().length > 0,
        );
      if (prev.receiverAccount && !incomingHasReceiver) {
        merged.receiverAccount = prev.receiverAccount;
      }

      const incomingHasBilling =
        incoming.billingConfig &&
        typeof incoming.billingConfig === 'object' &&
        Object.keys(incoming.billingConfig).length > 0;
      if (prev.billingConfig && !incomingHasBilling) {
        merged.billingConfig = prev.billingConfig;
      }

      if (prev.kyb && typeof prev.kyb === 'object') {
        if (!incoming.kyb || typeof incoming.kyb !== 'object') {
          merged.kyb = prev.kyb;
        } else {
          merged.kyb = { ...prev.kyb, ...incoming.kyb };
        }
      }

      if (
        Array.isArray(prev.catalog) &&
        prev.catalog.length > 0 &&
        (!Array.isArray(incoming.catalog) || incoming.catalog.length === 0)
      ) {
        merged.catalog = prev.catalog;
      }

      if (
        Array.isArray(prev.fotos) &&
        prev.fotos.length > 0 &&
        (!Array.isArray(incoming.fotos) || incoming.fotos.length === 0)
      ) {
        merged.fotos = prev.fotos;
      }

      if (
        typeof prev.foto === 'string' &&
        prev.foto.trim() &&
        (typeof incoming.foto !== 'string' || !incoming.foto.trim())
      ) {
        merged.foto = prev.foto;
      }

      if (
        typeof prev.logo === 'string' &&
        prev.logo.trim() &&
        (typeof incoming.logo !== 'string' || !incoming.logo.trim())
      ) {
        merged.logo = prev.logo;
      }

      if (prev.bookingConfig && !incoming.bookingConfig) {
        merged.bookingConfig = prev.bookingConfig;
      }

      if (prev.whatsappAuditContracted && !incoming.whatsappAuditContracted) {
        merged.whatsappAuditContracted = prev.whatsappAuditContracted;
      }

      if (prev.planValidUntil && !incoming.planValidUntil) {
        merged.planValidUntil = prev.planValidUntil;
      }

      if (prev.brandColors && !incoming.brandColors) {
        merged.brandColors = prev.brandColors;
      }

      if (prev.erp && !incoming.erp) {
        merged.erp = prev.erp;
      }

      if (prev.ownerId && (!incoming.ownerId || !String(incoming.ownerId).trim())) {
        merged.ownerId = prev.ownerId;
      }
    }

    return encryptMerchantSensitiveFields(merged, prev);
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
      .prepare('SELECT COUNT(*) AS count FROM merchants WHERE deleted_at IS NULL')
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
      .prepare('SELECT * FROM legal_consents ORDER BY created_at_utc DESC LIMIT 300')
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
      .prepare('SELECT * FROM pqrs_tickets ORDER BY created_at_utc DESC LIMIT 250')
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
        .prepare('SELECT id FROM merchants WHERE id = ? AND deleted_at IS NULL LIMIT 1')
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

  // ==================== ADMIN OWNERS SYNC & ASSIGNMENT (SQLite users + merchants) ====================
  app.get('/api/admin/owners', requireAdmin, (_req, res) => {
    const rows = db
      .prepare(
        `SELECT id, role, name, email, phone, merchant_id, status, created_at
         FROM users
         WHERE role = 'owner'
         ORDER BY created_at DESC
         LIMIT 1000`,
      )
      .all();
    const owners = rows.map((row) => ({
      id: row.id,
      nombre: row.name || 'Comerciante ATENNTO',
      email: row.email || '',
      telefono: row.phone || '',
      merchantId: row.merchant_id || undefined,
      status: row.status || 'activo',
      createdAt: row.created_at ? Date.parse(row.created_at) || Date.now() : Date.now(),
    }));
    res.json({ ok: true, total: owners.length, owners });
  });

  app.post('/api/admin/owners/assign', requireAdmin, async (req, res) => {
    const body = req.body || {};
    const businessId = typeof body.businessId === 'string' ? body.businessId.trim().slice(0, 120) : '';
    const ownerInput = body.owner && typeof body.owner === 'object' ? body.owner : {};
    const requestedOwnerId =
      typeof ownerInput.id === 'string' && ownerInput.id.trim()
        ? ownerInput.id.trim().slice(0, 120)
        : `own-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;
    const nombre =
      typeof ownerInput.nombre === 'string' && ownerInput.nombre.trim()
        ? ownerInput.nombre.trim().slice(0, 140)
        : 'Comerciante ATENNTO';
    const email = normalizeEmail(ownerInput.email || '');
    const phone = typeof ownerInput.telefono === 'string' ? ownerInput.telefono.trim().slice(0, 32) : '';
    const rawPassword = typeof ownerInput.password === 'string' ? ownerInput.password.trim() : '';

    if (!businessId) {
      res.status(400).json({ ok: false, error: 'ID del comercio requerido.' });
      return;
    }
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      res.status(400).json({ ok: false, error: 'Correo electrónico válido del propietario requerido.' });
      return;
    }

    const merchantRow = db
      .prepare('SELECT * FROM merchants WHERE id = ? AND deleted_at IS NULL LIMIT 1')
      .get(businessId);
    if (!merchantRow) {
      res.status(404).json({ ok: false, error: 'Comercio no encontrado.' });
      return;
    }

    const existingByEmail = db
      .prepare('SELECT * FROM users WHERE LOWER(email) = ? LIMIT 1')
      .get(email);
    if (existingByEmail && canonicalRole(existingByEmail.role) === 'superadmin') {
      res.status(409).json({
        ok: false,
        error: 'Este correo pertenece a un Super Administrador y no puede reasignarse como comerciante.',
      });
      return;
    }

    const existingById = db
      .prepare('SELECT * FROM users WHERE id = ? LIMIT 1')
      .get(requestedOwnerId);
    if (existingById && canonicalRole(existingById.role) === 'superadmin') {
      res.status(409).json({
        ok: false,
        error: 'El ID de usuario pertenece a un Super Administrador.',
      });
      return;
    }

    const existingUser = existingByEmail || existingById || null;
    if (!existingUser && rawPassword.length < 6) {
      res.status(400).json({
        ok: false,
        error: 'Define una clave de acceso de al menos 6 caracteres para el nuevo propietario.',
      });
      return;
    }

    const passwordHash =
      rawPassword.length >= 6
        ? await bcrypt.hash(rawPassword, 10)
        : existingUser.password_hash;
    const nowIso = new Date().toISOString();
    const finalOwnerId = existingUser ? existingUser.id : requestedOwnerId;

    const assignTx = db.transaction(() => {
      if (existingUser) {
        db.prepare(
          `UPDATE users
           SET role = 'owner',
               name = ?,
               email = ?,
               phone = COALESCE(NULLIF(?, ''), phone),
               password_hash = ?,
               merchant_id = ?,
               status = 'activo'
           WHERE id = ?`,
        ).run(nombre, email, phone, passwordHash, businessId, finalOwnerId);
      } else {
        db.prepare(
          `INSERT INTO users (id, role, name, email, phone, password_hash, merchant_id, status, created_at)
           VALUES (?, 'owner', ?, ?, ?, ?, ?, 'activo', ?)`,
        ).run(
          finalOwnerId,
          nombre,
          email,
          phone || null,
          passwordHash,
          businessId,
          nowIso,
        );
      }

      const prevObj = safeJsonParse(merchantRow.data_json, { id: businessId });
      const prevOwnerId = prevObj.ownerId || null;
      const nextVersion = Number(merchantRow.version || 1) + 1;
      const mergedMerchant = {
        ...prevObj,
        id: businessId,
        ownerId: finalOwnerId,
      };
      db.prepare(
        `UPDATE merchants
         SET data_json = ?,
             version = ?,
             updated_at = ?
         WHERE id = ?`,
      ).run(JSON.stringify(mergedMerchant), nextVersion, nowIso, businessId);

      insertServerAuditLog(req, {
        action: 'OWNER_ASSIGN_INDIVIDUAL',
        entityType: 'merchant',
        entityId: businessId,
        beforeData: { ownerId: prevOwnerId },
        afterData: { ownerId: finalOwnerId, email, merchantId: businessId },
      });

      return {
        merchant: {
          ...sanitizeMerchantForResponse(mergedMerchant, { includePrivate: true }),
          version: nextVersion,
        },
      };
    });

    const result = assignTx();
    const persistedUser = db
      .prepare('SELECT id, name, email, phone, merchant_id, created_at FROM users WHERE id = ? LIMIT 1')
      .get(finalOwnerId);

    res.json({
      ok: true,
      owner: {
        id: persistedUser.id,
        nombre: persistedUser.name || nombre,
        email: persistedUser.email || email,
        telefono: persistedUser.phone || phone,
        merchantId: persistedUser.merchant_id || businessId,
        createdAt: persistedUser.created_at
          ? Date.parse(persistedUser.created_at) || Date.now()
          : Date.now(),
      },
      merchant: result.merchant,
    });
  });

  app.post('/api/admin/owners/generate-launch', requireAdmin, async (req, res) => {
    const items = Array.isArray(req.body?.items) ? req.body.items : [];
    if (items.length === 0) {
      res.status(400).json({ ok: false, error: 'Lista de cuentas a generar vacía.' });
      return;
    }
    if (items.length > 500) {
      res.status(400).json({ ok: false, error: 'Máximo 500 cuentas por lote.' });
      return;
    }

    const prepared = [];
    for (const rawItem of items) {
      if (!rawItem || typeof rawItem !== 'object') continue;
      const businessId =
        typeof rawItem.businessId === 'string' ? rawItem.businessId.trim().slice(0, 120) : '';
      const ownerIn = rawItem.owner && typeof rawItem.owner === 'object' ? rawItem.owner : {};
      const email = normalizeEmail(ownerIn.email || '');
      const rawPassword = typeof ownerIn.password === 'string' ? ownerIn.password.trim() : '';
      if (!businessId || !email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) continue;

      const requestedId =
        typeof ownerIn.id === 'string' && ownerIn.id.trim()
          ? ownerIn.id.trim().slice(0, 120)
          : `own-launch-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;
      const nombre =
        typeof ownerIn.nombre === 'string' && ownerIn.nombre.trim()
          ? ownerIn.nombre.trim().slice(0, 140)
          : 'Comerciante ATENNTO';
      const phone = typeof ownerIn.telefono === 'string' ? ownerIn.telefono.trim().slice(0, 32) : '';
      const effectivePlainPassword =
        rawPassword.length >= 6
          ? rawPassword
          : `At${crypto.randomBytes(5).toString('hex')}!`;
      const passwordHash = await bcrypt.hash(effectivePlainPassword, 10);

      prepared.push({
        businessId,
        requestedId,
        nombre,
        email,
        phone,
        passwordHash,
      });
    }

    if (prepared.length === 0) {
      res.status(400).json({ ok: false, error: 'No se encontraron cuentas válidas para generar.' });
      return;
    }

    const nowIso = new Date().toISOString();
    const batchTx = db.transaction(() => {
      const createdOwners = [];
      const updatedMerchants = [];

      for (const entry of prepared) {
        const merchantRow = db
          .prepare('SELECT * FROM merchants WHERE id = ? AND deleted_at IS NULL LIMIT 1')
          .get(entry.businessId);
        if (!merchantRow) continue;

        const existingByEmail = db
          .prepare('SELECT * FROM users WHERE LOWER(email) = ? LIMIT 1')
          .get(entry.email);
        if (existingByEmail && canonicalRole(existingByEmail.role) === 'superadmin') {
          continue;
        }
        const existingById = db
          .prepare('SELECT * FROM users WHERE id = ? LIMIT 1')
          .get(entry.requestedId);
        if (existingById && canonicalRole(existingById.role) === 'superadmin') {
          continue;
        }

        const existingUser = existingByEmail || existingById || null;
        const finalOwnerId = existingUser ? existingUser.id : entry.requestedId;
        const effectiveHash = existingUser?.password_hash || entry.passwordHash;

        if (existingUser) {
          db.prepare(
            `UPDATE users
             SET role = 'owner',
                 name = ?,
                 email = ?,
                 phone = COALESCE(NULLIF(?, ''), phone),
                 password_hash = ?,
                 merchant_id = ?,
                 status = 'activo'
             WHERE id = ?`,
          ).run(entry.nombre, entry.email, entry.phone, effectiveHash, entry.businessId, finalOwnerId);
        } else {
          db.prepare(
            `INSERT INTO users (id, role, name, email, phone, password_hash, merchant_id, status, created_at)
             VALUES (?, 'owner', ?, ?, ?, ?, ?, 'activo', ?)`,
          ).run(
            finalOwnerId,
            entry.nombre,
            entry.email,
            entry.phone || null,
            effectiveHash,
            entry.businessId,
            nowIso,
          );
        }

        const prevObj = safeJsonParse(merchantRow.data_json, { id: entry.businessId });
        const nextVersion = Number(merchantRow.version || 1) + 1;
        const mergedMerchant = {
          ...prevObj,
          id: entry.businessId,
          ownerId: finalOwnerId,
        };
        db.prepare(
          `UPDATE merchants
           SET data_json = ?,
               version = ?,
               updated_at = ?
           WHERE id = ?`,
        ).run(JSON.stringify(mergedMerchant), nextVersion, nowIso, entry.businessId);

        createdOwners.push({
          id: finalOwnerId,
          nombre: entry.nombre,
          email: entry.email,
          telefono: entry.phone,
          merchantId: entry.businessId,
          createdAt: Date.now(),
        });
        updatedMerchants.push({
          ...sanitizeMerchantForResponse(mergedMerchant, { includePrivate: true }),
          version: nextVersion,
        });
      }

      insertServerAuditLog(req, {
        action: 'OWNER_GENERATE_LAUNCH_BATCH',
        entityType: 'merchant',
        entityId: 'batch',
        afterData: {
          count: createdOwners.length,
          merchantIds: updatedMerchants.slice(0, 40).map((m) => m.id),
        },
      });

      return { createdOwners, updatedMerchants };
    });

    const batchResult = batchTx();
    res.json({
      ok: true,
      count: batchResult.createdOwners.length,
      createdOwners: batchResult.createdOwners,
      updatedMerchants: batchResult.updatedMerchants,
    });
  });

  // ==================== DAILY TAGS (SQLite app_meta) ====================
  function sanitizeDailyTagsPayload(rawTags) {
    if (!Array.isArray(rawTags)) return [];
    const cleaned = [];
    for (const item of rawTags.slice(0, 120)) {
      if (!item || typeof item !== 'object') continue;
      const id =
        typeof item.id === 'string' && item.id.trim()
          ? item.id.trim().slice(0, 120)
          : `tag-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;
      const tag =
        typeof item.tag === 'string' && item.tag.trim()
          ? item.tag.trim().slice(0, 80)
          : typeof item.label === 'string' && item.label.trim()
            ? item.label.trim().slice(0, 80)
            : '';
      if (!tag) continue;
      const activeDateIso =
        typeof item.activeDateIso === 'string' &&
        /^\d{4}-\d{2}-\d{2}$/.test(item.activeDateIso.trim())
          ? item.activeDateIso.trim()
          : new Date().toISOString().slice(0, 10);
      cleaned.push({
        id,
        tag,
        label:
          typeof item.label === 'string' && item.label.trim()
            ? item.label.trim().slice(0, 80)
            : undefined,
        emoji:
          typeof item.emoji === 'string' && item.emoji.trim()
            ? item.emoji.trim().slice(0, 16)
            : undefined,
        description:
          typeof item.description === 'string' && item.description.trim()
            ? item.description.trim().slice(0, 240)
            : undefined,
        active: Boolean(item.active),
        activeDateIso,
        expiresMode: item.expiresMode === 'permanente' ? 'permanente' : 'solo_hoy',
        sectorHint:
          typeof item.sectorHint === 'string' && item.sectorHint.trim()
            ? item.sectorHint.trim().slice(0, 60)
            : 'Todos',
        createdAtTs:
          typeof item.createdAtTs === 'number' && Number.isFinite(item.createdAtTs)
            ? item.createdAtTs
            : Date.now(),
        createdAt:
          typeof item.createdAt === 'string' && item.createdAt.trim()
            ? item.createdAt.trim().slice(0, 60)
            : undefined,
        createdBy:
          typeof item.createdBy === 'string' && item.createdBy.trim()
            ? item.createdBy.trim().slice(0, 120)
            : 'Torre de Control',
      });
    }
    return cleaned;
  }

  app.get('/api/daily-tags', (_req, res) => {
    const row = db
      .prepare('SELECT value, updated_at FROM app_meta WHERE key = ? LIMIT 1')
      .get('daily_tags_json');
    const parsed = row && row.value ? safeJsonParse(row.value, null) : null;
    res.json({
      ok: true,
      initialized: Boolean(row),
      tags: Array.isArray(parsed) ? parsed : null,
      updatedAt: row?.updated_at || null,
    });
  });

  app.put('/api/admin/daily-tags', requireAdmin, (req, res) => {
    if (!Array.isArray(req.body?.tags)) {
      res.status(400).json({ ok: false, error: 'Arreglo de etiquetas diarias requerido.' });
      return;
    }
    const sanitizedTags = sanitizeDailyTagsPayload(req.body.tags);
    const prevRow = db
      .prepare('SELECT value FROM app_meta WHERE key = ? LIMIT 1')
      .get('daily_tags_json');
    const prevList = prevRow && prevRow.value ? safeJsonParse(prevRow.value, []) : [];
    const nowIso = new Date().toISOString();

    const saveTagsTx = db.transaction(() => {
      db.prepare(
        `INSERT INTO app_meta (key, value, updated_at)
         VALUES ('daily_tags_json', ?, ?)
         ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
      ).run(JSON.stringify(sanitizedTags), nowIso);

      insertServerAuditLog(req, {
        action: 'DAILY_TAGS_UPDATE',
        entityType: 'daily_tags',
        entityId: 'daily_tags_json',
        beforeData: { count: Array.isArray(prevList) ? prevList.length : 0 },
        afterData: {
          count: sanitizedTags.length,
          tags: sanitizedTags.slice(0, 20).map((t) => t.tag),
        },
      });
    });
    saveTagsTx();

    res.json({
      ok: true,
      tags: sanitizedTags,
      updatedAt: nowIso,
    });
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

  // ==================== AUDIT LOGS (ADMIN ONLY) ====================
  app.get('/api/admin/audit-logs', requireAdmin, (_req, res) => {
    const logs = db
      .prepare('SELECT * FROM audit_logs ORDER BY id DESC LIMIT 200')
      .all();
    res.json({ ok: true, total: logs.length, logs });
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
            'SELECT id, data_json, status, version, updated_at FROM merchants WHERE status = ? AND deleted_at IS NULL ORDER BY updated_at DESC',
          )
          .all(statusFilter)
      : db
          .prepare(
            'SELECT id, data_json, status, version, updated_at FROM merchants WHERE deleted_at IS NULL ORDER BY updated_at DESC',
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
          merchants.push({
            ...sanitizeMerchantForResponse(
              {
                ...parsed,
                id: resolvedId,
                publicStatus: parsed.publicStatus || row.status || 'activo',
              },
              { includePrivate: canSeePrivate },
            ),
            version: Number(row.version || 1),
            updatedAt: row.updated_at,
          });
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

  // Export all active merchants (Admin / Control Tower only) — NEVER leaks raw enc:v1:... ciphertext
  app.get('/api/merchants/export', requireAdmin, (_req, res) => {
    const rows = db
      .prepare(
        'SELECT id, data_json, status, version, updated_at FROM merchants WHERE deleted_at IS NULL ORDER BY updated_at DESC',
      )
      .all();

    const merchants = [];
    for (const row of rows) {
      try {
        const parsed = JSON.parse(row.data_json);
        if (parsed && typeof parsed === 'object') {
          const maskedRecord = sanitizeMerchantForResponse(
            {
              ...parsed,
              id: parsed.id || row.id,
              publicStatus: parsed.publicStatus || row.status || 'activo',
            },
            { includePrivate: true },
          );
          const safeExportRecord = scrubEncryptedValuesDeep(maskedRecord);
          merchants.push({
            ...safeExportRecord,
            id: safeExportRecord.id || row.id,
            version: Number(row.version || 1),
            updatedAt: row.updated_at,
          });
        }
      } catch {
        // Skip invalid JSON row
      }
    }

    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.json({
      ok: true,
      schema: 'atennto-cisneros-master-backup-v1',
      piiMasked: true,
      exportedAt: new Date().toISOString(),
      total: merchants.length,
      data: {
        businesses: merchants,
      },
      merchants,
    });
  });

  // Bulk import merchants (Admin / Control Tower only) — Transactional & non-destructive
  app.post('/api/merchants/import', requireAdmin, (req, res) => {
    const body = req.body;
    let rawList = [];
    let mode = 'merge';
    let confirmReplace = false;

    if (Array.isArray(body)) {
      rawList = body;
    } else if (body && typeof body === 'object') {
      mode = body.mode === 'replace' ? 'replace' : 'merge';
      confirmReplace = body.confirmReplace === true;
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

    if (mode === 'replace' && !confirmReplace) {
      res.status(400).json({
        ok: false,
        error:
          'El modo reemplazo prohíbe borrados sin confirmación explícita (confirmReplace: true) y respaldo previo en auditoría.',
      });
      return;
    }

    const nowIso = new Date().toISOString();
    const selectByIdStmt = db.prepare(
      'SELECT id, data_json, status, version, deleted_at FROM merchants WHERE id = ? LIMIT 1',
    );
    const upsertStmt = db.prepare(`
      INSERT INTO merchants (id, data_json, status, version, deleted_at, updated_at)
      VALUES (?, ?, ?, 1, NULL, ?)
      ON CONFLICT(id) DO UPDATE SET
        data_json = excluded.data_json,
        status = excluded.status,
        version = merchants.version + 1,
        deleted_at = NULL,
        updated_at = excluded.updated_at
    `);
    const softArchiveStmt = db.prepare(`
      UPDATE merchants
      SET deleted_at = ?,
          status = 'archivado',
          version = version + 1,
          updated_at = ?
      WHERE id = ? AND deleted_at IS NULL
    `);

    let inserted = 0;
    let updated = 0;
    let archived = 0;

    const runImport = db.transaction((items) => {
      // Construir índice de comercios existentes (por id y por clave única nombre+teléfono) sin ejecutar jamás DELETE físico
      const existingRows = db
        .prepare('SELECT id, data_json, status, version, deleted_at FROM merchants')
        .all();
      const lookupByComposite = new Map();
      const activeBeforeSummary = [];

      for (const row of existingRows) {
        try {
          const parsed = JSON.parse(row.data_json);
          if (parsed && typeof parsed === 'object') {
            const key = normalizeMerchantLookupKey(parsed.nombre, parsed.telefono);
            if (key && !lookupByComposite.has(key)) {
              lookupByComposite.set(key, { row, parsed });
            }
            if (!row.deleted_at) {
              activeBeforeSummary.push({
                id: row.id,
                nombre: parsed.nombre || row.id,
                status: row.status,
                version: Number(row.version || 1),
                hasReceiverAccount: Boolean(parsed.receiverAccount),
                catalogCount: Array.isArray(parsed.catalog) ? parsed.catalog.length : 0,
              });
            }
          }
        } catch {
          // Skip invalid JSON row
        }
      }

      if (mode === 'replace') {
        insertServerAuditLog(req, {
          action: 'MERCHANTS_IMPORT_REPLACE_PRE_BACKUP',
          entityType: 'merchants_batch',
          entityId: `replace-${nowIso}`,
          beforeData: {
            activeCount: activeBeforeSummary.length,
            merchants: activeBeforeSummary.slice(0, 150),
          },
          afterData: {
            incomingCount: items.length,
            confirmReplace: true,
          },
        });
      }

      const touchedIds = new Set();

      for (let i = 0; i < items.length; i += 1) {
        const item = items[i];
        const requestedId =
          typeof item.id === 'string' && item.id.trim().length > 0
            ? item.id.trim().slice(0, 120)
            : '';

        let existsRow = requestedId ? selectByIdStmt.get(requestedId) : null;
        let prevObj = null;
        let resolvedId = requestedId;

        if (existsRow) {
          try {
            prevObj = JSON.parse(existsRow.data_json);
          } catch {
            prevObj = null;
          }
        } else {
          const compositeKey = normalizeMerchantLookupKey(item.nombre, item.telefono);
          const matchedByKey = compositeKey ? lookupByComposite.get(compositeKey) : null;
          if (matchedByKey) {
            existsRow = matchedByKey.row;
            prevObj = matchedByKey.parsed;
            resolvedId = matchedByKey.row.id;
          }
        }

        if (!resolvedId) {
          resolvedId = `biz-${Date.now()}-${i}`;
        }

        const status =
          typeof item.publicStatus === 'string' && item.publicStatus.trim()
            ? item.publicStatus.trim()
            : prevObj?.publicStatus || existsRow?.status || 'activo';

        const record = mergeMerchantPreservingCriticalMetadata(
          prevObj,
          item,
          resolvedId,
          status,
        );
        upsertStmt.run(resolvedId, JSON.stringify(record), status, nowIso);
        touchedIds.add(resolvedId);

        if (existsRow) {
          updated += 1;
        } else {
          inserted += 1;
        }
      }

      // En modo replace confirmado, nunca ejecutamos DELETE físico: solo archivado lógico (soft-delete)
      if (mode === 'replace') {
        for (const row of existingRows) {
          if (!row.deleted_at && !touchedIds.has(row.id)) {
            const info = softArchiveStmt.run(nowIso, nowIso, row.id);
            if (info.changes > 0) {
              archived += 1;
            }
          }
        }
      }

      insertServerAuditLog(req, {
        action: mode === 'replace' ? 'MERCHANTS_IMPORT_REPLACE' : 'MERCHANTS_IMPORT_MERGE',
        entityType: 'merchants_batch',
        entityId: `import-${nowIso}`,
        beforeData: { activeCount: activeBeforeSummary.length },
        afterData: { inserted, updated, archived, incomingCount: items.length },
      });
    });

    runImport(validItems);

    const allRows = db
      .prepare(
        'SELECT id, data_json, status, version, updated_at FROM merchants WHERE deleted_at IS NULL ORDER BY updated_at DESC',
      )
      .all();
    const merchants = allRows
      .map((r) => {
        try {
          const parsed = JSON.parse(r.data_json);
          if (!parsed || typeof parsed !== 'object') return null;
          return {
            ...sanitizeMerchantForResponse(
              {
                ...parsed,
                id: parsed.id || r.id,
                publicStatus: parsed.publicStatus || r.status || 'activo',
              },
              { includePrivate: true },
            ),
            version: Number(r.version || 1),
            updatedAt: r.updated_at,
          };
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
      archived,
      total: merchants.length,
      merchants,
    });
  });

  // Batch transactional merchant update (Admin / Control Tower only) with optimistic concurrency
  app.post('/api/merchants/batch-update', requireAdmin, (req, res) => {
    const body = req.body || {};
    const updates = Array.isArray(body.updates) ? body.updates : [];
    const actionLabel =
      typeof body.action === 'string' && body.action.trim()
        ? body.action.trim().slice(0, 80)
        : 'MERCHANTS_BATCH_UPDATE';

    if (updates.length === 0 || updates.length > 500) {
      res.status(400).json({
        ok: false,
        error: 'Se requiere un lote válido de entre 1 y 500 actualizaciones de comercios.',
      });
      return;
    }

    const nowIso = new Date().toISOString();
    const selectStmt = db.prepare(
      'SELECT id, data_json, status, version FROM merchants WHERE id = ? AND deleted_at IS NULL LIMIT 1',
    );
    const updateWithVersionStmt = db.prepare(`
      UPDATE merchants
      SET data_json = ?, status = ?, version = version + 1, updated_at = ?
      WHERE id = ? AND version = ? AND deleted_at IS NULL
    `);

    const updatedMerchants = [];
    let conflictError = null;

    const runBatch = db.transaction(() => {
      for (const entry of updates) {
        const merchantId = String(entry?.id || '').trim();
        const patch = entry?.patch && typeof entry.patch === 'object' ? entry.patch : null;
        if (!merchantId || !patch) continue;

        const existingRow = selectStmt.get(merchantId);
        if (!existingRow) continue;

        const expectedVersion =
          entry.version !== undefined && entry.version !== null
            ? Number(entry.version)
            : Number(existingRow.version || 1);

        if (
          !Number.isInteger(expectedVersion) ||
          expectedVersion !== Number(existingRow.version || 1)
        ) {
          conflictError = {
            merchantId,
            currentVersion: Number(existingRow.version || 1),
          };
          throw new Error('BATCH_VERSION_CONFLICT');
        }

        let existingObj = {};
        try {
          existingObj = JSON.parse(existingRow.data_json);
        } catch {
          existingObj = {};
        }

        const safePatch = { ...patch };
        delete safePatch.password;
        delete safePatch.passwordHash;
        delete safePatch.password_hash;
        delete safePatch.secret;
        delete safePatch.token;
        delete safePatch.privateKey;
        delete safePatch.version;
        delete safePatch.updatedAt;

        const nextStatus =
          typeof safePatch.publicStatus === 'string' && safePatch.publicStatus.trim()
            ? safePatch.publicStatus.trim()
            : existingRow.status || existingObj.publicStatus || 'activo';

        const merged = encryptMerchantSensitiveFields(
          {
            ...existingObj,
            ...safePatch,
            id: merchantId,
            publicStatus: nextStatus,
          },
          existingObj,
        );

        const info = updateWithVersionStmt.run(
          JSON.stringify(merged),
          nextStatus,
          nowIso,
          merchantId,
          expectedVersion,
        );

        if (info.changes === 0) {
          conflictError = {
            merchantId,
            currentVersion: Number(existingRow.version || 1),
          };
          throw new Error('BATCH_VERSION_CONFLICT');
        }

        const nextVersion = expectedVersion + 1;
        updatedMerchants.push({
          ...sanitizeMerchantForResponse(merged, { includePrivate: true }),
          version: nextVersion,
          updatedAt: nowIso,
        });
      }

      insertServerAuditLog(req, {
        action: actionLabel,
        entityType: 'merchants_batch',
        entityId: `batch-${nowIso}`,
        beforeData: { requestedCount: updates.length },
        afterData: {
          updatedCount: updatedMerchants.length,
          ids: updatedMerchants.map((m) => m.id).slice(0, 100),
        },
      });
    });

    try {
      runBatch();
    } catch (err) {
      if (err instanceof Error && err.message === 'BATCH_VERSION_CONFLICT') {
        res.status(409).json({
          ok: false,
          conflict: true,
          error:
            'Conflicto de edición en lote: al menos un comercio fue modificado desde otro dispositivo. Recarga los datos antes de reintentar.',
          conflictDetail: conflictError,
        });
        return;
      }
      throw err;
    }

    res.json({
      ok: true,
      updated: updatedMerchants.length,
      merchants: updatedMerchants,
    });
  });

  // Create merchant (atomic transaction)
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
      .prepare('SELECT id, data_json, status, version, deleted_at FROM merchants WHERE id = ? LIMIT 1')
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
    delete sanitizedInput.version;
    delete sanitizedInput.updatedAt;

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
    let savedVersion = 1;

    const createMerchantTx = db.transaction(() => {
      db.prepare(
        `INSERT INTO merchants (id, data_json, status, version, deleted_at, updated_at)
         VALUES (?, ?, ?, 1, NULL, ?)
         ON CONFLICT(id) DO UPDATE SET
           data_json = excluded.data_json,
           status = excluded.status,
           version = merchants.version + 1,
           deleted_at = NULL,
           updated_at = excluded.updated_at`,
      ).run(id, JSON.stringify(record), status, nowIso);

      const savedRow = db
        .prepare('SELECT version FROM merchants WHERE id = ? LIMIT 1')
        .get(id);
      savedVersion = Number(savedRow?.version || 1);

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

      insertServerAuditLog(req, {
        action: existingRow ? 'MERCHANT_UPSERT' : 'MERCHANT_CREATE',
        entityType: 'merchant',
        entityId: id,
        beforeData: existingObj
          ? sanitizeMerchantForResponse(existingObj, { includePrivate: false })
          : null,
        afterData: {
          ...sanitizeMerchantForResponse(record, { includePrivate: false }),
          version: savedVersion,
        },
      });
    });

    createMerchantTx();

    res.status(201).json({
      ok: true,
      merchant: {
        ...sanitizeMerchantForResponse(record, { includePrivate: true }),
        version: savedVersion,
        updatedAt: nowIso,
      },
    });
  });

  // Update merchant with Optimistic Concurrency Control (version check -> HTTP 409 on conflict)
  app.put('/api/merchants/:id', requireAuth, (req, res) => {
    const merchantId = String(req.params.id || '').trim();
    if (!merchantId) {
      res.status(400).json({ ok: false, error: 'ID de comercio requerido.' });
      return;
    }

    const existingRow = db
      .prepare(
        'SELECT id, data_json, status, version, updated_at FROM merchants WHERE id = ? AND deleted_at IS NULL LIMIT 1',
      )
      .get(merchantId);

    if (!existingRow) {
      res.status(404).json({
        ok: false,
        error: 'Comercio no encontrado o archivado en la base de datos.',
      });
      return;
    }

    let existingObj = {};
    try {
      existingObj = JSON.parse(existingRow.data_json);
    } catch {
      existingObj = {};
    }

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

    const rawExpectedVersion =
      body.version ?? body.expectedVersion ?? rawPatch.version;
    const expectedVersion =
      rawExpectedVersion !== undefined && rawExpectedVersion !== null
        ? Number(rawExpectedVersion)
        : 1;

    if (!Number.isInteger(expectedVersion) || expectedVersion < 1) {
      res.status(400).json({
        ok: false,
        error: 'Versión de concurrencia inválida. Recarga los datos del comercio e intenta de nuevo.',
      });
      return;
    }

    delete rawPatch.password;
    delete rawPatch.passwordHash;
    delete rawPatch.password_hash;
    delete rawPatch.secret;
    delete rawPatch.token;
    delete rawPatch.privateKey;
    delete rawPatch.version;
    delete rawPatch.updatedAt;

    const merged = encryptMerchantSensitiveFields(
      {
        ...existingObj,
        ...rawPatch,
        id: merchantId,
      },
      existingObj,
    );

    const currentStatus = existingRow.status || existingObj.publicStatus || 'pendiente_aprobacion';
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
    let updatedOk = false;

    const updateMerchantTx = db.transaction(() => {
      const info = db
        .prepare(
          `UPDATE merchants
           SET data_json = ?,
               status = ?,
               version = version + 1,
               updated_at = ?
           WHERE id = ? AND version = ? AND deleted_at IS NULL`,
        )
        .run(JSON.stringify(merged), nextStatus, nowIso, merchantId, expectedVersion);

      if (info.changes === 0) {
        return;
      }

      updatedOk = true;
      insertServerAuditLog(req, {
        action: 'MERCHANT_UPDATE',
        entityType: 'merchant',
        entityId: merchantId,
        beforeData: {
          ...sanitizeMerchantForResponse(existingObj, { includePrivate: false }),
          version: Number(existingRow.version || 1),
        },
        afterData: {
          ...sanitizeMerchantForResponse(merged, { includePrivate: false }),
          version: expectedVersion + 1,
        },
      });
    });

    updateMerchantTx();

    if (!updatedOk) {
      const latestRow = db
        .prepare(
          'SELECT id, data_json, status, version, updated_at FROM merchants WHERE id = ? AND deleted_at IS NULL LIMIT 1',
        )
        .get(merchantId);
      let latestMerchant = null;
      if (latestRow) {
        try {
          const parsedLatest = JSON.parse(latestRow.data_json);
          latestMerchant = {
            ...sanitizeMerchantForResponse(parsedLatest, { includePrivate: true }),
            version: Number(latestRow.version || 1),
            updatedAt: latestRow.updated_at,
          };
        } catch {
          latestMerchant = null;
        }
      }
      res.status(409).json({
        ok: false,
        conflict: true,
        error:
          'Conflicto de edición: este comercio fue actualizado desde otro dispositivo. Recarga los datos para evitar sobrescribir cambios.',
        currentVersion: latestRow ? Number(latestRow.version || 1) : null,
        currentMerchant: latestMerchant,
      });
      return;
    }

    res.json({
      ok: true,
      merchant: {
        ...sanitizeMerchantForResponse(merged, { includePrivate: true }),
        version: expectedVersion + 1,
        updatedAt: nowIso,
      },
    });
  });

  // Soft-delete merchant (Strictly Superadmin only + immutable audit log)
  app.delete('/api/merchants/:id', requireAuth, (req, res) => {
    const user = req.user;
    if (!isAdminRole(user.role)) {
      res.status(403).json({
        ok: false,
        error:
          'Solo el Super Administrador en Torre de Control puede archivar o retirar comercios.',
      });
      return;
    }

    const merchantId = String(req.params.id || '').trim();
    if (!merchantId) {
      res.status(400).json({ ok: false, error: 'ID de comercio requerido.' });
      return;
    }

    const existingRow = db
      .prepare(
        'SELECT id, data_json, status, version FROM merchants WHERE id = ? AND deleted_at IS NULL LIMIT 1',
      )
      .get(merchantId);
    if (!existingRow) {
      res.status(404).json({ ok: false, error: 'Comercio no encontrado o ya archivado.' });
      return;
    }

    let existingObj = {};
    try {
      existingObj = JSON.parse(existingRow.data_json);
    } catch {
      existingObj = {};
    }

    const nowIso = new Date().toISOString();
    const softDeleteTx = db.transaction(() => {
      db.prepare(
        `UPDATE merchants
         SET deleted_at = CURRENT_TIMESTAMP,
             status = 'archivado',
             version = version + 1,
             updated_at = ?
         WHERE id = ? AND deleted_at IS NULL`,
      ).run(nowIso, merchantId);

      insertServerAuditLog(req, {
        action: 'MERCHANT_SOFT_DELETE',
        entityType: 'merchant',
        entityId: merchantId,
        beforeData: {
          ...sanitizeMerchantForResponse(existingObj, { includePrivate: false }),
          status: existingRow.status,
          version: Number(existingRow.version || 1),
        },
        afterData: {
          id: merchantId,
          status: 'archivado',
          deleted_at: nowIso,
          version: Number(existingRow.version || 1) + 1,
        },
      });
    });

    softDeleteTx();
    res.json({ ok: true, deletedId: merchantId, softDeleted: true });
  });

  // ==================== ORDERS (SERVER-AUTHORITATIVE PRICING, MULTI-MERCHANT SPLITS & OTP) ====================
  function getOrderSplits(orderId) {
    const splitRows = db
      .prepare(
        'SELECT * FROM order_merchant_splits WHERE order_id = ? ORDER BY id ASC',
      )
      .all(orderId);
    return splitRows.map((s) => {
      let splitItems = [];
      try {
        splitItems = JSON.parse(s.items_json || '[]');
      } catch {
        splitItems = [];
      }
      return {
        id: s.id,
        order_id: s.order_id,
        order_reference: s.order_reference,
        business_id: s.business_id,
        merchant_name: s.merchant_name,
        items: splitItems,
        subtotal: Number(s.subtotal || 0),
        status: s.status,
        payment_status: s.payment_status,
        created_at: s.created_at,
        updated_at: s.updated_at,
      };
    });
  }

  function formatOrderRow(row, { hideOtp = false } = {}) {
    if (!row) return null;
    let parsedItems = [];
    try {
      parsedItems = JSON.parse(row.items_json || '[]');
    } catch {
      parsedItems = [];
    }
    const merchantSplits = getOrderSplits(row.id);
    return {
      id: row.id,
      reference: row.reference,
      customer_name: row.customer_name,
      customer_phone: row.customer_phone,
      customer_address: row.customer_address,
      zone: row.zone,
      items: parsedItems,
      merchant_splits: merchantSplits,
      subtotal: Number(row.subtotal),
      delivery_fee: Number(row.delivery_fee),
      service_fee: Number(row.service_fee),
      total: Number(row.total),
      payment_method: row.payment_method,
      status: row.status,
      route_stage: row.route_stage || null,
      payment_status: row.payment_status || 'pendiente',
      wompi_transaction_id: row.wompi_transaction_id || null,
      cash_collected: row.cash_collected !== null && row.cash_collected !== undefined ? Number(row.cash_collected) : null,
      business_id: row.business_id || null,
      buyer_id: row.buyer_id || null,
      courier_id: row.courier_id || null,
      courier_name: row.courier_name || null,
      created_at: row.created_at,
      ...(hideOtp ? {} : { otp_pin: row.otp_pin }),
    };
  }

  // Create order: strictly recalculates prices, freight, service fee, OTP, and multi-merchant Carriel splits atomically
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
          .prepare('SELECT id, data_json, status FROM merchants WHERE id = ? AND deleted_at IS NULL LIMIT 1')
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

    const wompiIntegritySignature =
      paymentMethod === 'wompi'
        ? computeWompiIntegritySignature(reference, Math.round(total * 100), 'COP')
        : null;

    if (paymentMethod === 'wompi' && IS_PRODUCTION && !wompiIntegritySignature) {
      res.status(503).json({
        ok: false,
        error:
          'WOMPI_INTEGRITY_SECRET no configurado en producción. No es posible autorizar pagos en línea sin firma de integridad.',
      });
      return;
    }

    // Desglose multi-comercio del Carriel: 1 sub-registro por cada comercio distinto
    const itemsByMerchant = new Map();
    for (const item of resolvedItems) {
      const bucket = itemsByMerchant.get(item.merchantId) || {
        merchantId: item.merchantId,
        merchantName: item.merchantName,
        items: [],
        subtotal: 0,
      };
      bucket.items.push(item);
      bucket.subtotal += item.lineTotal;
      itemsByMerchant.set(item.merchantId, bucket);
    }

    const nowIso = new Date().toISOString();
    let createdRow = null;

    const createOrderTx = db.transaction(() => {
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

      const newOrderId = Number(insertResult.lastInsertRowid);
      const insertSplitStmt = db.prepare(
        `INSERT INTO order_merchant_splits (
           order_id, order_reference, business_id, merchant_name,
           items_json, subtotal, status, payment_status, created_at, updated_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      );
      for (const split of itemsByMerchant.values()) {
        insertSplitStmt.run(
          newOrderId,
          reference,
          split.merchantId,
          split.merchantName,
          JSON.stringify(split.items),
          split.subtotal,
          initialStatus,
          initialPaymentStatus,
          nowIso,
          nowIso,
        );
      }

      createdRow = db
        .prepare('SELECT * FROM orders WHERE id = ? LIMIT 1')
        .get(newOrderId);
    });

    createOrderTx();

    res.status(201).json({
      ok: true,
      order: formatOrderRow(createdRow),
      wompiIntegritySignature,
    });
  });

  // Role-scoped order listing (zero IDOR, includes multi-merchant splits for owners, strips OTP for couriers)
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
      // Buscar comercios propios tanto por users.merchant_id como por ownerId en merchants
      const ownedIds = new Set();
      if (user.merchant_id) ownedIds.add(user.merchant_id);
      const merchantRows = db
        .prepare('SELECT id, data_json FROM merchants WHERE deleted_at IS NULL')
        .all();
      for (const mr of merchantRows) {
        try {
          const parsed = JSON.parse(mr.data_json);
          if (parsed && parsed.ownerId === user.id) {
            ownedIds.add(mr.id);
          }
        } catch {
          // ignore
        }
      }
      const ownedList = Array.from(ownedIds);
      if (ownedList.length === 0) {
        res.json({ ok: true, orders: [] });
        return;
      }
      const placeholders = ownedList.map(() => '?').join(', ');
      rows = db
        .prepare(
          `SELECT DISTINCT o.* FROM orders o
           LEFT JOIN order_merchant_splits s ON s.order_id = o.id
           WHERE o.business_id IN (${placeholders})
              OR s.business_id IN (${placeholders})
           ORDER BY o.id DESC LIMIT 120`,
        )
        .all(...ownedList, ...ownedList);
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

  // Assign courier atomically to an active order
  app.post('/api/orders/:reference/assign-courier', requireAuth, (req, res) => {
    const user = req.user;
    const role = canonicalRole(user.role);
    if (role !== 'courier' && role !== 'superadmin') {
      res.status(403).json({
        ok: false,
        error: 'Solo un mandadero autorizado o la Torre de Control puede asignar un despacho.',
      });
      return;
    }

    const reference = String(req.params.reference || '').trim();
    const targetCourierId =
      role === 'superadmin' && typeof req.body?.courier_id === 'string' && req.body.courier_id.trim()
        ? req.body.courier_id.trim()
        : user.id;
    const targetCourierName =
      typeof req.body?.courier_name === 'string' && req.body.courier_name.trim()
        ? req.body.courier_name.trim().slice(0, 120)
        : user.name || 'Mandadero Aquí Fue';

    const order = db
      .prepare('SELECT * FROM orders WHERE reference = ? LIMIT 1')
      .get(reference);
    if (!order) {
      res.status(404).json({ ok: false, error: 'Pedido no encontrado.' });
      return;
    }
    if (order.status === 'entregado' || order.status === 'cancelado') {
      res.status(400).json({
        ok: false,
        error: 'No se puede asignar un mandadero a un pedido ya cerrado o cancelado.',
      });
      return;
    }

    const nowIso = new Date().toISOString();
    let updatedOrder = null;
    let conflict = false;

    const assignTx = db.transaction(() => {
      const result = db
        .prepare(
          `UPDATE orders
           SET courier_id = ?,
               courier_name = ?,
               status = 'en_camino',
               route_stage = COALESCE(route_stage, 'Asignado')
           WHERE id = ?
             AND status NOT IN ('entregado', 'cancelado')
             AND (courier_id IS NULL OR courier_id = ? OR ? = 'superadmin')`,
        )
        .run(targetCourierId, targetCourierName, order.id, targetCourierId, role);

      if (result.changes === 0) {
        conflict = true;
        return;
      }

      db.prepare(
        `UPDATE order_merchant_splits
         SET status = 'en_camino', updated_at = ?
         WHERE order_id = ? AND status NOT IN ('entregado', 'cancelado')`,
      ).run(nowIso, order.id);

      insertServerAuditLog(req, {
        action: 'ORDER_ASSIGN_COURIER',
        entityType: 'order',
        entityId: reference,
        beforeData: { courier_id: order.courier_id, status: order.status },
        afterData: { courier_id: targetCourierId, courier_name: targetCourierName, status: 'en_camino' },
      });

      updatedOrder = db.prepare('SELECT * FROM orders WHERE id = ? LIMIT 1').get(order.id);
    });

    assignTx();

    if (conflict) {
      res.status(409).json({
        ok: false,
        error: 'Este despacho ya fue tomado por otro mandadero.',
      });
      return;
    }

    res.json({
      ok: true,
      order: formatOrderRow(updatedOrder, { hideOtp: role !== 'superadmin' }),
    });
  });

  // Update order operational status / route_stage (cannot bypass OTP to mark entregado)
  app.patch('/api/orders/:reference/status', requireAuth, (req, res) => {
    const user = req.user;
    const role = canonicalRole(user.role);
    const reference = String(req.params.reference || '').trim();
    const order = db
      .prepare('SELECT * FROM orders WHERE reference = ? LIMIT 1')
      .get(reference);
    if (!order) {
      res.status(404).json({ ok: false, error: 'Pedido no encontrado.' });
      return;
    }

    const body = req.body || {};
    const requestedStatus = typeof body.status === 'string' ? body.status.trim().toLowerCase() : '';
    const requestedStage = typeof body.route_stage === 'string' ? body.route_stage.trim().slice(0, 60) : '';
    const requestedPaymentStatus =
      typeof body.payment_status === 'string' ? body.payment_status.trim().toLowerCase() : '';

    if (requestedStatus === 'entregado' && role !== 'superadmin') {
      res.status(400).json({
        ok: false,
        error: 'Para cerrar un pedido como entregado debes validar el PIN OTP en /confirm-delivery.',
      });
      return;
    }

    const allowedStatuses = new Set([
      'pendiente_despacho',
      'en_camino',
      'entregado',
      'cancelado',
    ]);
    const nextStatus =
      requestedStatus && allowedStatuses.has(requestedStatus)
        ? requestedStatus
        : order.status;

    if (role === 'buyer') {
      res.status(403).json({
        ok: false,
        error: 'No tienes permisos para modificar el estado logístico de este pedido.',
      });
      return;
    }

    if (role === 'courier') {
      if (order.courier_id && order.courier_id !== user.id) {
        res.status(403).json({
          ok: false,
          error: 'Este pedido está asignado a otro mandadero.',
        });
        return;
      }
      if (nextStatus === 'cancelado') {
        res.status(403).json({
          ok: false,
          error: 'Solo la Torre de Control puede cancelar un pedido.',
        });
        return;
      }
    }

    if (role === 'owner') {
      const splitMatch = db
        .prepare('SELECT id FROM order_merchant_splits WHERE order_id = ? AND business_id = ? LIMIT 1')
        .get(order.id, user.merchant_id || '');
      if (order.business_id !== user.merchant_id && !splitMatch) {
        res.status(403).json({
          ok: false,
          error: 'No puedes actualizar pedidos de otro comercio.',
        });
        return;
      }
    }

    if (order.status === 'entregado' && role !== 'superadmin') {
      res.status(409).json({
        ok: false,
        error: 'El pedido ya fue entregado y no admite cambios posteriores.',
      });
      return;
    }

    const nextPaymentStatus =
      role === 'superadmin' && requestedPaymentStatus
        ? requestedPaymentStatus.slice(0, 40)
        : order.payment_status;
    const nextRouteStage = requestedStage || order.route_stage || null;
    const nowIso = new Date().toISOString();

    const updateOrderTx = db.transaction(() => {
      db.prepare(
        `UPDATE orders
         SET status = ?,
             route_stage = ?,
             payment_status = ?,
             courier_id = COALESCE(courier_id, ?)
         WHERE id = ?`,
      ).run(
        nextStatus,
        nextRouteStage,
        nextPaymentStatus,
        role === 'courier' ? user.id : null,
        order.id,
      );

      db.prepare(
        `UPDATE order_merchant_splits
         SET status = ?, payment_status = ?, updated_at = ?
         WHERE order_id = ? AND status != 'entregado'`,
      ).run(nextStatus, nextPaymentStatus, nowIso, order.id);

      insertServerAuditLog(req, {
        action: 'ORDER_STATUS_UPDATE',
        entityType: 'order',
        entityId: reference,
        beforeData: {
          status: order.status,
          route_stage: order.route_stage,
          payment_status: order.payment_status,
        },
        afterData: {
          status: nextStatus,
          route_stage: nextRouteStage,
          payment_status: nextPaymentStatus,
        },
      });
    });

    updateOrderTx();
    const updated = db.prepare('SELECT * FROM orders WHERE id = ? LIMIT 1').get(order.id);
    res.json({
      ok: true,
      order: formatOrderRow(updated, { hideOtp: role !== 'superadmin' }),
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

    const nowIso = new Date().toISOString();
    const confirmTx = db.transaction(() => {
      db.prepare(
        `UPDATE orders
         SET status = 'entregado',
             route_stage = 'Entregado',
             payment_status = 'aprobado',
             cash_collected = COALESCE(?, cash_collected),
             courier_id = COALESCE(courier_id, ?)
         WHERE id = ? AND status != 'entregado'`,
      ).run(cashCollected, user.id, order.id);

      db.prepare(
        `UPDATE order_merchant_splits
         SET status = 'entregado', payment_status = 'aprobado', updated_at = ?
         WHERE order_id = ?`,
      ).run(nowIso, order.id);

      insertServerAuditLog(req, {
        action: 'ORDER_CONFIRM_DELIVERY',
        entityType: 'order',
        entityId: reference,
        beforeData: { status: order.status, payment_status: order.payment_status },
        afterData: { status: 'entregado', payment_status: 'aprobado', cash_collected: cashCollected },
      });
    });

    confirmTx();

    const updated = db.prepare('SELECT * FROM orders WHERE id = ? LIMIT 1').get(order.id);
    res.json({
      ok: true,
      order: formatOrderRow(updated, { hideOtp: true }),
    });
  });

  // ==================== COURIERS, WALLET & APPOINTMENTS (SQLITE SYNC) ====================
  function sanitizeCourierForClient(courierObj, walletBalanceCop = null) {
    if (!courierObj || typeof courierObj !== 'object') return null;
    const next = { ...courierObj };
    delete next.password;
    if (next.payoutAccount && typeof next.payoutAccount === 'object') {
      next.payoutAccount = maskBankAccountForClient(next.payoutAccount);
    }
    if (typeof next.cedula === 'string' && next.cedula.trim()) {
      next.cedula = maskSensitiveIdentifier(next.cedula);
    }
    if (typeof walletBalanceCop === 'number' && Number.isFinite(walletBalanceCop)) {
      next.creditBalanceCop = walletBalanceCop;
      next.saldoBilletera = walletBalanceCop;
    }
    return scrubEncryptedValuesDeep(next);
  }

  function encryptCourierSensitiveFields(record, existingRecord = null) {
    if (!record || typeof record !== 'object') return record;
    const next = { ...record };
    delete next.password;
    if (next.payoutAccount && typeof next.payoutAccount === 'object') {
      const prevAcc =
        existingRecord && typeof existingRecord.payoutAccount === 'object'
          ? existingRecord.payoutAccount
          : null;
      next.payoutAccount = {
        ...next.payoutAccount,
        accountNumber: preserveOrEncryptField(
          next.payoutAccount.accountNumber,
          prevAcc?.accountNumber,
        ),
        documentId: preserveOrEncryptField(
          next.payoutAccount.documentId,
          prevAcc?.documentId,
        ),
        ...(next.payoutAccount.llaveBreB || prevAcc?.llaveBreB
          ? {
              llaveBreB: preserveOrEncryptField(
                next.payoutAccount.llaveBreB || '',
                prevAcc?.llaveBreB,
              ),
            }
          : {}),
      };
    }
    if (typeof next.cedula === 'string' && next.cedula.trim()) {
      next.cedula = preserveOrEncryptField(next.cedula, existingRecord?.cedula);
    }
    return next;
  }

  app.get('/api/couriers', requireAuth, (req, res) => {
    const role = canonicalRole(req.user.role);
    const walletRows = db.prepare('SELECT courier_id, balance_cop FROM courier_wallets').all();
    const walletMap = new Map(walletRows.map((w) => [w.courier_id, Number(w.balance_cop || 0)]));

    let rows = [];
    if (role === 'superadmin') {
      rows = db.prepare('SELECT * FROM couriers ORDER BY updated_at DESC').all();
      // Sincronizar usuarios con rol courier que aún no tengan fila en couriers
      const courierUsers = db
        .prepare("SELECT id, name, email, phone, status, created_at FROM users WHERE role = 'courier'")
        .all();
      const existingIds = new Set(rows.map((r) => r.id));
      for (const cu of courierUsers) {
        if (!existingIds.has(cu.id)) {
          const fallback = {
            id: cu.id,
            nombre: cu.name || 'Mandadero ATENNTO',
            email: cu.email || '',
            telefono: cu.phone || '',
            coverageZones: ['urbano_centro'],
            transportMode: 'moto',
            status: cu.status === 'activo' ? 'activo' : 'pendiente_aprobacion',
            inService: false,
            docsVerified: false,
            createdAt: cu.created_at,
          };
          rows.push({
            id: cu.id,
            user_id: cu.id,
            data_json: JSON.stringify(fallback),
            status: fallback.status,
            in_service: 0,
            updated_at: cu.created_at,
          });
        }
      }
    } else if (role === 'courier') {
      rows = db
        .prepare('SELECT * FROM couriers WHERE id = ? OR user_id = ? LIMIT 1')
        .all(req.user.id, req.user.id);
      if (rows.length === 0) {
        const fallback = {
          id: req.user.id,
          nombre: req.user.name || 'Mandadero ATENNTO',
          email: req.user.email || '',
          telefono: req.user.phone || '',
          coverageZones: ['urbano_centro'],
          transportMode: 'moto',
          status: req.user.status === 'activo' ? 'activo' : 'pendiente_aprobacion',
          inService: false,
          docsVerified: false,
        };
        rows = [
          {
            id: req.user.id,
            user_id: req.user.id,
            data_json: JSON.stringify(fallback),
            status: fallback.status,
            in_service: 0,
            updated_at: new Date().toISOString(),
          },
        ];
      }
    } else {
      res.json({ ok: true, couriers: [] });
      return;
    }

    const couriers = [];
    for (const row of rows) {
      try {
        const parsed = JSON.parse(row.data_json);
        const payoutRow = db
          .prepare('SELECT * FROM courier_payout_accounts WHERE user_id = ? LIMIT 1')
          .get(row.user_id || row.id);
        if (payoutRow && !parsed.payoutAccount) {
          parsed.payoutAccount = {
            bank: payoutRow.bank,
            accountType: payoutRow.account_type || 'Billetera Digital',
            accountNumber: payoutRow.account_number_enc,
            holderName: payoutRow.holder_name,
            documentId: payoutRow.document_id_enc,
            ...(payoutRow.llave_bre_b_enc ? { llaveBreB: payoutRow.llave_bre_b_enc } : {}),
          };
        }
        const sanitized = sanitizeCourierForClient(
          {
            ...parsed,
            id: parsed.id || row.id,
            status: parsed.status || row.status,
            inService: Boolean(parsed.inService ?? row.in_service),
          },
          walletMap.has(row.id) ? walletMap.get(row.id) : null,
        );
        if (sanitized) couriers.push(sanitized);
      } catch {
        // skip invalid row
      }
    }

    res.json({ ok: true, couriers });
  });

  app.post('/api/couriers', requireAdmin, (req, res) => {
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const courierId =
      typeof body.id === 'string' && body.id.trim()
        ? body.id.trim().slice(0, 120)
        : `cour-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`;
    const nombre = typeof body.nombre === 'string' ? body.nombre.trim().slice(0, 120) : '';
    if (!nombre) {
      res.status(400).json({ ok: false, error: 'El nombre del mandadero es obligatorio.' });
      return;
    }

    const nowIso = new Date().toISOString();
    let savedCourier = null;

    const saveTx = db.transaction(() => {
      const existingRow = db
        .prepare('SELECT id, data_json FROM couriers WHERE id = ? LIMIT 1')
        .get(courierId);
      let existingObj = null;
      if (existingRow) {
        try {
          existingObj = JSON.parse(existingRow.data_json);
        } catch {
          existingObj = null;
        }
      }

      const merged = encryptCourierSensitiveFields(
        {
          ...(existingObj || {}),
          ...body,
          id: courierId,
          nombre,
          status: typeof body.status === 'string' ? body.status : existingObj?.status || 'activo',
          inService: Boolean(body.inService ?? existingObj?.inService ?? false),
        },
        existingObj,
      );

      const userExists = db
        .prepare('SELECT id FROM users WHERE id = ? LIMIT 1')
        .get(courierId);

      db.prepare(
        `INSERT INTO couriers (id, user_id, data_json, status, in_service, updated_at)
         VALUES (?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           data_json = excluded.data_json,
           status = excluded.status,
           in_service = excluded.in_service,
           updated_at = excluded.updated_at`,
      ).run(
        courierId,
        userExists ? courierId : null,
        JSON.stringify(merged),
        merged.status,
        merged.inService ? 1 : 0,
        nowIso,
      );

      insertServerAuditLog(req, {
        action: existingRow ? 'COURIER_UPDATE' : 'COURIER_CREATE',
        entityType: 'courier',
        entityId: courierId,
        beforeData: existingObj ? { status: existingObj.status } : null,
        afterData: { status: merged.status, nombre: merged.nombre },
      });

      const walletRow = db
        .prepare('SELECT balance_cop FROM courier_wallets WHERE courier_id = ? LIMIT 1')
        .get(courierId);
      savedCourier = sanitizeCourierForClient(
        merged,
        walletRow ? Number(walletRow.balance_cop || 0) : null,
      );
    });

    saveTx();
    res.status(201).json({ ok: true, courier: savedCourier });
  });

  app.patch('/api/couriers/:id', requireAuth, (req, res) => {
    const role = canonicalRole(req.user.role);
    const courierId = String(req.params.id || '').trim();
    if (!courierId) {
      res.status(400).json({ ok: false, error: 'ID de mandadero requerido.' });
      return;
    }

    if (role !== 'superadmin' && !(role === 'courier' && req.user.id === courierId)) {
      res.status(403).json({
        ok: false,
        error: 'No tienes permisos para actualizar este perfil de mandadero.',
      });
      return;
    }

    const patch = req.body && typeof req.body === 'object' ? req.body : {};
    const nowIso = new Date().toISOString();
    let updatedCourier = null;

    const patchTx = db.transaction(() => {
      const existingRow = db
        .prepare('SELECT id, user_id, data_json, status, in_service FROM couriers WHERE id = ? LIMIT 1')
        .get(courierId);
      let existingObj = null;
      if (existingRow) {
        try {
          existingObj = JSON.parse(existingRow.data_json);
        } catch {
          existingObj = null;
        }
      } else {
        const uRow = db
          .prepare('SELECT id, name, email, phone, status FROM users WHERE id = ? LIMIT 1')
          .get(courierId);
        existingObj = {
          id: courierId,
          nombre: uRow?.name || patch.nombre || 'Mandadero ATENNTO',
          email: uRow?.email || patch.email || '',
          telefono: uRow?.phone || patch.telefono || '',
          coverageZones: ['urbano_centro'],
          transportMode: 'moto',
          status: uRow?.status === 'activo' ? 'activo' : 'pendiente_aprobacion',
          inService: false,
          docsVerified: false,
        };
      }

      // Mandadero solo puede actualizar sus campos operativos (nunca auto-aprobarse ni alterar saldo/docsVerified)
      const allowedPatch =
        role === 'superadmin'
          ? patch
          : {
              ...(patch.inService !== undefined ? { inService: Boolean(patch.inService) } : {}),
              ...(typeof patch.transportMode === 'string' ? { transportMode: patch.transportMode } : {}),
              ...(Array.isArray(patch.coverageZones) ? { coverageZones: patch.coverageZones } : {}),
              ...(typeof patch.lat === 'number' ? { lat: patch.lat } : {}),
              ...(typeof patch.lng === 'number' ? { lng: patch.lng } : {}),
              ...(typeof patch.placa === 'string' ? { placa: patch.placa.slice(0, 20) } : {}),
              ...(Array.isArray(patch.gpsHistory) ? { gpsHistory: patch.gpsHistory.slice(-40) } : {}),
            };

      const merged = encryptCourierSensitiveFields(
        {
          ...existingObj,
          ...allowedPatch,
          id: courierId,
        },
        existingObj,
      );

      const userExists = db
        .prepare('SELECT id FROM users WHERE id = ? LIMIT 1')
        .get(courierId);

      db.prepare(
        `INSERT INTO couriers (id, user_id, data_json, status, in_service, updated_at)
         VALUES (?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           data_json = excluded.data_json,
           status = excluded.status,
           in_service = excluded.in_service,
           updated_at = excluded.updated_at`,
      ).run(
        courierId,
        existingRow?.user_id || (userExists ? courierId : null),
        JSON.stringify(merged),
        merged.status || 'pendiente_aprobacion',
        merged.inService ? 1 : 0,
        nowIso,
      );

      if (role === 'superadmin' && typeof merged.status === 'string' && userExists) {
        const userStatus =
          merged.status === 'activo' || merged.status === 'aprobado'
            ? 'activo'
            : merged.status === 'suspendido' || merged.status === 'rechazado'
              ? 'suspendido'
              : 'pendiente';
        db.prepare('UPDATE users SET status = ? WHERE id = ?').run(userStatus, courierId);
      }

      insertServerAuditLog(req, {
        action: 'COURIER_PATCH',
        entityType: 'courier',
        entityId: courierId,
        beforeData: {
          status: existingObj?.status,
          docsVerified: existingObj?.docsVerified,
          inService: existingObj?.inService,
        },
        afterData: {
          status: merged.status,
          docsVerified: merged.docsVerified,
          inService: merged.inService,
        },
      });

      const walletRow = db
        .prepare('SELECT balance_cop FROM courier_wallets WHERE courier_id = ? LIMIT 1')
        .get(courierId);
      updatedCourier = sanitizeCourierForClient(
        merged,
        walletRow ? Number(walletRow.balance_cop || 0) : null,
      );
    });

    patchTx();
    res.json({ ok: true, courier: updatedCourier });
  });

  // Wallet endpoints (GET /api/wallet & GET /api/couriers/:id/wallet & POST /api/wallet/transactions)
  function handleGetCourierWallet(req, res, targetCourierId) {
    const role = canonicalRole(req.user.role);
    if (role !== 'superadmin' && !(role === 'courier' && req.user.id === targetCourierId)) {
      res.status(403).json({
        ok: false,
        error: 'No tienes permisos para consultar esta billetera.',
      });
      return;
    }

    const walletRow = db
      .prepare('SELECT courier_id, balance_cop, updated_at FROM courier_wallets WHERE courier_id = ? LIMIT 1')
      .get(targetCourierId);
    const ledgerRows = db
      .prepare(
        'SELECT * FROM courier_wallet_ledger WHERE courier_id = ? ORDER BY id DESC LIMIT 150',
      )
      .all(targetCourierId);

    res.json({
      ok: true,
      courierId: targetCourierId,
      balanceCop: walletRow ? Number(walletRow.balance_cop || 0) : 0,
      updatedAt: walletRow?.updated_at || null,
      transactions: ledgerRows.map((l) => ({
        id: String(l.id),
        courierId: l.courier_id,
        reference: l.reference,
        type: l.type,
        amountCop: Number(l.amount_cop || 0),
        wompiTransactionId: l.wompi_transaction_id || null,
        createdAt: l.created_at,
      })),
    });
  }

  app.get('/api/wallet', requireAuth, (req, res) => {
    const role = canonicalRole(req.user.role);
    if (role === 'superadmin') {
      const wallets = db
        .prepare('SELECT courier_id, balance_cop, updated_at FROM courier_wallets ORDER BY updated_at DESC')
        .all();
      const ledgerRows = db
        .prepare('SELECT * FROM courier_wallet_ledger ORDER BY id DESC LIMIT 200')
        .all();
      res.json({
        ok: true,
        wallets: wallets.map((w) => ({
          courierId: w.courier_id,
          balanceCop: Number(w.balance_cop || 0),
          updatedAt: w.updated_at,
        })),
        transactions: ledgerRows.map((l) => ({
          id: String(l.id),
          courierId: l.courier_id,
          reference: l.reference,
          type: l.type,
          amountCop: Number(l.amount_cop || 0),
          wompiTransactionId: l.wompi_transaction_id || null,
          createdAt: l.created_at,
        })),
      });
      return;
    }
    if (role === 'courier') {
      handleGetCourierWallet(req, res, req.user.id);
      return;
    }
    res.json({ ok: true, wallets: [], transactions: [] });
  });

  app.get('/api/couriers/:id/wallet', requireAuth, (req, res) => {
    const targetId = String(req.params.id || '').trim();
    handleGetCourierWallet(req, res, targetId);
  });

  app.post('/api/wallet/transactions', requireAuth, (req, res) => {
    const role = canonicalRole(req.user.role);
    if (role !== 'superadmin' && role !== 'courier') {
      res.status(403).json({ ok: false, error: 'No autorizado para registrar movimientos de billetera.' });
      return;
    }
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const targetCourierId =
      role === 'superadmin' && typeof body.courierId === 'string' && body.courierId.trim()
        ? body.courierId.trim()
        : req.user.id;
    const rawType = typeof body.type === 'string' ? body.type.trim().toLowerCase() : '';
    const amountCop = Math.round(Number(body.amountCop || 0));

    if (!Number.isFinite(amountCop) || amountCop === 0 || Math.abs(amountCop) > 5000000) {
      res.status(400).json({ ok: false, error: 'Monto de movimiento inválido.' });
      return;
    }

    // Un mandadero solo puede solicitar retiros (débitos negativos) contra saldo disponible
    if (role === 'courier' && (rawType !== 'retiro' || amountCop > 0)) {
      res.status(403).json({
        ok: false,
        error: 'Los mandaderos solo pueden registrar solicitudes de retiro contra saldo disponible.',
      });
      return;
    }

    const txType = rawType || (amountCop > 0 ? 'ajuste_credito' : 'retiro');
    const reference =
      typeof body.reference === 'string' && body.reference.trim()
        ? body.reference.trim().slice(0, 120)
        : `AT-WAL-${targetCourierId.slice(0, 16)}-${Date.now()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
    const nowIso = new Date().toISOString();

    let nextBalance = 0;
    let insufficient = false;

    const walletTx = db.transaction(() => {
      const current = db
        .prepare('SELECT balance_cop FROM courier_wallets WHERE courier_id = ? LIMIT 1')
        .get(targetCourierId);
      const currentBal = current ? Number(current.balance_cop || 0) : 0;
      if (amountCop < 0 && currentBal + amountCop < 0) {
        insufficient = true;
        return;
      }
      const insertLedger = db
        .prepare(
          `INSERT OR IGNORE INTO courier_wallet_ledger (
             courier_id, reference, type, amount_cop, wompi_transaction_id, created_at
           ) VALUES (?, ?, ?, ?, NULL, ?)`,
        )
        .run(targetCourierId, reference, txType, amountCop, nowIso);

      if (insertLedger.changes === 1) {
        db.prepare(
          `INSERT INTO courier_wallets (courier_id, balance_cop, updated_at)
           VALUES (?, ?, ?)
           ON CONFLICT(courier_id) DO UPDATE SET
             balance_cop = courier_wallets.balance_cop + excluded.balance_cop,
             updated_at = excluded.updated_at`,
        ).run(targetCourierId, amountCop, nowIso);
      }
      const updated = db
        .prepare('SELECT balance_cop FROM courier_wallets WHERE courier_id = ? LIMIT 1')
        .get(targetCourierId);
      nextBalance = updated ? Number(updated.balance_cop || 0) : currentBal;

      insertServerAuditLog(req, {
        action: 'WALLET_TRANSACTION',
        entityType: 'courier_wallet',
        entityId: targetCourierId,
        beforeData: { balance_cop: currentBal },
        afterData: { balance_cop: nextBalance, type: txType, amount_cop: amountCop, reference },
      });
    });

    walletTx();

    if (insufficient) {
      res.status(400).json({ ok: false, error: 'Saldo insuficiente para completar el retiro.' });
      return;
    }

    res.status(201).json({
      ok: true,
      courierId: targetCourierId,
      reference,
      balanceCop: nextBalance,
    });
  });

  // Appointments SQLite CRUD (pago_en_local + anticipos Wompi)
  function formatAppointmentRow(row) {
    if (!row) return null;
    let meta = {};
    try {
      meta = row.metadata_json ? JSON.parse(row.metadata_json) : {};
    } catch {
      meta = {};
    }
    return {
      id: row.id,
      reference: row.reference || null,
      businessId: row.business_id,
      businessName: meta.businessName || '',
      serviceId: row.service_id,
      serviceName: row.service_name || '',
      serviceCategory: meta.serviceCategory || 'Servicios',
      durationMinutes: Number(meta.durationMinutes || 45),
      modality: row.modality === 'a_domicilio' ? 'a_domicilio' : 'en_local',
      date: row.appointment_date || '',
      startTime: row.start_time || '',
      endTime: meta.endTime || '',
      servicePriceCop: Number(row.service_price_cop || 0),
      travelExtraCop: Number(row.travel_extra_cop || 0),
      totalCop: Number(row.total_cop || 0),
      depositCop: Number(row.deposit_cop || 0),
      paymentMode: row.payment_mode || 'pago_en_local',
      paymentStatus: row.payment_status || 'pendiente',
      wompiReference: row.reference || undefined,
      wompiPaid: row.payment_status === 'pagado',
      zoneId: row.zone_id || undefined,
      zoneName: meta.zoneName || undefined,
      clientAddress: meta.clientAddress || undefined,
      clientReference: meta.clientReference || undefined,
      buyerId: row.buyer_id || meta.buyerId || undefined,
      clientName: row.client_name || '',
      clientPhone: row.client_phone || '',
      clientNotes: meta.clientNotes || undefined,
      status: row.status || 'pendiente_confirmacion',
      habeasDataAccepted: true,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  }

  app.get('/api/appointments', requireAuth, (req, res) => {
    const user = req.user;
    const role = canonicalRole(user.role);
    let rows = [];

    if (role === 'superadmin') {
      rows = db
        .prepare('SELECT * FROM appointments ORDER BY created_at DESC LIMIT 250')
        .all();
    } else if (role === 'owner') {
      const ownedIds = new Set();
      if (user.merchant_id) ownedIds.add(user.merchant_id);
      const merchantRows = db
        .prepare('SELECT id, data_json FROM merchants WHERE deleted_at IS NULL')
        .all();
      for (const mr of merchantRows) {
        try {
          const parsed = JSON.parse(mr.data_json);
          if (parsed && parsed.ownerId === user.id) ownedIds.add(mr.id);
        } catch {
          // ignore
        }
      }
      const list = Array.from(ownedIds);
      if (list.length === 0) {
        res.json({ ok: true, appointments: [] });
        return;
      }
      const placeholders = list.map(() => '?').join(', ');
      rows = db
        .prepare(
          `SELECT * FROM appointments WHERE business_id IN (${placeholders}) ORDER BY created_at DESC LIMIT 200`,
        )
        .all(...list);
    } else {
      const cleanUserPhone = normalizePhone(user.phone || '');
      const allCandidateRows = db
        .prepare('SELECT * FROM appointments WHERE buyer_id = ? OR client_phone != "" ORDER BY created_at DESC LIMIT 200')
        .all(user.id);
      rows = allCandidateRows.filter(
        (r) =>
          r.buyer_id === user.id ||
          (cleanUserPhone.length >= 7 && phonesMatch(r.client_phone || '', cleanUserPhone)),
      );
    }

    res.json({
      ok: true,
      appointments: rows.map((r) => formatAppointmentRow(r)),
    });
  });

  app.post('/api/appointments', orderRateLimiter, (req, res) => {
    const authUser = extractAuth(req);
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const businessId = typeof body.businessId === 'string' ? body.businessId.trim() : '';
    const serviceId = typeof body.serviceId === 'string' ? body.serviceId.trim() : '';
    const clientName = typeof body.clientName === 'string' ? body.clientName.trim().slice(0, 120) : '';
    const clientPhone = typeof body.clientPhone === 'string' ? body.clientPhone.trim().slice(0, 32) : '';
    const appointmentDate = typeof body.date === 'string' ? body.date.trim().slice(0, 20) : '';
    const startTime = typeof body.startTime === 'string' ? body.startTime.trim().slice(0, 10) : '';
    const modality = body.modality === 'a_domicilio' ? 'a_domicilio' : 'en_local';
    const paymentMode =
      body.paymentMode === 'anticipo_wompi' || body.paymentMode === 'pago_total_wompi'
        ? body.paymentMode
        : 'pago_en_local';

    if (!businessId || !serviceId || clientName.length < 2 || normalizePhone(clientPhone).length < 7) {
      res.status(400).json({
        ok: false,
        error: 'Completa comercio, servicio, nombre y WhatsApp para agendar la cita.',
      });
      return;
    }

    const merchantRow = db
      .prepare('SELECT id, data_json, status FROM merchants WHERE id = ? AND deleted_at IS NULL LIMIT 1')
      .get(businessId);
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
    const servicePriceCop = serviceObj
      ? parseCopPrice(serviceObj.precio)
      : Math.max(0, Math.round(Number(body.servicePriceCop || 0)));

    let travelExtraCop = 0;
    let resolvedZone = null;
    if (modality === 'a_domicilio') {
      resolvedZone = resolveCanonicalBookingHomeZone(body.zoneId || 'urbano');
      const customOverride = merchantObj.bookingConfig?.customZoneExtras?.[resolvedZone.id];
      const baseZoneFee =
        typeof customOverride === 'number' && Number.isFinite(customOverride) && customOverride >= 0
          ? Math.min(500000, Math.round(customOverride))
          : resolvedZone.extraCop;
      const serviceHomeFee = Math.max(
        0,
        Math.min(500000, Math.round(Number(serviceObj?.homeServiceExtraCop || 0))),
      );
      travelExtraCop = baseZoneFee + serviceHomeFee;
    }

    const totalCop = servicePriceCop + travelExtraCop;
    const depositCop =
      paymentMode === 'pago_en_local'
        ? 0
        : Math.max(0, Math.min(totalCop, Math.round(Number(body.depositCop || 0))));
    const appointmentId =
      typeof body.id === 'string' && body.id.trim()
        ? body.id.trim().slice(0, 120)
        : `apt-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`;
    const reference =
      typeof body.wompiReference === 'string' && body.wompiReference.trim()
        ? body.wompiReference.trim().slice(0, 120)
        : `ATN-LOCAL-${businessId.slice(0, 16)}-${Date.now()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;

    const nowIso = new Date().toISOString();
    const metadata = {
      businessName: merchantObj.nombre || body.businessName || businessId,
      serviceCategory: body.serviceCategory || serviceObj?.categoria || 'Servicios',
      durationMinutes: Number(body.durationMinutes || serviceObj?.durationMinutes || 45),
      endTime: typeof body.endTime === 'string' ? body.endTime.trim().slice(0, 10) : '',
      zoneName: resolvedZone?.name || body.zoneName || undefined,
      clientAddress: typeof body.clientAddress === 'string' ? body.clientAddress.trim().slice(0, 240) : undefined,
      clientReference: typeof body.clientReference === 'string' ? body.clientReference.trim().slice(0, 200) : undefined,
      clientNotes: typeof body.clientNotes === 'string' ? body.clientNotes.trim().slice(0, 400) : undefined,
      buyerId: authUser?.id || body.buyerId || undefined,
    };

    let createdRow = null;
    let slotTaken = false;

    const createAptTx = db.transaction(() => {
      if (appointmentDate && startTime) {
        const conflicting = db
          .prepare(
            `SELECT id FROM appointments
             WHERE business_id = ? AND appointment_date = ? AND start_time = ?
               AND status NOT IN ('cancelada', 'no_show') AND id != ?
             LIMIT 1`,
          )
          .get(businessId, appointmentDate, startTime, appointmentId);
        if (conflicting) {
          slotTaken = true;
          return;
        }
      }

      db.prepare(
        `INSERT INTO appointments (
           id, reference, business_id, service_id, service_name, modality, zone_id,
           client_name, client_phone, appointment_date, start_time,
           service_price_cop, travel_extra_cop, total_cop, deposit_cop,
           payment_mode, payment_status, status, buyer_id, metadata_json, created_at, updated_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pendiente', 'pendiente_confirmacion', ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           appointment_date = excluded.appointment_date,
           start_time = excluded.start_time,
           metadata_json = excluded.metadata_json,
           updated_at = excluded.updated_at`,
      ).run(
        appointmentId,
        reference,
        businessId,
        serviceId,
        String(serviceObj?.nombre || body.serviceName || serviceId).slice(0, 140),
        modality,
        resolvedZone?.id || null,
        clientName,
        clientPhone,
        appointmentDate,
        startTime,
        servicePriceCop,
        travelExtraCop,
        totalCop,
        depositCop,
        paymentMode,
        authUser?.id || null,
        JSON.stringify(metadata),
        nowIso,
        nowIso,
      );

      createdRow = db
        .prepare('SELECT * FROM appointments WHERE id = ? LIMIT 1')
        .get(appointmentId);
    });

    createAptTx();

    if (slotTaken) {
      res.status(409).json({
        ok: false,
        error: 'Ese horario acaba de ser reservado por otro cliente. Selecciona otro turno disponible.',
      });
      return;
    }

    res.status(201).json({
      ok: true,
      appointment: formatAppointmentRow(createdRow),
    });
  });

  app.patch('/api/appointments/:id', requireAuth, (req, res) => {
    const user = req.user;
    const role = canonicalRole(user.role);
    const appointmentId = String(req.params.id || '').trim();
    const existing = db
      .prepare('SELECT * FROM appointments WHERE id = ? LIMIT 1')
      .get(appointmentId);
    if (!existing) {
      res.status(404).json({ ok: false, error: 'Cita no encontrada.' });
      return;
    }

    const allowedStatuses = new Set([
      'pendiente_confirmacion',
      'confirmada',
      'en_atencion',
      'completada',
      'cancelada',
      'no_show',
      'reprogramada',
    ]);
    const nextStatus =
      typeof req.body?.status === 'string' && allowedStatuses.has(req.body.status.trim())
        ? req.body.status.trim()
        : existing.status;

    if (role === 'buyer') {
      const isOwnerOfApt =
        existing.buyer_id === user.id || phonesMatch(existing.client_phone || '', user.phone || '');
      if (!isOwnerOfApt || nextStatus !== 'cancelada') {
        res.status(403).json({
          ok: false,
          error: 'Solo puedes cancelar tus propias citas.',
        });
        return;
      }
    } else if (role === 'owner') {
      const merchantRow = db
        .prepare('SELECT id, data_json FROM merchants WHERE id = ? LIMIT 1')
        .get(existing.business_id);
      let mObj = {};
      try {
        mObj = merchantRow ? JSON.parse(merchantRow.data_json) : {};
      } catch {
        mObj = {};
      }
      if (user.merchant_id !== existing.business_id && mObj.ownerId !== user.id) {
        res.status(403).json({
          ok: false,
          error: 'No tienes permisos sobre las citas de otro comercio.',
        });
        return;
      }
    } else if (role !== 'superadmin') {
      res.status(403).json({ ok: false, error: 'No autorizado para actualizar citas.' });
      return;
    }

    const nowIso = new Date().toISOString();
    const updateAptTx = db.transaction(() => {
      db.prepare(
        'UPDATE appointments SET status = ?, updated_at = ? WHERE id = ?',
      ).run(nextStatus, nowIso, appointmentId);

      insertServerAuditLog(req, {
        action: 'APPOINTMENT_STATUS_UPDATE',
        entityType: 'appointment',
        entityId: appointmentId,
        beforeData: { status: existing.status },
        afterData: { status: nextStatus },
      });
    });
    updateAptTx();

    const updated = db
      .prepare('SELECT * FROM appointments WHERE id = ? LIMIT 1')
      .get(appointmentId);
    res.json({ ok: true, appointment: formatAppointmentRow(updated) });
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
        .prepare('SELECT id, data_json FROM merchants WHERE id = ? AND deleted_at IS NULL LIMIT 1')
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
        .prepare('SELECT id, data_json, status FROM merchants WHERE id = ? AND deleted_at IS NULL LIMIT 1')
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

  // Wompi server-to-server webhook with SHA-256 checksum verification, db.transaction(), and strict idempotency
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
    const idempotencyKey = txId
      ? `wompi:${txId}:${txStatus}`
      : `wompi-ref:${reference}:${txStatus}:${txAmountInCents}`;

    const nowIso = new Date().toISOString();
    let httpStatus = 200;
    let responsePayload = { ok: true };

    const processWebhookTx = db.transaction(() => {
      // Idempotencia estricta a nivel de tabla UNIQUE (wompi_processed_events)
      const existingEvent = db
        .prepare('SELECT id, flow_kind FROM wompi_processed_events WHERE idempotency_key = ? LIMIT 1')
        .get(idempotencyKey);
      if (existingEvent) {
        responsePayload = {
          ok: true,
          idempotentReplay: true,
          kind: existingEvent.flow_kind,
          reference,
          status: txStatus,
        };
        return;
      }

      // 1. Verificar si corresponde a una orden Carriel en `orders`
      const order = db
        .prepare('SELECT * FROM orders WHERE reference = ? LIMIT 1')
        .get(reference);

      if (order) {
        const expectedAmountInCents = Math.round(Number(order.total) * 100);
        if (txStatus === 'APPROVED' && txAmountInCents !== expectedAmountInCents) {
          db.prepare(
            `UPDATE orders
             SET payment_status = 'monto_discrepante', wompi_transaction_id = ?
             WHERE id = ? AND status != 'entregado'`,
          ).run(txId || null, order.id);
          db.prepare(
            `UPDATE order_merchant_splits
             SET payment_status = 'monto_discrepante', updated_at = ?
             WHERE order_id = ? AND status != 'entregado'`,
          ).run(nowIso, order.id);
          httpStatus = 409;
          responsePayload = {
            ok: false,
            error: 'El monto pagado en Wompi no coincide con el total autorizado en el servidor.',
          };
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

        // Guarda estricta: nunca sobrescribir un pedido ya entregado
        db.prepare(
          `UPDATE orders
           SET payment_status = ?, status = ?, wompi_transaction_id = ?
           WHERE id = ? AND status != 'entregado'`,
        ).run(nextPaymentStatus, nextOrderStatus, txId || order.wompi_transaction_id, order.id);

        db.prepare(
          `UPDATE order_merchant_splits
           SET payment_status = ?, status = ?, updated_at = ?
           WHERE order_id = ? AND status != 'entregado'`,
        ).run(nextPaymentStatus, nextOrderStatus, nowIso, order.id);

        db.prepare(
          `INSERT OR IGNORE INTO wompi_processed_events (
             wompi_transaction_id, idempotency_key, reference, event_status, flow_kind, processed_at_utc
           ) VALUES (?, ?, ?, ?, 'order', ?)`,
        ).run(txId || reference, idempotencyKey, reference, txStatus, nowIso);

        responsePayload = { ok: true, kind: 'order', reference, payment_status: nextPaymentStatus };
        return;
      }

      // 2. Verificar si corresponde a un Payment Intent (Plan, Auditoría, Recarga o Cita)
      const intent = db
        .prepare('SELECT * FROM payment_intents WHERE reference = ? LIMIT 1')
        .get(reference);

      if (!intent) {
        responsePayload = {
          ok: true,
          ignored: true,
          reason: 'Referencia no asociada a una orden ni intención de pago registrada.',
        };
        return;
      }

      const expectedIntentCents = Math.round(Number(intent.amount_cop) * 100);
      if (txStatus === 'APPROVED' && txAmountInCents !== expectedIntentCents) {
        db.prepare(
          `UPDATE payment_intents
           SET status = 'monto_discrepante', wompi_transaction_id = ?, updated_at = CURRENT_TIMESTAMP
           WHERE id = ? AND status != 'aprobado'`,
        ).run(txId || null, intent.id);
        httpStatus = 409;
        responsePayload = {
          ok: false,
          error: 'El monto pagado en Wompi no coincide con el monto oficial de la intención de pago.',
        };
        return;
      }

      if (txStatus === 'APPROVED') {
        const intentUpdate = db
          .prepare(
            `UPDATE payment_intents
             SET status = 'aprobado', wompi_transaction_id = ?, updated_at = CURRENT_TIMESTAMP
             WHERE id = ? AND status != 'aprobado'`,
          )
          .run(txId || intent.wompi_transaction_id, intent.id);

        const alreadyApplied = intentUpdate.changes === 0;
        if (!alreadyApplied) {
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
              .prepare(
                'SELECT id, data_json, status FROM merchants WHERE id = ? AND deleted_at IS NULL LIMIT 1',
              )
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
                `UPDATE merchants
                 SET data_json = ?, version = version + 1, updated_at = ?
                 WHERE id = ? AND deleted_at IS NULL`,
              ).run(JSON.stringify(merchantObj), nowIso, merchantRow.id);
            }
          } else if (intent.flow_type === 'recarga_mandadero') {
            const courierId = String(intentMeta.courierId || intent.entity_id || '').trim();
            const creditAmount = Math.max(0, Math.round(Number(intent.amount_cop) || 0));
            if (courierId && creditAmount > 0) {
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
        }

        db.prepare(
          `INSERT OR IGNORE INTO wompi_processed_events (
             wompi_transaction_id, idempotency_key, reference, event_status, flow_kind, processed_at_utc
           ) VALUES (?, ?, ?, ?, 'payment_intent', ?)`,
        ).run(txId || reference, idempotencyKey, reference, txStatus, nowIso);

        responsePayload = {
          ok: true,
          kind: 'payment_intent',
          reference,
          status: 'aprobado',
          idempotentReplay: alreadyApplied,
        };
        return;
      }

      if (txStatus === 'DECLINED' || txStatus === 'VOIDED' || txStatus === 'ERROR') {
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
          ).run(nowIso, reference);
        }

        db.prepare(
          `INSERT OR IGNORE INTO wompi_processed_events (
             wompi_transaction_id, idempotency_key, reference, event_status, flow_kind, processed_at_utc
           ) VALUES (?, ?, ?, ?, 'payment_intent', ?)`,
        ).run(txId || reference, idempotencyKey, reference, txStatus, nowIso);

        responsePayload = { ok: true, kind: 'payment_intent', reference, status: 'rechazado' };
        return;
      }

      responsePayload = { ok: true, kind: 'payment_intent', reference, status: intent.status };
    });

    processWebhookTx();
    res.status(httpStatus).json(responsePayload);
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

export function registerGracefulSqliteShutdown(db, server = null) {
  let shuttingDown = false;
  const shutdown = (signal) => {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log(`[ATENNTO] Señal ${signal} recibida: ejecutando wal_checkpoint(TRUNCATE) y cerrando SQLite...`);
    const finish = () => {
      try {
        db.pragma('wal_checkpoint(TRUNCATE)');
      } catch (err) {
        console.error('[ATENNTO] Error en wal_checkpoint(TRUNCATE):', err);
      }
      try {
        db.close();
      } catch (err) {
        console.error('[ATENNTO] Error al cerrar SQLite:', err);
      }
      process.exit(0);
    };
    if (server && typeof server.close === 'function') {
      server.close(() => finish());
      setTimeout(() => finish(), 4000).unref();
    } else {
      finish();
    }
  };
  process.once('SIGTERM', () => shutdown('SIGTERM'));
  process.once('SIGINT', () => shutdown('SIGINT'));
}

// Start standalone server when executed directly via `node server/index.js` or PM2
const isDirectRun =
  process.argv[1] &&
  path.resolve(process.argv[1]) === path.resolve(__filename);

if (isDirectRun) {
  const PORT = Number(process.env.PORT) || 3001;
  const { app, db } = createAtenntoApp();
  attachStaticProductionServing(app);

  const server = app.listen(PORT, '0.0.0.0', () => {
    console.log(`ATENNTO production server listening on http://0.0.0.0:${PORT}`);
  });
  registerGracefulSqliteShutdown(db, server);
}
