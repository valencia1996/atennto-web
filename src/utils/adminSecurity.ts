export const AUTHORIZED_ADMIN_EMAIL = 'admin@atennto.co' as const;
export const SYSTEM_INITIALIZED_STORAGE_KEY = 'system_initialized' as const;
export const ADMIN_AUTH_STORAGE_KEY = 'atennto_admin_auth_v1';
export const ADMIN_LOCKOUT_STORAGE_KEY = 'atennto_admin_lockout_v1';
export const ADMIN_MAX_FAILED_ATTEMPTS = 3;
export const ADMIN_LOCKOUT_DURATION_MS = 10 * 60 * 1000; // 10 minutos
export const ADMIN_INACTIVITY_TIMEOUT_MS = 15 * 60 * 1000; // 15 minutos
export const ADMIN_MIN_PASSWORD_LENGTH = 8;

export type AdminAuthMode = 'modo_setup_inicial' | 'modo_login';

export type MasterAdminRole = 'SUPER_ADMIN';

export type AdminProfileRole =
  | 'OPERADOR_TORRE'
  | 'VERIFICADOR_COMERCIOS'
  | 'SOPORTE';

export const ADMIN_PROFILE_ROLE_META: Record<
  AdminProfileRole,
  {
    label: string;
    shortLabel: string;
    description: string;
    badgeClasses: string;
  }
> = {
  OPERADOR_TORRE: {
    label: 'OPERADOR_TORRE · Operador de Torre de Control',
    shortLabel: 'OPERADOR_TORRE',
    description:
      'Operación diaria de comercios, mandaderos Aquí Fue, despachos, mapa GPS y alertas.',
    badgeClasses: 'bg-[#1D3557]/10 text-[#1D3557] border-[#1D3557]/25',
  },
  VERIFICADOR_COMERCIOS: {
    label: 'VERIFICADOR_COMERCIOS · Auditoría y Comercios',
    shortLabel: 'VERIFICADOR_COMERCIOS',
    description:
      'Revisión documental KYB, aprobación de comercios, catálogos, citas y etiquetas diarias.',
    badgeClasses: 'bg-emerald-50 text-[#1B4332] border-emerald-200',
  },
  SOPORTE: {
    label: 'SOPORTE · Atención al Usuario y Pagos',
    shortLabel: 'SOPORTE',
    description:
      'Atención de PQRS, soporte a compradores/comercios y seguimiento de transacciones Wompi.',
    badgeClasses: 'bg-rose-50 text-[#6B1724] border-rose-200',
  },
};

export type AccessLevel = 'none' | 'read' | 'write';

export type AdminModule =
  | 'resumen'
  | 'comercios_datos'
  | 'comercios_kyb'
  | 'comercios_gps'
  | 'logistica_despachos'
  | 'logistica_mandaderos'
  | 'finanzas_volumen'
  | 'finanzas_wompi'
  | 'marketing_etiquetas'
  | 'marketing_push'
  | 'marketing_reputacion'
  | 'sistema_equipo_auditoria';

export type AdminPermissionsMap = Record<AdminModule, AccessLevel>;

export const ADMIN_MODULE_LIST: {
  id: AdminModule;
  section: 'resumen' | 'comercios' | 'logistica' | 'finanzas' | 'marketing' | 'sistema';
  label: string;
  shortLabel: string;
}[] = [
  { id: 'resumen', section: 'resumen', label: 'Resumen y KPIs', shortLabel: 'Resumen' },
  { id: 'comercios_datos', section: 'comercios', label: 'Comercios: Datos, Planes y Catálogo', shortLabel: 'Comercios' },
  { id: 'comercios_kyb', section: 'comercios', label: 'Comercios: Auditoría KYB', shortLabel: 'KYB' },
  { id: 'comercios_gps', section: 'comercios', label: 'Comercios: Calibración GPS', shortLabel: 'GPS' },
  { id: 'logistica_despachos', section: 'logistica', label: 'Logística: Despachos y Mapa Vivo', shortLabel: 'Despachos' },
  { id: 'logistica_mandaderos', section: 'logistica', label: 'Logística: Mandaderos y Seguridad', shortLabel: 'Mandaderos' },
  { id: 'finanzas_volumen', section: 'finanzas', label: 'Finanzas: Volumen y Liquidaciones', shortLabel: 'Volumen' },
  { id: 'finanzas_wompi', section: 'finanzas', label: 'Finanzas: Pasarela Wompi', shortLabel: 'Wompi' },
  { id: 'marketing_etiquetas', section: 'marketing', label: 'Marketing: Etiquetas Diarias', shortLabel: 'Etiquetas' },
  { id: 'marketing_push', section: 'marketing', label: 'Marketing: Notificaciones Push', shortLabel: 'Push' },
  { id: 'marketing_reputacion', section: 'marketing', label: 'Marketing: Reputación COCO', shortLabel: 'COCO' },
  { id: 'sistema_equipo_auditoria', section: 'sistema', label: 'Sistema: Equipo, Respaldos y Logs', shortLabel: 'Sistema' },
];

