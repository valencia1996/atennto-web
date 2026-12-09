import { useMemo, useState, type FormEvent } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  PauseCircle,
  PlayCircle,
  RefreshCw,
  Search,
  Shield,
  ShieldCheck,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react';
import {
  ADMIN_MIN_PASSWORD_LENGTH,
  ADMIN_MODULE_LIST,
  ADMIN_PROFILE_ROLE_META,
  AUTHORIZED_ADMIN_EMAIL,
  DEFAULT_ROLE_PERMISSIONS,
  generateSecureTempPassword,
  normalizePermissionsMap,
  type AccessLevel,
  type AdminAuthState,
  type AdminModule,
  type AdminPermissionsMap,
  type AdminProfileRecord,
  type AdminProfileRole,
} from '../utils/adminSecurity';

type ProfileStatusFilter = 'todos' | 'activos' | 'suspendidos';

const ACCESS_LEVEL_OPTIONS: { value: AccessLevel; label: string; activeCls: string }[] = [
  { value: 'none', label: 'Sin acceso', activeCls: 'bg-slate-700 text-white border-slate-700' },
  { value: 'read', label: 'Lectura', activeCls: 'bg-[#1D3557] text-white border-[#1D3557]' },
  { value: 'write', label: 'Edición', activeCls: 'bg-[#1B4332] text-white border-[#1B4332]' },
];

interface ControlTowerSecurityTabProps {
  adminName: string;
  adminEmail: string;
  adminAuth: AdminAuthState;
  onUpdateCurrentAdminPassword: (payload: {
    currentPassword: string;
    newPassword: string;
    confirmPassword: string;
  }) => Promise<{ ok: boolean; error?: string; message?: string }>;
  onCreateAdminProfile: (payload: {
    nombre: string;
    email: string;
    telefono?: string;
    cargo: AdminProfileRole;
    permissions?: AdminPermissionsMap;
    password: string;
  }) => Promise<{
    ok: boolean;
    error?: string;
    profile?: AdminProfileRecord;
  }>;
  onUpdateAdminProfilePermissions?: (
    profileId: string,
    permissions: AdminPermissionsMap,
  ) => void;
  onToggleAdminProfileActive: (profileId: string, active: boolean) => void;
  onResetAdminProfilePassword: (
    profileId: string,
    newPassword: string,
  ) => Promise<{ ok: boolean; error?: string }>;
  onDeleteAdminProfile: (profileId: string) => void;
  onNotify: (msg: string) => void;
}

const DATE_FMT = new Intl.DateTimeFormat('es-CO', {
  day: '2-digit',
  month: 'short',
  year: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
});

function formatDate(ts?: number): string {
  if (!ts || !Number.isFinite(ts)) return 'Sin registro';
  try {
    return DATE_FMT.format(new Date(ts));
  } catch {
    return 'Sin registro';
  }
}

