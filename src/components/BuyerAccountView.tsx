import { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Calendar,
  CheckCircle2,
  Clock,
  CreditCard,
  History,
  LogOut,
  MapPin,
  Package,
  Phone,
  Search,
  ShoppingBag,
  Store,
  Truck,
  UserCheck,
  XCircle,
} from 'lucide-react';
import {
  PAYMENT_METHOD_LABELS,
  formatCop,
  type AppointmentRecord,
  type BusinessRecord,
  type BuyerRecord,
  type OrderRecord,
} from '../data/directory';
import { getOrderBreakdown } from '../utils/dispatchRouting';
import {
  formatFriendlyDateEs,
  formatTime12h,
} from '../utils/appointmentSlots';

type HistoryFilterTab = 'todos' | 'en_curso' | 'entregados' | 'cancelados';

interface BuyerAccountViewProps {
  buyer: BuyerRecord;
  sessionBuyerId: string;
  orders: OrderRecord[];
  appointments?: AppointmentRecord[];
  businesses: BusinessRecord[];
  carrielCount: number;
  onOpenCarriel: () => void;
  onInspectOrderTracker: (orderId: string) => void;
  onEnterLocal: (businessId: string) => void;
  onBackToDirectory: () => void;
  onLogout: () => void;
}

const DATE_TIME_FORMATTER = new Intl.DateTimeFormat('es-CO', {
  day: '2-digit',
  month: 'short',
  year: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
});

function formatTimestamp(ts?: number | string | null): string | null {
  const numericTs =
    typeof ts === 'number'
      ? ts
      : typeof ts === 'string' && ts.trim().length > 0
        ? Number.isFinite(Number(ts))
          ? Number(ts)
          : Date.parse(ts)
        : NaN;
  if (!Number.isFinite(numericTs) || numericTs <= 0) return null;
  try {
    return DATE_TIME_FORMATTER.format(new Date(numericTs));
  } catch {
    return null;
  }
}

function isOrderDelivered(order: OrderRecord): boolean {
  return (
    !order.cancelledByAdmin &&
    (order.status === 'Entregado' ||
      order.customerConfirmed ||
      order.courierRouteStage === 'Entregado')
  );
}

function getOrderStatusBadge(order: OrderRecord): {
  label: string;
  classes: string;
  tone: 'delivered' | 'cancelled' | 'active';
} {
  if (order.cancelledByAdmin) {
    return {
      label: 'Cancelado',
      classes: 'bg-rose-50 text-rose-800 border-rose-200',
      tone: 'cancelled',
    };
  }
  if (isOrderDelivered(order)) {
    return {
      label: 'Entregado',
      classes: 'bg-emerald-50 text-[#1B4332] border-emerald-200',
      tone: 'delivered',
    };
  }
  if (
    order.status === 'Listo / En Camino' ||
    order.courierRouteStage === 'En camino'
  ) {
    return {
      label: 'En Camino',
      classes: 'bg-blue-50 text-[#1D3557] border-blue-200',
      tone: 'active',
    };
  }
  if (order.status === 'En Preparación') {
    return {
      label: 'En Preparación',
      classes: 'bg-amber-50 text-amber-800 border-amber-200',
      tone: 'active',
    };
  }
  return {
    label: order.status || 'Despacho Solicitado',
    classes: 'bg-slate-100 text-slate-700 border-slate-200',
    tone: 'active',
  };
}

function getDeliveryDateDisplay(order: OrderRecord): {
  label: string;
  muted: boolean;
} {
  if (order.cancelledByAdmin) {
    return { label: 'Pedido cancelado', muted: true };
  }
  const deliveredTs = order.deliveredAt ?? order.pinVerifiedAt;
  if (isOrderDelivered(order)) {
    const formatted = formatTimestamp(deliveredTs);
    return {
      label: formatted ?? 'Entregado y confirmado',
      muted: false,
    };
  }
  if (order.courierRouteStage) {
    return {
      label: `Pendiente · ${order.courierRouteStage}`,
      muted: true,
    };
  }
  return {
    label: 'Pendiente de entrega',
    muted: true,
  };
}

