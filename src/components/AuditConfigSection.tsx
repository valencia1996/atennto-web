import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Eye,
  RotateCcw,
  Save,
  ShieldAlert,
  ShieldCheck,
  Sliders,
} from 'lucide-react';
import {
  DEFAULT_AUDIT_SETTINGS_CONFIG,
  MAX_SUSPICIOUS_THRESHOLD_COP,
  MIN_SUSPICIOUS_THRESHOLD_COP,
  formatCop,
  normalizeAuditSettingsConfig,
  type AdminAuditCategory,
  type AuditSettingsConfig,
  type OrderRecord,
} from '../data/directory';
import type { WompiTransactionRecord } from '../utils/wompiGateway';
import { AUDIT_CATEGORY_META } from './AuditLogsPanel';

interface AuditConfigSectionProps {
  auditSettings: AuditSettingsConfig;
  orders: OrderRecord[];
  wompiTransactions: WompiTransactionRecord[];
  onSaveAuditSettings: (
    next: AuditSettingsConfig,
  ) => Promise<{ ok: boolean; error?: string } | void> | void;
  onInspectOrderTracker?: (orderId: string) => void;
  onNotify?: (message: string) => void;
}

const THRESHOLD_PRESETS_COP = [200_000, 500_000, 1_000_000, 2_000_000];

const AUDIT_EVENT_ITEMS: Array<{
  key: AdminAuditCategory;
  title: string;
  description: string;
}> = [
  {
    key: 'escrow',
    title: 'Despachos, pagos y reembolsos',
    description:
      'Registra despachos enrutados, pagos Wompi, liberaciones de flete y cancelaciones.',
  },
  {
    key: 'credenciales',
    title: 'Credenciales, accesos y perfiles admin',
    description:
      'Registra cambios de claves, creación/suspensión de subadmins y exportaciones de usuarios.',
  },
  {
    key: 'estado',
    title: 'Estados de locales y auditoría KYB',
    description:
      'Registra aprobaciones formales/tradicionales, suspensiones y visibilidad en directorio.',
  },
  {
    key: 'plan',
    title: 'Membresías y cambios de plan',
    description:
      'Registra ascensos o cambios de plan Vecino, Parcero, Socio y Padrino (individual y en lote).',
  },
  {
    key: 'mandadero',
    title: 'Red de mandaderos y recargas',
    description:
      'Registra aprobaciones logísticas, niveles de confianza, verificación bancaria y recargas.',
  },
  {
    key: 'edicion',
    title: 'Edición de fichas, Excel y configuración',
    description:
      'Registra actualizaciones de comercios, sincronizaciones Excel, pasarela Wompi y respaldos.',
  },
  {
    key: 'reputacion',
    title: 'Moderación de reputación COCO',
    description:
      'Registra anulaciones o restauraciones de calificaciones y recálculo de sellos.',
  },
];

interface SuspiciousMatchItem {
  id: string;
  kind: 'orden' | 'wompi';
  code: string;
  actor: string;
  amountCop: number;
  statusLabel: string;
  dateLabel: string;
  orderId?: string;
}

