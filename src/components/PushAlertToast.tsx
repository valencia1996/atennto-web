import { ArrowRight, BellRing, Megaphone, Moon, X } from 'lucide-react';
import type { LivePushAlertItem } from '../utils/webNotifications';

interface PushAlertToastProps {
  alerts: LivePushAlertItem[];
  onDismiss: (id: string) => void;
  onAction: (alert: LivePushAlertItem) => void;
}

export function PushAlertToast({
  alerts,
  onDismiss,
  onAction,
}: PushAlertToastProps) {
  if (alerts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      className="fixed bottom-20 md:bottom-6 right-4 z-[70] flex flex-col gap-2.5 w-[calc(100vw-32px)] max-w-sm pointer-events-none"
    >
      {alerts.map((alert) => {
        const isMerchant = alert.role === 'merchant';
        const isSystem = alert.role === 'system';
        return (
          <div
            key={alert.id}
            role="status"
            className={`pointer-events-auto bg-white rounded-xl shadow-lg border-l-4 border border-slate-200 p-4 space-y-2.5 ${
              isSystem
                ? 'border-l-[#1D3557]'
                : isMerchant
                  ? 'border-l-[#6B1724]'
                  : 'border-l-[#1B4332]'
            }`}
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-start gap-2.5 min-w-0">
                <div
                  className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                    isSystem
                      ? 'bg-[#1D3557] text-white'
                      : isMerchant
                        ? 'bg-[#6B1724] text-white'
                        : 'bg-[#1B4332] text-white'
                  }`}
                >
                  {isSystem ? (
                    <Megaphone className="w-4 h-4" aria-hidden="true" />
                  ) : alert.silencedByQuietHours ? (
                    <Moon className="w-4 h-4" aria-hidden="true" />
                  ) : (
                    <BellRing className="w-4 h-4" aria-hidden="true" />
                  )}
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-bold text-[#1D3557] leading-snug">
                    {alert.title}
                  </p>
                  <p className="text-xs text-slate-600 leading-relaxed mt-0.5">
                    {alert.body}
                  </p>
                  {alert.silencedByQuietHours && (
                    <p className="text-[11px] font-semibold text-indigo-700 mt-1 inline-flex items-center gap-1">
                      <Moon className="w-3 h-3" aria-hidden="true" />
                      <span>Recibida sin sonido (Horario de silencio activo)</span>
                    </p>
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={() => onDismiss(alert.id)}
                aria-label="Cerrar notificación"
                className="p-1 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-100 shrink-0"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            {alert.orderId && (
              <div className="flex items-center justify-end gap-2 pt-0.5">
                <button
                  type="button"
                  onClick={() => {
                    onAction(alert);
                    onDismiss(alert.id);
                  }}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-white transition-colors whitespace-nowrap ${
                    isMerchant
                      ? 'bg-[#6B1724] hover:bg-[#58121D]'
                      : 'bg-[#1B4332] hover:bg-[#2D6A4F]'
                  }`}
                >
                  <span>{isMerchant ? 'Ver pedido' : 'Ver domicilio'}</span>
                  <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
