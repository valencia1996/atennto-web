import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Award,
  Ban,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  FileImage,
  Link2,
  MessageCircle,
  Search,
  ShieldAlert,
  ShieldCheck,
  UserPlus,
  X,
  XCircle,
} from 'lucide-react';
import {
  COURIER_TRUST_LEVELS,
  OFFICIAL_COLOMBIA_VERIFY_PORTALS,
  TRANSPORT_MODES,
  computeEffectiveCourierTrustLevel,
  normalizeCourierModerationStatus,
  requiresVehicleSecurityDocs,
  type BusinessRecord,
  type CourierDocumentCapture,
  type CourierRecord,
  type CourierTrustLevel,
  type OrderRecord,
} from '../data/directory';
import { CourierSecurityApplicationForm } from './CourierSecurityApplicationForm';

interface CourierSecurityAuditPanelProps {
  couriers: CourierRecord[];
  orders: OrderRecord[];
  businesses?: BusinessRecord[];
  onCreateCourier?: (
    courier: CourierRecord,
  ) => Promise<{ ok: boolean; error?: string }>;
  onApproveAndActivateCourier: (courierId: string, note?: string) => void;
  onRejectCourier: (courierId: string, note?: string) => void;
  onSuspendCourier: (courierId: string, note?: string) => void;
  onSetCourierTrustLevel: (courierId: string, level: CourierTrustLevel) => void;
  onNotify: (message: string) => void;
}

type SecurityFilter =
  | 'pendiente_aprobacion'
  | 'activo'
  | 'suspendido'
  | 'rechazado'
  | 'todos';

