import React, { useState } from 'react';
import { Download, Smartphone, Share, PlusSquare, X, CheckCircle2 } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'sidebar' | 'footer';
  onActionComplete?: () => void;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  variant = 'sidebar',
  onActionComplete,
}) => {
  const { isInstallable, isInstalled, isIOS, isNativeApp, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);
  const [justInstalled, setJustInstalled] = useState(false);

  // Never show install prompt if already running as installed PWA or native Capacitor app
  if (isInstalled || isNativeApp) {
    if (justInstalled && variant === 'sidebar') {
      return (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-semibold text-emerald-800">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
          <span>ATENNTO instalada en tu dispositivo</span>
        </div>
      );
    }
    return null;
  }

  // Show on Chromium/Android/Desktop when beforeinstallprompt fired, or on iOS Safari (manual Add to Home Screen)
  if (!isInstallable && !isIOS) {
    return null;
  }

  const handleClick = async () => {
    if (isIOS && !isInstallable) {
      setShowIOSGuide(true);
      return;
    }
    const outcome = await install();
    if (outcome === 'accepted') {
      setJustInstalled(true);
      onActionComplete?.();
    }
  };

  return (
    <>
      {variant === 'sidebar' ? (
        <button
          type="button"
          onClick={handleClick}
          className="w-full min-h-[44px] flex items-center justify-center gap-2 rounded-xl border border-[#6B1724]/25 bg-[#6B1724]/5 px-4 py-2.5 text-sm font-bold text-[#6B1724] hover:bg-[#6B1724] hover:text-white transition-colors"
        >
          {isIOS && !isInstallable ? (
            <Smartphone className="h-4 w-4 shrink-0" />
          ) : (
            <Download className="h-4 w-4 shrink-0" />
          )}
          <span>Instalar App ATENNTO</span>
        </button>
      ) : (
        <button
          type="button"
          onClick={handleClick}
          className="mt-4 inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[#6B1724]/25 bg-white px-4 py-2 text-xs font-bold text-[#6B1724] shadow-xs hover:bg-[#6B1724] hover:text-white transition-colors"
        >
          {isIOS && !isInstallable ? (
            <Smartphone className="h-4 w-4 shrink-0" />
          ) : (
            <Download className="h-4 w-4 shrink-0" />
          )}
          <span>Instalar App en tu celular</span>
        </button>
      )}

      {showIOSGuide && (
        <div
          className="fixed inset-0 z-[100] flex items-end md:items-center justify-center bg-slate-900/60 backdrop-blur-xs p-0 md:p-4"
          onClick={() => setShowIOSGuide(false)}
          role="dialog"
          aria-modal="true"
          aria-labelledby="ios-install-title"
        >
          <div
            className="w-full md:max-w-md rounded-t-3xl md:rounded-2xl bg-white p-5 pb-safe shadow-2xl border border-slate-200"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mx-auto mb-3 h-1.5 w-12 rounded-full bg-slate-200 md:hidden" />
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#6B1724] text-white font-black text-lg">
                  A
                </div>
                <div>
                  <h3 id="ios-install-title" className="text-base font-bold text-slate-900">
                    Instalar ATENNTO en iPhone / iPad
                  </h3>
                  <p className="text-xs text-slate-500">
                    Acceso directo desde tu pantalla de inicio
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                aria-label="Cerrar instrucciones de instalación"
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <ol className="mt-5 space-y-3 text-sm text-slate-700">
              <li className="flex items-start gap-3 rounded-xl bg-slate-50 p-3 border border-slate-100">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#6B1724] text-xs font-bold text-white">
                  1
                </span>
                <span className="leading-snug">
                  Toca el botón{' '}
                  <strong className="inline-flex items-center gap-1 text-slate-900">
                    <Share className="h-3.5 w-3.5 text-[#1D3557]" /> Compartir
                  </strong>{' '}
                  en la barra inferior de Safari.
                </span>
              </li>
              <li className="flex items-start gap-3 rounded-xl bg-slate-50 p-3 border border-slate-100">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#6B1724] text-xs font-bold text-white">
                  2
                </span>
                <span className="leading-snug">
                  Desliza hacia abajo y selecciona{' '}
                  <strong className="inline-flex items-center gap-1 text-slate-900">
                    <PlusSquare className="h-3.5 w-3.5 text-[#1D3557]" /> Agregar a inicio
                  </strong>
                  .
                </span>
              </li>
              <li className="flex items-start gap-3 rounded-xl bg-slate-50 p-3 border border-slate-100">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#6B1724] text-xs font-bold text-white">
                  3
                </span>
                <span className="leading-snug">
                  Pulsa <strong className="text-slate-900">Agregar</strong> en la esquina superior derecha para abrir ATENNTO como aplicación.
                </span>
              </li>
            </ol>

            <button
              type="button"
              onClick={() => {
                setShowIOSGuide(false);
                onActionComplete?.();
              }}
              className="mt-5 w-full min-h-[44px] rounded-xl bg-[#6B1724] px-4 py-2.5 text-sm font-bold text-white hover:bg-[#53111B] transition-colors"
            >
              Entendido
            </button>
          </div>
        </div>
      )}
    </>
  );
};
