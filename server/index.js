import 'dotenv/config';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import express from 'express';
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

// Strong secret from process.env with safe in-memory fallback (never hardcoded)
const JWT_SECRET =
  process.env.JWT_SECRET && process.env.JWT_SECRET.trim().length >= 16
    ? process.env.JWT_SECRET.trim()
    : crypto.randomBytes(32).toString('hex');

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

function recordFailedAttempt(key) {
  const prev = loginAttemptsMap.get(key) || { count: 0, lockedUntil: 0 };
  const nextCount = prev.count + 1;
  const lockedUntil =
    nextCount >= MAX_ADMIN_FAILED_ATTEMPTS ? Date.now() + ADMIN_LOCKOUT_MS : 0;
  loginAttemptsMap.set(key, { count: nextCount, lockedUntil });
  return { count: nextCount, lockedUntil };
}

function clearFailedAttempts(key) {
  loginAttemptsMap.delete(key);
}

function initDatabase() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const db = new Database(DB_PATH);
  db.pragma('journal_mode = WAL');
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
  app.use(express.json({ limit: '15mb' }));

  // Verify CSRF origin/header when cookie authentication is used on mutating API calls
  function verifyCookieCsrf(req) {
    const method = req.method.toUpperCase();
    if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') {
      return true;
    }
    if (req.headers['x-requested-with']) return true;
    const origin = req.headers.origin;
    const host = String(req.headers['x-forwarded-host'] || req.headers.host || '')
      .split(',')[0]
      .trim()
      .toLowerCase();
    if (!origin || !host) return true;
    try {
      const originHost = new URL(origin).host.toLowerCase();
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
      const decoded = jwt.verify(token, JWT_SECRET);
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

  app.post('/api/auth/bootstrap-admin', async (req, res) => {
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
    if (password.length < 6) {
      res.status(400).json({
        ok: false,
        error: 'La contraseña maestra debe tener mínimo 6 caracteres.',
      });
      return;
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const nowIso = new Date().toISOString();
    const id = 'superadmin-atennto';

    db.prepare(
      `INSERT INTO users (id, role, name, email, phone, password_hash, merchant_id, status, created_at)
       VALUES (?, 'superadmin', ?, ?, ?, ?, NULL, 'activo', ?)`,
    ).run(id, name, email, phone, passwordHash, nowIso);

    db.prepare(
      `INSERT INTO app_meta (key, value, updated_at)
       VALUES ('system_initialized', 'true', ?)
       ON CONFLICT(key) DO UPDATE SET value = 'true', updated_at = excluded.updated_at`,
    ).run(nowIso);

    const createdUser = sanitizeUser(
      db.prepare('SELECT * FROM users WHERE id = ?').get(id),
    );
    const token = signUserToken(createdUser);
    setAuthCookie(req, res, token);

    res.status(201).json({
      ok: true,
      token,
      user: createdUser,
    });
  });

  app.post('/api/auth/register', async (req, res) => {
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
    const merchantId =
      typeof body.merchant_id === 'string' && body.merchant_id.trim()
        ? body.merchant_id.trim().slice(0, 120)
        : null;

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

    if (password.length < 6) {
      res.status(400).json({
        ok: false,
        error: 'La contraseña debe tener al menos 6 caracteres.',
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

  app.post('/api/auth/login', async (req, res) => {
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

  // ==================== MERCHANTS CRUD + IMPORT/EXPORT ====================
  app.get('/api/merchants', (req, res) => {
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
          merchants.push({
            ...parsed,
            id: parsed.id || row.id,
            publicStatus: parsed.publicStatus || row.status || 'activo',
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
        const record = { ...item, id: cleanId, publicStatus: status };
        const exists = checkExists.get(cleanId);
        upsertStmt.run(cleanId, JSON.stringify(record), status, nowIso);
        if (exists) {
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

    const id =
      typeof merchantInput.id === 'string' && merchantInput.id.trim().length > 0
        ? merchantInput.id.trim().slice(0, 120)
        : `biz-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`;

    const status =
      typeof merchantInput.publicStatus === 'string' &&
      merchantInput.publicStatus.trim()
        ? merchantInput.publicStatus.trim()
        : role === 'superadmin'
          ? 'activo'
          : 'pendiente_aprobacion';

    const record = {
      ...merchantInput,
      id,
      ownerId: merchantInput.ownerId || user.id,
      publicStatus: status,
    };

    const nowIso = new Date().toISOString();
    db.prepare(
      `INSERT INTO merchants (id, data_json, status, updated_at)
       VALUES (?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         data_json = excluded.data_json,
         status = excluded.status,
         updated_at = excluded.updated_at`,
    ).run(id, JSON.stringify(record), status, nowIso);

    if (role === 'owner' && !user.merchant_id) {
      db.prepare('UPDATE users SET merchant_id = ? WHERE id = ?').run(id, user.id);
    }

    res.status(201).json({
      ok: true,
      merchant: record,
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
    const patch =
      body.merchant && typeof body.merchant === 'object' ? body.merchant : body;

    const merged = {
      ...(existingObj || {}),
      ...patch,
      id: merchantId,
    };
    const nextStatus =
      typeof merged.publicStatus === 'string' && merged.publicStatus.trim()
        ? merged.publicStatus.trim()
        : existingRow?.status || 'activo';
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
      merchant: merged,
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

  // ==================== COCO AI (GEMINI + SQLITE CONTEXT) ====================
  async function handleCocoChat(req, res) {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey || !apiKey.trim()) {
      res.status(503).json({
        ok: false,
        error:
          'COCO necesita que la variable GEMINI_API_KEY esté configurada en el servidor.',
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
      res.status(400).json({
        ok: false,
        error: 'Escribe una pregunta para COCO.',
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
        res.status(502).json({
          ok: false,
          error:
            'COCO no pudo generar una respuesta en este momento. Intenta nuevamente.',
        });
        return;
      }

      res.json({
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
      const message =
        err instanceof Error ? err.message : 'Error consultando el servicio de IA.';
      res.status(status).json({
        ok: false,
        error: `No fue posible consultar a COCO: ${message}`,
      });
    }
  }

  app.post('/api/coco', handleCocoChat);
  app.post('/api/coco/chat', handleCocoChat);

  app.post('/api/coco/advisor', async (req, res) => {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey || !apiKey.trim()) {
      res.status(503).json({
        ok: false,
        error:
          'COCO Asesor requiere que GEMINI_API_KEY esté configurada en el servidor.',
      });
      return;
    }

    const body = req.body || {};
    if (typeof body.message !== 'string' || body.message.trim().length === 0) {
      res.status(400).json({
        ok: false,
        error: 'Escribe una consulta para COCO Asesor.',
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

    const contextJson = JSON.stringify(body.businessContext ?? {}, null, 2);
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
        res.status(502).json({
          ok: false,
          error: 'COCO Asesor no pudo responder en este momento.',
        });
        return;
      }
      res.json({ reply: parsed.reply, mood: parsed.mood });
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
      const message =
        err instanceof Error ? err.message : 'Error consultando COCO Asesor.';
      res.status(status).json({
        ok: false,
        error: `No fue posible consultar a COCO Asesor: ${message}`,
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
