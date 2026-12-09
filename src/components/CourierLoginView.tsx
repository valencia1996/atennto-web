import { useState, type FormEvent } from 'react';
import { ArrowLeft, Lock, LogIn, ShieldCheck, Truck } from 'lucide-react';
import { AtenntoLogo } from './AtenntoLogo';

interface CourierLoginViewProps {
  onLoginCourier: (
    identifier: string,
    password: string,
  ) => Promise<{ ok: boolean; error?: string }>;
  onBackToPublic: () => void;
}

export function CourierLoginView({
  onLoginCourier,
  onBackToPublic,
}: CourierLoginViewProps) {
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (identifier.trim().length < 3) {
      setError('Ingresa tu correo electrónico o número de WhatsApp registrado.');
      return;
    }
    if (password.length === 0) {
      setError('Ingresa tu contraseña para acceder al Panel de Mandadero.');
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await onLoginCourier(identifier.trim(), password);
      if (!res.ok) {
        setError(
          res.error ||
            'Credenciales inválidas. Verifica tu correo/WhatsApp y contraseña.',
        );
      }
    } catch {
      setError('No fue posible validar tus credenciales en este momento.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-[100dvh] bg-[#F8F9FA] flex flex-col justify-center items-center px-4 py-8">
      <div className="w-full max-w-md space-y-4">
        <button
          type="button"
          onClick={onBackToPublic}
          className="inline-flex items-center gap-2 text-xs sm:text-sm font-semibold text-[#1D3557] hover:text-[#6B1724] transition-colors min-h-[40px]"
        >
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          <span>Volver al portal público ATENNTO</span>
        </button>

        <div className="bg-white rounded-2xl border border-slate-200 shadow-xl overflow-hidden">
          <div className="h-2 bg-gradient-to-r from-[#1B4332] via-[#1D3557] to-[#6B1724]" />

          <div className="p-6 sm:p-8 space-y-6">
            <div className="space-y-2.5 text-center">
              <div className="flex justify-center">
                <AtenntoLogo className="h-12 w-auto" />
              </div>
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 border border-[#1B4332]/25 text-[11px] font-bold text-[#1B4332]">
                <Truck className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Acceso Privado · Red Logística «Aquí Fue»</span>
              </div>
              <h1 className="font-display text-xl sm:text-2xl font-bold text-[#1D3557]">
                Inicio de Sesión de Mandaderos
              </h1>
              <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                Ingresa con las credenciales asignadas y verificadas por la Torre de
                Control ATENNTO.
              </p>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4" noValidate>
              {error && (
                <div
                  role="alert"
                  className="text-xs sm:text-sm text-[#6B1724] bg-rose-50 border border-[#6B1724]/25 rounded-lg px-3.5 py-2.5 font-medium"
                >
                  {error}
                </div>
              )}

              <div className="space-y-1.5">
                <label
                  htmlFor="private-courier-identifier"
                  className="block text-xs font-semibold text-[#1D3557]"
                >
                  Correo electrónico o WhatsApp registrado *
                </label>
                <input
                  id="private-courier-identifier"
                  type="text"
                  autoComplete="username"
                  required
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder="tu@correo.co o 3XX XXX XXXX"
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#1B4332]/20 focus:border-[#1B4332]"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="private-courier-password"
                  className="block text-xs font-semibold text-[#1D3557]"
                >
                  Contraseña *
                </label>
                <input
                  id="private-courier-password"
                  type="password"
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Tu contraseña personal"
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#1B4332]/20 focus:border-[#1B4332]"
                />
              </div>

              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-[#1B4332] hover:bg-[#143325] disabled:opacity-60 text-white text-sm font-bold transition-colors min-h-[46px]"
              >
                <LogIn className="w-4 h-4" aria-hidden="true" />
                <span>
                  {isSubmitting
                    ? 'Verificando credenciales...'
                    : 'Ingresar al Panel de Mandadero'}
                </span>
              </button>
            </form>

            <div className="rounded-xl bg-[#F8F9FA] border border-slate-200 p-3.5 flex items-start gap-2.5 text-[11px] text-slate-600">
              <ShieldCheck
                className="w-4 h-4 text-[#1D3557] shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <p className="leading-relaxed">
                <strong className="text-[#1D3557]">Acceso exclusivo por invitación:</strong>{' '}
                la vinculación y activación de mandaderos se realiza únicamente desde
                la Torre de Control ATENNTO tras validación documental.
              </p>
            </div>
          </div>

          <div className="bg-[#F8FAFC] border-t border-slate-100 px-6 py-3 flex items-center justify-center gap-1.5 text-[11px] text-slate-500">
            <Lock className="w-3.5 h-3.5 text-[#1B4332]" aria-hidden="true" />
            <span>Autenticación cifrada vía servidor ATENNTO</span>
          </div>
        </div>
      </div>
    </div>
  );
}