export const FULL_SUPERADMIN_PERMISSIONS: AdminPermissionsMap = {
  resumen: 'write',
  comercios_datos: 'write',
  comercios_kyb: 'write',
  comercios_gps: 'write',
  logistica_despachos: 'write',
  logistica_mandaderos: 'write',
  finanzas_volumen: 'write',
  finanzas_wompi: 'write',
  marketing_etiquetas: 'write',
  marketing_push: 'write',
  marketing_reputacion: 'write',
  sistema_equipo_auditoria: 'write',
};

export const DEFAULT_ROLE_PERMISSIONS: Record<AdminProfileRole, AdminPermissionsMap> = {
  OPERADOR_TORRE: {
    resumen: 'read',
    comercios_datos: 'write',
    comercios_kyb: 'read',
    comercios_gps: 'write',
    logistica_despachos: 'write',
    logistica_mandaderos: 'write',
    finanzas_volumen: 'read',
    finanzas_wompi: 'none',
    marketing_etiquetas: 'write',
    marketing_push: 'write',
    marketing_reputacion: 'write',
    sistema_equipo_auditoria: 'none',
  },
  VERIFICADOR_COMERCIOS: {
    resumen: 'read',
    comercios_datos: 'write',
    comercios_kyb: 'write',
    comercios_gps: 'write',
    logistica_despachos: 'none',
    logistica_mandaderos: 'read',
    finanzas_volumen: 'none',
    finanzas_wompi: 'none',
    marketing_etiquetas: 'write',
    marketing_push: 'none',
    marketing_reputacion: 'read',
    sistema_equipo_auditoria: 'none',
  },
  SOPORTE: {
    resumen: 'read',
    comercios_datos: 'read',
    comercios_kyb: 'read',
    comercios_gps: 'none',
    logistica_despachos: 'read',
    logistica_mandaderos: 'read',
    finanzas_volumen: 'read',
    finanzas_wompi: 'read',
    marketing_etiquetas: 'none',
    marketing_push: 'none',
    marketing_reputacion: 'write',
    sistema_equipo_auditoria: 'none',
  },
};

export function normalizePermissionsMap(
  raw: unknown,
  fallbackRole: AdminProfileRole,
): AdminPermissionsMap {
  const base = { ...DEFAULT_ROLE_PERMISSIONS[fallbackRole] };
  if (!raw || typeof raw !== 'object') return base;
  const record = raw as Record<string, unknown>;
  for (const mod of ADMIN_MODULE_LIST) {
    const val = record[mod.id];
    if (val === 'none' || val === 'read' || val === 'write') {
      base[mod.id] = val;
    }
  }
  return base;
}

export function canReadAdminModule(
  permissions: AdminPermissionsMap,
  moduleId: AdminModule,
): boolean {
  const level = permissions[moduleId];
  return level === 'read' || level === 'write';
}

export function canWriteAdminModule(
  permissions: AdminPermissionsMap,
  moduleId: AdminModule,
): boolean {
  return permissions[moduleId] === 'write';
}

