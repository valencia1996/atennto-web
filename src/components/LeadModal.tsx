import { useState, useEffect, type FormEvent } from 'react';
import {
  X,
  CheckCircle2,
  MessageCircle,
  LogIn,
  UserPlus,
  Store,
  Shield,
  ShoppingBag,
  Truck,
} from 'lucide-react';
import {
  ATENNTO_WHATSAPP,
  CISNEROS_DELIVERY_ZONES,
  type BusinessKybProfile,
  type BusinessRecord,
  type CourierRecord,
  type MacroSector,
  type UserRole,
} from '../data/directory';
import { CourierSecurityApplicationForm } from './CourierSecurityApplicationForm';
import { MerchantKybApplicationForm } from './MerchantKybApplicationForm';
import {
  ADMIN_MIN_PASSWORD_LENGTH,
  getAdminAuthMode,
  normalizePhoneDigits,
  type AdminAuthState,
} from '../utils/adminSecurity';

export type LeadModalState =
  | { type: 'closed' }
  | {
      type: 'onboarding';
      initialTab?: 'register' | 'login';
      initialRole?: UserRole;
    }
  | { type: 'quote'; subject: string };

export interface RegisterOwnerPayload {
  ownerName: string;
  ownerPhone: string;
  ownerEmail: string;
  ownerPassword: string;
  businessName: string;
  businessSector: MacroSector;
  businessAddress: string;
  kyb?: BusinessKybProfile;
}

export interface RegisterBuyerPayload {
  nombre: string;
  whatsapp: string;
  email?: string;
  direccion: string;
  vereda: string;
  password: string;
}

export interface UniversalLoginPayload {
  role: UserRole;
  identifier: string;
  password: string;
}

interface LeadModalProps {
  state: LeadModalState;
  businesses?: BusinessRecord[];
  adminAuth: AdminAuthState;
  onClose: () => void;
  onRegisterOwnerAndBusiness: (payload: RegisterOwnerPayload) => {
    ok: boolean;
    error?: string;
  };
  onRegisterBuyer?: (payload: RegisterBuyerPayload) => {
    ok: boolean;
    error?: string;
  };
  onRegisterCourier?: (courier: CourierRecord) => {
    ok: boolean;
    error?: string;
  };
  onSetupInitialAdmin: (payload: {
    nombre: string;
    email: string;
    telefono: string;
    password: string;
    confirmPassword: string;
  }) => Promise<{ ok: boolean; error?: string }>;
  onUniversalLogin: (
    payload: UniversalLoginPayload,
  ) =>
    | { ok: boolean; error?: string }
    | Promise<{ ok: boolean; error?: string }>;
}

const ROLE_OPTIONS: Array<{
  id: UserRole;
  label: string;
  hint: string;
  icon: typeof ShoppingBag;
}> = [
  {
    id: 'buyer',
    label: 'Comprador / Vecino',
    hint: 'Carriel y seguimiento de pedidos',
    icon: ShoppingBag,
  },
  {
    id: 'owner',
    label: 'Comerciante',
    hint: 'Mi local, catálogo y billetera',
    icon: Store,
  },
  {
    id: 'courier',
    label: 'Mandadero Rural',
    hint: 'Rutas, entregas y fletes',
    icon: Truck,
  },
  {
    id: 'superadmin',
    label: 'Equipo ATENNTO / Administrador',
    hint: 'Torre de Control interna',
    icon: Shield,
  },
];