function getPaymentMethodLabel(order: OrderRecord): string {
  if (order.paidOnline) {
    return order.wompiPaymentMethodType
      ? `Pago en línea (${order.wompiPaymentMethodType})`
      : 'Pago en línea · Wompi';
  }
  return PAYMENT_METHOD_LABELS[order.paymentMethod] || 'Contra entrega';
}

export function BuyerAccountView({
  buyer,
  sessionBuyerId,
  orders,
  appointments = [],
  businesses,
  carrielCount,
  onOpenCarriel,
  onInspectOrderTracker,
  onEnterLocal,
  onBackToDirectory,
  onLogout,
}: BuyerAccountViewProps) {
  const [statusFilter, setStatusFilter] = useState<HistoryFilterTab>('todos');
  const [searchQuery, setSearchQuery] = useState('');

  const businessById = useMemo(() => {
    const map = new Map<string, BusinessRecord>();
    for (const biz of businesses) {
      map.set(biz.id, biz);
    }
    return map;
  }, [businesses]);

  // Extraer los pedidos del comprador estrictamente desde `orders` filtrados por `sessionBuyerId`
  const buyerOrders = useMemo(() => {
    if (!sessionBuyerId) return [];
    return orders
      .filter((order) => order.buyerId === sessionBuyerId)
      .sort((a, b) => (b.createdAtTs || 0) - (a.createdAtTs || 0));
  }, [orders, sessionBuyerId]);

  const buyerAppointments = useMemo(() => {
    const cleanPhone = (buyer.whatsapp || '').replace(/\D/g, '').slice(-10);
    return appointments
      .filter((apt) => {
        if (apt.buyerId && apt.buyerId === sessionBuyerId) return true;
        if (cleanPhone && apt.clientPhone.replace(/\D/g, '').endsWith(cleanPhone)) {
          return true;
        }
        return false;
      })
      .sort((a, b) => `${b.date}T${b.startTime}`.localeCompare(`${a.date}T${a.startTime}`));
  }, [appointments, sessionBuyerId, buyer.whatsapp]);

  const stats = useMemo(() => {
    let activeCount = 0;
    let deliveredCount = 0;
    let cancelledCount = 0;
    let totalSpent = 0;

    for (const order of buyerOrders) {
      if (order.cancelledByAdmin) {
        cancelledCount += 1;
      } else if (isOrderDelivered(order)) {
        deliveredCount += 1;
        totalSpent += getOrderBreakdown(order).totalDoorAmount;
      } else {
        activeCount += 1;
        totalSpent += getOrderBreakdown(order).totalDoorAmount;
      }
    }

    return {
      totalCount: buyerOrders.length,
      activeCount,
      deliveredCount,
      cancelledCount,
      totalSpent,
    };
  }, [buyerOrders]);

  const filteredOrders = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return buyerOrders.filter((order) => {
      if (statusFilter === 'en_curso') {
        if (order.cancelledByAdmin || isOrderDelivered(order)) return false;
      } else if (statusFilter === 'entregados') {
        if (!isOrderDelivered(order)) return false;
      } else if (statusFilter === 'cancelados') {
        if (!order.cancelledByAdmin) return false;
      }

      if (!query) return true;
      const businessName =
        businessById.get(order.businessId)?.nombre?.toLowerCase() ?? '';
      const pocketItemsText = (order.bolsillos ?? [])
        .flatMap((pocket) => [
          pocket.bolsilloNombre,
          ...pocket.items.map((item) => item.nombre),
        ])
        .join(' ')
        .toLowerCase();

      return (
        order.code.toLowerCase().includes(query) ||
        order.itemName.toLowerCase().includes(query) ||
        businessName.includes(query) ||
        pocketItemsText.includes(query)
      );
    });
  }, [buyerOrders, statusFilter, searchQuery, businessById]);

  const filterTabs: { id: HistoryFilterTab; label: string; count: number }[] = [
    { id: 'todos', label: 'Todos', count: stats.totalCount },
    { id: 'en_curso', label: 'En curso', count: stats.activeCount },
    { id: 'entregados', label: 'Entregados', count: stats.deliveredCount },
    { id: 'cancelados', label: 'Cancelados', count: stats.cancelledCount },
  ];

  return (
    <div className="min-h-[100dvh] bg-[#F8F9FA] pb-16">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 sm:pt-8 space-y-6">
        {/* Barra superior de navegación y acciones rápidas */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={onBackToDirectory}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-sm font-semibold text-[#1D3557] bg-white hover:bg-slate-50 border border-slate-200 rounded-lg transition-colors"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            <span>Volver al Directorio</span>
          </button>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onOpenCarriel}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-sm font-semibold text-white bg-[#1B4332] hover:bg-[#2D6A4F] rounded-lg transition-colors"
            >
              <ShoppingBag className="w-4 h-4" aria-hidden="true" />
              <span>Abrir mi Carriel</span>
              {carrielCount > 0 && (
                <span className="inline-flex items-center justify-center min-w-[22px] h-5 px-1.5 text-xs font-bold bg-white text-[#1B4332] rounded-full tabular-nums">
                  {carrielCount}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={onLogout}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-semibold text-[#6B1724] bg-white hover:bg-rose-50 border border-[#6B1724]/25 rounded-lg transition-colors"
            >
              <LogOut className="w-4 h-4" aria-hidden="true" />
              <span>Salir</span>
            </button>
          </div>
        </div>

        {/* Encabezado de Cuenta del Comprador */}
        <section className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 shadow-sm">
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-5">
            <div className="flex items-start gap-4">
              <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-xl bg-[#6B1724]/10 text-[#6B1724] flex items-center justify-center shrink-0">
                <UserCheck className="w-6 h-6 sm:w-7 sm:h-7" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-bold uppercase tracking-wider text-[#6B1724]">
                  Cuenta de Comprador · ATENNTO Cisneros
                </p>
                <h1 className="text-2xl sm:text-3xl font-extrabold text-[#1D3557] tracking-tight mt-0.5 truncate">
                  {buyer.nombre}
                </h1>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 mt-2 text-sm text-slate-600">
                  <span className="inline-flex items-center gap-1.5">
                    <Phone className="w-4 h-4 text-[#1B4332]" aria-hidden="true" />
                    <span>{buyer.whatsapp}</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <MapPin className="w-4 h-4 text-[#6B1724]" aria-hidden="true" />
                    <span>
                      {buyer.direccion}
                      {buyer.vereda ? ` · ${buyer.vereda}` : ''}
                    </span>
                  </span>
                </div>
              </div>
            </div>

            {/* Indicadores del comprador */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 lg:min-w-[460px]">
              <div className="bg-[#F8F9FA] border border-slate-200/80 rounded-xl px-3.5 py-2.5">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  Pedidos
                </p>
                <p className="text-xl font-extrabold text-[#1D3557] tabular-nums mt-0.5">
                  {stats.totalCount}
                </p>
              </div>
              <div className="bg-[#F8F9FA] border border-slate-200/80 rounded-xl px-3.5 py-2.5">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  En curso
                </p>
                <p className="text-xl font-extrabold text-amber-700 tabular-nums mt-0.5">
                  {stats.activeCount}
                </p>
              </div>
              <div className="bg-[#F8F9FA] border border-slate-200/80 rounded-xl px-3.5 py-2.5">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  Entregados
                </p>
                <p className="text-xl font-extrabold text-[#1B4332] tabular-nums mt-0.5">
                  {stats.deliveredCount}
                </p>
              </div>
              <div className="bg-[#F8F9FA] border border-slate-200/80 rounded-xl px-3.5 py-2.5">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  Total comprado
                </p>
                <p className="text-base sm:text-lg font-extrabold text-[#6B1724] tabular-nums mt-0.5 truncate">
                  {formatCop(stats.totalSpent)}
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Sección Mi Historial */}
        <section
          aria-labelledby="mi-historial-heading"
          className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden"
        >
          <div className="p-5 sm:p-6 border-b border-slate-200 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-[#1D3557]/10 text-[#1D3557] flex items-center justify-center shrink-0">
                  <History className="w-5 h-5" aria-hidden="true" />
                </div>
                <div>
                  <h2
                    id="mi-historial-heading"
                    className="text-xl font-extrabold text-[#1D3557]"
                  >
                    Mi Historial
                  </h2>
                  <p className="text-sm text-slate-500">
                    Consulta el estado de tus pedidos, el resumen de productos y
                    sus fechas de entrega.
                  </p>
                </div>
              </div>

              {buyerOrders.length > 0 && (
                <div className="relative w-full sm:w-64">
                  <Search
                    className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Buscar pedido, local o producto..."
                    className="w-full pl-9 pr-3 py-2 text-sm bg-[#F8F9FA] border border-slate-200 rounded-lg text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#6B1724]/25 focus:border-[#6B1724]"
                  />
                </div>
              )}
            </div>

            {/* Filtros de estado */}
            <div
              role="tablist"
              aria-label="Filtrar historial de pedidos"
              className="flex flex-wrap items-center gap-2"
            >
              {filterTabs.map((tab) => {
                const isActive = statusFilter === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    onClick={() => setStatusFilter(tab.id)}
                    className={`inline-flex items-center gap-2 px-3.5 py-2 text-xs sm:text-sm font-semibold rounded-lg border transition-colors ${
                      isActive
                        ? 'bg-[#6B1724] text-white border-[#6B1724]'
                        : 'bg-[#F8F9FA] text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    <span>{tab.label}</span>
                    <span
                      className={`inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 text-[11px] font-bold rounded-full tabular-nums ${
                        isActive
                          ? 'bg-white/20 text-white'
                          : 'bg-white text-slate-600 border border-slate-200'
                      }`}
                    >
                      {tab.count}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Lista de pedidos */}
          <div className="p-5 sm:p-6">
            {buyerOrders.length === 0 ? (
              <div className="text-center py-12 px-4">
                <div className="w-14 h-14 mx-auto rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center mb-4">
                  <Package className="w-7 h-7" aria-hidden="true" />
                </div>
                <h3 className="text-lg font-bold text-[#1D3557]">
                  Aún no tienes pedidos en tu historial
                </h3>
                <p className="text-sm text-slate-500 max-w-md mx-auto mt-1.5">
                  Cuando realices compras desde el Directorio o tu Carriel con tu
                  cuenta iniciada, aparecerán aquí con su estado, productos y
                  fecha de entrega.
                </p>
                <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                  <button
                    type="button"
                    onClick={onBackToDirectory}
                    className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-[#6B1724] hover:bg-[#58121D] rounded-lg transition-colors"
                  >
                    <Store className="w-4 h-4" aria-hidden="true" />
                    <span>Explorar locales en Cisneros</span>
                  </button>
                  {carrielCount > 0 && (
                    <button
                      type="button"
                      onClick={onOpenCarriel}
                      className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-[#1B4332] bg-emerald-50 hover:bg-emerald-100 border border-[#1B4332]/25 rounded-lg transition-colors"
                    >
                      <ShoppingBag className="w-4 h-4" aria-hidden="true" />
                      <span>Ver mi Carriel ({carrielCount})</span>
                    </button>
                  )}
                </div>
              </div>
            ) : filteredOrders.length === 0 ? (
              <div className="text-center py-10 px-4">
                <p className="text-sm font-semibold text-slate-700">
                  No encontramos pedidos con ese filtro o búsqueda.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setStatusFilter('todos');
                    setSearchQuery('');
                  }}
                  className="mt-3 text-sm font-semibold text-[#6B1724] hover:underline"
                >
                  Mostrar todos mis pedidos
                </button>
              </div>
            ) : (
              <div className="space-y-4">
                {filteredOrders.map((order) => {
                  const business = businessById.get(order.businessId);
                  const statusBadge = getOrderStatusBadge(order);
                  const breakdown = getOrderBreakdown(order);
                  const createdLabel =
                    formatTimestamp(order.createdAtTs) ?? order.createdAt;
                  const deliveryInfo = getDeliveryDateDisplay(order);
                  const hasBolsillos =
                    Array.isArray(order.bolsillos) && order.bolsillos.length > 0;
                  const totalUnits = hasBolsillos
                    ? order.bolsillos!.reduce(
                        (sum, pocket) =>
                          sum +
                          pocket.items.reduce(
                            (pSum, item) => pSum + (item.cantidad || 0),
                            0,
                          ),
                        0,
                      )
                    : order.quantity;

                  return (
                    <article
                      key={order.id}
                      className="border border-slate-200 rounded-xl overflow-hidden bg-white hover:border-slate-300 transition-colors"
                    >
                      {/* Encabezado del pedido */}
                      <div className="px-4 sm:px-5 py-3.5 bg-[#F8F9FA] border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
                        <div className="flex flex-wrap items-center gap-2.5 min-w-0">
                          <span className="font-mono text-xs sm:text-sm font-bold text-[#6B1724] bg-white border border-[#6B1724]/20 px-2.5 py-1 rounded-md">
                            {order.code}
                          </span>
                          <div className="min-w-0">
                            <h3 className="text-sm sm:text-base font-bold text-[#1D3557] truncate">
                              {business?.nombre ?? 'Comercio aliado ATENNTO'}
                            </h3>
                            <p className="text-xs text-slate-500">
                              {totalUnits}{' '}
                              {totalUnits === 1 ? 'producto' : 'productos'} ·{' '}
                              {getPaymentMethodLabel(order)}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-2">
                          <span
                            className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-bold rounded-full border ${statusBadge.classes}`}
                          >
                            {statusBadge.tone === 'delivered' ? (
                              <CheckCircle2
                                className="w-3.5 h-3.5"
                                aria-hidden="true"
                              />
                            ) : statusBadge.tone === 'cancelled' ? (
                              <XCircle
                                className="w-3.5 h-3.5"
                                aria-hidden="true"
                              />
                            ) : (
                              <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                            )}
                            <span>{statusBadge.label}</span>
                          </span>
                        </div>
                      </div>

                      {/* Cuerpo: Resumen de productos y fechas */}
                      <div className="p-4 sm:p-5 grid grid-cols-1 lg:grid-cols-12 gap-5">
                        {/* Resumen de productos */}
                        <div className="lg:col-span-7 space-y-3">
                          <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                            Resumen de productos
                          </h4>

                          {hasBolsillos ? (
                            <div className="space-y-2.5">
                              {order.bolsillos!.map((pocket) => (
                                <div
                                  key={pocket.bolsilloId}
                                  className="bg-[#F8F9FA] border border-slate-200/80 rounded-lg p-3 space-y-1.5"
                                >
                                  <p className="text-xs font-bold text-[#1D3557]">
                                    {pocket.bolsilloIcono
                                      ? `${pocket.bolsilloIcono} `
                                      : ''}
                                    {pocket.bolsilloNombre}
                                    {pocket.zonaLabel
                                      ? ` · ${pocket.zonaLabel}`
                                      : ''}
                                  </p>
                                  <ul className="divide-y divide-slate-200/70">
                                    {pocket.items.map((item, idx) => (
                                      <li
                                        key={`${pocket.bolsilloId}-${item.productoId}-${idx}`}
                                        className="py-1.5 first:pt-0.5 last:pb-0 flex items-center justify-between gap-3 text-sm"
                                      >
                                        <span className="text-slate-700 min-w-0 truncate">
                                          <span className="font-semibold text-[#1D3557] tabular-nums">
                                            {item.cantidad}×
                                          </span>{' '}
                                          {item.nombre}
                                        </span>
                                        <span className="font-semibold text-slate-800 tabular-nums shrink-0">
                                          {formatCop(
                                            item.unitAmount * item.cantidad,
                                          )}
                                        </span>
                                      </li>
                                    ))}
                                  </ul>
                                </div>
                              ))}
                            </div>
                          ) : (
                            <div className="bg-[#F8F9FA] border border-slate-200/80 rounded-lg p-3 flex items-center justify-between gap-3 text-sm">
                              <span className="text-slate-700">
                                <span className="font-semibold text-[#1D3557] tabular-nums">
                                  {order.quantity}×
                                </span>{' '}
                                {order.itemName}
                              </span>
                              <span className="font-semibold text-slate-800 tabular-nums shrink-0">
                                {formatCop(breakdown.productsSubtotal)}
                              </span>
                            </div>
                          )}

                          {/* Totales */}
                          <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-xs sm:text-sm">
                            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-slate-600">
                              <span>
                                Productos:{' '}
                                <strong className="text-slate-800 tabular-nums">
                                  {formatCop(breakdown.productsSubtotal)}
                                </strong>
                              </span>
                              <span>
                                Domicilio:{' '}
                                <strong className="text-slate-800 tabular-nums">
                                  {breakdown.deliveryFee > 0
                                    ? formatCop(breakdown.deliveryFee)
                                    : 'Acordado / $0'}
                                </strong>
                              </span>
                            </div>
                            <span className="text-sm sm:text-base font-extrabold text-[#1D3557] tabular-nums">
                              Total: {formatCop(breakdown.totalDoorAmount)}
                            </span>
                          </div>
                        </div>

                        {/* Fechas de pedido y entrega + logística */}
                        <div className="lg:col-span-5 flex flex-col justify-between gap-4 lg:border-l lg:border-slate-100 lg:pl-5">
                          <div className="space-y-2.5 text-xs sm:text-sm">
                            <div className="flex items-start gap-2.5">
                              <Calendar
                                className="w-4 h-4 text-slate-400 mt-0.5 shrink-0"
                                aria-hidden="true"
                              />
                              <div>
                                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                                  Fecha del pedido
                                </p>
                                <p className="font-semibold text-slate-700">
                                  {createdLabel}
                                </p>
                              </div>
                            </div>

                            <div className="flex items-start gap-2.5">
                              <CheckCircle2
                                className={`w-4 h-4 mt-0.5 shrink-0 ${
                                  deliveryInfo.muted
                                    ? 'text-slate-400'
                                    : 'text-[#1B4332]'
                                }`}
                                aria-hidden="true"
                              />
                              <div>
                                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                                  Fecha de entrega
                                </p>
                                <p
                                  className={`font-semibold ${
                                    deliveryInfo.muted
                                      ? 'text-slate-500'
                                      : 'text-[#1B4332]'
                                  }`}
                                >
                                  {deliveryInfo.label}
                                </p>
                              </div>
                            </div>

                            <div className="flex items-start gap-2.5">
                              <MapPin
                                className="w-4 h-4 text-slate-400 mt-0.5 shrink-0"
                                aria-hidden="true"
                              />
                              <div className="min-w-0">
                                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                                  Destino
                                </p>
                                <p className="text-slate-700 break-words">
                                  {order.customerAddress}
                                  {order.deliveryZone
                                    ? ` · ${order.deliveryZone}`
                                    : ''}
                                </p>
                              </div>
                            </div>

                            {order.courierName && (
                              <div className="flex items-start gap-2.5">
                                <Truck
                                  className="w-4 h-4 text-[#1B4332] mt-0.5 shrink-0"
                                  aria-hidden="true"
                                />
                                <div>
                                  <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                                    Mandadero asignado
                                  </p>
                                  <p className="font-semibold text-slate-700">
                                    {order.courierName}
                                  </p>
                                </div>
                              </div>
                            )}

                            {order.paidOnline && order.wompiReference && (
                              <div className="flex items-start gap-2.5">
                                <CreditCard
                                  className="w-4 h-4 text-[#1D3557] mt-0.5 shrink-0"
                                  aria-hidden="true"
                                />
                                <div>
                                  <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                                    Referencia Wompi
                                  </p>
                                  <p className="font-mono text-xs text-slate-600">
                                    {order.wompiReference}
                                  </p>
                                </div>
                              </div>
                            )}
                          </div>

                          {/* Acciones del pedido */}
                          <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100">
                            <button
                              type="button"
                              onClick={() => onInspectOrderTracker(order.id)}
                              className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs sm:text-sm font-semibold text-white bg-[#1D3557] hover:bg-[#162944] rounded-lg transition-colors whitespace-nowrap"
                            >
                              <Package className="w-4 h-4" aria-hidden="true" />
                              <span>Ver seguimiento</span>
                            </button>
                            {business && (
                              <button
                                type="button"
                                onClick={() => onEnterLocal(business.id)}
                                className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs sm:text-sm font-semibold text-[#6B1724] bg-white hover:bg-rose-50 border border-[#6B1724]/25 rounded-lg transition-colors whitespace-nowrap"
                              >
                                <Store className="w-4 h-4" aria-hidden="true" />
                                <span>Ir al local</span>
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        </section>

        {/* Sección independiente de Mis Citas Programadas */}
        {buyerAppointments.length > 0 && (
          <section className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
            <div className="p-5 sm:p-6 border-b border-slate-100 flex items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-lg font-bold text-[#1D3557] flex items-center gap-2">
                  <Calendar className="w-5 h-5 text-[#1B4332]" aria-hidden="true" />
                  <span>Mis Citas Programadas ({buyerAppointments.length})</span>
                </h2>
                <p className="text-xs text-slate-600">
                  Reservas de servicios en local y a domicilio independientes del Carriel Montañero.
                </p>
              </div>
            </div>
            <div className="p-5 sm:p-6 grid grid-cols-1 md:grid-cols-2 gap-4">
              {buyerAppointments.map((apt) => (
                <article
                  key={apt.id}
                  className="rounded-xl border border-slate-200 bg-[#F9F8F6] p-4 space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="font-mono text-xs font-bold text-[#6B1724]">
                        {apt.code}
                      </span>
                      <h3 className="font-display text-sm font-bold text-[#1D3557]">
                        {apt.serviceName}
                      </h3>
                      <p className="text-xs text-slate-600">{apt.businessName}</p>
                    </div>
                    <span
                      className={`text-[11px] font-bold px-2 py-0.5 rounded border ${
                        apt.status === 'confirmada'
                          ? 'bg-emerald-50 text-[#1B4332] border-emerald-200'
                          : apt.status === 'cancelada'
                            ? 'bg-rose-50 text-rose-800 border-rose-200'
                            : apt.status === 'completada'
                              ? 'bg-slate-100 text-slate-700 border-slate-200'
                              : 'bg-amber-50 text-amber-800 border-amber-200'
                      }`}
                    >
                      {apt.status === 'pendiente_confirmacion'
                        ? 'Por confirmar'
                        : apt.status === 'confirmada'
                          ? 'Confirmada'
                          : apt.status === 'reprogramada'
                            ? 'Reprogramada'
                            : apt.status === 'completada'
                              ? 'Atendida'
                              : 'Cancelada'}
                    </span>
                  </div>
                  <p className="text-xs text-slate-700 font-medium flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-[#6B1724]" aria-hidden="true" />
                    <span>
                      {formatFriendlyDateEs(apt.date)} · {formatTime12h(apt.startTime)}
                    </span>
                  </p>
                  <p className="text-xs text-slate-600 flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-[#1B4332]" aria-hidden="true" />
                    <span>
                      {apt.modality === 'a_domicilio'
                        ? `A domicilio · ${apt.zoneName || 'Cisneros'}`
                        : 'Atención en el local'}
                    </span>
                  </p>
                  <div className="flex items-center justify-between pt-2 border-t border-slate-200/80 text-xs">
                    <span className="font-mono font-bold text-[#1D3557]">
                      {apt.totalCop > 0 ? formatCop(apt.totalCop) : 'Precio por confirmar'}
                    </span>
                    <button
                      type="button"
                      onClick={() => onEnterLocal(apt.businessId)}
                      className="text-[#6B1724] font-semibold hover:underline"
                    >
                      Ver Local Virtual
                    </button>
                  </div>
                </article>
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