export function getEffectiveAdminPermissions(
  adminAuth: AdminAuthState | undefined,
  adminEmail: string,
): {
  isMaster: boolean;
  roleLabel: string;
  permissions: AdminPermissionsMap;
} {
  if (
    !adminAuth ||
    (!adminAuth.system_initialized && !adminAuth.inicializado)
  ) {
    return {
      isMaster: true,
      roleLabel: 'SUPER_ADMIN',
      permissions: { ...FULL_SUPERADMIN_PERMISSIONS },
    };
  }
  const normalizedEmail = (adminEmail || '').trim().toLowerCase();
  const masterEmail = (
    adminAuth.masterAdmin?.email ||
    adminAuth.emailGerenteAutorizado ||
    AUTHORIZED_ADMIN_EMAIL
  )
    .trim()
    .toLowerCase();

  // Modo Demo o coincidencia directa con el titular maestro -> SUPER_ADMIN total
  if (
    !normalizedEmail ||
    normalizedEmail === masterEmail ||
    normalizedEmail === 'demo@atennto.co' ||
    normalizedEmail === AUTHORIZED_ADMIN_EMAIL
  ) {
    return {
      isMaster: true,
      roleLabel: 'SUPER_ADMIN',
      permissions: { ...FULL_SUPERADMIN_PERMISSIONS },
    };
  }

  // Solo degradar permisos si coincide explícitamente con un colaborador delegado en perfilesAdmin
  const matched = adminAuth.perfilesAdmin.find(
    (p) => p.email.trim().toLowerCase() === normalizedEmail,
  );
  if (matched) {
    return {
      isMaster: false,
      roleLabel: ADMIN_PROFILE_ROLE_META[matched.cargo].shortLabel,
      permissions: normalizePermissionsMap(matched.permissions, matched.cargo),
    };
  }

  // Cualquier sesión superadmin autenticada por el servidor sin perfil delegado es SUPER_ADMIN completo
  return {
    isMaster: true,
    roleLabel: 'SUPER_ADMIN',
    permissions: { ...FULL_SUPERADMIN_PERMISSIONS },
  };
}

export interface MasterAdminProfile {
  id: string;
  nombre: string;
  email: string;
  telefono: string;
  rol: MasterAdminRole;
  createdAt: number;
}

export interface AdminProfileRecord {
  id: string;
  nombre: string;
  email: string;
  telefono?: string;
  cargo: AdminProfileRole;
  permissions: AdminPermissionsMap;
  passwordHash: string;
  activo: boolean;
  createdAt: number;
  updatedAt?: number;
  createdBy: string;
}

export interface AdminAuthState {
  /** Bandera oficial de primer arranque del sistema (persistida también en localStorage['system_initialized']) */
  system_initialized: boolean;
  /** Correo principal del Super Administrador registrado durante el Protocolo de Activación Inicial */
  emailGerenteAutorizado: string;
  /** Perfil del Super Administrador maestro (SUPER_ADMIN) */
  masterAdmin?: MasterAdminProfile;
  passwordHash: string;
  inicializado: boolean;
  initializedAt?: number;
  passwordUpdatedAt?: number;
  /** Colección de equipo / staff de ATENNTO creada exclusivamente por el SUPER_ADMIN */
  perfilesAdmin: AdminProfileRecord[];
}

export interface AdminLockoutState {
  failedAttempts: number;
  lockedUntil: number;
}

function normalizeStaffRole(rawRole: unknown): AdminProfileRole {
  if (rawRole === 'OPERADOR_TORRE' || rawRole === 'VERIFICADOR_COMERCIOS' || rawRole === 'SOPORTE') {
    return rawRole;
  }
  if (rawRole === 'auditor_kyb') return 'VERIFICADOR_COMERCIOS';
  if (rawRole === 'soporte_financiero') return 'SOPORTE';
  return 'OPERADOR_TORRE';
}

export function normalizePhoneDigits(raw?: string): string {
  return (raw || '').replace(/\D/g, '');
}

export function getAdminAuthMode(auth: AdminAuthState): AdminAuthMode {
  return (auth.system_initialized || auth.inicializado) &&
    auth.passwordHash.trim().length > 0
    ? 'modo_login'
    : 'modo_setup_inicial';
}

export function isSystemInitialized(auth?: AdminAuthState): boolean {
  if (auth) {
    return getAdminAuthMode(auth) === 'modo_login';
  }
  return getAdminAuthMode(loadAdminAuthState()) === 'modo_login';
}

export function buildEmptyAdminAuthState(): AdminAuthState {
  return {
    system_initialized: false,
    emailGerenteAutorizado: '',
    masterAdmin: undefined,
    passwordHash: '',
    inicializado: false,
    perfilesAdmin: [],
  };
}

