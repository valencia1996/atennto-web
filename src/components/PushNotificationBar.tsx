import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  BellOff,
  BellRing,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Moon,
  Send,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  QUIET_HOURS_PRESETS,
  formatQuietTime12h,
  isWithinQuietHours,
  type NotificationPermissionState,
  type QuietDayIndex,
  type QuietHoursConfig,
} from '../utils/webNotifications';

interface PushNotificationBarProps {
  role: 'merchant' | 'courier';
  permission: NotificationPermissionState;
  enabled: boolean;
  soundEnabled: boolean;
  quietHours: QuietHoursConfig;
  courierInService?: boolean;
  feedbackMessage: string | null;
  onEnable: () => void;
  onToggleEnabled: () => void;
  onToggleSound: () => void;
  onUpdateQuietHours: (next: QuietHoursConfig) => void;
  onSendTest: () => void;
}

const WEEK_DAYS: Array<{ id: QuietDayIndex; short: string; label: string }> = [
  { id: 1, short: 'L', label: 'Lunes' },
  { id: 2, short: 'M', label: 'Martes' },
  { id: 3, short: 'X', label: 'Miércoles' },
  { id: 4, short: 'J', label: 'Jueves' },
  { id: 5, short: 'V', label: 'Viernes' },
  { id: 6, short: 'S', label: 'Sábado' },
  { id: 0, short: 'D', label: 'Domingo' },
];

