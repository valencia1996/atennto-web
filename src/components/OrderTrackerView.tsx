import { useState, useEffect, useRef, type FormEvent } from 'react';
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  CreditCard,
  Lock,
  LogOut,
  MapPin,
  MessageCircle,
  PackageCheck,
  Send,
  ShieldCheck,
  Stamp,
  Store,
  Truck,
} from 'lucide-react';
import {
  ATENNTO_WHATSAPP,
  CISNEROS_CENTER_COORDS,
  PAYMENT_METHOD_LABELS,
  TRANSPORT_MODES,
  estimateDeliveryEta,
  formatCop,
  getBusinessCoordinates,
  getOrderDeliveryCoordinates,
  getPackageTierConfig,
  getWhatsAppDigits,
  type BusinessRating,
  type BusinessRecord,
  type CourierRecord,
  type OrderRecord,
} from '../data/directory';
import type { CocoStampScore } from '../data/cocoStamps';
import {
  FOUR_STAGE_TRACKER_STEPS,
  buildCentralBackupWhatsAppMessage,
  buildMerchantComandaWhatsAppMessage,
  buildWhatsAppHref,
  getOrderBreakdown,
  getTrackerStageIndex,
} from '../utils/dispatchRouting';
import {
  CocoRubberStamp,
  CocoStampSelector,
  getBusinessAttentionStats,
} from './CocoStamp';
import { LazyCustomerLiveTrackerMap } from './LazyLeafletMaps';

interface OrderTrackerViewProps {
  order: OrderRecord;
  business: BusinessRecord;
  batchOrders?: OrderRecord[];
  allBusinesses?: BusinessRecord[];
  onSelectBatchOrder?: (orderId: string) => void;
  courier?: CourierRecord | null;
  ratings: BusinessRating[];
  onBackToLocal: () => void;
  onBackToDirectory: () => void;
  onConfirmReceived: (orderId: string) => void;
  onSubmitStampRating: (
    orderId: string,
    score: CocoStampScore,
    comment?: string,
  ) => void;
  showOtpPin?: boolean;
  onLogout?: () => void;
}