function formatIsoDateCo(iso?: string): string {
  if (!iso) return 'Sin registrar';
  const parts = iso.split('-');
  if (parts.length !== 3) return iso;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

function isDateExpired(iso?: string): boolean {
  if (!iso) return false;
  const todayIso = new Date().toISOString().slice(0, 10);
  return iso < todayIso;
}

export function CourierSecurityAuditPanel({
  couriers,
  orders,
  businesses = [],
  onCreateCourier,
  onApproveAndActivateCourier,
  onRejectCourier,
  onSuspendCourier,
  onSetCourierTrustLevel,
  onNotify,
}: CourierSecurityAuditPanelProps) {
  const [filter, setFilter] = useState<SecurityFilter>('todos');
  const [searchQuery, setSearchQuery] = useState('');
  const [copiedFeedback, setCopiedFeedback] = useState<string | null>(null);
  const [reviewNotes, setReviewNotes] = useState<Record<string, string>>({});
  const [createCourierModalOpen, setCreateCourierModalOpen] = useState(false);
  const [lastPrivateLinkCourier, setLastPrivateLinkCourier] = useState<{
    nombre: string;
    telefono?: string;
    action: 'creado' | 'aprobado';
  } | null>(null);
  const [lightboxDoc, setLightboxDoc] = useState<{
    courierName: string;
    label: string;
    doc: CourierDocumentCapture;
  } | null>(null);

  const privateCourierAccessUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/?acceso=mandadero`
      : 'https://atennto.co/?acceso=mandadero';

  const buildCourierWhatsAppInviteUrl = (nombre: string, telefono?: string) => {
    const cleanDigits = (telefono || '').replace(/\D/g, '').replace(/^0+/, '');
    let waDigits = '';
    if (cleanDigits.startsWith('57')) {
      const local = cleanDigits.slice(2).replace(/^0+/, '');
      if (local.length === 10) waDigits = `57${local}`;
    } else if (cleanDigits.length === 10) {
      waDigits = `57${cleanDigits}`;
    }
    const msg = `Hola ${nombre}, tu perfil de Mandadero en la Red Aquí Fue (ATENNTO) ya está habilitado. Ingresa desde este enlace privado con tu correo y contraseña: ${privateCourierAccessUrl}`;
    return waDigits
      ? `https://wa.me/${waDigits}?text=${encodeURIComponent(msg)}`
      : `https://wa.me/?text=${encodeURIComponent(msg)}`;
  };

  useEffect(() => {
    if (!lightboxDoc && !createCourierModalOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setLightboxDoc(null);
        setCreateCourierModalOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [lightboxDoc, createCourierModalOpen]);

  const completedByCourier = useMemo(() => {
    const map = new Map<string, number>();
    orders.forEach((o) => {
      if (o.courierId && (o.status === 'Entregado' || o.courierRouteStage === 'Entregado')) {
        map.set(o.courierId, (map.get(o.courierId) ?? 0) + 1);
      }
    });
    return map;
  }, [orders]);

  const counts = useMemo(() => {
    let pending = 0;
    let active = 0;
    let suspended = 0;
    let rejected = 0;
    couriers.forEach((c) => {
      const s = normalizeCourierModerationStatus(c.status);
      if (s === 'pendiente_aprobacion') pending += 1;
      else if (s === 'activo') active += 1;
      else if (s === 'suspendido') suspended += 1;
      else if (s === 'rechazado') rejected += 1;
    });
    return { pending, active, suspended, rejected, total: couriers.length };
  }, [couriers]);

  const filteredCouriers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return [...couriers]
      .filter((c) => {
        const normalized = normalizeCourierModerationStatus(c.status);
        if (filter !== 'todos' && normalized !== filter) return false;
        if (!q) return true;
        return (
          c.nombre.toLowerCase().includes(q) ||
          (c.cedula ?? '').toLowerCase().includes(q) ||
          (c.placa ?? '').toLowerCase().includes(q) ||
          c.telefono.toLowerCase().includes(q) ||
          (c.referenceName ?? '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        const rank = (s: ReturnType<typeof normalizeCourierModerationStatus>) =>
          s === 'pendiente_aprobacion'
            ? 0
            : s === 'suspendido'
              ? 1
              : s === 'activo'
                ? 2
                : 3;
        const diff =
          rank(normalizeCourierModerationStatus(a.status)) -
          rank(normalizeCourierModerationStatus(b.status));
        if (diff !== 0) return diff;
        return (b.appliedAt ?? 0) - (a.appliedAt ?? 0);
      });
  }, [couriers, filter, searchQuery]);

  const copyTextQuietly = (text: string, feedbackLabel: string) => {
    if (text && typeof navigator !== 'undefined' && navigator.clipboard) {
      void navigator.clipboard.writeText(text).catch(() => {});
    }
    setCopiedFeedback(feedbackLabel);
    window.setTimeout(() => {
      setCopiedFeedback((prev) => (prev === feedbackLabel ? null : prev));
    }, 3200);
  };

  return (
    <section className="space-y-6">
      {/* Encabezado y métricas de seguridad */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="font-display text-lg sm:text-xl font-bold text-[#1D3557] inline-flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-[#6B1724]" aria-hidden="true" />
              <span>Auditoría y Seguridad de Mandaderos (&ldquo;Aquí Fue&rdquo;)</span>
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 max-w-3xl">
              Valida identidad, fecha de expedición, antecedentes en portales oficiales del
              Estado, prueba de vida, documentación vial y escalonamiento de confianza antes
              de habilitar cada perfil en la red.
            </p>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-left shrink-0">
            <div className="bg-[#F8F9FA] border border-slate-200 rounded-lg px-3.5 py-2.5">
              <p className="text-[11px] font-semibold text-amber-800">Pendientes</p>
              <p className="font-mono text-lg font-bold text-[#1D3557] tabular-nums">
                {counts.pending}
              </p>
            </div>
            <div className="bg-[#F8F9FA] border border-slate-200 rounded-lg px-3.5 py-2.5">
              <p className="text-[11px] font-semibold text-[#1B4332]">Activos</p>
              <p className="font-mono text-lg font-bold text-[#1B4332] tabular-nums">
                {counts.active}
              </p>
            </div>
            <div className="bg-[#F8F9FA] border border-slate-200 rounded-lg px-3.5 py-2.5">
              <p className="text-[11px] font-semibold text-[#6B1724]">Suspendidos</p>
              <p className="font-mono text-lg font-bold text-[#6B1724] tabular-nums">
                {counts.suspended}
              </p>
            </div>
            <div className="bg-[#F8F9FA] border border-slate-200 rounded-lg px-3.5 py-2.5">
              <p className="text-[11px] font-semibold text-slate-500">Rechazados</p>
              <p className="font-mono text-lg font-bold text-slate-700 tabular-nums">
                {counts.rejected}
              </p>
            </div>
          </div>
        </div>

        {/* Barra de filtros segmentados y búsqueda */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pt-3 border-t border-slate-100">
          <div className="flex flex-wrap items-center gap-1.5 bg-[#F8F9FA] p-1 rounded-lg border border-slate-200">
            {(
              [
                { id: 'pendiente_aprobacion', label: `Pendientes (${counts.pending})` },
                { id: 'activo', label: `Activos (${counts.active})` },
                { id: 'suspendido', label: `Suspendidos (${counts.suspended})` },
                { id: 'rechazado', label: `Rechazados (${counts.rejected})` },
                { id: 'todos', label: `Todos (${counts.total})` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
                  filter === tab.id
                    ? 'bg-[#1D3557] text-white'
                    : 'text-slate-600 hover:text-[#1D3557]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2 w-full md:w-auto">
            <div className="relative flex-1 md:w-72">
              <Search
                className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Buscar nombre, cédula o placa..."
                className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-300 text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-[#1D3557]/20 focus:border-[#1D3557]"
              />
            </div>
            {onCreateCourier && (
              <button
                type="button"
                onClick={() => setCreateCourierModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#6B1724] hover:bg-[#58121D] text-white text-xs font-bold transition-colors whitespace-nowrap min-h-[38px]"
              >
                <UserPlus className="w-4 h-4" aria-hidden="true" />
                <span>Registrar mandadero</span>
              </button>
            )}
          </div>
        </div>

        {lastPrivateLinkCourier && (
          <div
            role="status"
            className="rounded-xl bg-[#1D3557]/5 border border-[#1D3557]/25 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
          >
            <div className="space-y-0.5 text-xs">
              <p className="font-bold text-[#1D3557]">
                Enlace privado listo para {lastPrivateLinkCourier.nombre} ({lastPrivateLinkCourier.action})
              </p>
              <p className="text-slate-600 font-mono break-all">
                {privateCourierAccessUrl}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() =>
                  copyTextQuietly(
                    privateCourierAccessUrl,
                    `Enlace privado copiado para enviar a ${lastPrivateLinkCourier.nombre}.`,
                  )
                }
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#1D3557] hover:bg-[#162944] text-white text-xs font-bold whitespace-nowrap"
              >
                <Link2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Copiar enlace privado de acceso</span>
              </button>
              <a
                href={buildCourierWhatsAppInviteUrl(
                  lastPrivateLinkCourier.nombre,
                  lastPrivateLinkCourier.telefono,
                )}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#1B4332] hover:bg-[#143325] text-white text-xs font-bold whitespace-nowrap"
              >
                <MessageCircle className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Enviar por WhatsApp</span>
              </a>
            </div>
          </div>
        )}

        {copiedFeedback && (
          <div
            role="status"
            className="rounded-lg bg-emerald-50 border border-[#1B4332]/25 px-3.5 py-2 text-xs font-semibold text-[#1B4332] inline-flex items-center gap-2"
          >
            <Check className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{copiedFeedback}</span>
          </div>
        )}
      </div>

      {/* Listado de expedientes de seguridad */}
      {filteredCouriers.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-2">
          <ShieldCheck className="w-8 h-8 text-slate-400 mx-auto" aria-hidden="true" />
          <p className="text-sm font-bold text-[#1D3557]">
            No hay perfiles en esta categoría de auditoría
          </p>
          <p className="text-xs text-slate-500">
            Cuando un nuevo aspirante envíe su postulación con documentos y prueba de vida,
            aparecerá aquí de inmediato para su validación oficial.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {filteredCouriers.map((courier) => {
            const status = normalizeCourierModerationStatus(courier.status);
            const transport =
              TRANSPORT_MODES.find((m) => m.id === courier.transportMode) ??
              TRANSPORT_MODES[3];
            const completedCount = Math.max(
              courier.completedDeliveries ?? 0,
              completedByCourier.get(courier.id) ?? 0,
            );
            const effectiveLevel = computeEffectiveCourierTrustLevel(
              courier,
              completedCount,
            );
            const levelCfg = COURIER_TRUST_LEVELS[effectiveLevel];
            const motorized = requiresVehicleSecurityDocs(courier.transportMode);
            const soatExpired = isDateExpired(courier.soatExpiryDate);
            const rtmExpired = isDateExpired(courier.rtmExpiryDate);

            const docs: Array<{
              key: string;
              label: string;
              doc?: CourierDocumentCapture;
            }> = [
              {
                key: 'cedula',
                label: 'Cédula frontal',
                doc: courier.cedulaFrontPhoto,
              },
              {
                key: 'selfie',
                label: 'Selfie + Cédula (Vida)',
                doc: courier.selfieWithCedulaPhoto,
              },
              {
                key: 'recibo',
                label: 'Recibo servicios',
                doc: courier.utilityBillPhoto,
              },
            ];

            return (
              <article
                key={courier.id}
                className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-5"
              >
                {/* Cabecera del expediente */}
                <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4 border-b border-slate-100 pb-4">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs">
                      <span
                        className={`font-bold ${
                          status === 'pendiente_aprobacion'
                            ? 'text-amber-700'
                            : status === 'activo'
                              ? 'text-[#1B4332]'
                              : 'text-[#6B1724]'
                        }`}
                      >
                        {status === 'pendiente_aprobacion'
                          ? 'Pendiente de aprobación'
                          : status === 'activo'
                            ? 'Activo y verificado'
                            : status === 'rechazado'
                              ? 'Aspirante rechazado'
                              : 'Mandadero suspendido'}
                      </span>
                      <span aria-hidden="true" className="text-slate-300">
                        ·
                      </span>
                      <span className="font-semibold text-[#1D3557]">
                        {levelCfg.label}
                      </span>
                      <span aria-hidden="true" className="text-slate-300">
                        ·
                      </span>
                      <span className="font-mono text-slate-600 tabular-nums">
                        {completedCount} entrega(s) · {courier.reputationPoints ?? 0} pts
                      </span>
                    </div>

                    <h3 className="font-display text-lg font-bold text-[#1D3557]">
                      {courier.nombre}
                    </h3>

                    <p className="text-xs text-slate-600">
                      {transport.emoji} {transport.label}
                      {courier.placa ? ` · Placa ${courier.placa}` : ''} · WhatsApp:{' '}
                      <span className="font-mono tabular-nums">{courier.telefono}</span> ·{' '}
                      {courier.email}
                    </p>
                  </div>

                  {/* Controles de administración */}
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        copyTextQuietly(
                          privateCourierAccessUrl,
                          `Enlace privado de acceso copiado para ${courier.nombre} (${privateCourierAccessUrl}).`,
                        );
                        onNotify(
                          `Enlace privado de acceso copiado para enviar por WhatsApp a ${courier.nombre}.`,
                        );
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#1D3557]/30 bg-white hover:bg-slate-50 text-[#1D3557] text-xs font-bold transition-colors whitespace-nowrap min-h-[40px]"
                    >
                      <Link2 className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Copiar enlace privado de acceso</span>
                    </button>

                    {status !== 'activo' && (
                      <button
                        type="button"
                        onClick={() => {
                          onApproveAndActivateCourier(
                            courier.id,
                            reviewNotes[courier.id]?.trim() || undefined,
                          );
                          setLastPrivateLinkCourier({
                            nombre: courier.nombre,
                            telefono: courier.telefono,
                            action: 'aprobado',
                          });
                          onNotify(
                            `${courier.nombre} aprobado y activado en Nivel ${levelCfg.levelNumber} (${levelCfg.shortLabel}). Ya puedes copiar su enlace privado de acceso.`,
                          );
                        }}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#1B4332] hover:bg-[#143325] text-white text-xs font-bold transition-colors whitespace-nowrap min-h-[40px]"
                      >
                        <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                        <span>Aprobar y Activar</span>
                      </button>
                    )}

                    {status === 'pendiente_aprobacion' && (
                      <button
                        type="button"
                        onClick={() => {
                          onRejectCourier(
                            courier.id,
                            reviewNotes[courier.id]?.trim() ||
                              'Postulación rechazada en auditoría documental.',
                          );
                          onNotify(`Aspirante ${courier.nombre} rechazado.`);
                        }}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#6B1724]/35 bg-rose-50 hover:bg-rose-100 text-[#6B1724] text-xs font-bold transition-colors whitespace-nowrap min-h-[40px]"
                      >
                        <XCircle className="w-4 h-4" aria-hidden="true" />
                        <span>Rechazar Aspirante</span>
                      </button>
                    )}

                    {status !== 'suspendido' && status !== 'rechazado' && (
                      <button
                        type="button"
                        onClick={() => {
                          onSuspendCourier(
                            courier.id,
                            reviewNotes[courier.id]?.trim() ||
                              'Suspendido preventivamente por Torre de Control.',
                          );
                          onNotify(
                            `Mandadero ${courier.nombre} suspendido y bloqueado de servicio.`,
                          );
                        }}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#6B1724] hover:bg-[#58121D] text-white text-xs font-bold transition-colors whitespace-nowrap min-h-[40px]"
                      >
                        <Ban className="w-4 h-4" aria-hidden="true" />
                        <span>Suspender Mandadero</span>
                      </button>
                    )}
                  </div>
                </div>

                {/* Datos de identidad, expedición, referencia y documentación vial */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
                  <div className="bg-[#F8F9FA] rounded-lg p-3.5 border border-slate-200/80 space-y-2">
                    <p className="font-bold text-[#1D3557]">
                      Identidad y filtro antifraude
                    </p>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-slate-500">Cédula de Ciudadanía:</span>
                      <span className="inline-flex items-center gap-1.5 font-mono font-bold text-[#1D3557] tabular-nums">
                        <span>{courier.cedula || 'Sin registrar'}</span>
                        {courier.cedula && (
                          <button
                            type="button"
                            onClick={() =>
                              copyTextQuietly(
                                courier.cedula!,
                                `Cédula ${courier.cedula} copiada al portapapeles.`,
                              )
                            }
                            aria-label={`Copiar cédula de ${courier.nombre}`}
                            className="p-1 rounded hover:bg-slate-200 text-slate-600"
                          >
                            <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                        )}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-slate-500">Fecha de expedición:</span>
                      <span className="font-mono font-bold text-[#6B1724] tabular-nums">
                        {formatIsoDateCo(courier.cedulaIssueDate)}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500 block">Residencia física:</span>
                      <span className="font-medium text-slate-800">
                        {courier.residenceAddress || 'Sin dirección registrada'}
                      </span>
                    </div>
                  </div>

                  <div className="bg-[#F8F9FA] rounded-lg p-3.5 border border-slate-200/80 space-y-2">
                    <p className="font-bold text-[#1D3557]">
                      Referencia de honorabilidad y vehículo
                    </p>
                    <div>
                      <span className="text-slate-500 block">
                        {courier.referenceType === 'lider_veredal'
                          ? 'Líder veredal / JAC:'
                          : 'Comercio afiliado ATENNTO:'}
                      </span>
                      <span className="font-semibold text-slate-800">
                        {courier.referenceName || 'Sin referencia'}
                      </span>
                      {courier.referencePhone && (
                        <span className="block font-mono text-slate-600 tabular-nums">
                          Tel: {courier.referencePhone}
                        </span>
                      )}
                    </div>
                    {motorized ? (
                      <div className="pt-1.5 border-t border-slate-200 space-y-1">
                        <div className="flex items-center justify-between">
                          <span className="text-slate-500">Placa:</span>
                          <span className="font-mono font-bold text-[#1D3557] uppercase">
                            {courier.placa || 'Pendiente'}
                          </span>
                        </div>
                        <div className="flex items-center justify-between">
                          <span className="text-slate-500">SOAT vence:</span>
                          <span
                            className={`font-mono font-semibold tabular-nums ${
                              soatExpired ? 'text-[#6B1724]' : 'text-[#1B4332]'
                            }`}
                          >
                            {formatIsoDateCo(courier.soatExpiryDate)}
                            {soatExpired ? ' (Vencido)' : ''}
                          </span>
                        </div>
                        <div className="flex items-center justify-between">
                          <span className="text-slate-500">Técnico-Mecánica:</span>
                          <span
                            className={`font-mono font-semibold tabular-nums ${
                              rtmExpired ? 'text-[#6B1724]' : 'text-[#1B4332]'
                            }`}
                          >
                            {formatIsoDateCo(courier.rtmExpiryDate)}
                            {rtmExpired ? ' (Vencida)' : ''}
                          </span>
                        </div>
                      </div>
                    ) : (
                      <p className="text-[11px] text-slate-500 pt-1 border-t border-slate-200">
                        Vehículo no motorizado ({transport.label}): no requiere SOAT ni
                        Técnico-Mecánica.
                      </p>
                    )}
                  </div>

                  {/* Soportes fotográficos */}
                  <div className="bg-[#F8F9FA] rounded-lg p-3.5 border border-slate-200/80 space-y-2">
                    <p className="font-bold text-[#1D3557]">
                      Soportes fotográficos y prueba de vida
                    </p>
                    <div className="grid grid-cols-3 gap-2">
                      {docs.map((item) =>
                        item.doc ? (
                          <button
                            key={item.key}
                            type="button"
                            onClick={() =>
                              setLightboxDoc({
                                courierName: courier.nombre,
                                label: item.label,
                                doc: item.doc!,
                              })
                            }
                            className="group text-left space-y-1 focus-visible:outline-2 focus-visible:outline-[#1D3557]"
                          >
                            <div className="aspect-[4/3] rounded-md overflow-hidden border border-slate-300 bg-white">
                              <img
                                src={item.doc.dataUrl}
                                alt={`${item.label} de ${courier.nombre}`}
                                referrerPolicy="no-referrer"
                                className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                              />
                            </div>
                            <span className="block text-[10px] font-semibold text-[#1D3557] truncate">
                              {item.label}
                            </span>
                          </button>
                        ) : (
                          <div
                            key={item.key}
                            className="aspect-[4/3] rounded-md border border-dashed border-slate-300 bg-white flex flex-col items-center justify-center p-1 text-center"
                          >
                            <FileImage
                              className="w-4 h-4 text-slate-300"
                              aria-hidden="true"
                            />
                            <span className="text-[10px] text-slate-400 leading-tight mt-0.5">
                              {item.label}
                            </span>
                          </div>
                        ),
                      )}
                    </div>
                  </div>
                </div>

                {/* Consulta Rápida Oficial en portales del Estado */}
                <div className="space-y-2.5 pt-2 border-t border-slate-100">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs font-bold text-[#1D3557]">
                      Consulta Rápida Oficial (copia la cédula automáticamente y abre el
                      portal del Estado)
                    </p>
                    {!courier.cedula && (
                      <span className="text-[11px] font-semibold text-amber-700 inline-flex items-center gap-1">
                        <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Sin número de cédula cargado</span>
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {OFFICIAL_COLOMBIA_VERIFY_PORTALS.map((portal) => {
                      const textToCopy =
                        portal.copyTarget === 'placa_o_cedula'
                          ? courier.placa || courier.cedula || ''
                          : courier.cedula || '';
                      const copyDescriptor =
                        portal.copyTarget === 'placa_o_cedula' && courier.placa
                          ? `Placa ${courier.placa}`
                          : courier.cedula
                            ? `Cédula ${courier.cedula}`
                            : 'Sin dato para copiar';

                      return (
                        <a
                          key={portal.id}
                          href={portal.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={() => {
                            if (textToCopy) {
                              copyTextQuietly(
                                textToCopy,
                                `${copyDescriptor} copiada — abriendo ${portal.entity}.`,
                              );
                            }
                          }}
                          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white hover:bg-[#F8F9FA] border border-slate-300 text-xs font-semibold text-[#1D3557] transition-colors whitespace-nowrap min-h-[38px]"
                        >
                          <Search className="w-3.5 h-3.5 text-[#6B1724]" aria-hidden="true" />
                          <span>{portal.label}</span>
                          <ExternalLink
                            className="w-3 h-3 text-slate-400"
                            aria-hidden="true"
                          />
                        </a>
                      );
                    })}
                  </div>
                </div>

                {/* Escalonamiento de confianza + Nota de auditoría */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 pt-2 border-t border-slate-100 items-end">
                  <div className="lg:col-span-6 space-y-1.5">
                    <p className="text-xs font-bold text-[#1D3557] inline-flex items-center gap-1.5">
                      <Award className="w-3.5 h-3.5 text-[#1B4332]" aria-hidden="true" />
                      <span>Escalonamiento de confianza (Nivel del mandadero)</span>
                    </p>
                    <div className="grid grid-cols-3 gap-1.5">
                      {(['novato', 'verificado', 'padrino'] as CourierTrustLevel[]).map(
                        (lvl) => {
                          const cfg = COURIER_TRUST_LEVELS[lvl];
                          const selected = effectiveLevel === lvl;
                          return (
                            <button
                              key={lvl}
                              type="button"
                              onClick={() => {
                                onSetCourierTrustLevel(courier.id, lvl);
                                onNotify(
                                  `Nivel de confianza de ${courier.nombre} actualizado a ${cfg.label}.`,
                                );
                              }}
                              className={`px-2.5 py-2 rounded-lg border text-left text-[11px] transition-colors ${
                                selected
                                  ? 'bg-[#1D3557] text-white border-[#1D3557]'
                                  : 'bg-[#F8F9FA] text-[#1D3557] border-slate-200 hover:bg-slate-100'
                              }`}
                            >
                              <span className="block font-bold leading-tight">
                                N{cfg.levelNumber} · {cfg.shortLabel}
                              </span>
                              <span
                                className={`block text-[10px] font-mono tabular-nums mt-0.5 ${
                                  selected ? 'text-slate-200' : 'text-slate-500'
                                }`}
                              >
                                {cfg.maxMerchandiseValue
                                  ? `≤ $${(cfg.maxMerchandiseValue / 1000).toFixed(0)}k`
                                  : 'Sin tope'}
                              </span>
                            </button>
                          );
                        },
                      )}
                    </div>
                  </div>

                  <div className="lg:col-span-6 space-y-1">
                    <label className="block text-xs font-semibold text-slate-600">
                      Observación de seguridad (opcional al aprobar, rechazar o suspender)
                    </label>
                    <input
                      type="text"
                      value={reviewNotes[courier.id] ?? courier.securityReviewNote ?? ''}
                      onChange={(e) =>
                        setReviewNotes((prev) => ({
                          ...prev,
                          [courier.id]: e.target.value,
                        }))
                      }
                      placeholder="Ej. Verificado en Policía, Procuraduría y RUNT sin novedades"
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs focus:outline-none focus:ring-2 focus:ring-[#1D3557]/20 focus:border-[#1D3557]"
                    />
                  </div>
                </div>

                {courier.securityReviewNote && (
                  <p className="text-[11px] text-slate-600 inline-flex items-center gap-1.5">
                    <ShieldAlert className="w-3.5 h-3.5 text-[#1D3557]" aria-hidden="true" />
                    <span>Última nota de auditoría: {courier.securityReviewNote}</span>
                  </p>
                )}
              </article>
            );
          })}
        </div>
      )}

      {/* Lightbox para inspección ampliada de soportes */}
      {lightboxDoc && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Soporte documental: ${lightboxDoc.label}`}
          className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/70"
          onClick={() => setLightboxDoc(null)}
        >
          <div
            className="bg-white rounded-xl max-w-2xl w-full p-5 space-y-3 shadow-2xl border border-slate-200"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-xs font-bold text-[#6B1724]">
                  {lightboxDoc.courierName}
                </p>
                <h3 className="font-display text-base font-bold text-[#1D3557]">
                  {lightboxDoc.label} · {lightboxDoc.doc.fileName}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setLightboxDoc(null)}
                aria-label="Cerrar vista ampliada"
                className="p-2 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
            <div className="rounded-lg overflow-hidden border border-slate-200 bg-[#F8F9FA]">
              <img
                src={lightboxDoc.doc.dataUrl}
                alt={`${lightboxDoc.label} de ${lightboxDoc.courierName}`}
                referrerPolicy="no-referrer"
                className="w-full max-h-[70vh] object-contain"
              />
            </div>
          </div>
        </div>
      )}
      {/* Modal exclusivo Torre de Control para alta de Mandadero */}
      {createCourierModalOpen && onCreateCourier && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Registrar mandadero desde Torre de Control"
          className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-950/70 backdrop-blur-[2px]"
          onClick={() => setCreateCourierModalOpen(false)}
        >
          <div
            className="w-full sm:w-[95vw] max-w-2xl max-h-[90dvh] flex flex-col overflow-hidden rounded-t-2xl sm:rounded-2xl bg-white shadow-2xl border border-slate-200"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="shrink-0 bg-[#1D3557] text-white px-5 py-4 flex items-center justify-between gap-3">
              <div>
                <p className="text-[11px] uppercase tracking-wider text-amber-200 font-semibold">
                  Torre de Control · Alta Exclusiva Super Admin
                </p>
                <h3 className="font-display text-base sm:text-lg font-bold">
                  Registrar nuevo mandadero en la red &ldquo;Aquí Fue&rdquo;
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setCreateCourierModalOpen(false)}
                aria-label="Cerrar formulario de registro de mandadero"
                className="min-w-[40px] min-h-[40px] rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center text-white"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-5">
              <CourierSecurityApplicationForm
                businesses={businesses}
                submitLabel="Crear y habilitar mandadero"
                onSubmitApplication={async (courierRecord) => {
                  const res = await onCreateCourier(courierRecord);
                  if (res.ok) {
                    setCreateCourierModalOpen(false);
                    setLastPrivateLinkCourier({
                      nombre: courierRecord.nombre,
                      telefono: courierRecord.telefono,
                      action: 'creado',
                    });
                    onNotify(
                      `Mandadero "${courierRecord.nombre}" creado en Torre de Control. Copia y envía su enlace privado de acceso.`,
                    );
                  }
                  return res;
                }}
              />
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