function normalizeAdminProfiles(
  rawProfiles: unknown,
  masterEmail: string,
): AdminProfileRecord[] {
  if (!Array.isArray(rawProfiles)) return [];
  const seenKeys = new Set<string>();
  if (masterEmail) seenKeys.add(masterEmail.toLowerCase());
  const cleaned: AdminProfileRecord[] = [];

  for (const entry of rawProfiles) {
    if (!entry || typeof entry !== 'object') continue;
    const item = entry as Partial<AdminProfileRecord>;
    const email =
      typeof item.email === 'string' ? item.email.trim().toLowerCase() : '';
    const telefono =
      typeof item.telefono === 'string' && item.telefono.trim().length > 0
        ? item.telefono.trim()
        : undefined;
    const nombre = typeof item.nombre === 'string' ? item.nombre.trim() : '';
    const passwordHash =
      typeof item.passwordHash === 'string' ? item.passwordHash.trim() : '';
    const primaryKey = email || normalizePhoneDigits(telefono);
    if (!primaryKey || !nombre || !passwordHash || seenKeys.has(primaryKey)) {
      continue;
    }
    seenKeys.add(primaryKey);
    const normalizedCargo = normalizeStaffRole(item.cargo);
    cleaned.push({
      id:
        typeof item.id === 'string' && item.id.trim().length > 0
          ? item.id.trim()
          : `staff-${Date.now()}-${cleaned.length}`,
      nombre,
      email,
      telefono,
      cargo: normalizedCargo,
      permissions: normalizePermissionsMap(item.permissions, normalizedCargo),
      passwordHash,
      activo: item.activo !== false,
      createdAt:
        typeof item.createdAt === 'number' && Number.isFinite(item.createdAt)
          ? item.createdAt
          : Date.now(),
      updatedAt:
        typeof item.updatedAt === 'number' && Number.isFinite(item.updatedAt)
          ? item.updatedAt
          : undefined,
      createdBy:
        typeof item.createdBy === 'string' && item.createdBy.trim().length > 0
          ? item.createdBy.trim()
          : masterEmail || AUTHORIZED_ADMIN_EMAIL,
    });
  }

  return cleaned;
}

export function persistAdminAuthState(state: AdminAuthState): AdminAuthState {
  const cleanHash = state.passwordHash.trim();
  const isInit = Boolean(state.system_initialized || state.inicializado) && cleanHash.length > 0;
  const masterEmail = (
    state.masterAdmin?.email ||
    state.emailGerenteAutorizado ||
    ''
  )
    .trim()
    .toLowerCase();

  const sanitized: AdminAuthState = {
    system_initialized: isInit,
    emailGerenteAutorizado: isInit ? masterEmail : '',
    masterAdmin:
      isInit && state.masterAdmin
        ? {
            id: state.masterAdmin.id || 'superadmin-atennto',
            nombre: state.masterAdmin.nombre.trim(),
            email: masterEmail,
            telefono: state.masterAdmin.telefono.trim(),
            rol: 'SUPER_ADMIN',
            createdAt: state.masterAdmin.createdAt || state.initializedAt || Date.now(),
          }
        : isInit && masterEmail
          ? {
              id: 'superadmin-atennto',
              nombre: 'Super Administrador ATENNTO',
              email: masterEmail,
              telefono: '',
              rol: 'SUPER_ADMIN',
              createdAt: state.initializedAt || Date.now(),
            }
          : undefined,
    passwordHash: isInit ? cleanHash : '',
    inicializado: isInit,
    initializedAt: isInit ? state.initializedAt || Date.now() : undefined,
    passwordUpdatedAt: state.passwordUpdatedAt,
    perfilesAdmin: normalizeAdminProfiles(state.perfilesAdmin, masterEmail),
  };

  try {
    window.localStorage.setItem(
      ADMIN_AUTH_STORAGE_KEY,
      JSON.stringify(sanitized),
    );
    window.localStorage.setItem(
      SYSTEM_INITIALIZED_STORAGE_KEY,
      sanitized.system_initialized ? 'true' : 'false',
    );
  } catch {
    // Ignore storage errors
  }
  return sanitized;
}