export function LeadModal({
  state,
  businesses = [],
  adminAuth,
  onClose,
  onRegisterOwnerAndBusiness,
  onRegisterBuyer,
  onRegisterCourier,
  onSetupInitialAdmin,
  onUniversalLogin,
}: LeadModalProps) {
  const [selectedRole, setSelectedRole] = useState<UserRole>('owner');
  const [authTab, setAuthTab] = useState<'register' | 'login'>('login');

  // Universal Login fields
  const [loginIdentifier, setLoginIdentifier] = useState('');
  const [loginPassword, setLoginPassword] = useState('');

  // Protocolo de Activación Inicial - Super Administrador ATENNTO (system_initialized === false)
  const [adminSetupName, setAdminSetupName] = useState('');
  const [adminSetupEmail, setAdminSetupEmail] = useState('');
  const [adminSetupPhone, setAdminSetupPhone] = useState('');
  const [adminSetupPassword, setAdminSetupPassword] = useState('');
  const [adminSetupConfirm, setAdminSetupConfirm] = useState('');
  const [isSubmittingAdmin, setIsSubmittingAdmin] = useState(false);

  // Buyer Register fields
  const [buyerName, setBuyerName] = useState('');
  const [buyerPhone, setBuyerPhone] = useState('');
  const [buyerEmail, setBuyerEmail] = useState('');
  const [buyerVereda, setBuyerVereda] = useState(
    CISNEROS_DELIVERY_ZONES[0].label,
  );
  const [buyerAddress, setBuyerAddress] = useState('');
  const [buyerPassword, setBuyerPassword] = useState('');

  // Custom Quote fields
  const [quoteName, setQuoteName] = useState('');
  const [quoteOrg, setQuoteOrg] = useState('');
  const [quotePhone, setQuotePhone] = useState('');
  const [quoteNotes, setQuoteNotes] = useState('');
  const [compiledUrl, setCompiledUrl] = useState<string | null>(null);

  const [error, setError] = useState<string | null>(null);

  const adminAuthMode = getAdminAuthMode(adminAuth);

  useEffect(() => {
    setError(null);
    setCompiledUrl(null);
    setAdminSetupName('');
    setAdminSetupEmail('');
    setAdminSetupPhone('');
    setAdminSetupPassword('');
    setAdminSetupConfirm('');
    setLoginPassword('');
    if (state.type === 'onboarding') {
      const nextRole = state.initialRole ?? 'buyer';
      setSelectedRole(nextRole);
      if (nextRole === 'superadmin') {
        setAuthTab('login');
        setLoginIdentifier('');
      } else {
        setAuthTab(state.initialTab ?? 'login');
      }
    }
  }, [state]);

  useEffect(() => {
    if (selectedRole === 'superadmin' && authTab === 'register') {
      setAuthTab('login');
    }
  }, [selectedRole, authTab]);

  useEffect(() => {
    if (state.type === 'closed') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [state.type, onClose]);

  if (state.type === 'closed') return null;

  if (state.type === 'quote') {
    const handleQuoteSubmit = (e: FormEvent) => {
      e.preventDefault();
      setError(null);

      const cleanPhone = quotePhone.replace(/\D/g, '');
      if (quoteName.trim().length < 2 || quoteOrg.trim().length < 2) {
        setError('Ingresa tu nombre y el nombre de tu empresa o entidad.');
        return;
      }
      if (cleanPhone.length < 7) {
        setError('Ingresa un número de WhatsApp válido (mínimo 7 dígitos).');
        return;
      }

      const text = `Hola ATENNTO, solicito cotización personalizada:\n• Solución: ${state.subject}\n• Nombre: ${quoteName.trim()}\n• Empresa / Entidad: ${quoteOrg.trim()}\n• WhatsApp: ${quotePhone.trim()}\n• Detalle del proyecto: ${quoteNotes.trim() || 'Requiero asesoría para definir alcance y tiempos.'}`;
      setCompiledUrl(
        `https://wa.me/${ATENNTO_WHATSAPP}?text=${encodeURIComponent(text)}`,
      );
    };

    return (
      <div
        className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-3 sm:p-4"
        role="dialog"
        aria-modal="true"
        aria-labelledby="quote-modal-title"
        onClick={onClose}
      >
        <div
          className="bg-white rounded-2xl w-[94vw] max-w-lg border border-slate-200 shadow-xl max-h-[85dvh] flex flex-col overflow-hidden"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="shrink-0 flex items-start justify-between gap-3 px-4 py-4 sm:px-6 border-b border-slate-200 bg-white">
            <div className="space-y-1 min-w-0">
              <p className="text-xs font-semibold text-[#1D3557] break-words">
                Agencia de Software ATENNTO · Cotización a la Medida
              </p>
              <h3
                id="quote-modal-title"
                className="font-display text-lg sm:text-xl font-bold text-[#1D3557] break-words leading-snug"
              >
                {state.subject}
              </h3>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Cerrar ventana"
              className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-800 shrink-0"
            >
              <X className="w-5 h-5" aria-hidden="true" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto overscroll-contain p-5 sm:p-6 space-y-5">

          {compiledUrl ? (
            <div className="bg-[#F8F9FA] border border-[#1B4332]/30 rounded-xl p-5 space-y-4">
              <div className="flex items-start gap-3">
                <CheckCircle2
                  className="w-6 h-6 text-[#1B4332] shrink-0"
                  aria-hidden="true"
                />
                <div className="space-y-1">
                  <h4 className="font-display text-base font-bold text-[#1D3557]">
                    Cotización lista para enviar
                  </h4>
                  <p className="text-sm text-slate-600">
                    Nuestro equipo en Cisneros revisará los requerimientos de{' '}
                    <span className="font-semibold text-slate-900">
                      {quoteOrg}
                    </span>{' '}
                    para responderte sin enredos.
                  </p>
                </div>
              </div>
              <div className="flex flex-col sm:flex-row gap-3">
                <a
                  href={compiledUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-3 rounded-lg bg-[#1B4332] hover:bg-[#2D6A4F] text-white text-sm font-semibold transition-colors min-h-[44px]"
                >
                  <MessageCircle className="w-4 h-4" aria-hidden="true" />
                  <span>Enviar por WhatsApp</span>
                </a>
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-3 rounded-lg bg-white border border-slate-300 text-sm font-medium text-slate-700 hover:bg-slate-50 min-h-[44px]"
                >
                  Cerrar
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleQuoteSubmit} className="space-y-4" noValidate>
              {error && (
                <p
                  role="alert"
                  className="text-xs sm:text-sm text-[#6B1724] bg-rose-50 border border-[#6B1724]/25 rounded-lg px-3.5 py-2.5"
                >
                  {error}
                </p>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label
                    htmlFor="quote-name"
                    className="block text-xs font-semibold text-[#1D3557]"
                  >
                    Tu nombre *
                  </label>
                  <input
                    id="quote-name"
                    type="text"
                    required
                    value={quoteName}
                    onChange={(e) => setQuoteName(e.target.value)}
                    placeholder="Ej. Laura Gómez"
                    className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:border-[#6B1724]"
                  />
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="quote-phone"
                    className="block text-xs font-semibold text-[#1D3557]"
                  >
                    WhatsApp / Celular *
                  </label>
                  <input
                    id="quote-phone"
                    type="tel"
                    required
                    value={quotePhone}
                    onChange={(e) => setQuotePhone(e.target.value)}
                    placeholder="Ej. 314 782 1904"
                    className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:border-[#6B1724]"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="quote-org"
                  className="block text-xs font-semibold text-[#1D3557]"
                >
                  Empresa, comercio o entidad *
                </label>
                <input
                  id="quote-org"
                  type="text"
                  required
                  value={quoteOrg}
                  onChange={(e) => setQuoteOrg(e.target.value)}
                  placeholder="Ej. Cooperativa Cafetera del Nordeste"
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:border-[#6B1724]"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="quote-notes"
                  className="block text-xs font-semibold text-[#1D3557]"
                >
                  ¿Qué necesitas construir?
                </label>
                <textarea
                  id="quote-notes"
                  rows={3}
                  value={quoteNotes}
                  onChange={(e) => setQuoteNotes(e.target.value)}
                  placeholder="Cuéntanos tu idea, objetivos o si requieres pagos con Nequi/Wompi..."
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:border-[#6B1724]"
                />
              </div>

              <button
                type="submit"
                className="w-full inline-flex items-center justify-center px-5 py-3 rounded-lg bg-[#6B1724] hover:bg-[#58121D] text-white text-sm font-semibold transition-colors min-h-[44px]"
              >
                Solicitar cotización personalizada
              </button>
            </form>
          )}
          </div>
        </div>
      </div>
    );
  }

  const handleAdminSetupSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    if (adminAuthMode === 'modo_login') {
      setError(
        'La Torre de Control ya fue inicializada. El protocolo de registro inicial está bloqueado de forma irreversible.',
      );
      return;
    }

    const cleanName = adminSetupName.trim();
    const normalizedEmail = adminSetupEmail.trim().toLowerCase();
    const cleanPhone = adminSetupPhone.trim();

    if (cleanName.length < 3) {
      setError('Ingresa el nombre completo del Super Administrador (mínimo 3 caracteres).');
      return;
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      setError('Ingresa un correo institucional o principal válido.');
      return;
    }

    if (normalizePhoneDigits(cleanPhone).length < 7) {
      setError('Ingresa un número de teléfono de contacto válido.');
      return;
    }

    if (adminSetupPassword.length < ADMIN_MIN_PASSWORD_LENGTH) {
      setError(
        `La Contraseña Maestra debe tener al menos ${ADMIN_MIN_PASSWORD_LENGTH} caracteres.`,
      );
      return;
    }

    if (adminSetupPassword !== adminSetupConfirm) {
      setError('Las contraseñas maestras no coinciden. Verifica ambos campos.');
      return;
    }

    setIsSubmittingAdmin(true);
    try {
      const res = await onSetupInitialAdmin({
        nombre: cleanName,
        email: normalizedEmail,
        telefono: cleanPhone,
        password: adminSetupPassword,
        confirmPassword: adminSetupConfirm,
      });
      if (!res.ok && res.error) {
        setError(res.error);
      } else {
        setAdminSetupPassword('');
        setAdminSetupConfirm('');
      }
    } catch {
      setError(
        'No fue posible completar la activación inicial de la Torre de Control en este momento.',
      );
    } finally {
      setIsSubmittingAdmin(false);
    }
  };

  const handleUniversalLoginSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    if (selectedRole === 'superadmin') {
      if (loginIdentifier.trim().length < 3) {
        setError('Ingresa tu correo electrónico o celular registrado.');
        return;
      }
      if (loginPassword.length === 0) {
        setError('Ingresa tu contraseña para ingresar a la Torre de Control.');
        return;
      }
    } else if (
      loginIdentifier.trim().length < 3 ||
      loginPassword.trim().length === 0
    ) {
      setError('Ingresa tu correo electrónico o teléfono y tu contraseña.');
      return;
    }

    setIsSubmittingAdmin(selectedRole === 'superadmin');
    try {
      const res = await onUniversalLogin({
        role: selectedRole,
        identifier: loginIdentifier.trim(),
        password: loginPassword,
      });

      if (!res.ok && res.error) {
        setError(res.error);
      }
    } catch {
      setError('No fue posible validar tus credenciales en este momento.');
    } finally {
      setIsSubmittingAdmin(false);
    }
  };

  const handleBuyerRegisterSubmit = (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!onRegisterBuyer) return;

    if (buyerName.trim().length < 2) {
      setError('Ingresa tu nombre completo.');
      return;
    }
    if (buyerPhone.replace(/\D/g, '').length < 7) {
      setError('Ingresa tu número de WhatsApp.');
      return;
    }
    if (buyerAddress.trim().length < 4) {
      setError('Ingresa tu dirección o punto de referencia en Cisneros.');
      return;
    }
    if (buyerPassword.trim().length < 4) {
      setError('Crea una contraseña de al menos 4 caracteres.');
      return;
    }

    const res = onRegisterBuyer({
      nombre: buyerName.trim(),
      whatsapp: buyerPhone.trim(),
      email: buyerEmail.trim().toLowerCase() || undefined,
      vereda: buyerVereda,
      direccion: buyerAddress.trim(),
      password: buyerPassword.trim(),
    });
    if (!res.ok && res.error) {
      setError(res.error);
    }
  };

  const identifierPlaceholder =
    selectedRole === 'superadmin'
      ? 'Correo o usuario de administración'
      : selectedRole === 'owner'
        ? 'tu@correo.com o tu WhatsApp'
        : selectedRole === 'courier'
          ? 'tu@correo.com o tu WhatsApp'
          : 'tu WhatsApp o correo electrónico';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="onboarding-modal-title"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-2xl w-[94vw] max-w-lg sm:max-w-2xl border border-slate-200 shadow-xl max-h-[85dvh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="shrink-0 flex items-start justify-between gap-3 px-4 py-4 sm:px-6 border-b border-slate-200 bg-white">
          <div className="space-y-0.5 min-w-0">
            <p className="text-xs font-bold text-[#6B1724] break-words">
              Ecosistema ATENNTO · Cisneros y Nordeste
            </p>
            <h3
              id="onboarding-modal-title"
              className="font-display text-base sm:text-xl font-bold text-[#1D3557] break-words leading-snug"
            >
              {selectedRole === 'superadmin' && adminAuthMode === 'modo_setup_inicial'
                ? 'Protocolo de Activación Inicial'
                : 'Inicio de Sesión Universal / Mi Cuenta'}
            </h3>
            <p className="text-xs sm:text-sm text-slate-600 break-words">
              {selectedRole === 'superadmin' && adminAuthMode === 'modo_setup_inicial'
                ? 'Configuración única del Super Administrador Maestro ATENNTO.'
                : 'Selecciona tu perfil para ingresar con tu correo o teléfono.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar ventana"
            className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-800 shrink-0"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto overscroll-contain p-5 sm:p-6 space-y-5">

        {/* Selector de Rol Multirrol */}
        <div className="space-y-2">
          <p className="text-xs font-bold text-[#1D3557]">
            1. ¿Con qué rol ingresas?
          </p>
          <div
            role="radiogroup"
            aria-label="Selector de rol de acceso"
            className="grid grid-cols-1 sm:grid-cols-2 gap-2"
          >
            {ROLE_OPTIONS.map((roleOpt) => {
              const Icon = roleOpt.icon;
              const isActive = selectedRole === roleOpt.id;
              return (
                <button
                  key={roleOpt.id}
                  type="button"
                  role="radio"
                  aria-checked={isActive}
                  onClick={() => {
                    setSelectedRole(roleOpt.id);
                    setError(null);
                  }}
                  className={`flex items-center gap-3 px-3.5 py-2.5 rounded-xl border text-left transition-colors min-h-[52px] ${
                    isActive
                      ? roleOpt.id === 'superadmin'
                        ? 'bg-[#1D3557] text-white border-[#1D3557]'
                        : roleOpt.id === 'courier'
                          ? 'bg-[#1B4332] text-white border-[#1B4332]'
                          : 'bg-[#6B1724] text-white border-[#6B1724]'
                      : 'bg-[#F8F9FA] text-[#1D3557] border-slate-200 hover:border-slate-300 hover:bg-white'
                  }`}
                >
                  <span
                    className={`w-8 h-8 rounded-lg inline-flex items-center justify-center shrink-0 ${
                      isActive ? 'bg-white/15 text-white' : 'bg-white text-[#1D3557] border border-slate-200'
                    }`}
                  >
                    <Icon className="w-4 h-4" aria-hidden="true" />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-xs sm:text-sm font-bold leading-tight truncate">
                      {roleOpt.label}
                    </span>
                    <span
                      className={`block text-[11px] truncate ${
                        isActive ? 'text-white/80' : 'text-slate-500'
                      }`}
                    >
                      {roleOpt.hint}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {selectedRole !== 'superadmin' && (
          <div
            role="tablist"
            aria-label="Modo de autenticación"
            className="grid grid-cols-2 gap-1 p-1 bg-[#F8F9FA] border border-slate-200 rounded-lg"
          >
            <button
              type="button"
              role="tab"
              aria-selected={authTab === 'login'}
              onClick={() => {
                setAuthTab('login');
                setError(null);
              }}
              className={`inline-flex items-center justify-center gap-2 px-3 py-2 text-xs sm:text-sm font-semibold rounded-md transition-colors ${
                authTab === 'login'
                  ? 'bg-[#1D3557] text-white'
                  : 'text-slate-600 hover:text-[#1D3557]'
              }`}
            >
              <LogIn className="w-4 h-4" aria-hidden="true" />
              <span>Iniciar Sesión</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={authTab === 'register'}
              onClick={() => {
                setAuthTab('register');
                setError(null);
              }}
              className={`inline-flex items-center justify-center gap-2 px-3 py-2 text-xs sm:text-sm font-semibold rounded-md transition-colors ${
                authTab === 'register'
                  ? 'bg-[#6B1724] text-white'
                  : 'text-slate-600 hover:text-[#1D3557]'
              }`}
            >
              <UserPlus className="w-4 h-4" aria-hidden="true" />
              <span>Crear Cuenta</span>
            </button>
          </div>
        )}

        {error && (
          <p
            role="alert"
            className="text-xs sm:text-sm font-semibold text-red-700 bg-red-50 border border-red-300 rounded-lg px-3.5 py-2.5"
          >
            {error}
          </p>
        )}

        {selectedRole === 'superadmin' ? (
          adminAuthMode === 'modo_setup_inicial' ? (
            /* PROTOCOLO ÚNICO DE ACTIVACIÓN INICIAL (system_initialized === false) */
            <div className="space-y-4">
              <div className="bg-[#F9F8F6] border border-[#6B1724]/25 rounded-xl p-4 space-y-1">
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#6B1724]">
                  Primer Arranque · Bootstrap Seguro
                </p>
                <h4 className="font-display text-base sm:text-lg font-bold text-[#1D3557]">
                  Protocolo de Activación Inicial - Super Administrador ATENNTO
                </h4>
                <p className="text-xs sm:text-sm text-slate-600">
                  Registra la cuenta única de <strong>SUPER_ADMIN</strong>. Al
                  completar este paso, el registro inicial quedará bloqueado de
                  forma irreversible.
                </p>
              </div>

              <form
                onSubmit={handleAdminSetupSubmit}
                className="space-y-3.5"
                noValidate
              >
                <div className="space-y-1">
                  <label
                    htmlFor="admin-setup-name"
                    className="block text-xs font-semibold text-[#1D3557]"
                  >
                    Nombre Completo *
                  </label>
                  <input
                    id="admin-setup-name"
                    type="text"
                    required
                    value={adminSetupName}
                    onChange={(e) => setAdminSetupName(e.target.value)}
                    placeholder="Ej. Alexis / Director General"
                    autoComplete="name"
                    className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:border-[#6B1724]"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label
                      htmlFor="admin-setup-email"
                      className="block text-xs font-semibold text-[#1D3557]"
                    >
                      Correo institucional o principal *
                    </label>
                    <input
                      id="admin-setup-email"
                      type="email"
                      required
                      value={adminSetupEmail}
                      onChange={(e) => setAdminSetupEmail(e.target.value)}
                      placeholder="admin@atennto.co"
                      autoComplete="username"
                      className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm font-mono focus:outline-none focus:border-[#6B1724]"
                    />
                  </div>

                  <div className="space-y-1">
                    <label
                      htmlFor="admin-setup-phone"
                      className="block text-xs font-semibold text-[#1D3557]"
                    >
                      Teléfono de contacto *
                    </label>
                    <input
                      id="admin-setup-phone"
                      type="tel"
                      required
                      value={adminSetupPhone}
                      onChange={(e) => setAdminSetupPhone(e.target.value)}
                      placeholder="Ej. 314 567 8900"
                      autoComplete="tel"
                      className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm font-mono focus:outline-none focus:border-[#6B1724]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label
                      htmlFor="admin-setup-pass"
                      className="block text-xs font-semibold text-[#1D3557]"
                    >
                      Contraseña Maestra * (mín. 6 caracteres)
                    </label>
                    <input
                      id="admin-setup-pass"
                      type="password"
                      required
                      minLength={ADMIN_MIN_PASSWORD_LENGTH}
                      value={adminSetupPassword}
                      onChange={(e) => setAdminSetupPassword(e.target.value)}
                      placeholder="Mínimo 6 caracteres"
                      autoComplete="new-password"
                      className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:border-[#6B1724]"
                    />
                  </div>

                  <div className="space-y-1">
                    <label
                      htmlFor="admin-setup-confirm"
                      className="block text-xs font-semibold text-[#1D3557]"
                    >
                      Confirmar Contraseña Maestra *
                    </label>
                    <input
                      id="admin-setup-confirm"
                      type="password"
                      required
                      minLength={ADMIN_MIN_PASSWORD_LENGTH}
                      value={adminSetupConfirm}
                      onChange={(e) => setAdminSetupConfirm(e.target.value)}
                      placeholder="Repite la Contraseña Maestra"
                      autoComplete="new-password"
                      className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:border-[#6B1724]"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={isSubmittingAdmin}
                  className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-lg bg-[#6B1724] hover:bg-[#58121D] disabled:opacity-60 text-white text-sm font-bold transition-colors min-h-[44px]"
                >
                  <span>
                    {isSubmittingAdmin
                      ? 'Activando Super Administrador...'
                      : 'Activar Super Administrador y Blindar Torre de Control'}
                  </span>
                </button>
              </form>
            </div>
          ) : (
            /* ACCESO OFICIAL BLOQUEADO (system_initialized === true) — Sin registro ni creación pública de staff */
            <div className="space-y-4">
              <div className="bg-[#F9F8F6] border border-[#1D3557]/20 rounded-xl p-4 space-y-1">
                <h4 className="font-display text-base sm:text-lg font-bold text-[#1D3557]">
                  Torre de Control ATENNTO · Acceso Oficial
                </h4>
                <p className="text-xs text-slate-600">
                  Ingresa con las credenciales asignadas de Super Administrador o
                  equipo autorizado. Bloqueo automático de 10 minutos tras 3
                  intentos fallidos.
                </p>
              </div>

              <form
                onSubmit={handleUniversalLoginSubmit}
                className="space-y-4"
                noValidate
              >
                <div className="space-y-1">
                  <label
                    htmlFor="login-identifier"
                    className="block text-xs font-semibold text-[#1D3557]"
                  >
                    Correo electrónico o Usuario / Celular *
                  </label>
                  <input
                    id="login-identifier"
                    type="text"
                    required
                    value={loginIdentifier}
                    onChange={(e) => setLoginIdentifier(e.target.value)}
                    placeholder="correo@atennto.co o número de celular"
                    autoComplete="username"
                    className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm font-mono focus:outline-none focus:border-[#1D3557]"
                  />
                </div>

                <div className="space-y-1">
                  <label
                    htmlFor="login-pass"
                    className="block text-xs font-semibold text-[#1D3557]"
                  >
                    Contraseña *
                  </label>
                  <input
                    id="login-pass"
                    type="password"
                    required
                    value={loginPassword}
                    onChange={(e) => setLoginPassword(e.target.value)}
                    placeholder="Ingresa tu contraseña"
                    autoComplete="current-password"
                    className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:border-[#1D3557]"
                  />
                </div>

                <button
                  type="submit"
                  disabled={isSubmittingAdmin}
                  className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-lg bg-[#1D3557] hover:bg-[#162944] disabled:opacity-60 text-white text-sm font-semibold transition-colors min-h-[44px]"
                >
                  <LogIn className="w-4 h-4" aria-hidden="true" />
                  <span>
                    {isSubmittingAdmin
                      ? 'Validando credenciales...'
                      : 'Ingresar a Torre de Control'}
                  </span>
                </button>
              </form>
            </div>
          )
        ) : authTab === 'login' ? (
          <div className="space-y-4">
            <form
              onSubmit={handleUniversalLoginSubmit}
              className="space-y-4"
              noValidate
            >
              <div className="space-y-1">
                <label
                  htmlFor="login-identifier"
                  className="block text-xs font-semibold text-[#1D3557]"
                >
                  Correo electrónico o Teléfono / WhatsApp *
                </label>
                <input
                  id="login-identifier"
                  type="text"
                  required
                  value={loginIdentifier}
                  onChange={(e) => setLoginIdentifier(e.target.value)}
                  placeholder={identifierPlaceholder}
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:border-[#1D3557]"
                />
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="login-pass"
                  className="block text-xs font-semibold text-[#1D3557]"
                >
                  Contraseña *
                </label>
                <input
                  id="login-pass"
                  type="password"
                  required
                  value={loginPassword}
                  onChange={(e) => setLoginPassword(e.target.value)}
                  placeholder="Tu contraseña"
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:border-[#1D3557]"
                />
              </div>

              <button
                type="submit"
                className={`w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-lg text-white text-sm font-semibold transition-colors min-h-[44px] ${
                  selectedRole === 'courier'
                    ? 'bg-[#1B4332] hover:bg-[#2D6A4F]'
                    : 'bg-[#6B1724] hover:bg-[#58121D]'
                }`}
              >
                <LogIn className="w-4 h-4" aria-hidden="true" />
                <span>
                  {selectedRole === 'owner'
                    ? 'Ingresar a Mi Panel de Comerciante'
                    : selectedRole === 'courier'
                      ? 'Ingresar al Panel de Mandadero'
                      : 'Ingresar a Mi Cuenta de Comprador'}
                </span>
              </button>
            </form>
          </div>
        ) : selectedRole === 'owner' ? (
          <MerchantKybApplicationForm
            mode="onboarding"
            businesses={businesses}
            onSubmitApplication={(data) =>
              onRegisterOwnerAndBusiness({
                ownerName: data.ownerName,
                ownerPhone: data.ownerPhone,
                ownerEmail: data.ownerEmail,
                ownerPassword: data.ownerPassword,
                businessName: data.businessName,
                businessSector: data.businessSector,
                businessAddress: data.businessAddress,
                kyb: data.kyb,
              })
            }
          />
        ) : selectedRole === 'buyer' ? (
          <form
            onSubmit={handleBuyerRegisterSubmit}
            className="space-y-4"
            noValidate
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="block text-xs font-semibold text-slate-700">
                  Nombre completo *
                </label>
                <input
                  type="text"
                  value={buyerName}
                  onChange={(e) => setBuyerName(e.target.value)}
                  placeholder="Ej. Carolina Valencia"
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm"
                />
              </div>
              <div className="space-y-1">
                <label className="block text-xs font-semibold text-slate-700">
                  WhatsApp *
                </label>
                <input
                  type="tel"
                  value={buyerPhone}
                  onChange={(e) => setBuyerPhone(e.target.value)}
                  placeholder="311 540 2290"
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm"
                />
              </div>
              <div className="space-y-1">
                <label className="block text-xs font-semibold text-slate-700">
                  Correo (opcional)
                </label>
                <input
                  type="email"
                  value={buyerEmail}
                  onChange={(e) => setBuyerEmail(e.target.value)}
                  placeholder="tu@correo.co"
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm"
                />
              </div>
              <div className="space-y-1">
                <label className="block text-xs font-semibold text-slate-700">
                  Zona / Vereda *
                </label>
                <select
                  value={buyerVereda}
                  onChange={(e) => setBuyerVereda(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm bg-white"
                >
                  {CISNEROS_DELIVERY_ZONES.map((z) => (
                    <option key={z.id} value={z.label}>
                      {z.label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="sm:col-span-2 space-y-1">
                <label className="block text-xs font-semibold text-slate-700">
                  Dirección física o punto de referencia *
                </label>
                <input
                  type="text"
                  value={buyerAddress}
                  onChange={(e) => setBuyerAddress(e.target.value)}
                  placeholder="Ej. Dos casas arriba del Parque Principal"
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm"
                />
              </div>
              <div className="sm:col-span-2 space-y-1">
                <label className="block text-xs font-semibold text-slate-700">
                  Contraseña simple *
                </label>
                <input
                  type="password"
                  value={buyerPassword}
                  onChange={(e) => setBuyerPassword(e.target.value)}
                  placeholder="Mínimo 4 caracteres"
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm"
                />
              </div>
            </div>
            <button
              type="submit"
              className="w-full py-3 px-5 rounded-lg bg-[#6B1724] hover:bg-[#58121D] text-white text-sm font-semibold min-h-[44px]"
            >
              Crear mi cuenta de Comprador / Vecino
            </button>
          </form>
        ) : (
          <CourierSecurityApplicationForm
            businesses={businesses}
            onSubmitApplication={(courier) =>
              onRegisterCourier
                ? onRegisterCourier(courier)
                : { ok: false, error: 'Registro no disponible.' }
            }
            submitLabel="Enviar postulación como Mandadero Rural"
          />
        )}
        </div>
      </div>
    </div>
  );
}
