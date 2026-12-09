import React from 'react';
import { WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-20 md:bottom-5 left-4 right-4 sm:right-auto z-[65] max-w-sm rounded-xl border border-amber-300 bg-slate-900/95 px-4 py-3 text-white shadow-xl backdrop-blur-xs"
    >
      <div className="flex items-start gap-3">
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-amber-500/20 text-amber-300">
          <WifiOff className="h-4 w-4" />
        </div>
        <div className="min-w-0">
          <p className="text-xs font-bold text-white">Sin conexión a internet</p>
          <p className="mt-0.5 text-[11px] leading-snug text-slate-300">
            Mostrando el directorio en caché. Reconéctate para enviar pedidos o actualizar datos.
          </p>
        </div>
      </div>
    </div>
  );
};