export function PushNotificationBar({
  role,
  permission,
  enabled,
  soundEnabled,
  quietHours,
  courierInService = true,
  feedbackMessage,
  onEnable,
  onToggleEnabled,
  onToggleSound,
  onUpdateQuietHours,
  onSendTest,
}: PushNotificationBarProps) {
  const [quietPanelOpen, setQuietPanelOpen] = useState(false);
  const [nowTick, setNowTick] = useState(() => Date.now());

  // Re-evaluar cada minuto para mostrar en vivo si el horario de silencio está activo ahora
  useEffect(() => {
    const timer = window.setInterval(() => {
      setNowTick(Date.now());
    }, 60_000);
    return () => window.clearInterval(timer);
  }, []);

  const isMerchant = role === 'merchant';
  const isActive = permission === 'granted' && enabled;
  const isDenied = permission === 'denied';
  const isUnsupported = permission === 'unsupported';
  const isQuietNow = isWithinQuietHours(quietHours, new Date(nowTick));

  const title = isMerchant
    ? 'Alertas push de nuevos pedidos'
    : 'Alertas push de nuevos domicilios disponibles';

  const subtitle = isUnsupported
    ? 'Tu navegador no soporta Web Notifications nativas. Seguirás viendo alertas dentro del panel.'
    : isDenied
      ? 'Permiso bloqueado en el navegador. Habilita notificaciones en el ícono del candado junto a la dirección web.'
      : isQuietNow
        ? `Horario de silencio activo hasta las ${formatQuietTime12h(quietHours.endTime)}: ${
            quietHours.muteSoundOnly
              ? 'sin timbre sonoro, manteniendo los avisos visibles en el panel.'
              : 'notificaciones push del navegador y sonidos pausados automáticamente.'
          }`
        : isActive
          ? isMerchant
            ? 'Activas: recibirás aviso inmediato en tu celular o PC cada vez que entre una nueva comanda.'
            : courierInService
              ? 'Activas: recibirás aviso inmediato cuando haya un nuevo domicilio disponible para tu vehículo.'
              : 'Permiso listo: activa tu estado "En servicio" arriba para recibir alertas de nuevos domicilios.'
          : isMerchant
            ? 'Activa las notificaciones del navegador para enterarte al instante cuando un cliente haga un pedido.'
            : 'Activa las notificaciones del navegador para recibir alertas apenas haya un domicilio disponible.';

  const accentBg = isMerchant
    ? 'bg-[#6B1724] hover:bg-[#58121D]'
    : 'bg-[#1B4332] hover:bg-[#2D6A4F]';

  const activeBorder = isMerchant
    ? 'border-[#6B1724]/25 bg-rose-50/40'
    : 'border-[#1B4332]/25 bg-emerald-50/40';

  const crossesMidnight = quietHours.startTime > quietHours.endTime;

  const handleToggleDay = (dayId: QuietDayIndex) => {
    const exists = quietHours.days.includes(dayId);
    const nextDays = exists
      ? quietHours.days.filter((d) => d !== dayId)
      : [...quietHours.days, dayId].sort((a, b) => a - b);
    onUpdateQuietHours({
      ...quietHours,
      days: nextDays,
    });
  };

  return (
    <div
      className={`rounded-xl border px-4 py-3.5 transition-colors space-y-3 ${
        isDenied
          ? 'border-amber-300 bg-amber-50/70'
          : isQuietNow
            ? 'border-indigo-300 bg-indigo-50/50'
            : isActive
              ? activeBorder
              : 'border-slate-200 bg-[#F8F9FA]'
      }`}
    >
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0">
          <div
            className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 mt-0.5 ${
              isDenied
                ? 'bg-amber-100 text-amber-800'
                : isQuietNow
                  ? 'bg-[#1D3557] text-white'
                  : isActive
                    ? isMerchant
                      ? 'bg-[#6B1724] text-white'
                      : 'bg-[#1B4332] text-white'
                    : 'bg-white border border-slate-200 text-[#1D3557]'
            }`}
          >
            {isDenied ? (
              <AlertTriangle className="w-4 h-4" aria-hidden="true" />
            ) : isQuietNow ? (
              <Moon className="w-4 h-4" aria-hidden="true" />
            ) : isActive ? (
              <BellRing className="w-4 h-4" aria-hidden="true" />
            ) : (
              <Bell className="w-4 h-4" aria-hidden="true" />
            )}
          </div>

          <div className="min-w-0 space-y-0.5">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
              <p className="text-xs sm:text-sm font-bold text-[#1D3557]">
                {title}
              </p>
              <span
                className={`text-[11px] font-semibold ${
                  isDenied
                    ? 'text-amber-800'
                    : isQuietNow
                      ? 'text-indigo-800'
                      : isActive
                        ? 'text-[#1B4332]'
                        : 'text-slate-500'
                }`}
              >
                {isUnsupported
                  ? '· Solo alertas en pantalla'
                  : isDenied
                    ? '· Bloqueadas en navegador'
                    : isQuietNow
                      ? `· En silencio hasta ${formatQuietTime12h(quietHours.endTime)}`
                      : isActive
                        ? '· Activas'
                        : permission === 'granted'
                          ? '· Pausadas'
                          : '· Sin activar'}
              </span>
              {quietHours.enabled && !isQuietNow && (
                <span className="text-[11px] font-semibold text-[#1D3557]/80 font-mono tabular-nums">
                  · Silencio programado {formatQuietTime12h(quietHours.startTime)}–
                  {formatQuietTime12h(quietHours.endTime)}
                </span>
              )}
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">{subtitle}</p>
            {feedbackMessage && (
              <p
                role="status"
                className="text-xs font-semibold text-[#1B4332] pt-0.5 inline-flex items-center gap-1.5"
              >
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>{feedbackMessage}</span>
              </p>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {!isUnsupported && permission !== 'granted' && (
            <button
              type="button"
              onClick={onEnable}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-white text-xs font-semibold transition-colors whitespace-nowrap min-h-[38px] ${accentBg}`}
            >
              <BellRing className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Activar alertas push</span>
            </button>
          )}

          {permission === 'granted' && (
            <>
              <button
                type="button"
                onClick={onToggleEnabled}
                aria-pressed={enabled}
                className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold border transition-colors whitespace-nowrap min-h-[38px] ${
                  enabled
                    ? 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100'
                    : `${accentBg} border-transparent text-white`
                }`}
              >
                {enabled ? (
                  <>
                    <BellOff className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Pausar alertas</span>
                  </>
                ) : (
                  <>
                    <BellRing className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Reanudar alertas</span>
                  </>
                )}
              </button>

              {enabled && (
                <button
                  type="button"
                  onClick={onSendTest}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white hover:bg-slate-100 border border-slate-300 text-xs font-semibold text-[#1D3557] transition-colors whitespace-nowrap min-h-[38px]"
                >
                  <Send className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Probar alerta</span>
                </button>
              )}
            </>
          )}

          <button
            type="button"
            onClick={onToggleSound}
            aria-pressed={soundEnabled}
            title={
              soundEnabled
                ? 'Silenciar sonido de alerta'
                : 'Activar sonido de alerta'
            }
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white hover:bg-slate-100 border border-slate-300 text-xs font-medium text-slate-700 transition-colors whitespace-nowrap min-h-[38px]"
          >
            {soundEnabled ? (
              <>
                <Volume2 className="w-3.5 h-3.5 text-[#1B4332]" aria-hidden="true" />
                <span>Sonido</span>
              </>
            ) : (
              <>
                <VolumeX className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
                <span>Silencio</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => setQuietPanelOpen((prev) => !prev)}
            aria-expanded={quietPanelOpen}
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold border transition-colors whitespace-nowrap min-h-[38px] ${
              quietHours.enabled
                ? 'bg-[#1D3557] text-white border-[#1D3557] hover:bg-[#152842]'
                : 'bg-white text-[#1D3557] border-slate-300 hover:bg-slate-100'
            }`}
          >
            <Moon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>Horario de silencio</span>
            {quietPanelOpen ? (
              <ChevronUp className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            ) : (
              <ChevronDown className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>

      {/* Sección configurable de Horarios de Silencio (No Molestar nocturno / fuera de jornada) */}
      {quietPanelOpen && (
        <div className="pt-3 border-t border-slate-200/80 space-y-3.5">
          <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-0.5">
                <p className="text-xs sm:text-sm font-extrabold text-[#1D3557] inline-flex items-center gap-1.5">
                  <Clock className="w-4 h-4 text-[#6B1724]" aria-hidden="true" />
                  <span>
                    Horario de silencio ·{' '}
                    {isMerchant ? 'Panel de Comercio' : 'Panel de Mandadero'}
                  </span>
                </p>
                <p className="text-xs text-slate-600">
                  Evita timbres o alertas sonoras durante la noche o fuera de tu
                  jornada laboral. Se guarda automáticamente en este dispositivo.
                </p>
              </div>

              <button
                type="button"
                role="switch"
                aria-checked={quietHours.enabled}
                onClick={() =>
                  onUpdateQuietHours({
                    ...quietHours,
                    enabled: !quietHours.enabled,
                  })
                }
                className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-bold border transition-colors whitespace-nowrap shrink-0 min-h-[38px] ${
                  quietHours.enabled
                    ? 'bg-[#1D3557] text-white border-[#1D3557] hover:bg-[#152842]'
                    : 'bg-slate-50 text-slate-700 border-slate-300 hover:bg-slate-100'
                }`}
              >
                <Moon className="w-3.5 h-3.5" aria-hidden="true" />
                <span>
                  {quietHours.enabled
                    ? 'Horario de silencio activado'
                    : 'Activar horario de silencio'}
                </span>
              </button>
            </div>

            {/* Accesos rápidos de jornada */}
            <div className="space-y-1.5">
              <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500">
                Horarios sugeridos
              </p>
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-2">
                {QUIET_HOURS_PRESETS.map((preset) => {
                  const isCurrentPreset =
                    quietHours.enabled &&
                    quietHours.startTime === preset.startTime &&
                    quietHours.endTime === preset.endTime &&
                    quietHours.days.length === preset.days.length &&
                    preset.days.every((d) => quietHours.days.includes(d));
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() =>
                        onUpdateQuietHours({
                          ...quietHours,
                          enabled: true,
                          startTime: preset.startTime,
                          endTime: preset.endTime,
                          days: [...preset.days],
                        })
                      }
                      className={`text-left px-3 py-2 rounded-lg border text-xs transition-colors ${
                        isCurrentPreset
                          ? 'bg-[#1D3557] text-white border-[#1D3557]'
                          : 'bg-[#F8F9FA] text-[#1D3557] border-slate-200 hover:border-slate-300 hover:bg-slate-100'
                      }`}
                    >
                      <span className="block font-bold leading-snug">
                        {preset.label}
                      </span>
                      <span
                        className={`block text-[11px] font-mono tabular-nums ${
                          isCurrentPreset ? 'text-slate-200' : 'text-slate-500'
                        }`}
                      >
                        {preset.hint}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Rango horario personalizado + Días de la semana */}
            <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-start">
              <div className="md:col-span-5 grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label
                    htmlFor={`quiet-start-${role}`}
                    className="block text-[11px] font-bold uppercase tracking-wide text-slate-600"
                  >
                    Silenciar desde
                  </label>
                  <input
                    id={`quiet-start-${role}`}
                    type="time"
                    value={quietHours.startTime}
                    onChange={(e) => {
                      if (!e.target.value) return;
                      onUpdateQuietHours({
                        ...quietHours,
                        enabled: true,
                        startTime: e.target.value,
                      });
                    }}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs sm:text-sm font-mono font-semibold text-[#1D3557] tabular-nums focus:outline-none focus:ring-2 focus:ring-[#1D3557]/25 focus:border-[#1D3557]"
                  />
                  <p className="text-[11px] text-slate-500 font-mono tabular-nums">
                    {formatQuietTime12h(quietHours.startTime)}
                  </p>
                </div>

                <div className="space-y-1">
                  <label
                    htmlFor={`quiet-end-${role}`}
                    className="block text-[11px] font-bold uppercase tracking-wide text-slate-600"
                  >
                    Reanudar a las
                  </label>
                  <input
                    id={`quiet-end-${role}`}
                    type="time"
                    value={quietHours.endTime}
                    onChange={(e) => {
                      if (!e.target.value) return;
                      onUpdateQuietHours({
                        ...quietHours,
                        enabled: true,
                        endTime: e.target.value,
                      });
                    }}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs sm:text-sm font-mono font-semibold text-[#1D3557] tabular-nums focus:outline-none focus:ring-2 focus:ring-[#1D3557]/25 focus:border-[#1D3557]"
                  />
                  <p className="text-[11px] text-slate-500 font-mono tabular-nums">
                    {formatQuietTime12h(quietHours.endTime)}
                    {crossesMidnight ? ' (día sig.)' : ''}
                  </p>
                </div>
              </div>

              <div className="md:col-span-7 space-y-1.5">
                <p className="text-[11px] font-bold uppercase tracking-wide text-slate-600">
                  Días en los que aplica el silencio
                </p>
                <div className="grid grid-cols-7 gap-1.5 max-w-xs">
                  {WEEK_DAYS.map((day) => {
                    const selected = quietHours.days.includes(day.id);
                    return (
                      <button
                        key={day.id}
                        type="button"
                        aria-pressed={selected}
                        aria-label={day.label}
                        title={day.label}
                        onClick={() => handleToggleDay(day.id)}
                        className={`h-10 rounded-lg text-xs font-bold border transition-colors ${
                          selected
                            ? 'bg-[#6B1724] text-white border-[#6B1724]'
                            : 'bg-[#F8F9FA] text-slate-600 border-slate-300 hover:bg-slate-100'
                        }`}
                      >
                        {day.short}
                      </button>
                    );
                  })}
                </div>
                {quietHours.days.length === 0 && (
                  <p className="text-[11px] font-semibold text-amber-700">
                    Selecciona al menos un día para que el horario de silencio se
                    aplique automáticamente.
                  </p>
                )}
              </div>
            </div>

            {/* Comportamiento durante el silencio */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1 border-t border-slate-100">
              <button
                type="button"
                aria-pressed={quietHours.muteSoundOnly}
                onClick={() =>
                  onUpdateQuietHours({
                    ...quietHours,
                    muteSoundOnly: true,
                  })
                }
                className={`text-left p-3 rounded-lg border text-xs transition-colors ${
                  quietHours.muteSoundOnly
                    ? 'border-[#1B4332] bg-emerald-50/70 text-[#1D3557]'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                }`}
              >
                <span className="inline-flex items-center gap-1.5 font-bold text-[#1D3557]">
                  <BellOff className="w-3.5 h-3.5 text-[#1B4332]" aria-hidden="true" />
                  <span>Solo silenciar alertas sonoras (Recomendado)</span>
                </span>
                <span className="block text-[11px] text-slate-600 mt-0.5">
                  No suena el timbre ni vibra la notificación, pero los avisos
                  quedan visibles en tu panel al regresar.
                </span>
              </button>

              <button
                type="button"
                aria-pressed={!quietHours.muteSoundOnly}
                onClick={() =>
                  onUpdateQuietHours({
                    ...quietHours,
                    muteSoundOnly: false,
                  })
                }
                className={`text-left p-3 rounded-lg border text-xs transition-colors ${
                  !quietHours.muteSoundOnly
                    ? 'border-[#1D3557] bg-slate-100 text-[#1D3557]'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                }`}
              >
                <span className="block font-bold text-[#1D3557]">
                  🌙 Silencio total (sin push emergentes)
                </span>
                <span className="block text-[11px] text-slate-600 mt-0.5">
                  Detiene tanto el sonido como las notificaciones push del
                  navegador durante el horario elegido.
                </span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