export function loadAdminAuthState(): AdminAuthState {
  try {
    const raw = window.localStorage.getItem(ADMIN_AUTH_STORAGE_KEY);
    if (!raw) {
      try {
        if (window.localStorage.getItem(SYSTEM_INITIALIZED_STORAGE_KEY) === null) {
          window.localStorage.setItem(SYSTEM_INITIALIZED_STORAGE_KEY, 'false');
        }
      } catch {
        // Ignore
      }
      return buildEmptyAdminAuthState();
    }
    const parsed = JSON.parse(raw) as Partial<AdminAuthState> | null;
    if (!parsed || typeof parsed !== 'object') {
      return buildEmptyAdminAuthState();
    }
    const passwordHash =
      typeof parsed.passwordHash === 'string' ? parsed.passwordHash.trim() : '';
    const isInit =
      Boolean(parsed.system_initialized || parsed.inicializado) &&
      passwordHash.length > 0;
    const masterEmail = (
      parsed.masterAdmin?.email ||
      parsed.emailGerenteAutorizado ||
      ''
    )
      .trim()
      .toLowerCase();

    if (!isInit) {
      return buildEmptyAdminAuthState();
    }

    const masterAdmin: MasterAdminProfile = {
      id: parsed.masterAdmin?.id || 'superadmin-atennto',
      nombre:
        typeof parsed.masterAdmin?.nombre === 'string' &&
        parsed.masterAdmin.nombre.trim().length > 0
          ? parsed.masterAdmin.nombre.trim()
          : 'Super Administrador ATENNTO',
      email: masterEmail || AUTHORIZED_ADMIN_EMAIL,
      telefono:
        typeof parsed.masterAdmin?.telefono === 'string'
          ? parsed.masterAdmin.telefono.trim()
          : '',
      rol: 'SUPER_ADMIN',
      createdAt:
        typeof parsed.masterAdmin?.createdAt === 'number' &&
        Number.isFinite(parsed.masterAdmin.createdAt)
          ? parsed.masterAdmin.createdAt
          : parsed.initializedAt || Date.now(),
    };

    return {
      system_initialized: true,
      emailGerenteAutorizado: masterAdmin.email,
      masterAdmin,
      passwordHash,
      inicializado: true,
      initializedAt:
        typeof parsed.initializedAt === 'number' &&
        Number.isFinite(parsed.initializedAt)
          ? parsed.initializedAt
          : masterAdmin.createdAt,
      passwordUpdatedAt:
        typeof parsed.passwordUpdatedAt === 'number' &&
        Number.isFinite(parsed.passwordUpdatedAt)
          ? parsed.passwordUpdatedAt
          : undefined,
      perfilesAdmin: normalizeAdminProfiles(
        parsed.perfilesAdmin,
        masterAdmin.email,
      ),
    };
  } catch {
    return buildEmptyAdminAuthState();
  }
}

export function saveInitialAdminAuthState(input: {
  nombre: string;
  email: string;
  telefono: string;
  passwordHash: string;
}): { ok: true; state: AdminAuthState } | { ok: false; error: string } {
  const existing = loadAdminAuthState();
  if (getAdminAuthMode(existing) === 'modo_login') {
    return {
      ok: false,
      error:
        'La Torre de Control ya fue inicializada. El protocolo de registro inicial está bloqueado de forma irreversible.',
    };
  }

  const cleanName = input.nombre.trim();
  const normalizedEmail = input.email.trim().toLowerCase();
  const cleanPhone = input.telefono.trim();
  const cleanHash = input.passwordHash.trim();

  if (cleanName.length < 3) {
    return {
      ok: false,
      error: 'Ingresa el nombre completo del Super Administrador (mínimo 3 caracteres).',
    };
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
    return {
      ok: false,
      error: 'Ingresa un correo institucional o principal válido.',
    };
  }
  if (normalizePhoneDigits(cleanPhone).length < 7) {
    return {
      ok: false,
      error: 'Ingresa un teléfono de contacto válido.',
    };
  }
  if (!cleanHash) {
    return {
      ok: false,
      error: 'No se pudo generar el hash criptográfico de la contraseña.',
    };
  }

  const now = Date.now();
  const nextState = persistAdminAuthState({
    system_initialized: true,
    emailGerenteAutorizado: normalizedEmail,
    masterAdmin: {
      id: 'superadmin-atennto',
      nombre: cleanName,
      email: normalizedEmail,
      telefono: cleanPhone,
      rol: 'SUPER_ADMIN',
      createdAt: now,
    },
    passwordHash: cleanHash,
    inicializado: true,
    initializedAt: now,
    perfilesAdmin: [],
  });
  return { ok: true, state: nextState };
}

