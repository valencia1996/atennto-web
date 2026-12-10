import React, { useMemo, useState } from 'react';
import {
  Calendar,
  Clock,
  Home,
  Building2,
  CheckCircle2,
  XCircle,
  RefreshCw,
  MessageCircle,
  Ban,
  Trash2,
  Save,
  ShieldCheck,
  MapPin,
} from 'lucide-react';
import type {
  AppointmentRecord,
  BusinessBookingConfig,
  BusinessRecord,
  ManualTimeBlock,
} from '../data/directory';
import {
  CISNEROS_ZONAS,
  DEFAULT_BUSINESS_BOOKING_CONFIG,
} from '../data/directory';
import {
  buildMerchantAppointmentReplyMessage,
  formatFriendlyDateEs,
  formatTime12h,
  getColombiaTodayIso,
  normalizeColombiaWhatsApp,
} from '../utils/appointmentSlots';

interface AppointmentManagerPanelProps {
  business: BusinessRecord;
  appointments: AppointmentRecord[];
  onUpdateBusiness: (
    updated: BusinessRecord,
  ) => Promise<{ ok: boolean; error?: string } | void> | void;
  onUpdateAppointment: (
    updated: AppointmentRecord,
  ) => Promise<{ ok: boolean; error?: string } | void> | void;
}

const WEEKDAY_LABELS: Array<{ day: number; label: string }> = [
  { day: 1, label: 'Lunes' },
  { day: 2, label: 'Martes' },
  { day: 3, label: 'Miércoles' },
  { day: 4, label: 'Jueves' },
  { day: 5, label: 'Viernes' },
  { day: 6, label: 'Sábado' },
  { day: 0, label: 'Domingo' },
];