export function ControlTowerSecurityTab({
  adminName,
  adminEmail,
  adminAuth,
  onUpdateCurrentAdminPassword,
  onCreateAdminProfile,
  onUpdateAdminProfilePermissions,
  onToggleAdminProfileActive,
  onResetAdminProfilePassword,
  onDeleteAdminProfile,
  onNotify,
}: ControlTowerSecurityTabProps) {
  const masterEmail = (
    adminAuth.masterAdmin?.email ||
    adminAuth.emailGerenteAutorizado ||
    AUTHORIZED_ADMIN_EMAIL
  )
    .trim()
    .toLowerCase();
  const masterDisplayName =
    adminAuth.masterAdmin?.nombre || 'Super Administrador ATENNTO';

  const isMasterGerente =
    adminEmail.trim().toLowerCase() === masterEmail;

  // Estado: Actualizar contraseña de la sesión actual
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [showPwdFields, setShowPwdFields] = useState(false);
  const [pwdSaving, setPwdSaving] = useState(false);
  const [pwdFeedback, setPwdFeedback] = useState<{
    tone: 'success' | 'error';
    text: string;
  } | null>(null);

  // Estado: Crear nuevo miembro del equipo / staff
  const [profileName, setProfileName] = useState('');
  const [profileEmail, setProfileEmail] = useState('');
  const [profilePhone, setProfilePhone] = useState('');
  const [profileRole, setProfileRole] =
    useState<AdminProfileRole>('OPERADOR_TORRE');
  const [profilePermissions, setProfilePermissions] =
    useState<AdminPermissionsMap>(() => ({
      ...DEFAULT_ROLE_PERMISSIONS.OPERADOR_TORRE,
    }));
  const [showCreateMatrix, setShowCreateMatrix] = useState(false);
  const [profilePassword, setProfilePassword] = useState('');
  const [profileConfirmPassword, setProfileConfirmPassword] = useState('');
  const [showNewProfilePwd, setShowNewProfilePwd] = useState(false);
  const [creatingProfile, setCreatingProfile] = useState(false);
  const [profileFormError, setProfileFormError] = useState<string | null>(null);

  // Filtros de la lista de perfiles delegados
  const [statusFilter, setStatusFilter] =
    useState<ProfileStatusFilter>('todos');
  const [searchQuery, setSearchQuery] = useState('');

  // Credenciales recién generadas o restablecidas (solo en memoria temporal para copiar/entregar una vez)
  const [issuedCredentials, setIssuedCredentials] = useState<{
    actionLabel: string;
    nombre: string;
    email: string;
    cargoLabel: string;
    password: string;
  } | null>(null);
  const [copiedCreds, setCopiedCreds] = useState(false);

  // Estado inline por perfil (permisos RBAC, restablecer contraseña o confirmar eliminación)
  const [rbacTargetId, setRbacTargetId] = useState<string | null>(null);
  const [rbacDraft, setRbacDraft] = useState<AdminPermissionsMap | null>(null);
  const [resetTargetId, setResetTargetId] = useState<string | null>(null);
  const [resetPasswordDraft, setResetPasswordDraft] = useState('');
  const [resetBusy, setResetBusy] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const profileStats = useMemo(() => {
    const list = adminAuth.perfilesAdmin;
    let activeCount = 0;
    let suspendedCount = 0;
    let subadminCount = 0;
    for (const p of list) {
      if (p.activo) activeCount += 1;
      else suspendedCount += 1;
      if (p.cargo === 'OPERADOR_TORRE') subadminCount += 1;
    }
    return {
      total: list.length,
      activeCount,
      suspendedCount,
      subadminCount,
    };
  }, [adminAuth.perfilesAdmin]);

  const filteredDelegatedProfiles = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return adminAuth.perfilesAdmin.filter((profile) => {
      if (statusFilter === 'activos' && !profile.activo) return false;
      if (statusFilter === 'suspendidos' && profile.activo) return false;
      if (!q) return true;
      const roleLabel = ADMIN_PROFILE_ROLE_META[profile.cargo].label.toLowerCase();
      return (
        profile.nombre.toLowerCase().includes(q) ||
        profile.email.toLowerCase().includes(q) ||
        (profile.telefono ?? '').toLowerCase().includes(q) ||
        roleLabel.includes(q)
      );
    });
  }, [adminAuth.perfilesAdmin, statusFilter, searchQuery]);

  const handlePasswordSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setPwdFeedback(null);

    if (!currentPassword) {
      setPwdFeedback({
        tone: 'error',
        text: 'Ingresa tu contraseña actual para validar el cambio.',
      });
      return;
    }
    if (newPassword.length < ADMIN_MIN_PASSWORD_LENGTH) {
      setPwdFeedback({
        tone: 'error',
        text: `La nueva contraseña debe tener mínimo ${ADMIN_MIN_PASSWORD_LENGTH} caracteres.`,
      });
      return;
    }
    if (newPassword !== confirmNewPassword) {
      setPwdFeedback({
        tone: 'error',
        text: 'La confirmación de la nueva contraseña no coincide.',
      });
      return;
    }
    if (newPassword === currentPassword) {
      setPwdFeedback({
        tone: 'error',
        text: 'La nueva contraseña debe ser diferente a la actual.',
      });
      return;
    }

    setPwdSaving(true);
    try {
      const res = await onUpdateCurrentAdminPassword({
        currentPassword,
        newPassword,
        confirmPassword: confirmNewPassword,
      });
      if (!res.ok) {
        setPwdFeedback({
          tone: 'error',
          text: res.error || 'No fue posible actualizar la contraseña.',
        });
      } else {
        setCurrentPassword('');
        setNewPassword('');
        setConfirmNewPassword('');
        setPwdFeedback({
          tone: 'success',
          text:
            res.message ||
            'Contraseña actualizada y cifrada con SHA-256 correctamente.',
        });
        onNotify('Contraseña de Torre de Control actualizada correctamente.');
      }
    } finally {
      setPwdSaving(false);
    }
  };

  const handleGenerateRandomPassword = () => {
    const generated = generateSecureTempPassword(12);
    setProfilePassword(generated);
    setProfileConfirmPassword(generated);
    setShowNewProfilePwd(true);
  };

  const handleCreateProfileSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setProfileFormError(null);

    if (!isMasterGerente) {
      setProfileFormError(
        `Solo el Super Administrador (${masterEmail}) puede crear y gestionar accesos del equipo ATENNTO.`,
      );
      return;
    }
    if (profileName.trim().length < 3) {
      setProfileFormError(
        'Ingresa el nombre completo del colaborador (mínimo 3 caracteres).',
      );
      return;
    }
    const cleanEmail = profileEmail.trim().toLowerCase();
    const cleanPhone = profilePhone.trim();
    const hasEmail =
      cleanEmail.length > 0 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail);
    const hasPhone = cleanPhone.replace(/\D/g, '').length >= 7;
    if (!hasEmail && !hasPhone) {
      setProfileFormError(
        'Ingresa un correo electrónico válido o un número de celular (mínimo 7 dígitos).',
      );
      return;
    }
    if (cleanEmail.length > 0 && !hasEmail) {
      setProfileFormError('El correo electrónico ingresado no tiene un formato válido.');
      return;
    }
    if (profilePassword.length < ADMIN_MIN_PASSWORD_LENGTH) {
      setProfileFormError(
        `La contraseña asignada debe tener al menos ${ADMIN_MIN_PASSWORD_LENGTH} caracteres.`,
      );
      return;
    }
    if (profilePassword !== profileConfirmPassword) {
      setProfileFormError('Las contraseñas del colaborador no coinciden.');
      return;
    }

    setCreatingProfile(true);
    try {
      const plainPassForHandoff = profilePassword;
      const res = await onCreateAdminProfile({
        nombre: profileName.trim(),
        email: cleanEmail,
        telefono: cleanPhone || undefined,
        cargo: profileRole,
        permissions: profilePermissions,
        password: plainPassForHandoff,
      });
      if (!res.ok || !res.profile) {
        setProfileFormError(
          res.error || 'No se pudo crear la cuenta del colaborador.',
        );
      } else {
        setIssuedCredentials({
          actionLabel: 'Acceso de equipo creado correctamente (vista única)',
          nombre: res.profile.nombre,
          email: res.profile.email || res.profile.telefono || '',
          cargoLabel: ADMIN_PROFILE_ROLE_META[res.profile.cargo].label,
          password: plainPassForHandoff,
        });
        setCopiedCreds(false);
        setProfileName('');
        setProfileEmail('');
        setProfilePhone('');
        setProfilePassword('');
        setProfileConfirmPassword('');
        setShowNewProfilePwd(false);
        onNotify(
          `Perfil administrativo "${res.profile.nombre}" creado y cifrado con SHA-256.`,
        );
      }
    } finally {
      setCreatingProfile(false);
    }
  };

  const handleCopyIssuedCredentials = async () => {
    if (!issuedCredentials) return;
    const text = `Acceso Torre de Control ATENNTO\nTitular: ${issuedCredentials.nombre}\nCargo: ${issuedCredentials.cargoLabel}\nCorreo: ${issuedCredentials.email}\nContraseña temporal: ${issuedCredentials.password}\nRecomendación: cambia tu contraseña desde "Gestión de Perfiles Administrativos" al ingresar.`;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedCreds(true);
      onNotify('Credenciales temporales copiadas al portapapeles.');
    } catch {
      onNotify('Copia manualmente los datos mostrados en pantalla.');
    }
  };

  const handleConfirmResetPassword = async (profile: AdminProfileRecord) => {
    if (resetPasswordDraft.length < ADMIN_MIN_PASSWORD_LENGTH) {
      onNotify(
        `La contraseña debe tener mínimo ${ADMIN_MIN_PASSWORD_LENGTH} caracteres.`,
      );
      return;
    }
    setResetBusy(true);
    try {
      const plainPass = resetPasswordDraft;
      const res = await onResetAdminProfilePassword(profile.id, plainPass);
      if (res.ok) {
        setIssuedCredentials({
          actionLabel: 'Contraseña restablecida correctamente (vista única)',
          nombre: profile.nombre,
          email: profile.email || profile.telefono || '',
          cargoLabel: ADMIN_PROFILE_ROLE_META[profile.cargo].label,
          password: plainPass,
        });
        setCopiedCreds(false);
        setResetTargetId(null);
        setResetPasswordDraft('');
        onNotify(`Contraseña restablecida para ${profile.email}.`);
      } else if (res.error) {
        onNotify(res.error);
      }
    } finally {
      setResetBusy(false);
    }
  };

  const handleToggleProfileAccess = (profile: AdminProfileRecord) => {
    const nextActive = !profile.activo;
    onToggleAdminProfileActive(profile.id, nextActive);
    onNotify(
      nextActive
        ? `Acceso reactivado para ${profile.nombre} (${profile.email}).`
        : `Acceso suspendido para ${profile.nombre} (${profile.email}).`,
    );
  };

  return (
    <section
      aria-labelledby="gestion-perfiles-admin-heading"
      className="space-y-6"
    >
      {/* Encabezado principal: Gestión de Perfiles Administrativos */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 shadow-sm space-y-5">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div className="w-11 h-11 rounded-xl bg-[#1D3557]/10 text-[#1D3557] flex items-center justify-center shrink-0">
              <ShieldCheck className="w-6 h-6" aria-hidden="true" />
            </div>
            <div>
              <h2
                id="gestion-perfiles-admin-heading"
                className="font-display text-lg sm:text-xl font-bold text-[#1D3557]"
              >
                Gestión de Equipo / Staff ATENNTO
              </h2>
              <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
                Crea, entrega, activa o suspende credenciales del equipo de
                ATENNTO con roles operativos desde el{' '}
                <span className="font-mono font-semibold text-[#1D3557]">
                  SUPER_ADMIN ({masterEmail})
                </span>
                .
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0 text-xs">
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-50 text-[#1B4332] border border-emerald-200 font-semibold">
              <Lock className="w-3.5 h-3.5" aria-hidden="true" />
              SHA-256 activo · Cierre 15 min
            </span>
          </div>
        </div>

        {/* Resumen rápido de perfiles delegados */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="bg-[#F8F9FA] border border-slate-200/80 rounded-xl px-4 py-3">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              Perfiles delegados
            </p>
            <p className="text-xl font-extrabold text-[#1D3557] tabular-nums mt-0.5">
              {profileStats.total}
            </p>
          </div>
          <div className="bg-[#F8F9FA] border border-slate-200/80 rounded-xl px-4 py-3">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              Accesos activos
            </p>
            <p className="text-xl font-extrabold text-[#1B4332] tabular-nums mt-0.5">
              {profileStats.activeCount}
            </p>
          </div>
          <div className="bg-[#F8F9FA] border border-slate-200/80 rounded-xl px-4 py-3">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              Suspendidos
            </p>
            <p className="text-xl font-extrabold text-amber-700 tabular-nums mt-0.5">
              {profileStats.suspendedCount}
            </p>
          </div>
          <div className="bg-[#F8F9FA] border border-slate-200/80 rounded-xl px-4 py-3">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              Subadministradores
            </p>
            <p className="text-xl font-extrabold text-[#6B1724] tabular-nums mt-0.5">
              {profileStats.subadminCount}
            </p>
          </div>
        </div>
      </div>

      {/* Tarjeta temporal de entrega segura de credenciales recién creadas o restablecidas */}
      {issuedCredentials && (
        <div className="rounded-2xl bg-emerald-50 border border-[#1B4332]/30 p-4 sm:p-5 space-y-2.5 shadow-sm">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2 text-[#1B4332]">
              <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
              <p className="text-xs sm:text-sm font-bold">
                {issuedCredentials.actionLabel}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setIssuedCredentials(null)}
              className="text-xs font-semibold text-slate-600 hover:text-slate-900"
            >
              Ocultar
            </button>
          </div>
          <div className="bg-white rounded-xl border border-emerald-200 p-3.5 text-xs space-y-1 font-mono text-slate-700">
            <p>
              <span className="text-slate-400">Titular:</span>{' '}
              <strong className="text-[#1D3557]">
                {issuedCredentials.nombre}
              </strong>{' '}
              ({issuedCredentials.cargoLabel})
            </p>
            <p>
              <span className="text-slate-400">Correo:</span>{' '}
              <strong className="text-[#1D3557]">
                {issuedCredentials.email}
              </strong>
            </p>
            <p>
              <span className="text-slate-400">Clave temporal:</span>{' '}
              <strong className="text-[#6B1724]">
                {issuedCredentials.password}
              </strong>
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] text-[#1B4332]">
              Solo se almacena el hash SHA-256 en el sistema; copia esta clave
              antes de cerrar este aviso.
            </span>
            <button
              type="button"
              onClick={handleCopyIssuedCredentials}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#1B4332] hover:bg-[#2D6A4F] text-white text-xs font-semibold"
            >
              {copiedCreds ? (
                <>
                  <Check className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Copiado</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Copiar acceso</span>
                </>
              )}
            </button>
          </div>
        </div>
      )}

      {/* Lista de Perfiles Delegados y Cuenta Maestra */}
      <section className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
        <div className="px-5 sm:px-6 py-4 border-b border-slate-200 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <Users className="w-5 h-5 text-[#1D3557]" aria-hidden="true" />
              <div>
                <h3 className="font-display text-base sm:text-lg font-bold text-[#1D3557]">
                  Lista de Perfiles Delegados ({adminAuth.perfilesAdmin.length})
                </h3>
                <p className="text-xs text-slate-500">
                  1 administrador principal inmutable +{' '}
                  {adminAuth.perfilesAdmin.length}{' '}
                  {adminAuth.perfilesAdmin.length === 1
                    ? 'perfil delegado'
                    : 'perfiles delegados'}
                </p>
              </div>
            </div>

            {adminAuth.perfilesAdmin.length > 0 && (
              <div className="relative w-full sm:w-64">
                <Search
                  className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Buscar nombre, correo o cargo..."
                  className="w-full pl-9 pr-3 py-2 text-xs sm:text-sm bg-[#F8F9FA] border border-slate-200 rounded-lg text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-[#1D3557]"
                />
              </div>
            )}
          </div>

          {adminAuth.perfilesAdmin.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              {(
                [
                  { id: 'todos', label: 'Todos', count: profileStats.total },
                  {
                    id: 'activos',
                    label: 'Activos',
                    count: profileStats.activeCount,
                  },
                  {
                    id: 'suspendidos',
                    label: 'Suspendidos',
                    count: profileStats.suspendedCount,
                  },
                ] as Array<{
                  id: ProfileStatusFilter;
                  label: string;
                  count: number;
                }>
              ).map((tab) => {
                const isActive = statusFilter === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setStatusFilter(tab.id)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                      isActive
                        ? 'bg-[#6B1724] text-white border-[#6B1724]'
                        : 'bg-[#F8F9FA] text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    <span>{tab.label}</span>
                    <span
                      className={`inline-flex items-center justify-center min-w-[20px] h-4 px-1 text-[10px] font-bold rounded-full tabular-nums ${
                        isActive
                          ? 'bg-white/20 text-white'
                          : 'bg-white text-slate-600 border border-slate-200'
                      }`}
                    >
                      {tab.count}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div className="divide-y divide-slate-200">
          {/* Cuenta Maestra Inmutable */}
          <div className="p-4 sm:px-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-[#F8F9FA]/70">
            <div className="flex items-start gap-3 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-[#1D3557] text-white flex items-center justify-center shrink-0">
                <Shield className="w-5 h-5" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-sm font-bold text-[#1D3557]">
                    {masterDisplayName}
                  </p>
                  <span className="inline-flex items-center px-2 py-0.5 text-[11px] font-bold rounded-full bg-[#6B1724] text-white">
                    SUPER_ADMIN · Titular Principal
                  </span>
                </div>
                <p className="text-xs font-mono text-slate-600 mt-0.5">
                  {masterEmail}
                  {adminAuth.masterAdmin?.telefono
                    ? ` · ${adminAuth.masterAdmin.telefono}`
                    : ''}
                </p>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Inicializada: {formatDate(adminAuth.initializedAt)} · Hash
                  SHA-256 activo
                </p>
              </div>
            </div>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-bold rounded-full bg-emerald-50 text-[#1B4332] border border-emerald-200 self-start sm:self-center">
              <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
              Activo permanente
            </span>
          </div>

          {/* Perfiles delegados generados */}
          {adminAuth.perfilesAdmin.length === 0 ? (
            <div className="p-8 text-center text-xs sm:text-sm text-slate-500">
              Todavía no hay perfiles delegados registrados. Crea tu primer
              subadministrador en el formulario de abajo.
            </div>
          ) : filteredDelegatedProfiles.length === 0 ? (
            <div className="p-8 text-center text-xs sm:text-sm text-slate-500">
              No hay perfiles delegados que coincidan con el filtro actual.
            </div>
          ) : (
            filteredDelegatedProfiles.map((profile) => {
              const roleMeta = ADMIN_PROFILE_ROLE_META[profile.cargo];
              const isResetting = resetTargetId === profile.id;
              const isDeleting = confirmDeleteId === profile.id;
              const isSelf =
                Boolean(profile.email) &&
                profile.email === adminEmail.trim().toLowerCase();

              return (
                <div
                  key={profile.id}
                  className="p-4 sm:px-6 space-y-3 hover:bg-slate-50/60 transition-colors"
                >
                  <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-sm font-bold text-[#1D3557]">
                          {profile.nombre}
                        </p>
                        <span
                          className={`inline-flex items-center px-2 py-0.5 text-[11px] font-bold rounded-full border ${roleMeta.badgeClasses}`}
                        >
                          {roleMeta.label}
                        </span>
                        <span
                          className={`inline-flex items-center px-2 py-0.5 text-[11px] font-bold rounded-full border ${
                            profile.activo
                              ? 'bg-emerald-50 text-[#1B4332] border-emerald-200'
                              : 'bg-rose-50 text-rose-800 border-rose-200'
                          }`}
                        >
                          {profile.activo ? 'Activo' : 'Suspendido'}
                        </span>
                        {isSelf && (
                          <span className="text-[11px] font-semibold text-[#6B1724]">
                            (Tu sesión actual)
                          </span>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-slate-600">
                        <span className="font-mono">
                          {profile.email || profile.telefono || 'Sin identificador'}
                        </span>
                        {profile.email && profile.telefono && (
                          <span>· {profile.telefono}</span>
                        )}
                        <span className="text-slate-400">
                          · Creado {formatDate(profile.createdAt)}
                        </span>
                        {profile.updatedAt && (
                          <span className="text-slate-400">
                            · Actualizado {formatDate(profile.updatedAt)}
                          </span>
                        )}
                      </div>
                    </div>

                    {isMasterGerente && !isSelf && (
                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleToggleProfileAccess(profile)}
                          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold transition-colors ${
                            profile.activo
                              ? 'border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-800'
                              : 'border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-[#1B4332]'
                          }`}
                        >
                          {profile.activo ? (
                            <>
                              <PauseCircle
                                className="w-3.5 h-3.5"
                                aria-hidden="true"
                              />
                              <span>Suspender acceso</span>
                            </>
                          ) : (
                            <>
                              <PlayCircle
                                className="w-3.5 h-3.5"
                                aria-hidden="true"
                              />
                              <span>Activar acceso</span>
                            </>
                          )}
                        </button>

                        {onUpdateAdminProfilePermissions && (
                          <button
                            type="button"
                            onClick={() => {
                              setResetTargetId(null);
                              setConfirmDeleteId(null);
                              if (rbacTargetId === profile.id) {
                                setRbacTargetId(null);
                                setRbacDraft(null);
                              } else {
                                setRbacTargetId(profile.id);
                                setRbacDraft(
                                  normalizePermissionsMap(
                                    profile.permissions,
                                    profile.cargo,
                                  ),
                                );
                              }
                            }}
                            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold transition-colors ${
                              rbacTargetId === profile.id
                                ? 'border-[#1D3557] bg-[#1D3557] text-white'
                                : 'border-slate-300 bg-white hover:bg-slate-100 text-[#1D3557]'
                            }`}
                          >
                            <Shield className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Permisos RBAC</span>
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => {
                            setConfirmDeleteId(null);
                            setRbacTargetId(null);
                            if (isResetting) {
                              setResetTargetId(null);
                              setResetPasswordDraft('');
                            } else {
                              setResetTargetId(profile.id);
                              setResetPasswordDraft(
                                generateSecureTempPassword(12),
                              );
                            }
                          }}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-xs font-semibold text-[#1D3557]"
                        >
                          <KeyRound className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Restablecer contraseña</span>
                        </button>

                        {isDeleting ? (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                onDeleteAdminProfile(profile.id);
                                setConfirmDeleteId(null);
                                onNotify(
                                  `Perfil del equipo ${profile.email || profile.telefono || profile.nombre} eliminado.`,
                                );
                              }}
                              className="px-3 py-1.5 rounded-lg bg-[#6B1724] hover:bg-[#58121D] text-white text-xs font-semibold"
                            >
                              Confirmar eliminación
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold text-slate-600"
                            >
                              Cancelar
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              setResetTargetId(null);
                              setRbacTargetId(null);
                              setConfirmDeleteId(profile.id);
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-xs font-semibold text-rose-700"
                            title="Eliminar perfil administrativo"
                          >
                            <Trash2
                              className="w-3.5 h-3.5"
                              aria-hidden="true"
                            />
                            <span>Eliminar</span>
                          </button>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Panel inline para editar permisos granulares por módulo (RBAC) */}
                  {rbacTargetId === profile.id &&
                    rbacDraft &&
                    onUpdateAdminProfilePermissions && (
                      <div className="rounded-xl bg-[#F8FAFC] border border-slate-200 p-4 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <p className="text-xs font-bold text-[#1D3557]">
                              Matriz de permisos granulares (RBAC) · {profile.nombre}
                            </p>
                            <p className="text-[11px] text-slate-500">
                              Define el nivel de acceso por submódulo: Sin acceso, Lectura o Edición.
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              setRbacDraft({
                                ...DEFAULT_ROLE_PERMISSIONS[profile.cargo],
                              })
                            }
                            className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-[11px] font-semibold text-[#1D3557]"
                          >
                            Restaurar preset {roleMeta.shortLabel}
                          </button>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                          {ADMIN_MODULE_LIST.map((mod) => (
                            <div
                              key={mod.id}
                              className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2"
                            >
                              <span className="text-xs font-semibold text-slate-800">
                                {mod.label}
                              </span>
                              <div className="inline-flex items-center gap-1">
                                {ACCESS_LEVEL_OPTIONS.map((opt) => {
                                  const active = rbacDraft[mod.id] === opt.value;
                                  return (
                                    <button
                                      key={opt.value}
                                      type="button"
                                      onClick={() =>
                                        setRbacDraft((prev) =>
                                          prev
                                            ? {
                                                ...prev,
                                                [mod.id as AdminModule]: opt.value,
                                              }
                                            : prev,
                                        )
                                      }
                                      className={`px-2 py-1 rounded-md border text-[11px] font-semibold transition-colors ${
                                        active
                                          ? opt.activeCls
                                          : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                                      }`}
                                    >
                                      {opt.label}
                                    </button>
                                  );
                                })}
                              </div>
                            </div>
                          ))}
                        </div>

                        <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                          <button
                            type="button"
                            onClick={() => {
                              setRbacTargetId(null);
                              setRbacDraft(null);
                            }}
                            className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-600"
                          >
                            Cancelar
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              onUpdateAdminProfilePermissions(
                                profile.id,
                                rbacDraft,
                              );
                              setRbacTargetId(null);
                              setRbacDraft(null);
                              onNotify(
                                `Permisos RBAC actualizados para ${profile.nombre}.`,
                              );
                            }}
                            className="px-4 py-1.5 rounded-lg bg-[#1B4332] hover:bg-[#143325] text-white text-xs font-bold"
                          >
                            Guardar permisos RBAC
                          </button>
                        </div>
                      </div>
                    )}

                  {/* Panel inline para restablecer contraseña mediante handleResetAdminProfilePassword */}
                  {isResetting && (
                    <div className="rounded-xl bg-[#F8F9FA] border border-slate-200 p-3 flex flex-col sm:flex-row sm:items-center gap-2.5">
                      <input
                        type="text"
                        value={resetPasswordDraft}
                        onChange={(e) => setResetPasswordDraft(e.target.value)}
                        placeholder={`Nueva contraseña temporal (mín. ${ADMIN_MIN_PASSWORD_LENGTH} caracteres)`}
                        className="flex-1 px-3 py-2 rounded-lg border border-slate-300 bg-white font-mono text-xs sm:text-sm focus:outline-none focus:border-[#1D3557]"
                      />
                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            setResetPasswordDraft(
                              generateSecureTempPassword(12),
                            )
                          }
                          className="px-2.5 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-xs font-semibold text-[#1D3557]"
                        >
                          Generar segura
                        </button>
                        <button
                          type="button"
                          disabled={resetBusy}
                          onClick={() => handleConfirmResetPassword(profile)}
                          className="px-3.5 py-2 rounded-lg bg-[#1D3557] hover:bg-[#162944] disabled:opacity-60 text-white text-xs font-semibold"
                        >
                          {resetBusy
                            ? 'Restableciendo...'
                            : 'Guardar nueva contraseña'}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setResetTargetId(null);
                            setResetPasswordDraft('');
                          }}
                          className="px-2.5 py-2 rounded-lg text-xs font-semibold text-slate-600 hover:text-slate-900"
                        >
                          Cancelar
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </section>

      {/* Grid inferior: Crear Nuevo Subadministrador + Actualizar Contraseña de la Torre */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Tarjeta 1: Crear nuevos subadministradores y perfiles delegados */}
        <section className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 shadow-sm space-y-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#1B4332]">
              <UserPlus className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Alta de equipo administrativo</span>
            </div>
            <h3 className="font-display text-lg font-bold text-[#1D3557]">
              Crear Cuenta para Miembro del Equipo / Staff
            </h3>
            <p className="text-xs sm:text-sm text-slate-600">
              Asigna correo o celular, rol operativo y contraseña cifrada SHA-256.
              El colaborador ingresará exclusivamente desde el login oficial.
            </p>
          </div>

          {!isMasterGerente ? (
            <div className="rounded-xl bg-amber-50 border border-amber-200 p-4 text-xs sm:text-sm text-amber-900">
              Solo el Super Administrador (
              <span className="font-mono font-semibold">{masterEmail}</span>)
              tiene permisos para crear, activar/suspender, restablecer
              contraseñas o eliminar cuentas del equipo.
            </div>
          ) : (
            <form
              onSubmit={handleCreateProfileSubmit}
              className="space-y-3.5"
              noValidate
            >
              {profileFormError && (
                <div
                  role="alert"
                  className="rounded-xl px-3.5 py-2.5 text-xs sm:text-sm font-semibold bg-rose-50 text-rose-800 border border-rose-200"
                >
                  {profileFormError}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label
                    htmlFor="adm-profile-name"
                    className="block text-xs font-semibold text-[#1D3557]"
                  >
                    Nombre del colaborador *
                  </label>
                  <input
                    id="adm-profile-name"
                    type="text"
                    required
                    value={profileName}
                    onChange={(e) => setProfileName(e.target.value)}
                    placeholder="Ej. Carolina Restrepo"
                    className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:border-[#1D3557]"
                  />
                </div>

                <div className="space-y-1">
                  <label
                    htmlFor="adm-profile-email"
                    className="block text-xs font-semibold text-[#1D3557]"
                  >
                    Correo electrónico (o deja vacío si usas celular)
                  </label>
                  <input
                    id="adm-profile-email"
                    type="email"
                    value={profileEmail}
                    onChange={(e) => setProfileEmail(e.target.value)}
                    placeholder="operador@atennto.co"
                    className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm font-mono focus:outline-none focus:border-[#1D3557]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label
                    htmlFor="adm-profile-role"
                    className="block text-xs font-semibold text-[#1D3557]"
                  >
                    Rol asignado *
                  </label>
                  <select
                    id="adm-profile-role"
                    value={profileRole}
                    onChange={(e) => {
                      const nextRole = e.target.value as AdminProfileRole;
                      setProfileRole(nextRole);
                      setProfilePermissions({
                        ...DEFAULT_ROLE_PERMISSIONS[nextRole],
                      });
                    }}
                    className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 bg-white text-sm font-medium text-[#1D3557] focus:outline-none focus:border-[#1D3557]"
                  >
                    {(
                      Object.keys(ADMIN_PROFILE_ROLE_META) as AdminProfileRole[]
                    ).map((roleKey) => (
                      <option key={roleKey} value={roleKey}>
                        {ADMIN_PROFILE_ROLE_META[roleKey].label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label
                    htmlFor="adm-profile-phone"
                    className="block text-xs font-semibold text-[#1D3557]"
                  >
                    Número de celular (login alternativo)
                  </label>
                  <input
                    id="adm-profile-phone"
                    type="tel"
                    value={profilePhone}
                    onChange={(e) => setProfilePhone(e.target.value)}
                    placeholder="314 000 0000"
                    className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:border-[#1D3557]"
                  />
                </div>
              </div>

              <div className="rounded-lg bg-[#F8F9FA] border border-slate-200/80 px-3 py-2 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-[11px] text-slate-600">
                    <strong className="text-[#1D3557]">Alcance del rol:</strong>{' '}
                    {ADMIN_PROFILE_ROLE_META[profileRole].description}
                  </p>
                  <button
                    type="button"
                    onClick={() => setShowCreateMatrix((prev) => !prev)}
                    className="text-[11px] font-bold text-[#6B1724] hover:underline shrink-0"
                  >
                    {showCreateMatrix
                      ? 'Ocultar matriz RBAC'
                      : 'Personalizar permisos por módulo'}
                  </button>
                </div>

                {showCreateMatrix && (
                  <div className="grid grid-cols-1 gap-1.5 pt-2 border-t border-slate-200">
                    {ADMIN_MODULE_LIST.map((mod) => (
                      <div
                        key={mod.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-md bg-white border border-slate-200 px-2.5 py-1.5"
                      >
                        <span className="text-[11px] font-semibold text-slate-700">
                          {mod.label}
                        </span>
                        <div className="inline-flex items-center gap-1">
                          {ACCESS_LEVEL_OPTIONS.map((opt) => (
                            <button
                              key={opt.value}
                              type="button"
                              onClick={() =>
                                setProfilePermissions((prev) => ({
                                  ...prev,
                                  [mod.id]: opt.value,
                                }))
                              }
                              className={`px-2 py-0.5 rounded border text-[10px] font-semibold ${
                                profilePermissions[mod.id] === opt.value
                                  ? opt.activeCls
                                  : 'bg-slate-50 text-slate-600 border-slate-200'
                              }`}
                            >
                              {opt.label}
                            </button>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor="adm-profile-pwd"
                      className="block text-xs font-semibold text-[#1D3557]"
                    >
                      Contraseña inicial *
                    </label>
                    <button
                      type="button"
                      onClick={handleGenerateRandomPassword}
                      className="inline-flex items-center gap-1 text-[11px] font-bold text-[#1B4332] hover:underline"
                    >
                      <RefreshCw className="w-3 h-3" aria-hidden="true" />
                      <span>Generar segura</span>
                    </button>
                  </div>
                  <div className="relative">
                    <input
                      id="adm-profile-pwd"
                      type={showNewProfilePwd ? 'text' : 'password'}
                      required
                      minLength={ADMIN_MIN_PASSWORD_LENGTH}
                      value={profilePassword}
                      onChange={(e) => setProfilePassword(e.target.value)}
                      placeholder={`Mínimo ${ADMIN_MIN_PASSWORD_LENGTH} caracteres`}
                      autoComplete="new-password"
                      className="w-full pl-3.5 pr-9 py-2.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:border-[#1D3557]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowNewProfilePwd((v) => !v)}
                      aria-label={
                        showNewProfilePwd
                          ? 'Ocultar contraseña'
                          : 'Mostrar contraseña'
                      }
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                    >
                      {showNewProfilePwd ? (
                        <EyeOff className="w-4 h-4" aria-hidden="true" />
                      ) : (
                        <Eye className="w-4 h-4" aria-hidden="true" />
                      )}
                    </button>
                  </div>
                </div>

                <div className="space-y-1">
                  <label
                    htmlFor="adm-profile-pwd-confirm"
                    className="block text-xs font-semibold text-[#1D3557]"
                  >
                    Confirmar contraseña inicial *
                  </label>
                  <input
                    id="adm-profile-pwd-confirm"
                    type={showNewProfilePwd ? 'text' : 'password'}
                    required
                    minLength={ADMIN_MIN_PASSWORD_LENGTH}
                    value={profileConfirmPassword}
                    onChange={(e) => setProfileConfirmPassword(e.target.value)}
                    placeholder="Repite la contraseña"
                    autoComplete="new-password"
                    className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:border-[#1D3557]"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={creatingProfile}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#1B4332] hover:bg-[#2D6A4F] disabled:opacity-60 text-white text-sm font-semibold transition-colors min-h-[44px]"
              >
                <UserPlus className="w-4 h-4" aria-hidden="true" />
                <span>
                  {creatingProfile
                    ? 'Creando y cifrando perfil...'
                    : 'Crear Perfil Administrativo'}
                </span>
              </button>
            </form>
          )}
        </section>

        {/* Tarjeta 2: Actualizar contraseña de la cuenta actual */}
        <section className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 shadow-sm space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-1">
              <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#6B1724]">
                <KeyRound className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Clave de acceso actual</span>
              </div>
              <h3 className="font-display text-lg font-bold text-[#1D3557]">
                Actualizar Contraseña de la Torre
              </h3>
              <p className="text-xs text-slate-500">
                Sesión activa:{' '}
                <strong className="font-mono text-[#1D3557]">
                  {adminEmail}
                </strong>{' '}
                ({isMasterGerente ? 'Administrador Principal' : adminName})
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowPwdFields((v) => !v)}
              className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-[#1D3557]"
              title={
                showPwdFields ? 'Ocultar contraseñas' : 'Mostrar contraseñas'
              }
              aria-label={
                showPwdFields ? 'Ocultar contraseñas' : 'Mostrar contraseñas'
              }
            >
              {showPwdFields ? (
                <EyeOff className="w-4 h-4" aria-hidden="true" />
              ) : (
                <Eye className="w-4 h-4" aria-hidden="true" />
              )}
            </button>
          </div>

          {pwdFeedback && (
            <div
              role="alert"
              className={`rounded-xl px-3.5 py-2.5 text-xs sm:text-sm font-semibold border ${
                pwdFeedback.tone === 'success'
                  ? 'bg-emerald-50 text-[#1B4332] border-emerald-200'
                  : 'bg-rose-50 text-rose-800 border-rose-200'
              }`}
            >
              {pwdFeedback.text}
            </div>
          )}

          <form
            onSubmit={handlePasswordSubmit}
            className="space-y-3.5"
            noValidate
          >
            <div className="space-y-1">
              <label
                htmlFor="ct-current-pwd"
                className="block text-xs font-semibold text-[#1D3557]"
              >
                Contraseña actual *
              </label>
              <input
                id="ct-current-pwd"
                type={showPwdFields ? 'text' : 'password'}
                required
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                placeholder="Ingresa tu contraseña vigente"
                autoComplete="current-password"
                className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:border-[#1D3557]"
              />
            </div>

            <div className="space-y-1">
              <label
                htmlFor="ct-new-pwd"
                className="block text-xs font-semibold text-[#1D3557]"
              >
                Nueva contraseña * (mínimo {ADMIN_MIN_PASSWORD_LENGTH}{' '}
                caracteres)
              </label>
              <input
                id="ct-new-pwd"
                type={showPwdFields ? 'text' : 'password'}
                required
                minLength={ADMIN_MIN_PASSWORD_LENGTH}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Nueva clave maestra segura"
                autoComplete="new-password"
                className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:border-[#1D3557]"
              />
            </div>

            <div className="space-y-1">
              <label
                htmlFor="ct-confirm-pwd"
                className="block text-xs font-semibold text-[#1D3557]"
              >
                Confirmar nueva contraseña *
              </label>
              <input
                id="ct-confirm-pwd"
                type={showPwdFields ? 'text' : 'password'}
                required
                minLength={ADMIN_MIN_PASSWORD_LENGTH}
                value={confirmNewPassword}
                onChange={(e) => setConfirmNewPassword(e.target.value)}
                placeholder="Repite la nueva contraseña"
                autoComplete="new-password"
                className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:border-[#1D3557]"
              />
            </div>

            <button
              type="submit"
              disabled={pwdSaving}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#1D3557] hover:bg-[#162944] disabled:opacity-60 text-white text-sm font-semibold transition-colors min-h-[44px]"
            >
              <KeyRound className="w-4 h-4" aria-hidden="true" />
              <span>
                {pwdSaving
                  ? 'Actualizando y cifrando...'
                  : 'Actualizar Contraseña'}
              </span>
            </button>
          </form>

          <div className="pt-3 border-t border-slate-100 text-[11px] text-slate-500 flex items-center justify-between gap-2">
            <span>Último cambio maestro:</span>
            <span className="font-semibold text-slate-700">
              {formatDate(
                adminAuth.passwordUpdatedAt ?? adminAuth.initializedAt,
              )}
            </span>
          </div>
        </section>
      </div>
    </section>
  );
}