export function matchesMasterAdminIdentifier(
  auth: AdminAuthState,
  rawIdentifier: string,
): boolean {
  if (!auth.system_initialized || !auth.passwordHash) return false;
  const trimmed = rawIdentifier.trim();
  const normalized = trimmed.toLowerCase();
  const digits = normalizePhoneDigits(trimmed);

  const masterEmail = (
    auth.masterAdmin?.email || auth.emailGerenteAutorizado || ''
  )
    .trim()
    .toLowerCase();
  if (masterEmail && normalized === masterEmail) return true;

  const masterDigits = normalizePhoneDigits(auth.masterAdmin?.telefono);
  if (digits.length >= 7 && masterDigits.length >= 7) {
    if (
      digits === masterDigits ||
      digits.endsWith(masterDigits.slice(-10)) ||
      masterDigits.endsWith(digits.slice(-10))
    ) {
      return true;
    }
  }
  return false;
}

export function findStaffProfileByIdentifier(
  auth: AdminAuthState,
  rawIdentifier: string,
): AdminProfileRecord | undefined {
  const trimmed = rawIdentifier.trim();
  const normalized = trimmed.toLowerCase();
  const digits = normalizePhoneDigits(trimmed);

  return auth.perfilesAdmin.find((profile) => {
    if (profile.email && profile.email.toLowerCase() === normalized) {
      return true;
    }
    const staffDigits = normalizePhoneDigits(profile.telefono);
    if (digits.length >= 7 && staffDigits.length >= 7) {
      return (
        digits === staffDigits ||
        digits.endsWith(staffDigits.slice(-10)) ||
        staffDigits.endsWith(digits.slice(-10))
      );
    }
    return false;
  });
}

export function updateMasterAdminPasswordHash(
  newPasswordHash: string,
): { ok: true; state: AdminAuthState } | { ok: false; error: string } {
  const existing = loadAdminAuthState();
  if (getAdminAuthMode(existing) !== 'modo_login') {
    return {
      ok: false,
      error: 'La Torre de Control aún no ha sido inicializada.',
    };
  }
  const cleanHash = newPasswordHash.trim();
  if (!cleanHash) {
    return { ok: false, error: 'Hash de contraseña inválido.' };
  }
  const nextState = persistAdminAuthState({
    ...existing,
    passwordHash: cleanHash,
    passwordUpdatedAt: Date.now(),
  });
  return { ok: true, state: nextState };
}

