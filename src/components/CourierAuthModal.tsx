import { useEffect, useState, type FormEvent } from 'react';
import { X, LogIn, UserPlus } from 'lucide-react';
import type { BusinessRecord, CourierRecord } from '../data/directory';
import { AtenntoLogo } from './AtenntoLogo';
import { CourierSecurityApplicationForm } from './CourierSecurityApplicationForm';

interface CourierAuthModalProps {
  isOpen: boolean;
  businesses?: BusinessRecord[];
  onClose: () => void;
  onRegisterCourier: (courier: CourierRecord) => { ok: boolean; error?: string };
  onLoginCourier: (
    email: string,
    password: string,
  ) => { ok: boolean; error?: string };
}

export function CourierAuthModal({
  isOpen,
  businesses = [],
  onClose,
  onRegisterCourier,
  onLoginCourier,
}: CourierAuthModalProps) {
  const [tab, setTab] = useState<'register' | 'login'>('register');
  const [error, setError] = useState<string | null>(null);

  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleLoginSubmit = (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    const res = onLoginCourier(loginEmail.trim(), loginPassword);
    if (!res.ok) {
      setError(res.error || 'Correo o contraseña incorrectos.');
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="courier-auth-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 overflow-y-auto bg-black/50 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-2xl border border-slate-200 w-[94vw] max-w-lg sm:max-w-2xl max-h-[85dvh] flex flex-col overflow-hidden my-auto shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="shrink-0 flex items-start justify-between gap-3 border-b border-slate-100 p-4 sm:px-6 sm:py-5">
          <div className="space-y-1 min-w-0">
            <AtenntoLogo className="h-7 w-auto" />
            <p className="text-xs font-bold text-[#1B4332] break-words">
              Aquí Fue Logística · Red de Mandaderos Verificados
            </p>
            <h2
              id="courier-auth-title"
              className="font-display text-lg sm:text-xl font-bold text-[#1D3557] leading-snug break-words"
            >
              Postúlate como Mandadero en Cisneros y el Nordeste
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar ventana"
            className="p-2 rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-100 shrink-0"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </header>

        <div className="flex-1 overflow-y-auto overscroll-contain p-4 sm:p-6 space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 p-1 rounded-xl bg-[#F8F9FA] border border-slate-200">
            <button
              type="button"
              onClick={() => {
                setTab('register');
                setError(null);
              }}
              className={`inline-flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-lg text-xs sm:text-sm font-semibold transition-colors ${
                tab === 'register'
                  ? 'bg-[#6B1724] text-white'
                  : 'text-[#1D3557] hover:bg-white'
              }`}
            >
              <UserPlus className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Postularme (Filtros de Seguridad)</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setTab('login');
                setError(null);
              }}
              className={`inline-flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-lg text-xs sm:text-sm font-semibold transition-colors ${
                tab === 'login'
                  ? 'bg-[#1D3557] text-white'
                  : 'text-[#1D3557] hover:bg-white'
              }`}
            >
              <LogIn className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Ya soy Mandadero</span>
            </button>
          </div>

          {tab === 'register' ? (
            <CourierSecurityApplicationForm
              businesses={businesses}
              onSubmitApplication={onRegisterCourier}
              submitLabel="Enviar postulación para auditoría y crear perfil"
            />
          ) : (
            <form
              id="courier-login-form"
              onSubmit={handleLoginSubmit}
              className="space-y-4"
              noValidate
            >
              {error && (
                <p
                  role="alert"
                  className="text-xs sm:text-sm text-[#6B1724] bg-rose-50 border border-[#6B1724]/25 rounded-lg px-3.5 py-2.5"
                >
                  {error}
                </p>
              )}
              <div className="space-y-1">
                <label className="block text-xs font-semibold text-[#1D3557]">
                  Correo del mandadero
                </label>
                <input
                  type="email"
                  value={loginEmail}
                  onChange={(e) => setLoginEmail(e.target.value)}
                  placeholder="tu@correo.com"
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm"
                />
              </div>
              <div className="space-y-1">
                <label className="block text-xs font-semibold text-[#1D3557]">
                  Contraseña
                </label>
                <input
                  type="password"
                  value={loginPassword}
                  onChange={(e) => setLoginPassword(e.target.value)}
                  placeholder="Tu contraseña"
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm"
                />
              </div>
            </form>
          )}
        </div>

        <footer className="shrink-0 bg-[#F8F9FA] border-t border-slate-200 p-4 sm:px-6 sm:py-4 flex flex-col sm:flex-row items-stretch sm:items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2.5 rounded-lg bg-white border border-slate-300 text-xs sm:text-sm font-semibold text-slate-700 hover:bg-slate-50 min-h-[44px]"
          >
            Cerrar
          </button>
          {tab === 'login' && (
            <button
              type="submit"
              form="courier-login-form"
              className="flex-1 sm:flex-none px-5 py-2.5 rounded-lg bg-[#1D3557] hover:bg-[#162944] text-white text-xs sm:text-sm font-semibold transition-colors min-h-[44px]"
            >
              Ingresar al Panel de Mandadero
            </button>
          )}
        </footer>
      </div>
    </div>
  );
}