export function OrderTrackerView({
  order,
  business,
  batchOrders = [],
  allBusinesses = [],
  onSelectBatchOrder,
  courier = null,
  ratings,
  onBackToLocal,
  onBackToDirectory,
  onConfirmReceived,
  onSubmitStampRating,
  showOtpPin = true,
  onLogout,
}: OrderTrackerViewProps) {
  const [selectedScore, setSelectedScore] = useState<CocoStampScore | null>(
    null,
  );
  const [comment, setComment] = useState('');
  const [ratingError, setRatingError] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [previewOrderId, setPreviewOrderId] = useState<string | null>(null);
  const cocoRatingRef = useRef<HTMLElement | null>(null);
  const prevDeliveredRef = useRef<boolean>(false);

  useEffect(() => {
    setSelectedScore(null);
    setComment('');
    setRatingError(null);
  }, [order.id]);

  const effectiveBatchOrders =
    batchOrders.length > 0 ? batchOrders : [order];
  const activeBatchOrders = effectiveBatchOrders.filter(
    (o) => o.status !== 'Cancelado',
  );
  const effectiveBusinesses =
    allBusinesses.length > 0 ? allBusinesses : [business];

  const currentStageIndex = getTrackerStageIndex(order);
  const isDelivered = currentStageIndex === 3;
  const existingRating = ratings.find((r) => r.orderId === order.id);
  const attentionStats = getBusinessAttentionStats(business.id, ratings);
  const packageTierConfig = getPackageTierConfig(order.packageTier);
  const singleBreakdown = getOrderBreakdown(order);
  const breakdown =
    effectiveBatchOrders.length > 1
      ? activeBatchOrders.reduce(
          (acc, ord) => {
            const b = getOrderBreakdown(ord);
            return {
              productsSubtotal: acc.productsSubtotal + b.productsSubtotal,
              deliveryFee: acc.deliveryFee + b.deliveryFee,
              connectionFee: acc.connectionFee + b.connectionFee,
              totalDoorAmount: acc.totalDoorAmount + b.totalDoorAmount,
            };
          },
          {
            productsSubtotal: 0,
            deliveryFee: 0,
            connectionFee: 0,
            totalDoorAmount: 0,
          },
        )
      : singleBreakdown;

  // Al marcar "Entregado y Pagado" (por cliente o mandadero), enfocar automáticamente los 5 Sellos de COCO
  useEffect(() => {
    if (isDelivered && !prevDeliveredRef.current && !existingRating) {
      window.setTimeout(() => {
        cocoRatingRef.current?.scrollIntoView({
          behavior: 'smooth',
          block: 'center',
        });
      }, 150);
    }
    prevDeliveredRef.current = isDelivered;
  }, [isDelivered, existingRating]);

  const liveEta = estimateDeliveryEta({
    courierCoords:
      courier &&
      typeof courier.lat === 'number' &&
      typeof courier.lng === 'number'
        ? { lat: courier.lat, lng: courier.lng }
        : CISNEROS_CENTER_COORDS,
    storeCoords: getBusinessCoordinates(business),
    deliveryCoords: getOrderDeliveryCoordinates(order),
    transportMode: courier?.transportMode ?? order.courierTransport ?? 'moto',
    packageTier: packageTierConfig.id,
  });

  const brandPrimary =
    business.plan !== 'vecino'
      ? business.brandColors?.primary || '#6B1724'
      : '#6B1724';
  const brandAccent =
    business.plan !== 'vecino'
      ? business.brandColors?.accent || '#1B4332'
      : '#1B4332';

  const merchantComandaText = buildMerchantComandaWhatsAppMessage(
    order,
    business,
  );
  const waMerchantHref = buildWhatsAppHref(
    business.telefono,
    merchantComandaText,
  );

  const centralBackupText = buildCentralBackupWhatsAppMessage(
    effectiveBatchOrders,
    effectiveBusinesses,
  );
  const waCentralHref = buildWhatsAppHref(ATENNTO_WHATSAPP, centralBackupText);

  const handleCopyText = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      window.setTimeout(() => {
        setCopiedId((prev) => (prev === id ? null : prev));
      }, 2200);
    } catch {
      // Silencioso si el navegador restringe portapapeles
    }
  };

  const handleRatingSubmit = (e: FormEvent) => {
    e.preventDefault();
    setRatingError(null);
    if (!selectedScore) {
      setRatingError('Elige uno de los 5 Sellos de Tinta de COCO.');
      return;
    }
    onSubmitStampRating(order.id, selectedScore, comment.trim() || undefined);
  };

  const currentStageLabel = FOUR_STAGE_TRACKER_STEPS[currentStageIndex].label;

  return (
    <div className="min-h-[100dvh] bg-[#F8F9FA]">
      {/* Barra superior fija del Rastreador en vivo */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-slate-200">
        <div
          className="h-1 w-full"
          style={{ backgroundColor: brandPrimary }}
        />
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 h-14 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onBackToLocal}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#F8F9FA] hover:bg-slate-200/70 border border-slate-300 text-xs sm:text-sm font-semibold text-[#1D3557] min-h-[40px]"
            >
              <ArrowLeft className="w-4 h-4" aria-hidden="true" />
              <span>Local</span>
            </button>
            <button
              type="button"
              onClick={onBackToDirectory}
              className="hidden sm:inline-flex items-center px-3 py-2 rounded-lg bg-white hover:bg-slate-100 border border-slate-200 text-xs font-medium text-slate-600 min-h-[40px]"
            >
              Directorio
            </button>
          </div>

          <p className="font-display text-sm sm:text-base font-bold text-[#1D3557] truncate text-center flex-1 min-w-0">
            Despacho {order.code} · {business.nombre}
          </p>

          <div className="flex items-center gap-2 shrink-0">
            <a
              href={waMerchantHref}
              target="_blank"
              rel="noopener noreferrer"
              style={{ backgroundColor: brandAccent }}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-white text-xs sm:text-sm font-semibold hover:opacity-90 whitespace-nowrap shrink-0 min-h-[40px]"
            >
              <MessageCircle className="w-4 h-4" aria-hidden="true" />
              <span className="hidden sm:inline">Comanda Local</span>
            </a>

            {onLogout && (
              <button
                type="button"
                onClick={onLogout}
                title="Cerrar sesión y volver a la pantalla de bienvenida"
                className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-2 rounded-lg bg-white hover:bg-rose-50 border border-slate-300 text-xs sm:text-sm font-semibold text-[#6B1724] transition-colors whitespace-nowrap shrink-0 min-h-[40px]"
              >
                <LogOut className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span className="hidden md:inline">Cerrar Sesión</span>
              </button>
            )}
          </div>
        </div>
      </header>

      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-10 space-y-6">
        {/* Selector de comercios si el Carriel despachó a múltiples tiendas en un mismo lote */}
        {effectiveBatchOrders.length > 1 && onSelectBatchOrder && (
          <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-2">
            <p className="text-xs font-bold text-[#1D3557]">
              Tu Carriel {order.carrielBatchCode ?? ''} se enrutó a{' '}
              {effectiveBatchOrders.length} comercios independientes:
            </p>
            <div className="flex flex-wrap gap-2">
              {effectiveBatchOrders.map((bOrd) => {
                const bStore = effectiveBusinesses.find(
                  (b) => b.id === bOrd.businessId,
                );
                const isSelected = bOrd.id === order.id;
                return (
                  <button
                    key={bOrd.id}
                    type="button"
                    onClick={() => onSelectBatchOrder(bOrd.id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                      isSelected
                        ? 'bg-[#6B1724] text-white border-[#6B1724]'
                        : 'bg-[#F8F9FA] text-[#1D3557] border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {bOrd.code} · {bStore?.nombre ?? 'Comercio'}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Resumen Oficial del Despacho + Liquidación Contra Entrega */}
        <section className="bg-white border border-slate-200 rounded-xl p-5 sm:p-7 space-y-5">
          <div className="flex flex-col md:flex-row md:items-start justify-between gap-4 border-b border-slate-100 pb-5">
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
                <span className="font-mono px-2.5 py-0.5 rounded bg-[#1D3557] text-white font-bold">
                  {order.code}
                </span>
                <span
                  className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded font-semibold ${
                    order.cancelledByAdmin
                      ? 'bg-rose-50 text-[#6B1724] border border-[#6B1724]/30'
                      : isDelivered
                        ? 'bg-emerald-50 text-[#1B4332] border border-[#1B4332]/25'
                        : 'bg-amber-50 text-amber-800 border border-amber-300/60'
                  }`}
                >
                  <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>
                    {order.cancelledByAdmin
                      ? 'Despacho cancelado por Torre de Control'
                      : isDelivered
                        ? 'Entregado y Pagado en puerta'
                        : `${order.status === 'Recibido' ? 'Despacho Solicitado' : order.status} · Liquidación Contra Entrega`}
                  </span>
                </span>
              </div>

              <h1
                className="font-display text-xl sm:text-2xl font-bold"
                style={{ color: brandPrimary }}
              >
                {order.itemName} (x{order.quantity})
              </h1>
              <p className="text-xs sm:text-sm text-slate-600">
                Comercio: <strong>{business.nombre}</strong>
                {order.bolsillos && order.bolsillos.length > 0 && (
                  <>
                    {' · '}
                    <span className="text-[#5C2E14] font-semibold">
                      Bolsillo:{' '}
                      {order.bolsillos
                        .map((b) => `${b.bolsilloIcono} ${b.bolsilloNombre}`)
                        .join(', ')}
                    </span>
                  </>
                )}
                {attentionStats.averagePct !== null && (
                  <>
                    {' · '}
                    <span className="font-semibold text-[#1B4332]">
                      Nivel de Atención: {attentionStats.averagePct}% ATENNTO
                    </span>
                  </>
                )}
              </p>
            </div>

            {/* Desglose transparente en puerta */}
            <div className="bg-[#FAF6F0] border border-[#8C4A27]/30 rounded-xl p-3.5 md:min-w-[270px] space-y-1.5 text-xs">
              <p className="text-[11px] font-bold uppercase tracking-wide text-[#5C2E14]">
                Desglose a pagar en la puerta
              </p>
              <div className="flex justify-between gap-3 text-slate-700">
                <span>Productos (100% comercio):</span>
                <span className="font-mono font-semibold tabular-nums">
                  {formatCop(breakdown.productsSubtotal)}
                </span>
              </div>
              <div className="flex justify-between gap-3 text-slate-700">
                <span>Flete Aquí Fue ({order.deliveryZone || 'Cisneros'}):</span>
                <span className="font-mono font-semibold tabular-nums">
                  {formatCop(breakdown.deliveryFee)}
                </span>
              </div>
              <div className="flex justify-between gap-3 text-slate-700">
                <span>Conexión tecnológica ATENNTO:</span>
                <span className="font-mono font-semibold text-[#6B1724] tabular-nums">
                  {formatCop(breakdown.connectionFee)}
                </span>
              </div>
              <div className="flex justify-between items-baseline gap-3 pt-1.5 border-t border-[#8C4A27]/25">
                <span className="font-bold text-[#1D3557]">
                  {order.paidOnline
                    ? 'TOTAL PAGADO EN LÍNEA:'
                    : 'TOTAL EN PUERTA:'}
                </span>
                <span className="font-mono text-lg font-bold text-[#1B4332] tabular-nums">
                  {formatCop(breakdown.totalDoorAmount)}
                </span>
              </div>
              {order.paidOnline && (
                <div className="mt-1 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-50 border border-[#1B4332]/25 text-[11px] font-bold text-[#1B4332]">
                  <CreditCard className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>
                    Pagada en Línea vía Wompi
                    {order.wompiTransactionId
                      ? ` · Tx ${order.wompiTransactionId}`
                      : ''}
                  </span>
                </div>
              )}
              <p className="text-[11px] text-slate-600 pt-0.5">
                <strong>Pago:</strong> {PAYMENT_METHOD_LABELS[order.paymentMethod]}
                {order.paymentMethod === 'contra_entrega' &&
                  order.cashGivenAmount &&
                  order.cashGivenAmount > 0 && (
                    <span className="block text-[#1B4332] font-semibold font-mono tabular-nums mt-0.5">
                      Billete: {formatCop(order.cashGivenAmount)} · Cambio:{' '}
                      {formatCop(
                        order.cashChangeAmount ??
                          Math.max(
                            0,
                            order.cashGivenAmount - breakdown.totalDoorAmount,
                          ),
                      )}
                    </span>
                  )}
              </p>
              {(() => {
                const waDigits = getWhatsAppDigits(business.telefono || '');
                if (!waDigits) return null;
                const paymentNote = order.paidOnline
                  ? `PAGADA EN LÍNEA VÍA WOMPI (${order.wompiTransactionId ?? order.wompiReference ?? 'APROBADA'})`
                  : PAYMENT_METHOD_LABELS[order.paymentMethod];
                const waMessage = [
                  `Hola ${business.nombre}, confirmo mi comanda ATENNTO ${order.code}:`,
                  `• Pedido: ${order.itemName} (${order.quantity} ítem(s))`,
                  `• Productos: ${formatCop(breakdown.productsSubtotal)} | Flete: ${formatCop(breakdown.deliveryFee)} | Conexión: ${formatCop(breakdown.connectionFee)}`,
                  `• Total: ${formatCop(breakdown.totalDoorAmount)}`,
                  `• Estado de pago: ${paymentNote}`,
                  `• Entrega: ${order.deliveryZone ? `${order.deliveryZone} — ` : ''}${order.customerAddress}`,
                  `• Cliente: ${order.customerName} (${order.customerPhone})`,
                  order.deliveryPin
                    ? '• Entrega protegida con código OTP de 4 dígitos (lo dictaré al recibir).'
                    : '',
                ]
                  .filter(Boolean)
                  .join('\n');
                const waHref = `https://wa.me/${waDigits}?text=${encodeURIComponent(waMessage)}`;
                return (
                  <a
                    href={waHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-2 w-full inline-flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-lg bg-[#1B4332] hover:bg-[#143325] text-white text-xs font-bold transition-colors min-h-[40px]"
                  >
                    <MessageCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>📲 Enviar Comanda por WhatsApp</span>
                  </a>
                );
              })()}
            </div>
          </div>

          {/* Protocolo de Custodia OTP (PIN de 4 dígitos visible SOLO para el cliente) */}
          {showOtpPin && order.deliveryPin && !order.cancelledByAdmin && (
            <div
              className={`rounded-xl border p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                isDelivered
                  ? 'bg-emerald-50/70 border-[#1B4332]/30'
                  : 'bg-[#1D3557] text-white border-[#1D3557]'
              }`}
            >
              <div className="space-y-1">
                <p
                  className={`text-xs font-bold inline-flex items-center gap-1.5 ${
                    isDelivered ? 'text-[#1B4332]' : 'text-amber-300'
                  }`}
                >
                  <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>
                    {isDelivered
                      ? 'Protocolo OTP de Entrega Completado'
                      : 'PIN de Entrega OTP (Visible únicamente para ti)'}
                  </span>
                </p>
                <p
                  className={`text-xs sm:text-sm leading-relaxed ${
                    isDelivered ? 'text-slate-700' : 'text-slate-200'
                  }`}
                >
                  {isDelivered
                    ? 'Tu código de custodia de 4 dígitos fue validado al cierre de la entrega.'
                    : 'Dicta este PIN de 4 dígitos al mandadero de Aquí Fue únicamente cuando recibas tu paquete completo en la puerta. Sin este código no podrá cerrar el despacho.'}
                </p>
              </div>

              <div className="flex items-center gap-3 shrink-0">
                <div
                  className={`px-4 py-2.5 rounded-xl font-mono text-2xl sm:text-3xl font-extrabold tracking-[0.28em] tabular-nums select-all ${
                    isDelivered
                      ? 'bg-white border border-[#1B4332]/25 text-[#1B4332]'
                      : 'bg-white text-[#1D3557]'
                  }`}
                  aria-label={`PIN de entrega ${order.deliveryPin}`}
                >
                  {order.deliveryPin}
                </div>
                {!isDelivered && (
                  <button
                    type="button"
                    onClick={() => handleCopyText('otp-pin', order.deliveryPin!)}
                    className="inline-flex items-center gap-1.5 px-3 py-2.5 rounded-lg bg-white/15 hover:bg-white/25 text-white text-xs font-semibold transition-colors min-h-[42px] whitespace-nowrap"
                  >
                    {copiedId === 'otp-pin' ? (
                      <>
                        <Check className="w-4 h-4" aria-hidden="true" />
                        <span>Copiado</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-4 h-4" aria-hidden="true" />
                        <span>Copiar PIN</span>
                      </>
                    )}
                  </button>
                )}
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs sm:text-sm text-slate-700 bg-[#F8F9FA] border border-slate-200 rounded-lg p-4">
            <p className="flex items-start gap-2">
              <MapPin
                className="w-4 h-4 text-[#6B1724] shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <span>
                <strong>Entrega:</strong>{' '}
                {order.deliveryZone ? `${order.deliveryZone} — ` : ''}
                {order.customerAddress}
                {order.shortReference ? (
                  <span className="block text-[#6B1724] font-bold mt-0.5">
                    Referencia: “{order.shortReference}”
                  </span>
                ) : null}
              </span>
            </p>
            <p className="flex items-start gap-2">
              <Clock
                className="w-4 h-4 text-[#1D3557] shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <span>
                <strong>Tiempo estimado:</strong> ~{liveEta.totalMin} min (
                {liveEta.pickupMin}m recogida + {liveEta.deliveryMin}m entrega +{' '}
                {liveEta.waitMin}m espera · {liveEta.totalKm} km)
                <span className="block text-xs text-slate-500 mt-0.5">
                  {packageTierConfig.emoji} Paquete: {packageTierConfig.label} (
                  {packageTierConfig.weightRange}) · {order.customerName} (
                  {order.customerPhone})
                </span>
              </span>
            </p>
            <p className="flex items-start gap-2 sm:col-span-2">
              <Truck
                className="w-4 h-4 text-[#1B4332] shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <span>
                <strong>Mandadero Aquí Fue Logística:</strong>{' '}
                {order.courierName ? (
                  <>
                    {order.courierName} (
                    {TRANSPORT_MODES.find(
                      (m) => m.id === order.courierTransport,
                    )?.emoji || '🛵'}{' '}
                    {TRANSPORT_MODES.find(
                      (m) => m.id === order.courierTransport,
                    )?.label || 'Repartidor'}
                    ) · Ruta: <strong>{order.courierRouteStage || 'En ruta'}</strong>
                  </>
                ) : (
                  'Publicado en el tablero de mandaderos activos · En espera de aceptación'
                )}
              </span>
            </p>
            {order.notes && (
              <p className="sm:col-span-2 text-xs text-slate-600">
                <strong>Notas:</strong> {order.notes}
              </p>
            )}
          </div>
        </section>

        {/* Motor de Enrutamiento Inteligente: Comandas WhatsApp a Comercios + Copia de Seguridad ATENNTO */}
        <section className="bg-white border-2 border-[#1B4332]/30 rounded-xl p-5 sm:p-7 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-1">
              <h2 className="font-display text-lg sm:text-xl font-bold text-[#1D3557]">
                Enrutamiento WhatsApp y Copia de Seguridad
              </h2>
              <p className="text-xs sm:text-sm text-slate-600">
                Cada comercio recibe únicamente el resumen exacto de sus
                productos. Además, puedes enviar tu copia de seguridad a la
                central de WhatsApp de ATENNTO.
              </p>
            </div>
            <a
              href={waCentralHref}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#1D3557] hover:bg-[#162944] text-white text-xs sm:text-sm font-bold transition-colors whitespace-nowrap shrink-0 min-h-[44px]"
            >
              <Send className="w-4 h-4" aria-hidden="true" />
              <span>Enviar copia a Central ATENNTO</span>
            </a>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {effectiveBatchOrders.map((bOrd) => {
              const bStore =
                effectiveBusinesses.find((b) => b.id === bOrd.businessId) ??
                business;
              const bMsg = buildMerchantComandaWhatsAppMessage(bOrd, bStore);
              const bWaHref = buildWhatsAppHref(bStore.telefono, bMsg);
              const bBreak = getOrderBreakdown(bOrd);
              const isPreviewOpen = previewOrderId === bOrd.id;

              return (
                <div
                  key={bOrd.id}
                  className="bg-[#F8F9FA] border border-slate-200 rounded-xl p-4 space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-[11px] font-mono font-bold text-[#6B1724]">
                        {bOrd.code} · Comanda exclusiva del local
                      </p>
                      <h3 className="font-display text-sm sm:text-base font-bold text-[#1D3557] truncate flex items-center gap-1.5">
                        <Store
                          className="w-4 h-4 text-[#1B4332] shrink-0"
                          aria-hidden="true"
                        />
                        <span className="truncate">{bStore.nombre}</span>
                      </h3>
                    </div>
                    <span
                      className={`font-mono text-xs font-bold tabular-nums shrink-0 ${
                        bOrd.status === 'Cancelado'
                          ? 'text-rose-700 line-through'
                          : 'text-[#1B4332]'
                      }`}
                    >
                      {bOrd.status === 'Cancelado'
                        ? 'Cancelado'
                        : formatCop(bBreak.productsSubtotal)}
                    </span>
                  </div>

                  <p className="text-xs text-slate-600 line-clamp-2">
                    {bOrd.itemName} (x{bOrd.quantity})
                  </p>

                  <div className="flex flex-wrap items-center gap-2">
                    <a
                      href={bWaHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-[#1B4332] hover:bg-[#143325] text-white text-xs font-bold transition-colors min-h-[40px]"
                    >
                      <MessageCircle className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Enviar comanda por WhatsApp</span>
                    </a>
                    <button
                      type="button"
                      onClick={() => handleCopyText(bOrd.id, bMsg)}
                      className="inline-flex items-center gap-1 px-3 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-xs font-semibold text-[#1D3557] min-h-[40px]"
                    >
                      {copiedId === bOrd.id ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-[#1B4332]" />
                          <span>Copiada</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          <span>Copiar</span>
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setPreviewOrderId(isPreviewOpen ? null : bOrd.id)
                      }
                      className="px-2.5 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-[11px] font-semibold text-slate-600 min-h-[40px]"
                    >
                      {isPreviewOpen ? 'Ocultar' : 'Ver texto'}
                    </button>
                  </div>

                  {isPreviewOpen && (
                    <pre className="text-[11px] font-mono bg-white border border-slate-200 rounded-lg p-3 whitespace-pre-wrap text-slate-700 overflow-x-auto">
                      {bMsg}
                    </pre>
                  )}
                </div>
              );
            })}
          </div>
        </section>

        {/* Mapa de Rastreo GPS en Vivo del Mandadero */}
        <section className="bg-white border border-slate-200 rounded-xl p-5 sm:p-7 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-lg sm:text-xl font-bold text-[#1D3557]">
                Mapa de Ruta en Tiempo Real
              </h2>
              <p className="text-xs sm:text-sm text-slate-600">
                {isDelivered
                  ? 'Entrega finalizada y liquidada. Por privacidad del mandadero, su posición GPS en vivo se desactiva automáticamente al cerrar el despacho.'
                  : 'Visualiza la ubicación del comercio, tu punto de entrega y el desplazamiento en vivo del mandadero mientras tu pedido está en ruta.'}
              </p>
            </div>
            {order.courierId &&
              !isDelivered &&
              order.courierRouteStage !== 'Entregado' &&
              !order.cancelledByAdmin && (
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-emerald-50 border border-[#1B4332]/25 text-xs font-bold text-[#1B4332] self-start sm:self-center">
                  <span aria-hidden="true">
                    {TRANSPORT_MODES.find(
                      (m) =>
                        m.id ===
                        (courier?.transportMode ?? order.courierTransport),
                    )?.emoji || '🛵'}
                  </span>
                  <span>
                    En camino · {order.courierRouteStage || 'En ruta'}
                  </span>
                </span>
              )}
          </div>

          <LazyCustomerLiveTrackerMap
            order={order}
            business={business}
            courier={courier}
          />
        </section>

        {/* Seguimiento y Cierre del Ciclo: 4 Etapas Oficiales */}
        <section className="bg-white border border-slate-200 rounded-xl p-5 sm:p-7 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-lg sm:text-xl font-bold text-[#1D3557]">
                Seguimiento del Despacho
              </h2>
              <p className="text-xs sm:text-sm text-slate-600">
                Etapa actual: <strong className="text-[#6B1724]">{currentStageLabel}</strong>. Al confirmar entrega y pago en puerta se habilitan los 5 Sellos de COCO.
              </p>
            </div>

            {order.cancelledByAdmin ? (
              <div className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-rose-50 border border-[#6B1724]/30 text-[#6B1724] text-xs sm:text-sm font-semibold">
                <span>Despacho cancelado por Torre de Control</span>
              </div>
            ) : !isDelivered ? (
              <button
                type="button"
                onClick={() => onConfirmReceived(order.id)}
                className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-lg bg-[#1B4332] hover:bg-[#2D6A4F] text-white text-sm font-bold transition-colors shadow-sm min-h-[44px]"
              >
                <PackageCheck className="w-4 h-4" aria-hidden="true" />
                <span>Marcar Entregado y Pagado</span>
              </button>
            ) : (
              <div className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-50 border border-[#1B4332]/30 text-[#1B4332] text-xs sm:text-sm font-semibold">
                <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                <span>Entregado y Pagado en puerta</span>
              </div>
            )}
          </div>

          {/* Barra de progreso de 4 etapas: [Pedido Enviado] -> [Comercio Alistando] -> [Mandadero en Camino] -> [Entregado y Pagado] */}
          <ol className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            {FOUR_STAGE_TRACKER_STEPS.map((step) => {
              const completed = step.index < currentStageIndex || isDelivered;
              const isCurrent = step.index === currentStageIndex && !isDelivered;

              return (
                <li
                  key={step.label}
                  className={`rounded-xl border p-4 space-y-2 transition-colors ${
                    completed
                      ? 'bg-emerald-50/60 border-[#1B4332]/35'
                      : isCurrent
                        ? 'bg-rose-50/50 border-[#6B1724]'
                        : 'bg-[#F8F9FA] border-slate-200'
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <div
                      className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold shrink-0 border-2 ${
                        completed
                          ? 'bg-[#1B4332] border-[#1B4332] text-white'
                          : isCurrent
                            ? 'bg-[#6B1724] border-[#6B1724] text-white'
                            : 'bg-white border-slate-300 text-slate-400'
                      }`}
                    >
                      {completed ? (
                        <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                      ) : (
                        <span>{step.index + 1}</span>
                      )}
                    </div>
                    <p
                      className={`text-xs sm:text-sm font-bold leading-tight ${
                        completed || isCurrent
                          ? 'text-[#1D3557]'
                          : 'text-slate-400'
                      }`}
                    >
                      {step.label}
                    </p>
                  </div>
                  <p
                    className={`text-[11px] leading-relaxed ${
                      completed || isCurrent
                        ? 'text-slate-600'
                        : 'text-slate-400'
                    }`}
                  >
                    {step.subtitle}
                  </p>
                </li>
              );
            })}
          </ol>
        </section>

        {/* Sistema de Reputación: 5 Sellos de Tinta de COCO (se despliega al marcar Entregado y Pagado) */}
        <section
          ref={cocoRatingRef}
          className={`bg-white rounded-xl p-5 sm:p-7 space-y-5 transition-all ${
            isDelivered && !existingRating
              ? 'border-2 border-[#6B1724] shadow-md'
              : 'border border-slate-200'
          }`}
        >
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-lg bg-[#6B1724]/10 text-[#6B1724] flex items-center justify-center shrink-0">
              {isDelivered ? (
                <Stamp className="w-5 h-5" aria-hidden="true" />
              ) : (
                <Lock className="w-5 h-5" aria-hidden="true" />
              )}
            </div>
            <div>
              <h2 className="font-display text-lg sm:text-xl font-bold text-[#1D3557]">
                Califica con los 5 Sellos de Tinta de COCO
              </h2>
              <p className="text-xs sm:text-sm text-slate-600">
                {isDelivered
                  ? '¡Despacho Entregado y Pagado! Estampa uno de los 5 sellos oficiales para calificar la atención de este comercio.'
                  : 'Se desbloquea automáticamente cuando el mandadero o tú marcan el pedido como "Entregado y Pagado".'}
              </p>
            </div>
          </div>

          {!isDelivered ? (
            <div className="bg-[#F8F9FA] border border-dashed border-slate-300 rounded-xl p-6 text-center space-y-2">
              <p className="text-sm font-semibold text-[#1D3557]">
                Despacho en curso ({currentStageLabel})
              </p>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                Cuando recibas y liquides tu pedido en puerta, pulsa{' '}
                <strong>“Marcar Entregado y Pagado”</strong> (o espera a que el
                mandadero cierre la entrega) y aquí aparecerán los 5 sellos de
                COCO.
              </p>
            </div>
          ) : existingRating ? (
            <div className="bg-[#F8F9FA] border border-slate-200 rounded-xl p-6 flex flex-col sm:flex-row items-center gap-6">
              <CocoRubberStamp score={existingRating.score} size="lg" />
              <div className="space-y-1.5 text-center sm:text-left">
                <p className="text-xs font-semibold text-[#1B4332]">
                  Sello estampado en {order.code}
                </p>
                <h3 className="font-display text-lg font-bold text-[#1D3557]">
                  ¡Gracias por calificar a {business.nombre}!
                </h3>
                {existingRating.comment && (
                  <p className="text-sm text-slate-700 italic">
                    “{existingRating.comment}”
                  </p>
                )}
                {attentionStats.averagePct !== null && (
                  <p className="text-xs font-bold text-[#1B4332] pt-1">
                    Nivel de Atención actualizado: {attentionStats.averagePct}%
                    ATENNTO ({attentionStats.count}{' '}
                    {attentionStats.count === 1 ? 'sello' : 'sellos'})
                  </p>
                )}
              </div>
            </div>
          ) : (
            <form onSubmit={handleRatingSubmit} className="space-y-5" noValidate>
              {ratingError && (
                <p
                  role="alert"
                  className="text-xs sm:text-sm text-[#6B1724] bg-rose-50 border border-[#6B1724]/25 rounded-lg px-4 py-2.5"
                >
                  {ratingError}
                </p>
              )}

              <CocoStampSelector
                selectedScore={selectedScore}
                onSelect={(s) => {
                  setSelectedScore(s);
                  setRatingError(null);
                }}
              />

              <div className="flex flex-col sm:flex-row gap-3">
                <input
                  type="text"
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                  placeholder="Comentario breve sobre la atención del local (opcional)..."
                  className="flex-1 px-4 py-2.5 rounded-lg border border-slate-300 text-sm bg-white"
                />
                <button
                  type="submit"
                  className="inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-lg bg-[#6B1724] hover:bg-[#58121D] text-white text-sm font-semibold transition-colors whitespace-nowrap min-h-[44px]"
                >
                  <Stamp className="w-4 h-4" aria-hidden="true" />
                  <span>Estampar Sello de COCO</span>
                </button>
              </div>
            </form>
          )}
        </section>
      </div>
    </div>
  );
}
