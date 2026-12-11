import { useMemo, useState } from 'react';
import {
  Compass,
  Eye,
  History,
  Layers,
  Navigation,
  Radio,
  RefreshCw,
  RotateCcw,
  Route,
  Store,
  Truck,
} from 'lucide-react';
import {
  estimateDeliveryEta,
  estimateRoadDistanceKm,
  getBusinessCoordinates,
  getOrderDeliveryCoordinates,
  isCourierOperational,
  type BusinessRecord,
  type CourierRecord,
  type OrderRecord,
} from '../data/directory';
import type { ServerCourierRadarStatus } from '../utils/apiClient';
import {
  getCourierEffectiveCoords,
  getTransportMeta,
  type BaseMapLayerMode,
  type LiveOrderRouteItem,
} from '../utils/mapHelpers';
import { LazyLiveOperationsMap } from './LazyLeafletMaps';

export interface RadarCourierMeta {
  radarStatus: ServerCourierRadarStatus;
  minutesSinceReport: number | null;
  lastReportedColombia: string | null;
}

interface ControlTowerLiveMapProps {
  businesses: BusinessRecord[];
  couriers: CourierRecord[];
  orders: OrderRecord[];
  radarMetaByCourierId?: Record<string, RadarCourierMeta>;
  radarGeneratedAtColombia?: string | null;
  isRefreshingRadar?: boolean;
  onRefreshRadar?: () => void;
  onUpdateCourierGps?: (
    courierId: string,
    coords: { lat: number; lng: number; accuracy?: number },
  ) => void;
  onInspectOrderTracker?: (orderId: string) => void;
  onInspectCourierHistory?: (courierId: string) => void;
}

type SidePanelTab = 'rutas' | 'mandaderos';

