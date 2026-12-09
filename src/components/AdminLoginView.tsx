import { useState, type FormEvent } from 'react';
import { ArrowLeft, LogIn, ShieldCheck } from 'lucide-react';
import { AtenntoLogo } from './AtenntoLogo';
import {
  ADMIN_MIN_PASSWORD_LENGTH,
  getAdminAuthMode,
  normalizePhoneDigits,
  type AdminAuthState,
} from '../utils/adminSecurity';
import { evaluatePasswordStrength } from '../config/brand';

interface AdminLoginViewProps {
  adminAuth: AdminAuthState;
  onSetupInitialAdmin: (payload: {
    nombre: string;
    email: string;
    telefono: string;
    password: string;
    confirmPassword: string;
  }) => Promise<{ ok: boolean; error?: string }>;
  onLoginAdmin: (payload: {
    identifier: string;
    password: string;
  }) => Promise<{ ok: boolean; error?: string }>;
  onBackToPublic: () => void;
  onEnterDevDemo?: () => void;
}

export function AdminLoginView({
  adminAuth,
  onSetupInitialAdmin,
  onLoginAdmin,
  onBackToPublic,
  onEnterDevDemo,
}: AdminLoginViewProps) {
  const adminAuthMode = getAdminAuthMode(adminAuth);

  const [loginIdentifier, setLoginIdentifier] = useState('');
  const [loginPassword, setLoginPassword] = useState('');

  const [setupName, setSetupName] = useState('');
  const [setupEmail, setSetupEmail] = useState('');
  const [setupPhone, setSetupPhone] = useState('');
  const [setupPassword, setSetupPassword] = useState('');
  const [setupConfirm, setSetupConfirm] = useState('');

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const setupStrength = evaluatePasswordStrength(setupPassword);

  const handleLoginSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (loginIdentifier.trim().length < 3) {
      setError('Ingresa tu correo electrónico o celular registrado.');
      return;
    }
    if (loginPassword.length === 0) {
      setError('Ingresa tu contraseña para ingresar a la Torre de Control.');
      return;
    }
    setIsSubmitting(true);
    try {
      const res = await onLoginAdmin({
        identifier: loginIdentifier.trim(),
        password: loginPassword,
      });
      if (!res.ok && res.error) {
        setError(res.error);
      }
    } catch {
      setError('No fue posible validar tus credenciales en este momento.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSetupSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    if (setupName.trim().length < 3) {
      setError(
        'Ingresa el nombre completo del Super Administrador (mínimo 3 caracteres).',
      );
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(setupEmail.trim().toLowerCase())) {
      setError('Ingresa un correo institucional o principal válido.');
      return;
    }
    if (normalizePhoneDigits(setupPhone).length < 7) {
      setError('Ingresa un teléfono de contacto válido (mínimo 7 dígitos).');
      return;
    }
    if (setupPassword.length < ADMIN_MIN_PASSWORD_LENGTH) {
      setError(
        `La contraseña maestra debe tener al menos ${ADMIN_MIN_PASSWORD_LENGTH} caracteres.`,
      );
      return;
    }
    if (setupPassword !== setupConfirm) {
      setError('La confirmación de la contraseña maestra no coincide.');
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await onSetupInitialAdmin({
        nombre: setupName.trim(),
        email: setupEmail.trim().toLowerCase(),
        telefono: setupPhone.trim(),
        password: setupPassword,
        confirmPassword: setupConfirm,
      });
      if (!res.ok && res.error) {
        setError(res.error);
      }
    } catch {
      setError('No fue posible completar la activación inicial en este momento.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-[100dvh] w-full bg-[#F8FAFC] flex flex-col items-center justify-center px-4 py-10">
      <div className="w-full max-w-md space-y-5">
        <div className="flex items-center justify-between gap-3">
          <AtenntoLogo className="h-14 w-auto" />
          <button
            type="button"
            onClick={onBackToPublic}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-[#1D3557] transition-colors min-h-[40px]"
          >
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Ir al portal</span>
          </button>
        </div>

        <section className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 sm:p-7 space-y-5">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-1.5 text-xs font-bold text-[#6B1724]">
              <ShieldCheck className="w-4 h-4" aria-hidden="true" />
              <span>Acceso Privado · Torre de Control</span>
            </div>
            <h1 className="font-display text-xl sm:text-2xl font-bold text-[#0F172A]">
              {adminAuthMode === 'modo_setup_inicial'
                ? 'Activación Inicial de Administrador'
                : 'Iniciar sesión en Torre de Control'}
            </h1>
            <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
              {adminAuthMode === 'modo_setup_inicial'
                ? 'Configura la cuenta única de Super Administrador. Al completar este paso, el registro inicial quedará cerrado permanentemente.'
                : 'Uso exclusivo del equipo autorizado de ATENNTO. Bloqueo automático de 10 minutos tras 3 intentos fallidos.'}
            </p>
          </div>

          {error && (
            <p
              role="alert"
              className="text-xs sm:text-sm font-semibold text-red-700 bg-red-50 border border-red-200 rounded-lg px-3.5 py-2.5"
            >
              {error}
            </p>
          )}

          {adminAuthMode === 'modo_setup_inicial' ? (
            <form onSubmit={handleSetupSubmit} className="space-y-4" noValidate>
              <div className="space-y-1">
                <label
                  htmlFor="private-admin-setup-name"
                  className="block text-xs font-semibold text-[#0F172A]"
                >
                  Nombre completo *
                </label>
                <input
                  id="private-admin-setup-name"
                  type="text"
                  required
                  value={setupName}
                  onChange={(e) => setSetupName(e.target.value)}
                  placeholder="Director General ATENNTO"
                  autoComplete="name"
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:border-[#6B1724]"
                />
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="private-admin-setup-email"
                  className="block text-xs font-semibold text-[#0F172A]"
                >
                  Correo institucional *
                </label>
                <input
                  id="private-admin-setup-email"
                  type="email"
                  required
                  value={setupEmail}
                  onChange={(e) => setSetupEmail(e.target.value)}
                  placeholder="admin@atennto.co"
                  autoComplete="username"
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm font-mono focus:outline-none focus:border-[#6B1724]"
                />
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="private-admin-setup-phone"
                  className="block text-xs font-semibold text-[#0F172A]"
                >
                  Teléfono de contacto *
                </label>
                <input
                  id="private-admin-setup-phone"
                  type="tel"
                  required
                  value={setupPhone}
                  onChange={(e) => setSetupPhone(e.target.value)}
                  placeholder="322 201 4658"
                  autoComplete="tel"
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm font-mono focus:outline-none focus:border-[#6B1724]"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="private-admin-setup-pass"
                  className="block text-xs font-semibold text-[#0F172A]"
                >
                  Contraseña maestra * (mínimo {ADMIN_MIN_PASSWORD_LENGTH} caracteres)
                </label>
                <input
                  id="private-admin-setup-pass"
                  type="password"
                  required
                  minLength={ADMIN_MIN_PASSWORD_LENGTH}
                  value={setupPassword}
                  onChange={(e) => setSetupPassword(e.target.value)}
                  placeholder={`Mínimo ${ADMIN_MIN_PASSWORD_LENGTH} caracteres`}
                  autoComplete="new-password"
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:border-[#6B1724]"
                />
                {setupPassword.length > 0 && (
                  <div className="space-y-1">
                    <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                      <div
                        className={`h-full transition-all duration-200 ${setupStrength.barClass}`}
                        style={{
                          width: `${(setupStrength.score / 3) * 100}%`,
                        }}
                      />
                    </div>
                    <p className={`text-[11px] font-medium ${setupStrength.textClass}`}>
                      {setupStrength.label}
                    </p>
                  </div>
                )}
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="private-admin-setup-confirm"
                  className="block text-xs font-semibold text-[#0F172A]"
                >
                  Confirmar contraseña maestra *
                </label>
                <input
                  id="private-admin-setup-confirm"
                  type="password"
                  required
                  minLength={ADMIN_MIN_PASSWORD_LENGTH}
                  value={setupConfirm}
                  onChange={(e) => setSetupConfirm(e.target.value)}
                  placeholder="Repite la contraseña maestra"
                  autoComplete="new-password"
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:border-[#6B1724]"
                />
              </div>

              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-lg bg-[#6B1724] hover:bg-[#58121D] disabled:opacity-60 text-white text-sm font-bold transition-colors min-h-[46px]"
              >
                <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                <span>
                  {isSubmitting
                    ? 'Activando Super Administrador...'
                    : 'Activar Torre de Control'}
                </span>
              </button>
            </form>
          ) : (
            <form onSubmit={handleLoginSubmit} className="space-y-4" noValidate>
              <div className="space-y-1">
                <label
                  htmlFor="private-admin-login-id"
                  className="block text-xs font-semibold text-[#0F172A]"
                >
                  Correo electrónico o celular *
                </label>
                <input
                  id="private-admin-login-id"
                  type="text"
                  required
                  value={loginIdentifier}
                  onChange={(e) => setLoginIdentifier(e.target.value)}
                  placeholder="admin@atennto.co"
                  autoComplete="username"
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm font-mono focus:outline-none focus:border-[#1D3557]"
                />
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="private-admin-login-pass"
                  className="block text-xs font-semibold text-[#0F172A]"
                >
                  Contraseña *
                </label>
                <input
                  id="private-admin-login-pass"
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
                disabled={isSubmitting}
                className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-lg bg-[#1D3557] hover:bg-[#162944] disabled:opacity-60 text-white text-sm font-semibold transition-colors min-h-[46px]"
              >
                <LogIn className="w-4 h-4" aria-hidden="true" />
                <span>
                  {isSubmitting
                    ? 'Validando credenciales...'
                    : 'Ingresar a Torre de Control'}
                </span>
              </button>
            </form>
          )}

          {import.meta.env.DEV && onEnterDevDemo && (
            <div className="pt-4 border-t border-slate-100 space-y-2">
              <button
                type="button"
                onClick={onEnterDevDemo}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg border border-[#1B4332]/35 bg-emerald-50 hover:bg-emerald-100 text-[#1B4332] text-xs sm:text-sm font-bold transition-colors min-h-[44px]"
              >
                <ShieldCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Entrar en Modo Demo (Solo pruebas)</span>
              </button>
              <p className="text-[11px] text-slate-500 text-center leading-relaxed">
                Te permite probar la Torre de Control ahora mismo sin consumir
                tu formulario único de activación inicial.
              </p>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