export function createDelegatedAdminProfile(input: {
  nombre: string;
  email?: string;
  telefono?: string;
  cargo: AdminProfileRole;
  permissions?: AdminPermissionsMap;
  passwordHash: string;
  createdBy: string;
}):
  | { ok: true; state: AdminAuthState; profile: AdminProfileRecord }
  | { ok: false; error: string } {
  const existing = loadAdminAuthState();
  const normalizedEmail = (input.email || '').trim().toLowerCase();
  const cleanPhone = (input.telefono || '').trim();
  const phoneDigits = normalizePhoneDigits(cleanPhone);
  const cleanName = input.nombre.trim();

  if (cleanName.length < 3) {
    return {
      ok: false,
      error: 'Ingresa el nombre completo del colaborador (mínimo 3 caracteres).',
    };
  }

  const hasValidEmail =
    normalizedEmail.length > 0 &&
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail);
  const hasValidPhone = phoneDigits.length >= 7;

  if (!hasValidEmail && !hasValidPhone) {
    return {
      ok: false,
      error:
        'Ingresa un correo electrónico válido o un número de celular (mínimo 7 dígitos) para el colaborador.',
    };
  }

  if (normalizedEmail && !hasValidEmail) {
    return {
      ok: false,
      error: 'El formato del correo electrónico no es válido.',
    };
  }

  const masterEmail = (
    existing.masterAdmin?.email || existing.emailGerenteAutorizado || ''
  ).toLowerCase();
  if (hasValidEmail && masterEmail && normalizedEmail === masterEmail) {
    return {
      ok: false,
      error:
        'Ese correo pertenece al Super Administrador principal y no puede duplicarse.',
    };
  }

  const duplicate = existing.perfilesAdmin.some((p) => {
    if (hasValidEmail && p.email && p.email.toLowerCase() === normalizedEmail) {
      return true;
    }
    if (hasValidPhone && p.telefono) {
      const pDigits = normalizePhoneDigits(p.telefono);
      if (pDigits.length >= 7 && pDigits.slice(-10) === phoneDigits.slice(-10)) {
        return true;
      }
    }
    return false;
  });

  if (duplicate) {
    return {
      ok: false,
      error:
        'Ya existe un miembro del equipo registrado con ese correo o número de celular.',
    };
  }

  const normalizedCargo = normalizeStaffRole(input.cargo);
  const profile: AdminProfileRecord = {
    id: `staff-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
    nombre: cleanName,
    email: hasValidEmail ? normalizedEmail : '',
    telefono: hasValidPhone ? cleanPhone : undefined,
    cargo: normalizedCargo,
    permissions: normalizePermissionsMap(input.permissions, normalizedCargo),
    passwordHash: input.passwordHash.trim(),
    activo: true,
    createdAt: Date.now(),
    createdBy: input.createdBy.trim() || masterEmail || AUTHORIZED_ADMIN_EMAIL,
  };

  const nextState = persistAdminAuthState({
    ...existing,
    perfilesAdmin: [profile, ...existing.perfilesAdmin],
  });
  return { ok: true, state: nextState, profile };
}

export function updateDelegatedAdminProfile(
  profileId: string,
  patch: Partial<
    Pick<
      AdminProfileRecord,
      'activo' | 'cargo' | 'permissions' | 'passwordHash' | 'nombre' | 'telefono'
    >
  >,
):
  | { ok: true; state: AdminAuthState; profile: AdminProfileRecord }
  | { ok: false; error: string } {
  const existing = loadAdminAuthState();
  const target = existing.perfilesAdmin.find((p) => p.id === profileId);
  if (!target) {
    return { ok: false, error: 'No se encontró el perfil del equipo.' };
  }
  const nextCargo = patch.cargo ? normalizeStaffRole(patch.cargo) : target.cargo;
  const nextPermissions = patch.permissions
    ? normalizePermissionsMap(patch.permissions, nextCargo)
    : patch.cargo && patch.cargo !== target.cargo
      ? { ...DEFAULT_ROLE_PERMISSIONS[nextCargo] }
      : target.permissions;
  const updated: AdminProfileRecord = {
    ...target,
    ...patch,
    cargo: nextCargo,
    permissions: nextPermissions,
    updatedAt: Date.now(),
  };
  const nextState = persistAdminAuthState({
    ...existing,
    perfilesAdmin: existing.perfilesAdmin.map((p) =>
      p.id === profileId ? updated : p,
    ),
  });
  return { ok: true, state: nextState, profile: updated };
}

export function deleteDelegatedAdminProfile(
  profileId: string,
):
  | { ok: true; state: AdminAuthState; removed: AdminProfileRecord }
  | { ok: false; error: string } {
  const existing = loadAdminAuthState();
  const removed = existing.perfilesAdmin.find((p) => p.id === profileId);
  if (!removed) {
    return { ok: false, error: 'No se encontró el perfil del equipo.' };
  }
  const nextState = persistAdminAuthState({
    ...existing,
    perfilesAdmin: existing.perfilesAdmin.filter((p) => p.id !== profileId),
  });
  return { ok: true, state: nextState, removed };
}

export function generateSecureTempPassword(length = 12): string {
  const charset = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789@#$%';
  const targetLen = Math.max(8, Math.min(32, length));
  if (
    typeof crypto !== 'undefined' &&
    typeof crypto.getRandomValues === 'function'
  ) {
    const randomBytes = new Uint32Array(targetLen);
    crypto.getRandomValues(randomBytes);
    return Array.from(randomBytes, (n) => charset[n % charset.length]).join('');
  }
  let out = '';
  for (let i = 0; i < targetLen; i += 1) {
    out += charset[Math.floor(Math.random() * charset.length)];
  }
  return out;
}

export function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

export function formatLockoutRemaining(lockedUntil: number): string {
  const remainingSec = Math.max(1, Math.ceil((lockedUntil - Date.now()) / 1000));
  const mins = Math.floor(remainingSec / 60);
  const secs = remainingSec % 60;
  if (mins > 0) {
    return `${mins} min ${secs.toString().padStart(2, '0')} s`;
  }
  return `${secs} s`;
}

export async function sha256Hex(value: string): Promise<string> {
  const input = String(value ?? '');
  if (
    typeof crypto !== 'undefined' &&
    crypto.subtle &&
    typeof TextEncoder !== 'undefined'
  ) {
    const bytes = new TextEncoder().encode(input);
    const digest = await crypto.subtle.digest('SHA-256', bytes);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  // Fallback determinístico únicamente si el entorno sin HTTPS bloquea crypto.subtle
  let hash = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return `fnv-${(hash >>> 0).toString(16).padStart(8, '0')}`;
}

export function getAdminLockoutState(): AdminLockoutState {
  try {
    const raw = window.localStorage.getItem(ADMIN_LOCKOUT_STORAGE_KEY);
    if (!raw) return { failedAttempts: 0, lockedUntil: 0 };
    const parsed = JSON.parse(raw) as Partial<AdminLockoutState>;
    const lockedUntil = Number(parsed.lockedUntil) || 0;
    if (lockedUntil > 0 && Date.now() >= lockedUntil) {
      resetAdminLockoutState();
      return { failedAttempts: 0, lockedUntil: 0 };
    }
    return {
      failedAttempts: Math.max(0, Number(parsed.failedAttempts) || 0),
      lockedUntil,
    };
  } catch {
    return { failedAttempts: 0, lockedUntil: 0 };
  }
}

export function recordAdminFailedAttempt(): AdminLockoutState {
  const current = getAdminLockoutState();
  const nextFailed = current.failedAttempts + 1;
  const nextState: AdminLockoutState =
    nextFailed >= ADMIN_MAX_FAILED_ATTEMPTS
      ? {
          failedAttempts: nextFailed,
          lockedUntil: Date.now() + ADMIN_LOCKOUT_DURATION_MS,
        }
      : {
          failedAttempts: nextFailed,
          lockedUntil: 0,
        };
  try {
    window.localStorage.setItem(
      ADMIN_LOCKOUT_STORAGE_KEY,
      JSON.stringify(nextState),
    );
  } catch {
    // Ignore storage errors
  }
  return nextState;
}

export function resetAdminLockoutState(): void {
  try {
    window.localStorage.removeItem(ADMIN_LOCKOUT_STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}

export interface MasterBackupValidationResult {
  ok: boolean;
  error?: string;
  data?: {
    businesses?: unknown[];
    orders?: unknown[];
    couriers?: unknown[];
    wompiConfig?: Record<string, unknown>;
    wompiTransactions?: unknown[];
    siteSettings?: Record<string, unknown>;
  };
}

export function validateMasterBackupJson(
  rawText: string,
): MasterBackupValidationResult {
  try {
    const parsed = JSON.parse(rawText) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object') {
      return { ok: false, error: 'El archivo JSON no contiene un objeto válido.' };
    }
    const payload = (
      parsed.data && typeof parsed.data === 'object' ? parsed.data : parsed
    ) as Record<string, unknown>;

    const businesses = Array.isArray(payload.businesses)
      ? payload.businesses
      : Array.isArray(payload.comercios)
        ? payload.comercios
        : undefined;
    const orders = Array.isArray(payload.orders)
      ? payload.orders
      : Array.isArray(payload.ordenes)
        ? payload.ordenes
        : undefined;
    const couriers = Array.isArray(payload.couriers)
      ? payload.couriers
      : Array.isArray(payload.mandaderos)
        ? payload.mandaderos
        : undefined;
    const wompiConfig =
      payload.wompiConfig && typeof payload.wompiConfig === 'object'
        ? (payload.wompiConfig as Record<string, unknown>)
        : payload.configuracion && typeof payload.configuracion === 'object'
          ? (payload.configuracion as Record<string, unknown>)
          : undefined;
    const wompiTransactions = Array.isArray(payload.wompiTransactions)
      ? payload.wompiTransactions
      : Array.isArray(payload.transacciones)
        ? payload.transacciones
        : undefined;
    const siteSettings =
      payload.siteSettings && typeof payload.siteSettings === 'object'
        ? (payload.siteSettings as Record<string, unknown>)
        : payload.galeriaPortada && typeof payload.galeriaPortada === 'object'
          ? ({ homeGalleries: payload.galeriaPortada } as Record<string, unknown>)
          : undefined;

    if (
      !businesses &&
      !orders &&
      !couriers &&
      !wompiConfig &&
      !wompiTransactions &&
      !siteSettings
    ) {
      return {
        ok: false,
        error:
          'El archivo JSON no tiene secciones reconocidas de ATENNTO (businesses/comercios, orders/ordenes, couriers/mandaderos, wompiConfig o siteSettings).',
      };
    }

    return {
      ok: true,
      data: {
        businesses,
        orders,
        couriers,
        wompiConfig,
        wompiTransactions,
        siteSettings,
      },
    };
  } catch {
    return {
      ok: false,
      error: 'Archivo JSON inválido o dañado. Verifica la sintaxis antes de cargar.',
    };
  }
}