export const AppointmentManagerPanel: React.FC<AppointmentManagerPanelProps> = ({
  business,
  appointments,
  onUpdateBusiness,
  onUpdateAppointment,
}) => {
  const initialCfg: BusinessBookingConfig = useMemo(
    () => ({
      ...DEFAULT_BUSINESS_BOOKING_CONFIG,
      ...(business.bookingConfig || {}),
      weeklySchedule: {
        ...DEFAULT_BUSINESS_BOOKING_CONFIG.weeklySchedule,
        ...(business.bookingConfig?.weeklySchedule || {}),
      },
      manualBlocks: business.bookingConfig?.manualBlocks || [],
    }),
    [business.bookingConfig]
  );

  const [config, setConfig] = useState<BusinessBookingConfig>(initialCfg);
  const [filterTab, setFilterTab] = useState<'pendientes' | 'confirmadas' | 'historial'>('pendientes');
  const [saveBanner, setSaveBanner] = useState<string | null>(null);

  // Bloqueo rápido "Bloquear horas hoy" (2 toques)
  const todayIso = getColombiaTodayIso();
  const [blockDate, setBlockDate] = useState<string>(todayIso);
  const [blockStart, setBlockStart] = useState<string>('14:00');
  const [blockEnd, setBlockEnd] = useState<string>('16:00');
  const [blockReason, setBlockReason] = useState<string>('Diligencia / ocupación local');

  // Estado inline para reprogramación
  const [reschedulingId, setReschedulingId] = useState<string | null>(null);
  const [rescheduleDate, setRescheduleDate] = useState<string>(todayIso);
  const [rescheduleTime, setRescheduleTime] = useState<string>('10:00');
  const [rescheduleNote, setRescheduleNote] = useState<string>('');

  const businessAppointments = useMemo(
    () =>
      appointments
        .filter((a) => a.businessId === business.id)
        .sort((a, b) => `${a.date}T${a.startTime}`.localeCompare(`${b.date}T${b.startTime}`)),
    [appointments, business.id]
  );

  const pendingAppointments = businessAppointments.filter(
    (a) => a.status === 'pendiente_confirmacion'
  );
  const confirmedAppointments = businessAppointments.filter(
    (a) => a.status === 'confirmada' || a.status === 'reprogramada'
  );
  const historyAppointments = businessAppointments.filter(
    (a) => a.status === 'completada' || a.status === 'cancelada'
  );

  const visibleAppointments =
    filterTab === 'pendientes'
      ? pendingAppointments
      : filterTab === 'confirmadas'
        ? confirmedAppointments
        : historyAppointments;

  const persistBookingConfig = async (
    nextConfig: BusinessBookingConfig,
    message: string,
  ) => {
    const prevConfig = config;
    setConfig(nextConfig);
    const result = await onUpdateBusiness({
      ...business,
      bookingConfig: nextConfig,
    });
    if (result && result.ok === false) {
      setConfig(prevConfig);
      setSaveBanner(
        result.error || 'No se pudo guardar la configuración de agenda en el servidor.',
      );
      return;
    }
    setSaveBanner(message);
    window.setTimeout(() => setSaveBanner(null), 3500);
  };

  const handleAddQuickBlock = (e: React.FormEvent) => {
    e.preventDefault();
    if (!blockDate || !blockStart || !blockEnd || blockEnd <= blockStart) {
      setSaveBanner('Verifica que la hora de fin sea posterior a la hora de inicio.');
      return;
    }
    const newBlock: ManualTimeBlock = {
      id: `blk-${Date.now()}`,
      date: blockDate,
      startTime: blockStart,
      endTime: blockEnd,
      reason: blockReason.trim() || 'Horario bloqueado manualmente',
      createdAt: new Date().toISOString(),
    };
    const nextConfig: BusinessBookingConfig = {
      ...config,
      enabled: true,
      manualBlocks: [newBlock, ...(config.manualBlocks || [])],
    };
    persistBookingConfig(
      nextConfig,
      `Horario bloqueado (${formatFriendlyDateEs(blockDate)}, ${formatTime12h(blockStart)} - ${formatTime12h(blockEnd)}).`
    );
  };

  const handleRemoveBlock = (blockId: string) => {
    const nextConfig: BusinessBookingConfig = {
      ...config,
      manualBlocks: (config.manualBlocks || []).filter((b) => b.id !== blockId),
    };
    persistBookingConfig(nextConfig, 'Bloqueo de horario eliminado.');
  };

  const buildClientWaLink = (
    apt: AppointmentRecord,
    action: 'confirmar' | 'reprogramar' | 'cancelar',
    extraNote?: string
  ) => {
    const digits = normalizeColombiaWhatsApp(apt.clientPhone);
    if (!digits) return '';
    const msg = buildMerchantAppointmentReplyMessage(apt, action, extraNote);
    return `https://wa.me/${digits}?text=${encodeURIComponent(msg)}`;
  };

  const handleAcceptAppointment = async (apt: AppointmentRecord) => {
    const updated: AppointmentRecord = {
      ...apt,
      status: 'confirmada',
      updatedAt: new Date().toISOString(),
    };
    const result = await onUpdateAppointment(updated);
    if (result && result.ok === false) {
      setSaveBanner(
        result.error || 'No se pudo confirmar la cita en el servidor.',
      );
      return;
    }
    setSaveBanner('Cita confirmada y guardada en el servidor.');
    window.setTimeout(() => setSaveBanner(null), 3500);
  };

  const handleCancelAppointment = async (apt: AppointmentRecord) => {
    const updated: AppointmentRecord = {
      ...apt,
      status: 'cancelada',
      updatedAt: new Date().toISOString(),
    };
    const result = await onUpdateAppointment(updated);
    if (result && result.ok === false) {
      setSaveBanner(
        result.error || 'No se pudo cancelar la cita en el servidor.',
      );
      return;
    }
    setSaveBanner('Cita cancelada y guardada en el servidor.');
    window.setTimeout(() => setSaveBanner(null), 3500);
  };

  const handleCompleteAppointment = async (apt: AppointmentRecord) => {
    const updated: AppointmentRecord = {
      ...apt,
      status: 'completada',
      updatedAt: new Date().toISOString(),
    };
    const result = await onUpdateAppointment(updated);
    if (result && result.ok === false) {
      setSaveBanner(
        result.error || 'No se pudo marcar la cita como completada en el servidor.',
      );
      return;
    }
    setSaveBanner('Cita marcada como completada.');
    window.setTimeout(() => setSaveBanner(null), 3500);
  };

  const handleStartReschedule = (apt: AppointmentRecord) => {
    setReschedulingId(apt.id);
    setRescheduleDate(apt.date);
    setRescheduleTime(apt.startTime);
    setRescheduleNote('');
  };

  const handleSaveReschedule = async (apt: AppointmentRecord) => {
    const [hStr, mStr] = rescheduleTime.split(':');
    const startMin = Number(hStr) * 60 + Number(mStr);
    const endMin = startMin + (apt.durationMinutes || 45);
    const endTime = `${String(Math.floor(endMin / 60) % 24).padStart(2, '0')}:${String(endMin % 60).padStart(2, '0')}`;

    const updated: AppointmentRecord = {
      ...apt,
      date: rescheduleDate,
      startTime: rescheduleTime,
      endTime,
      status: 'reprogramada',
      merchantNotes: rescheduleNote.trim() || apt.merchantNotes,
      updatedAt: new Date().toISOString(),
    };
    const result = await onUpdateAppointment(updated);
    if (result && result.ok === false) {
      setSaveBanner(
        result.error || 'No se pudo reprogramar la cita en el servidor.',
      );
      return;
    }
    setReschedulingId(null);
  };

  return (
    <div className="space-y-6">
      {/* Cabecera y switch principal */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-bold text-[#1D3557] flex items-center gap-2">
            <Calendar className="w-5 h-5 text-[#6B1724]" />
            <span>Agenda y Citas ({businessAppointments.length})</span>
          </h2>
          <p className="text-sm text-slate-600 mt-0.5">
            Gestiona tus citas <strong>En local</strong> y <strong>A domicilio</strong>{' '}
            sin mezclarlas con domicilios de productos ni con la red Aquí Fue.
          </p>
        </div>

        <label className="inline-flex items-center gap-2.5 px-4 py-2.5 rounded-xl bg-[#F9F8F6] border border-slate-200 cursor-pointer shrink-0">
          <input
            type="checkbox"
            checked={config.enabled}
            onChange={(e) =>
              persistBookingConfig(
                { ...config, enabled: e.target.checked },
                e.target.checked
                  ? 'Agenda de citas activada en tu Local Virtual.'
                  : 'Agenda de citas pausada temporalmente.'
              )
            }
            className="w-4 h-4 accent-[#1B4332]"
          />
          <span className="text-xs font-bold text-[#1D3557]">
            {config.enabled ? 'Agenda activa en vitrina' : 'Activar agendamiento'}
          </span>
        </label>
      </div>

      {saveBanner && (
        <div className="rounded-xl bg-[#1B4332]/10 border border-[#1B4332]/30 px-4 py-3 text-xs font-semibold text-[#1B4332]">
          ✓ {saveBanner}
        </div>
      )}

      {/* BLOQUEO RÁPIDO "BLOQUEAR HORAS HOY" + LISTA DE CITAS */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Columna izquierda: Bloqueo rápido y reglas clave */}
        <div className="lg:col-span-5 space-y-5">
          {/* Bloquear horas hoy */}
          <form
            onSubmit={handleAddQuickBlock}
            className="bg-white border border-slate-200 rounded-xl p-5 space-y-3.5"
          >
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-lg bg-[#6B1724]/10 text-[#6B1724] flex items-center justify-center shrink-0">
                <Ban className="w-4 h-4" />
              </div>
              <div>
                <h3 className="font-display text-base font-bold text-[#1D3557]">
                  Bloquear horas rápidamente
                </h3>
                <p className="text-[11px] text-slate-500">
                  Ideal si llega un cliente presencial sin cita o sales a una diligencia.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div>
                <label className="block text-[11px] font-semibold text-[#1D3557] mb-1">
                  Fecha
                </label>
                <input
                  type="date"
                  value={blockDate}
                  min={todayIso}
                  onChange={(e) => setBlockDate(e.target.value)}
                  className="w-full px-2.5 py-2 rounded-lg border border-slate-300 text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[#1D3557] mb-1">
                  Desde
                </label>
                <input
                  type="time"
                  value={blockStart}
                  onChange={(e) => setBlockStart(e.target.value)}
                  className="w-full px-2.5 py-2 rounded-lg border border-slate-300 text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[#1D3557] mb-1">
                  Hasta
                </label>
                <input
                  type="time"
                  value={blockEnd}
                  onChange={(e) => setBlockEnd(e.target.value)}
                  className="w-full px-2.5 py-2 rounded-lg border border-slate-300 text-xs"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-[#1D3557] mb-1">
                Motivo (solo visible en tu panel)
              </label>
              <input
                type="text"
                value={blockReason}
                onChange={(e) => setBlockReason(e.target.value)}
                placeholder="Ej. Cliente en silla / salida médica"
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs"
              />
            </div>

            <button
              type="submit"
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#6B1724] hover:bg-[#58121D] text-white text-xs font-bold transition-colors"
            >
              <Ban className="w-4 h-4" />
              <span>Bloquear este horario ahora</span>
            </button>

            {(config.manualBlocks || []).length > 0 && (
              <div className="pt-2 border-t border-slate-100 space-y-2">
                <p className="text-[11px] font-bold text-slate-500 uppercase">
                  Bloqueos activos ({config.manualBlocks.length})
                </p>
                {config.manualBlocks.slice(0, 5).map((blk) => (
                  <div
                    key={blk.id}
                    className="flex items-center justify-between gap-2 rounded-lg bg-slate-50 border border-slate-200 px-3 py-2 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-semibold text-[#1D3557] truncate">
                        {formatFriendlyDateEs(blk.date)} ·{' '}
                        {formatTime12h(blk.startTime)} - {formatTime12h(blk.endTime)}
                      </p>
                      {blk.reason && (
                        <p className="text-[11px] text-slate-500 truncate">
                          {blk.reason}
                        </p>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRemoveBlock(blk.id)}
                      className="text-rose-700 hover:bg-rose-50 p-1.5 rounded-md shrink-0"
                      title="Quitar bloqueo"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </form>

          {/* Configuración de modalidades, anticipo y recargos veredales */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <h3 className="font-display text-base font-bold text-[#1D3557]">
              Modalidades, Horarios y Recargos
            </h3>

            <div className="grid grid-cols-2 gap-2.5">
              <label className="flex items-center gap-2 rounded-lg border border-slate-200 p-2.5 text-xs font-semibold cursor-pointer">
                <input
                  type="checkbox"
                  checked={config.allowEnLocal}
                  onChange={(e) =>
                    setConfig((prev) => ({
                      ...prev,
                      allowEnLocal: e.target.checked,
                    }))
                  }
                  className="accent-[#6B1724]"
                />
                <Building2 className="w-4 h-4 text-[#1D3557]" />
                <span>En local</span>
              </label>

              <label className="flex items-center gap-2 rounded-lg border border-slate-200 p-2.5 text-xs font-semibold cursor-pointer">
                <input
                  type="checkbox"
                  checked={config.allowADomicilio}
                  onChange={(e) =>
                    setConfig((prev) => ({
                      ...prev,
                      allowADomicilio: e.target.checked,
                    }))
                  }
                  className="accent-[#1B4332]"
                />
                <Home className="w-4 h-4 text-[#1B4332]" />
                <span>A domicilio</span>
              </label>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-[#1D3557] mb-1">
                  Duración base (min)
                </label>
                <input
                  type="number"
                  min={15}
                  max={240}
                  step={15}
                  value={config.defaultDurationMinutes}
                  onChange={(e) =>
                    setConfig((prev) => ({
                      ...prev,
                      defaultDurationMinutes: Math.max(15, Number(e.target.value) || 45),
                    }))
                  }
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs font-mono"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[#1D3557] mb-1">
                  Capacidad simultánea
                </label>
                <input
                  type="number"
                  min={1}
                  max={10}
                  value={config.simultaneousCapacity}
                  onChange={(e) =>
                    setConfig((prev) => ({
                      ...prev,
                      simultaneousCapacity: Math.max(1, Number(e.target.value) || 1),
                    }))
                  }
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs font-mono"
                />
              </div>
            </div>

            {/* Regla de anticipo para visitas a domicilio */}
            <div className="rounded-lg bg-amber-50/70 border border-amber-200 p-3 space-y-2">
              <label className="flex items-start gap-2 text-xs font-semibold text-[#1D3557] cursor-pointer">
                <input
                  type="checkbox"
                  checked={config.requireDepositForHome}
                  onChange={(e) =>
                    setConfig((prev) => ({
                      ...prev,
                      requireDepositForHome: e.target.checked,
                    }))
                  }
                  className="mt-0.5 accent-[#1B4332]"
                />
                <span>
                  Exigir anticipo Wompi para citas a domicilio (anti-inasistencia)
                </span>
              </label>
              {config.requireDepositForHome && (
                <div className="flex items-center gap-2 pl-6">
                  <span className="text-[11px] text-slate-600">% Anticipo:</span>
                  <input
                    type="number"
                    min={10}
                    max={100}
                    step={5}
                    value={config.depositPercentage}
                    onChange={(e) =>
                      setConfig((prev) => ({
                        ...prev,
                        depositPercentage: Math.min(
                          100,
                          Math.max(10, Number(e.target.value) || 30)
                        ),
                      }))
                    }
                    className="w-20 px-2 py-1 rounded border border-slate-300 text-xs font-mono bg-white"
                  />
                  <span className="text-[11px] text-slate-500">%</span>
                </div>
              )}
            </div>

            {/* Recargos por zona / vereda */}
            {config.allowADomicilio && (
              <div className="space-y-2">
                <p className="text-[11px] font-bold text-[#1D3557] uppercase flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5 text-[#6B1724]" />
                  <span>Recargos por traslado a domicilio (COP)</span>
                </p>
                <div className="space-y-1.5">
                  {CISNEROS_ZONAS.map((z) => {
                    const currentFee =
                      config.customZoneExtras?.[z.id] ?? z.extraCop;
                    return (
                      <div
                        key={z.id}
                        className="flex items-center justify-between gap-2 text-xs"
                      >
                        <span className="text-slate-700 truncate">{z.name}</span>
                        <input
                          type="number"
                          min={0}
                          step={1000}
                          value={currentFee}
                          onChange={(e) => {
                            const val = Math.max(0, Number(e.target.value) || 0);
                            setConfig((prev) => ({
                              ...prev,
                              customZoneExtras: {
                                ...(prev.customZoneExtras || {}),
                                [z.id]: val,
                              },
                            }));
                          }}
                          className="w-24 px-2 py-1 rounded border border-slate-300 text-xs font-mono text-right"
                        />
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Días de atención compactos */}
            <div className="space-y-2">
              <p className="text-[11px] font-bold text-[#1D3557] uppercase">
                Jornada semanal
              </p>
              <div className="space-y-1.5">
                {WEEKDAY_LABELS.map(({ day, label }) => {
                  const slot = config.weeklySchedule[day] || {
                    enabled: false,
                    start: '08:00',
                    end: '18:00',
                  };
                  return (
                    <div
                      key={day}
                      className="flex items-center justify-between gap-2 text-xs"
                    >
                      <label className="inline-flex items-center gap-1.5 w-24 shrink-0 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={slot.enabled}
                          onChange={(e) =>
                            setConfig((prev) => ({
                              ...prev,
                              weeklySchedule: {
                                ...prev.weeklySchedule,
                                [day]: { ...slot, enabled: e.target.checked },
                              },
                            }))
                          }
                          className="accent-[#1B4332]"
                        />
                        <span className="font-medium text-slate-700">
                          {label}
                        </span>
                      </label>
                      {slot.enabled ? (
                        <div className="flex items-center gap-1">
                          <input
                            type="time"
                            value={slot.start}
                            onChange={(e) =>
                              setConfig((prev) => ({
                                ...prev,
                                weeklySchedule: {
                                  ...prev.weeklySchedule,
                                  [day]: { ...slot, start: e.target.value },
                                },
                              }))
                            }
                            className="px-1.5 py-1 rounded border border-slate-300 text-[11px]"
                          />
                          <span className="text-slate-400">a</span>
                          <input
                            type="time"
                            value={slot.end}
                            onChange={(e) =>
                              setConfig((prev) => ({
                                ...prev,
                                weeklySchedule: {
                                  ...prev.weeklySchedule,
                                  [day]: { ...slot, end: e.target.value },
                                },
                              }))
                            }
                            className="px-1.5 py-1 rounded border border-slate-300 text-[11px]"
                          />
                        </div>
                      ) : (
                        <span className="text-[11px] text-slate-400">Cerrado</span>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            <button
              type="button"
              onClick={() =>
                persistBookingConfig(
                  config,
                  'Configuración de horarios, modalidades y recargos guardada.'
                )
              }
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#1D3557] hover:bg-[#162944] text-white text-xs font-bold transition-colors"
            >
              <Save className="w-4 h-4" />
              <span>Guardar configuración de agenda</span>
            </button>
          </div>
        </div>

        {/* Columna derecha: Lista de citas recibidas */}
        <div className="lg:col-span-7 space-y-4">
          <div className="flex flex-wrap items-center gap-2 bg-white border border-slate-200 rounded-xl p-2">
            {[
              {
                id: 'pendientes' as const,
                label: `Por confirmar (${pendingAppointments.length})`,
              },
              {
                id: 'confirmadas' as const,
                label: `Confirmadas (${confirmedAppointments.length})`,
              },
              {
                id: 'historial' as const,
                label: `Historial (${historyAppointments.length})`,
              },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setFilterTab(t.id)}
                className={`flex-1 px-3 py-2 rounded-lg text-xs font-bold transition-colors ${
                  filterTab === t.id
                    ? 'bg-[#6B1724] text-white'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {visibleAppointments.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-xl p-8 text-center space-y-2">
              <Calendar className="w-8 h-8 text-slate-300 mx-auto" />
              <p className="text-sm font-semibold text-[#1D3557]">
                No tienes citas en esta sección.
              </p>
              <p className="text-xs text-slate-500">
                Crea servicios con cita previa en la pestaña{' '}
                <strong>Catálogo</strong> y activa tu agenda para empezar a
                recibir reservas.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {visibleAppointments.map((apt) => {
                const isRescheduling = reschedulingId === apt.id;
                const confirmWa = buildClientWaLink(apt, 'confirmar');
                const cancelWa = buildClientWaLink(apt, 'cancelar');
                const rescheduleWa = buildClientWaLink(
                  apt,
                  'reprogramar',
                  apt.merchantNotes
                );

                return (
                  <article
                    key={apt.id}
                    className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-3 shadow-sm"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-xs font-bold text-[#6B1724] bg-rose-50 border border-[#6B1724]/20 px-2 py-0.5 rounded">
                            {apt.code}
                          </span>
                          <span
                            className={`inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded ${
                              apt.modality === 'a_domicilio'
                                ? 'bg-emerald-50 text-[#1B4332] border border-emerald-200'
                                : 'bg-blue-50 text-[#1D3557] border border-blue-200'
                            }`}
                          >
                            {apt.modality === 'a_domicilio' ? (
                              <>
                                <Home className="w-3 h-3" />
                                <span>A domicilio</span>
                              </>
                            ) : (
                              <>
                                <Building2 className="w-3 h-3" />
                                <span>En local</span>
                              </>
                            )}
                          </span>
                          {apt.wompiPaid && (
                            <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded bg-emerald-100 text-emerald-900">
                              <ShieldCheck className="w-3 h-3" />
                              <span>Anticipo Wompi pagado</span>
                            </span>
                          )}
                        </div>
                        <h4 className="font-display text-base font-bold text-[#1D3557] mt-1.5">
                          {apt.serviceName}
                        </h4>
                        <p className="text-xs text-slate-700 font-medium flex items-center gap-1.5 mt-0.5">
                          <Clock className="w-3.5 h-3.5 text-[#6B1724]" />
                          <span>
                            {formatFriendlyDateEs(apt.date)} ·{' '}
                            {formatTime12h(apt.startTime)} ({apt.durationMinutes} min)
                          </span>
                        </p>
                      </div>

                      <div className="text-right">
                        <p className="font-mono font-bold text-sm text-[#1D3557]">
                          {apt.totalCop > 0
                            ? `$${apt.totalCop.toLocaleString('es-CO')} COP`
                            : 'Por confirmar'}
                        </p>
                        {apt.travelExtraCop > 0 && (
                          <p className="text-[11px] text-slate-500">
                            Incl. +${apt.travelExtraCop.toLocaleString('es-CO')} traslado
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="rounded-lg bg-[#F9F8F6] border border-slate-200/80 p-3 text-xs space-y-1">
                      <p>
                        <strong>Cliente:</strong> {apt.clientName} ·{' '}
                        <span className="font-mono">{apt.clientPhone}</span>
                      </p>
                      {apt.modality === 'a_domicilio' && (
                        <>
                          <p>
                            <strong>Zona:</strong> {apt.zoneName || 'Cisneros'}{' '}
                            {apt.travelBufferMinutes > 0 &&
                              `(margen traslado: ${apt.travelBufferMinutes} min)`}
                          </p>
                          {apt.clientAddress && (
                            <p>
                              <strong>Dirección:</strong> {apt.clientAddress}
                              {apt.clientReference ? ` (${apt.clientReference})` : ''}
                            </p>
                          )}
                        </>
                      )}
                      {apt.clientNotes && (
                        <p className="text-slate-600">
                          <strong>Nota del cliente:</strong> {apt.clientNotes}
                        </p>
                      )}
                    </div>

                    {/* Editor inline de reprogramación */}
                    {isRescheduling ? (
                      <div className="rounded-lg bg-amber-50 border border-amber-200 p-3 space-y-2.5">
                        <p className="text-xs font-bold text-[#1D3557]">
                          Reprogramar cita {apt.code}
                        </p>
                        <div className="grid grid-cols-2 gap-2">
                          <input
                            type="date"
                            value={rescheduleDate}
                            min={todayIso}
                            onChange={(e) => setRescheduleDate(e.target.value)}
                            className="px-2.5 py-1.5 rounded border border-slate-300 text-xs bg-white"
                          />
                          <input
                            type="time"
                            value={rescheduleTime}
                            onChange={(e) => setRescheduleTime(e.target.value)}
                            className="px-2.5 py-1.5 rounded border border-slate-300 text-xs bg-white"
                          />
                        </div>
                        <input
                          type="text"
                          value={rescheduleNote}
                          onChange={(e) => setRescheduleNote(e.target.value)}
                          placeholder="Mensaje breve para el cliente (opcional)"
                          className="w-full px-2.5 py-1.5 rounded border border-slate-300 text-xs bg-white"
                        />
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => handleSaveReschedule(apt)}
                            className="px-3 py-1.5 rounded-lg bg-[#1D3557] text-white text-xs font-bold"
                          >
                            Guardar nuevo horario
                          </button>
                          <button
                            type="button"
                            onClick={() => setReschedulingId(null)}
                            className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700"
                          >
                            Cancelar
                          </button>
                        </div>
                      </div>
                    ) : (
                      /* Acciones de 1 clic */
                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        {apt.status === 'pendiente_confirmacion' && (
                          <button
                            type="button"
                            onClick={() => handleAcceptAppointment(apt)}
                            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#1B4332] hover:bg-[#143326] text-white text-xs font-bold"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Aceptar cita</span>
                          </button>
                        )}

                        {(apt.status === 'pendiente_confirmacion' ||
                          apt.status === 'confirmada' ||
                          apt.status === 'reprogramada') && (
                          <>
                            <button
                              type="button"
                              onClick={() => handleStartReschedule(apt)}
                              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 hover:bg-slate-50 text-[#1D3557] text-xs font-semibold"
                            >
                              <RefreshCw className="w-3.5 h-3.5" />
                              <span>Reprogramar</span>
                            </button>

                            {apt.status !== 'pendiente_confirmacion' && (
                              <button
                                type="button"
                                onClick={() => handleCompleteAppointment(apt)}
                                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#1D3557] hover:bg-[#162944] text-white text-xs font-semibold"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                <span>Marcar atendida</span>
                              </button>
                            )}

                            <button
                              type="button"
                              onClick={() => handleCancelAppointment(apt)}
                              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-rose-200 hover:bg-rose-50 text-[#6B1724] text-xs font-semibold"
                            >
                              <XCircle className="w-3.5 h-3.5" />
                              <span>Cancelar</span>
                            </button>
                          </>
                        )}

                        {confirmWa && (
                          <a
                            href={
                              apt.status === 'cancelada'
                                ? cancelWa
                                : apt.status === 'reprogramada'
                                  ? rescheduleWa
                                  : confirmWa
                            }
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-[#1B4332] text-xs font-bold ml-auto"
                          >
                            <MessageCircle className="w-3.5 h-3.5" />
                            <span>Avisar por WhatsApp</span>
                          </a>
                        )}
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default AppointmentManagerPanel;