export function ControlTowerLiveMap({
  businesses,
  couriers,
  orders,
  radarMetaByCourierId,
  radarGeneratedAtColombia,
  isRefreshingRadar,
  onRefreshRadar,
  onInspectOrderTracker,
  onInspectCourierHistory,
}: ControlTowerLiveMapProps) {
  const [mapLayer, setMapLayer] = useState<BaseMapLayerMode>('streets');
  const [showCouriers, setShowCouriers] = useState(true);
  const [showRoutes, setShowRoutes] = useState(true);
  const [showAllBusinesses, setShowAllBusinesses] = useState(false);
  const [sideTab, setSideTab] = useState<SidePanelTab>('rutas');
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null);
  const [selectedCourierId, setSelectedCourierId] = useState<string | null>(
    null,
  );
  const [fitTrigger, setFitTrigger] = useState(0);

  const businessMap = useMemo(() => {
    const m = new Map<string, BusinessRecord>();
    businesses.forEach((b) => m.set(b.id, b));
    return m;
  }, [businesses]);

  const courierMap = useMemo(() => {
    const m = new Map<string, CourierRecord>();
    couriers.forEach((c) => m.set(c.id, c));
    return m;
  }, [couriers]);

  const activeRoutes = useMemo<LiveOrderRouteItem[]>(() => {
    const items: LiveOrderRouteItem[] = [];
    orders.forEach((order) => {
      if (order.status === 'Entregado' || order.cancelledByAdmin) return;
      const business = businessMap.get(order.businessId);
      if (!business) return;
      const courier = order.courierId
        ? (courierMap.get(order.courierId) ?? null)
        : null;
      items.push({ order, business, courier });
    });
    return items.sort(
      (a, b) => (b.order.createdAtTs ?? 0) - (a.order.createdAtTs ?? 0),
    );
  }, [orders, businessMap, courierMap]);

  const activeCouriers = useMemo(
    () => couriers.filter((c) => c.inService && isCourierOperational(c)),
    [couriers],
  );

  const handleSelectRoute = (orderId: string) => {
    setSelectedCourierId(null);
    setSelectedOrderId((prev) => (prev === orderId ? null : orderId));
    setFitTrigger((n) => n + 1);
  };

  const handleSelectCourier = (courierId: string) => {
    setSelectedOrderId(null);
    setSelectedCourierId((prev) => (prev === courierId ? null : courierId));
    setFitTrigger((n) => n + 1);
  };

  const handleResetView = () => {
    setSelectedOrderId(null);
    setSelectedCourierId(null);
    setFitTrigger((n) => n + 1);
  };

  return (
    <section
      aria-label="Mapa operativo en tiempo real de Torre de Control"
      className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-5"
    >
      {/* Encabezado y controles del mapa */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4 border-b border-slate-100 pb-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
            <span className="font-semibold text-[#1B4332]">
              Despacho GPS y Rutas Rurales
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">
              {activeCouriers.length} mandadero(s) en servicio
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">
              {activeRoutes.length} ruta(s) activa(s)
            </span>
            {radarGeneratedAtColombia && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums text-slate-500">
                  Radar: {radarGeneratedAtColombia} (COL)
                </span>
              </>
            )}
          </div>
          <h2 className="font-display text-lg sm:text-xl font-bold text-[#1D3557]">
            Torre de Control GPS en Tiempo Real
          </h2>
          <p className="text-xs sm:text-sm text-slate-600">
            Monitorea la posición satelital de los mandaderos y el trazado de
            pedidos entre cada comercio y la vereda o dirección del comprador.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {/* Selector de mapa base */}
          <div className="inline-flex rounded-lg border border-slate-300 overflow-hidden bg-white">
            <button
              type="button"
              onClick={() => setMapLayer('streets')}
              className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap min-h-[38px] ${
                mapLayer === 'streets'
                  ? 'bg-[#1D3557] text-white'
                  : 'text-slate-700 hover:bg-slate-100'
              }`}
            >
              <Layers className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Calles</span>
            </button>
            <button
              type="button"
              onClick={() => setMapLayer('satellite')}
              className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold border-l border-slate-300 transition-colors whitespace-nowrap min-h-[38px] ${
                mapLayer === 'satellite'
                  ? 'bg-[#6B1724] text-white'
                  : 'text-slate-700 hover:bg-slate-100'
              }`}
            >
              <Compass className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Satélite</span>
            </button>
          </div>

          {/* Filtros de capas */}
          <button
            type="button"
            onClick={() => setShowRoutes((v) => !v)}
            aria-pressed={showRoutes}
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border text-xs font-semibold transition-colors whitespace-nowrap min-h-[38px] ${
              showRoutes
                ? 'bg-[#6B1724] text-white border-[#6B1724]'
                : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
            }`}
          >
            <Route className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Rutas ({activeRoutes.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setShowCouriers((v) => !v)}
            aria-pressed={showCouriers}
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border text-xs font-semibold transition-colors whitespace-nowrap min-h-[38px] ${
              showCouriers
                ? 'bg-[#1B4332] text-white border-[#1B4332]'
                : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
            }`}
          >
            <Truck className="w-3.5 h-3.5" aria-hidden="true" />
            <span>GPS ({activeCouriers.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setShowAllBusinesses((v) => !v)}
            aria-pressed={showAllBusinesses}
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border text-xs font-semibold transition-colors whitespace-nowrap min-h-[38px] ${
              showAllBusinesses
                ? 'bg-[#1D3557] text-white border-[#1D3557]'
                : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
            }`}
          >
            <Store className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Comercios</span>
          </button>

          {onRefreshRadar && (
            <button
              type="button"
              onClick={onRefreshRadar}
              disabled={isRefreshingRadar}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 disabled:opacity-60 text-xs font-semibold text-[#1D3557] whitespace-nowrap min-h-[38px]"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${isRefreshingRadar ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              <span>{isRefreshingRadar ? 'Actualizando...' : 'Actualizar radar'}</span>
            </button>
          )}

          {(selectedOrderId || selectedCourierId) && (
            <button
              type="button"
              onClick={handleResetView}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-xs font-semibold text-slate-700 whitespace-nowrap min-h-[38px]"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Ver todo</span>
            </button>
          )}
        </div>
      </div>

      {/* Cuerpo principal: Mapa (8 cols) + Panel lateral operativo (4 cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        <div className="lg:col-span-8 flex flex-col gap-3">
          <LazyLiveOperationsMap
            mode="control_tower"
            routes={activeRoutes}
            couriers={couriers}
            businesses={businesses}
            selectedOrderId={selectedOrderId}
            selectedCourierId={selectedCourierId}
            mapLayer={mapLayer}
            showCouriers={showCouriers}
            showRoutes={showRoutes}
            showAllBusinesses={showAllBusinesses}
            fitTrigger={fitTrigger}
            heightClassName="h-[380px] sm:h-[460px]"
            onSelectOrder={handleSelectRoute}
            onSelectCourier={handleSelectCourier}
            ariaLabel="Mapa Leaflet de la Torre de Control con mandaderos GPS y rutas de pedido"
          />

          {/* Leyenda limpia sin cápsulas */}
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 pt-0.5">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
              <span className="inline-flex items-center gap-1.5">
                <span aria-hidden="true">🏪</span>
                <span className="font-semibold text-[#6B1724]">
                  Comercio (recogida)
                </span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span aria-hidden="true">🏁</span>
                <span className="font-semibold text-[#1D3557]">
                  Vereda / dirección comprador
                </span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span aria-hidden="true">🛵</span>
                <span className="font-semibold text-[#1B4332]">
                  Mandadero GPS en vivo
                </span>
              </span>
            </div>
            <span className="font-mono text-[11px] text-slate-500">
              Clic en ruta o marcador para enfocar
            </span>
          </div>
        </div>

        {/* Panel lateral: Rutas activas y Mandaderos GPS */}
        <div className="lg:col-span-4 border border-slate-200 rounded-xl bg-[#F8F9FA] p-3.5 flex flex-col gap-3">
          <div className="grid grid-cols-2 gap-1 p-1 bg-slate-200/70 rounded-lg">
            <button
              type="button"
              onClick={() => setSideTab('rutas')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                sideTab === 'rutas'
                  ? 'bg-white text-[#1D3557] shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Rutas ({activeRoutes.length})
            </button>
            <button
              type="button"
              onClick={() => setSideTab('mandaderos')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                sideTab === 'mandaderos'
                  ? 'bg-white text-[#1D3557] shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Mandaderos ({couriers.length})
            </button>
          </div>

          {sideTab === 'rutas' ? (
            <div className="flex-1 max-h-[410px] overflow-y-auto divide-y divide-slate-200 bg-white border border-slate-200 rounded-lg">
              {activeRoutes.length === 0 ? (
                <div className="p-6 text-center space-y-1.5">
                  <Navigation
                    className="w-5 h-5 text-slate-400 mx-auto"
                    aria-hidden="true"
                  />
                  <p className="text-xs font-semibold text-[#1D3557]">
                    No hay rutas de pedido en curso
                  </p>
                  <p className="text-[11px] text-slate-500">
                    Cuando un vecino realice una orden desde el Carriel, su ruta
                    comercio → vereda aparecerá trazada aquí.
                  </p>
                </div>
              ) : (
                activeRoutes.map(({ order, business, courier }) => {
                  const selected = selectedOrderId === order.id;
                  const storeCoords = getBusinessCoordinates(business);
                  const deliveryCoords = getOrderDeliveryCoordinates(order);
                  const roadKm = estimateRoadDistanceKm(
                    storeCoords,
                    deliveryCoords,
                  );
                  const eta = estimateDeliveryEta({
                    courierCoords: courier
                      ? getCourierEffectiveCoords(courier)
                      : storeCoords,
                    storeCoords,
                    deliveryCoords,
                    transportMode:
                      courier?.transportMode ??
                      order.courierTransport ??
                      'moto',
                    packageTier: order.packageTier,
                  });
                  const transport = getTransportMeta(
                    courier?.transportMode ?? order.courierTransport,
                  );

                  return (
                    <div
                      key={order.id}
                      className={`p-3 space-y-2 transition-colors ${
                        selected ? 'bg-rose-50/70' : 'hover:bg-slate-50'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => handleSelectRoute(order.id)}
                        className="w-full text-left space-y-1"
                      >
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="font-mono font-bold text-[#1D3557] tabular-nums">
                            {order.code}
                          </span>
                          <span className="font-mono text-[11px] font-semibold text-[#1B4332] tabular-nums">
                            {roadKm} km · ~{eta.totalMin} min
                          </span>
                        </div>
                        <p className="text-xs font-semibold text-slate-800 truncate">
                          {business.nombre} →{' '}
                          {order.deliveryZone || 'Casco urbano'}
                        </p>
                        <p className="text-[11px] text-slate-500 truncate">
                          {order.shortReference
                            ? `Ref: ${order.shortReference}`
                            : order.customerAddress}
                        </p>
                        <div className="flex items-center justify-between gap-2 text-[11px] text-slate-600 pt-0.5">
                          <span className="truncate">
                            {courier
                              ? `${transport.emoji} ${courier.nombre}`
                              : 'Sin mandadero asignado'}
                          </span>
                          <span className="font-semibold text-[#6B1724] shrink-0">
                            {order.courierRouteStage || order.status}
                          </span>
                        </div>
                      </button>

                      {onInspectOrderTracker && (
                        <div className="flex items-center justify-end pt-1 border-t border-slate-100">
                          <button
                            type="button"
                            onClick={() => onInspectOrderTracker(order.id)}
                            className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#1D3557] hover:text-[#6B1724]"
                          >
                            <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Abrir panel de rastreo</span>
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          ) : (
            <div className="flex-1 max-h-[410px] overflow-y-auto divide-y divide-slate-200 bg-white border border-slate-200 rounded-lg">
              {couriers.length === 0 ? (
                <div className="p-6 text-center space-y-1">
                  <p className="text-xs font-semibold text-[#1D3557]">
                    Sin mandaderos registrados
                  </p>
                  <p className="text-[11px] text-slate-500">
                    Aprobando repartidores aparecerán sus balizas GPS aquí.
                  </p>
                </div>
              ) : (
                couriers.map((courier, idx) => {
                  const isInService =
                    courier.inService && isCourierOperational(courier);
                  const radarMeta = radarMetaByCourierId?.[courier.id];
                  const fallbackMinutes =
                    typeof courier.gpsUpdatedAt === 'number'
                      ? Math.max(0, Math.floor((Date.now() - courier.gpsUpdatedAt) / 60000))
                      : null;
                  const radarStatus: ServerCourierRadarStatus = radarMeta
                    ? radarMeta.radarStatus
                    : !isInService
                      ? 'desconectado'
                      : fallbackMinutes !== null && fallbackMinutes <= 5
                        ? 'en_linea'
                        : 'sin_senal_reciente';
                  const minutesSince =
                    radarMeta?.minutesSinceReport ?? fallbackMinutes;
                  const statusLabel =
                    radarStatus === 'en_linea'
                      ? 'En línea'
                      : radarStatus === 'sin_senal_reciente'
                        ? 'Sin señal reciente'
                        : 'Desconectado';
                  const statusColorClass =
                    radarStatus === 'en_linea'
                      ? 'text-[#1B4332]'
                      : radarStatus === 'sin_senal_reciente'
                        ? 'text-amber-700'
                        : 'text-slate-500';
                  const elapsedLabel =
                    minutesSince === null
                      ? 'Sin reporte GPS'
                      : minutesSince === 0
                        ? 'Ahora mismo'
                        : `Hace ${minutesSince} min`;
                  const colombiaTimeLabel =
                    radarMeta?.lastReportedColombia ||
                    (typeof courier.gpsUpdatedAt === 'number'
                      ? new Date(courier.gpsUpdatedAt).toLocaleTimeString(
                          'es-CO',
                          {
                            timeZone: 'America/Bogota',
                            hour: '2-digit',
                            minute: '2-digit',
                          },
                        )
                      : null);

                  const transport = getTransportMeta(courier.transportMode);
                  const pos = getCourierEffectiveCoords(courier, idx);
                  const selected = selectedCourierId === courier.id;
                  const assignedRoute = activeRoutes.find(
                    (r) => r.order.courierId === courier.id,
                  );

                  return (
                    <div
                      key={courier.id}
                      className={`p-3 space-y-1.5 transition-colors ${
                        selected ? 'bg-emerald-50/80' : 'hover:bg-slate-50'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => handleSelectCourier(courier.id)}
                        className="w-full text-left space-y-1"
                      >
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="font-bold text-[#1D3557] truncate">
                            {transport.emoji} {courier.nombre}
                          </span>
                          <span
                            className={`text-[11px] font-semibold shrink-0 ${statusColorClass}`}
                          >
                            {statusLabel}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-600 truncate">
                          {transport.label}
                          {courier.placa ? ` · ${courier.placa}` : ''}
                          {assignedRoute
                            ? ` · Ruta ${assignedRoute.order.code}`
                            : ' · Libre'}
                        </p>
                        <div className="flex items-center justify-between gap-2 font-mono text-[10px] text-slate-500 tabular-nums">
                          <span className="inline-flex items-center gap-1">
                            <Radio
                              className={`w-3 h-3 ${
                                radarStatus === 'en_linea'
                                  ? 'text-[#1B4332]'
                                  : radarStatus === 'sin_senal_reciente'
                                    ? 'text-amber-600'
                                    : 'text-slate-400'
                              }`}
                              aria-hidden="true"
                            />
                            <span>
                              {pos.lat.toFixed(4)}, {pos.lng.toFixed(4)}
                            </span>
                          </span>
                          <span className="truncate">
                            {elapsedLabel}
                            {colombiaTimeLabel ? ` · ${colombiaTimeLabel}` : ''}
                          </span>
                        </div>
                      </button>

                      {onInspectCourierHistory && (
                        <div className="flex items-center justify-end pt-1 border-t border-slate-100">
                          <button
                            type="button"
                            onClick={() => onInspectCourierHistory(courier.id)}
                            className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#6B1724] hover:text-[#1D3557]"
                          >
                            <History className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Ver historial de ruta GPS</span>
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