export function AuditConfigSection({
  auditSettings,
  orders,
  wompiTransactions,
  onSaveAuditSettings,
  onInspectOrderTracker,
  onNotify,
}: AuditConfigSectionProps) {
  const [draft, setDraft] = useState<AuditSettingsConfig>(auditSettings);
  const [thresholdInput, setThresholdInput] = useState<string>(
    String(auditSettings.suspiciousThresholdCop),
  );
  const [validationError, setValidationError] = useState<string | null>(null);
  const [savedFeedback, setSavedFeedback] = useState<string | null>(null);

  useEffect(() => {
    setDraft(auditSettings);
    setThresholdInput(String(auditSettings.suspiciousThresholdCop));
  }, [auditSettings]);

  const parsedThreshold = useMemo(() => {
    const clean = thresholdInput.replace(/[^\d]/g, '');
    if (!clean) return NaN;
    return Number(clean);
  }, [thresholdInput]);

  const effectiveThreshold = Number.isFinite(parsedThreshold)
    ? Math.min(
        MAX_SUSPICIOUS_THRESHOLD_COP,
        Math.max(MIN_SUSPICIOUS_THRESHOLD_COP, Math.round(parsedThreshold)),
      )
    : draft.suspiciousThresholdCop;

  const hasUnsavedChanges = useMemo(() => {
    if (effectiveThreshold !== auditSettings.suspiciousThresholdCop) {
      return true;
    }
    if (
      draft.flagHighValueCashOrders !== auditSettings.flagHighValueCashOrders ||
      draft.flagRapidCancellations !== auditSettings.flagRapidCancellations
    ) {
      return true;
    }
    const keys = Object.keys(
      DEFAULT_AUDIT_SETTINGS_CONFIG.autoLogEvents,
    ) as Array<keyof AuditSettingsConfig['autoLogEvents']>;
    return keys.some(
      (k) => draft.autoLogEvents[k] !== auditSettings.autoLogEvents[k],
    );
  }, [auditSettings, draft, effectiveThreshold]);

  const activeCategoryCount = useMemo(
    () =>
      AUDIT_EVENT_ITEMS.filter((item) => draft.autoLogEvents[item.key]).length,
    [draft.autoLogEvents],
  );

  // Análisis en vivo contra el umbral configurado en borrador
  const flaggedTransactions = useMemo<SuspiciousMatchItem[]>(() => {
    const matches: SuspiciousMatchItem[] = [];

    for (const ord of orders) {
      const isCashOnDelivery = ord.paymentMethod === 'contra_entrega';
      if (isCashOnDelivery && !draft.flagHighValueCashOrders) {
        continue;
      }
      if (ord.totalAmount >= effectiveThreshold) {
        matches.push({
          id: `ord-${ord.id}`,
          kind: 'orden',
          code: ord.code,
          actor: ord.customerName || 'Comprador',
          amountCop: ord.totalAmount,
          statusLabel: ord.cancelledByAdmin
            ? 'Cancelada / Reembolsada'
            : ord.status,
          dateLabel: ord.createdAt,
          orderId: ord.id,
        });
      }
    }

    for (const tx of wompiTransactions) {
      if (tx.montoCop >= effectiveThreshold) {
        matches.push({
          id: `wmp-${tx.id}`,
          kind: 'wompi',
          code: tx.reference || tx.id,
          actor: tx.entidadNombre || tx.concepto,
          amountCop: tx.montoCop,
          statusLabel:
            tx.estado === 'APPROVED'
              ? 'Wompi Aprobada'
              : tx.estado === 'DECLINED'
                ? 'Wompi Rechazada'
                : `Wompi ${tx.estado}`,
          dateLabel: tx.fechaTexto,
        });
      }
    }

    return matches.sort((a, b) => b.amountCop - a.amountCop);
  }, [
    orders,
    wompiTransactions,
    effectiveThreshold,
    draft.flagHighValueCashOrders,
  ]);

  const flaggedTotalCop = useMemo(
    () => flaggedTransactions.reduce((sum, item) => sum + item.amountCop, 0),
    [flaggedTransactions],
  );

  const handleThresholdChange = (rawValue: string) => {
    const digitsOnly = rawValue.replace(/[^\d]/g, '').slice(0, 9);
    setThresholdInput(digitsOnly);
    setSavedFeedback(null);

    if (!digitsOnly) {
      setValidationError(
        `Ingresa un monto entre ${formatCop(MIN_SUSPICIOUS_THRESHOLD_COP)} y ${formatCop(MAX_SUSPICIOUS_THRESHOLD_COP)}.`,
      );
      return;
    }

    const num = Number(digitsOnly);
    if (
      !Number.isFinite(num) ||
      num < MIN_SUSPICIOUS_THRESHOLD_COP ||
      num > MAX_SUSPICIOUS_THRESHOLD_COP
    ) {
      setValidationError(
        `El umbral debe estar entre ${formatCop(MIN_SUSPICIOUS_THRESHOLD_COP)} y ${formatCop(MAX_SUSPICIOUS_THRESHOLD_COP)}.`,
      );
      return;
    }

    setValidationError(null);
    setDraft((prev) => ({ ...prev, suspiciousThresholdCop: Math.round(num) }));
  };

  const applyPreset = (amount: number) => {
    setThresholdInput(String(amount));
    setValidationError(null);
    setSavedFeedback(null);
    setDraft((prev) => ({ ...prev, suspiciousThresholdCop: amount }));
  };

  const toggleEventFlag = (
    key: keyof AuditSettingsConfig['autoLogEvents'],
  ) => {
    setSavedFeedback(null);
    setDraft((prev) => ({
      ...prev,
      autoLogEvents: {
        ...prev.autoLogEvents,
        [key]: !prev.autoLogEvents[key],
      },
    }));
  };

  const handleEnableAllEvents = () => {
    setSavedFeedback(null);
    setDraft((prev) => ({
      ...prev,
      autoLogEvents: {
        plan: true,
        estado: true,
        escrow: true,
        edicion: true,
        mandadero: true,
        credenciales: true,
        reputacion: true,
        transaccionesSospechosas: true,
      },
    }));
  };

  const handleRestoreDefaults = () => {
    const defaults = normalizeAuditSettingsConfig(DEFAULT_AUDIT_SETTINGS_CONFIG);
    setDraft(defaults);
    setThresholdInput(String(defaults.suspiciousThresholdCop));
    setValidationError(null);
    setSavedFeedback(null);
  };

  const handleSave = async () => {
    if (
      !Number.isFinite(parsedThreshold) ||
      parsedThreshold < MIN_SUSPICIOUS_THRESHOLD_COP ||
      parsedThreshold > MAX_SUSPICIOUS_THRESHOLD_COP
    ) {
      setValidationError(
        `El umbral debe estar entre ${formatCop(MIN_SUSPICIOUS_THRESHOLD_COP)} y ${formatCop(MAX_SUSPICIOUS_THRESHOLD_COP)}.`,
      );
      return;
    }

    const normalized = normalizeAuditSettingsConfig({
      ...draft,
      suspiciousThresholdCop: Math.round(parsedThreshold),
    });

    const result = await onSaveAuditSettings(normalized);
    if (result && result.ok === false) {
      const errMsg =
        result.error ||
        'No se pudo guardar la configuración de auditoría en SQLite.';
      setValidationError(errMsg);
      setSavedFeedback(null);
      onNotify?.(errMsg);
      return;
    }

    const activeCount = AUDIT_EVENT_ITEMS.filter(
      (item) => normalized.autoLogEvents[item.key],
    ).length;
    const msg = `Configuración de Auditoría guardada en SQLite: umbral ${formatCop(normalized.suspiciousThresholdCop)} y ${activeCount}/${AUDIT_EVENT_ITEMS.length} categorías en registro automático.`;
    setSavedFeedback(msg);
    onNotify?.(msg);
  };

  return (
    <section
      aria-labelledby="audit-config-heading"
      className="bg-white border border-slate-200 rounded-xl overflow-hidden"
    >
      {/* Encabezado de Configuración de Auditoría */}
      <div className="px-4 sm:px-6 py-4 border-b border-slate-200 bg-[#F8F9FA] flex flex-col md:flex-row md:items-center md:justify-between gap-3">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-[#1D3557] text-white shrink-0">
              <Sliders className="w-4 h-4" aria-hidden="true" />
            </span>
            <h2
              id="audit-config-heading"
              className="text-base sm:text-lg font-extrabold text-[#1D3557]"
            >
              Configuración de Auditoría
            </h2>
            {hasUnsavedChanges && (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-100 text-amber-900 border border-amber-300">
                Cambios sin guardar
              </span>
            )}
          </div>
          <p className="text-xs sm:text-sm text-slate-600">
            Define el umbral de alerta para transacciones sospechosas y controla
            qué eventos se registran automáticamente en la bitácora de auditoría.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleRestoreDefaults}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-100 transition-colors"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Restaurar valores</span>
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={Boolean(validationError)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs sm:text-sm font-bold text-white bg-[#6B1724] hover:bg-[#53111c] disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
          >
            <Save className="w-4 h-4" aria-hidden="true" />
            <span>Guardar configuración</span>
          </button>
        </div>
      </div>

      <div className="p-4 sm:p-6 space-y-6">
        {savedFeedback && (
          <div className="bg-emerald-50 border border-[#1B4332]/30 text-[#1B4332] rounded-lg px-4 py-2.5 text-xs sm:text-sm font-semibold flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{savedFeedback}</span>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Bloque 1: Umbral de Transacciones Sospechosas */}
          <div className="lg:col-span-5 space-y-4">
            <div className="rounded-xl border border-slate-200 bg-[#F8F9FA] p-4 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-0.5">
                  <h3 className="text-sm font-extrabold text-[#1D3557] flex items-center gap-1.5">
                    <ShieldAlert
                      className="w-4 h-4 text-[#6B1724] shrink-0"
                      aria-hidden="true"
                    />
                    <span>Umbral de transacciones sospechosas</span>
                  </h3>
                  <p className="text-xs text-slate-600">
                    Cualquier operación que iguale o supere este monto activará
                    una alerta automática en el log.
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={draft.autoLogEvents.transaccionesSospechosas}
                  aria-label="Activar o desactivar alertas automáticas de transacciones sospechosas"
                  onClick={() => toggleEventFlag('transaccionesSospechosas')}
                  className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors focus:outline-none focus:ring-2 focus:ring-[#6B1724]/40 ${
                    draft.autoLogEvents.transaccionesSospechosas
                      ? 'bg-[#1B4332]'
                      : 'bg-slate-300'
                  }`}
                >
                  <span
                    className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                      draft.autoLogEvents.transaccionesSospechosas
                        ? 'translate-x-6'
                        : 'translate-x-1'
                    }`}
                  />
                </button>
              </div>

              <div className="space-y-2">
                <label
                  htmlFor="suspicious-threshold-cop"
                  className="block text-xs font-bold text-[#1D3557]"
                >
                  Monto mínimo de alerta (COP)
                </label>
                <div className="relative">
                  <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-xs font-bold text-slate-500">
                    $
                  </span>
                  <input
                    id="suspicious-threshold-cop"
                    type="text"
                    inputMode="numeric"
                    value={thresholdInput}
                    onChange={(e) => handleThresholdChange(e.target.value)}
                    placeholder="500000"
                    className={`w-full pl-7 pr-24 py-2.5 rounded-lg border text-sm font-mono font-bold text-[#1D3557] bg-white focus:outline-none focus:ring-2 ${
                      validationError
                        ? 'border-rose-400 focus:ring-rose-200'
                        : 'border-slate-300 focus:border-[#1D3557] focus:ring-[#1D3557]/15'
                    }`}
                  />
                  <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-xs font-semibold text-slate-500">
                    COP
                  </span>
                </div>

                {validationError ? (
                  <p className="text-xs font-semibold text-[#6B1724]">
                    {validationError}
                  </p>
                ) : (
                  <p className="text-xs text-slate-600">
                    Umbral activo:{' '}
                    <span className="font-mono font-bold text-[#1D3557]">
                      {formatCop(effectiveThreshold)}
                    </span>
                  </p>
                )}

                <div className="flex flex-wrap gap-1.5 pt-1">
                  {THRESHOLD_PRESETS_COP.map((preset) => {
                    const isSelected = effectiveThreshold === preset;
                    return (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => applyPreset(preset)}
                        className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition-colors border ${
                          isSelected
                            ? 'bg-[#1D3557] text-white border-[#1D3557]'
                            : 'bg-white text-[#1D3557] border-slate-200 hover:bg-slate-100'
                        }`}
                      >
                        {formatCop(preset)}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Reglas adicionales de detección */}
              <div className="pt-2 border-t border-slate-200 space-y-2.5">
                <label className="flex items-start gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={draft.flagHighValueCashOrders}
                    onChange={(e) => {
                      setSavedFeedback(null);
                      setDraft((prev) => ({
                        ...prev,
                        flagHighValueCashOrders: e.target.checked,
                      }));
                    }}
                    className="mt-0.5 h-4 w-4 rounded border-slate-300 text-[#6B1724] focus:ring-[#6B1724]"
                  />
                  <span className="text-xs text-slate-700 leading-snug">
                    <strong className="text-[#1D3557]">
                      Evaluar pagos contra entrega:
                    </strong>{' '}
                    alertar también despachos en efectivo que superen el umbral.
                  </span>
                </label>

                <label className="flex items-start gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={draft.flagRapidCancellations}
                    onChange={(e) => {
                      setSavedFeedback(null);
                      setDraft((prev) => ({
                        ...prev,
                        flagRapidCancellations: e.target.checked,
                      }));
                    }}
                    className="mt-0.5 h-4 w-4 rounded border-slate-300 text-[#6B1724] focus:ring-[#6B1724]"
                  />
                  <span className="text-xs text-slate-700 leading-snug">
                    <strong className="text-[#1D3557]">
                      Alertar cancelaciones de alto valor:
                    </strong>{' '}
                    generar alerta prioritaria cuando se cancele o reembolse una
                    orden sobre el umbral.
                  </span>
                </label>
              </div>
            </div>

            {/* Monitor en vivo de transacciones sobre el umbral */}
            <div
              className={`rounded-xl border p-4 space-y-3 ${
                flaggedTransactions.length > 0
                  ? 'border-amber-300 bg-amber-50/70'
                  : 'border-emerald-200 bg-emerald-50/50'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  {flaggedTransactions.length > 0 ? (
                    <AlertTriangle
                      className="w-4 h-4 text-amber-700 shrink-0"
                      aria-hidden="true"
                    />
                  ) : (
                    <ShieldCheck
                      className="w-4 h-4 text-[#1B4332] shrink-0"
                      aria-hidden="true"
                    />
                  )}
                  <h4 className="text-xs sm:text-sm font-extrabold text-[#1D3557]">
                    Monitor del umbral actual
                  </h4>
                </div>
                <span
                  className={`px-2 py-0.5 rounded-full text-[11px] font-bold border ${
                    flaggedTransactions.length > 0
                      ? 'bg-amber-100 text-amber-900 border-amber-300'
                      : 'bg-emerald-100 text-[#1B4332] border-emerald-300'
                  }`}
                >
                  {flaggedTransactions.length} detectada
                  {flaggedTransactions.length === 1 ? '' : 's'}
                </span>
              </div>

              {flaggedTransactions.length === 0 ? (
                <p className="text-xs text-slate-600">
                  Ningún despacho ni transacción Wompi registrada supera{' '}
                  <strong className="text-[#1D3557]">
                    {formatCop(effectiveThreshold)}
                  </strong>
                  .
                </p>
              ) : (
                <div className="space-y-2">
                  <p className="text-xs text-amber-950">
                    Volumen marcado para revisión:{' '}
                    <strong className="font-mono">
                      {formatCop(flaggedTotalCop)}
                    </strong>
                  </p>
                  <ul className="space-y-1.5 max-h-44 overflow-y-auto pr-1">
                    {flaggedTransactions.slice(0, 5).map((item) => (
                      <li
                        key={item.id}
                        className="bg-white border border-amber-200 rounded-lg px-3 py-2 flex items-center justify-between gap-2 text-xs"
                      >
                        <div className="min-w-0">
                          <p className="font-bold text-[#1D3557] truncate">
                            {item.code} · {item.actor}
                          </p>
                          <p className="text-[11px] text-slate-500 truncate">
                            {item.statusLabel} · {item.dateLabel}
                          </p>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="font-mono font-bold text-[#6B1724]">
                            {formatCop(item.amountCop)}
                          </span>
                          {item.orderId && onInspectOrderTracker && (
                            <button
                              type="button"
                              onClick={() =>
                                onInspectOrderTracker(item.orderId!)
                              }
                              title="Inspeccionar orden"
                              className="p-1 rounded-md border border-slate-200 text-[#1D3557] hover:bg-slate-100"
                            >
                              <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                            </button>
                          )}
                        </div>
                      </li>
                    ))}
                  </ul>
                  {flaggedTransactions.length > 5 && (
                    <p className="text-[11px] text-amber-900 font-medium">
                      Y {flaggedTransactions.length - 5} transacción(es)
                      adicional(es) sobre el umbral.
                    </p>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Bloque 2: Registro Automático por Tipo de Evento */}
          <div className="lg:col-span-7 flex flex-col justify-between space-y-4">
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-extrabold text-[#1D3557]">
                    Registro automático de eventos en el log
                  </h3>
                  <p className="text-xs text-slate-600">
                    Activa o pausa el registro automático por categoría (
                    <strong className="text-[#1D3557]">
                      {activeCategoryCount} de {AUDIT_EVENT_ITEMS.length}
                    </strong>{' '}
                    activas).
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleEnableAllEvents}
                  className="text-xs font-bold text-[#1D3557] hover:text-[#6B1724] underline"
                >
                  Activar todos los eventos
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {AUDIT_EVENT_ITEMS.map((item) => {
                  const enabled = draft.autoLogEvents[item.key];
                  const meta = AUDIT_CATEGORY_META[item.key];
                  return (
                    <div
                      key={item.key}
                      className={`rounded-xl border p-3.5 flex items-start justify-between gap-3 transition-colors ${
                        enabled
                          ? 'bg-white border-slate-200'
                          : 'bg-slate-50 border-slate-200/80 opacity-80'
                      }`}
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-bold border ${meta.classes}`}
                          >
                            {meta.label}
                          </span>
                          <span
                            className={`text-[10px] font-bold ${
                              enabled ? 'text-[#1B4332]' : 'text-slate-500'
                            }`}
                          >
                            {enabled ? 'Automático' : 'Pausado'}
                          </span>
                        </div>
                        <p className="text-xs font-bold text-[#1D3557] leading-snug">
                          {item.title}
                        </p>
                        <p className="text-[11px] text-slate-600 leading-relaxed">
                          {item.description}
                        </p>
                      </div>

                      <button
                        type="button"
                        role="switch"
                        aria-checked={enabled}
                        aria-label={`${enabled ? 'Desactivar' : 'Activar'} registro automático de ${item.title}`}
                        onClick={() => toggleEventFlag(item.key)}
                        className={`relative mt-0.5 inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors focus:outline-none focus:ring-2 focus:ring-[#6B1724]/40 ${
                          enabled ? 'bg-[#1B4332]' : 'bg-slate-300'
                        }`}
                      >
                        <span
                          className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                            enabled ? 'translate-x-6' : 'translate-x-1'
                          }`}
                        />
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="rounded-lg bg-[#F8F9FA] border border-slate-200 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600">
              <span>
                Los cambios realizados sobre esta configuración siempre quedan
                registrados en la bitácora por trazabilidad gerencial.
              </span>
              {auditSettings.updatedAt && (
                <span className="font-semibold text-[#1D3557]">
                  Último ajuste: {auditSettings.updatedAt}
                  {auditSettings.updatedBy
                    ? ` · ${auditSettings.updatedBy}`
                    : ''}
                </span>
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
