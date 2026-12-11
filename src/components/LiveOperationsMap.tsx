import { Fragment, useEffect, useMemo, useRef } from 'react';
import L from 'leaflet';
import {
  Circle,
  MapContainer,
  Marker,
  Polyline,
  Popup,
  TileLayer,
  Tooltip,
  useMap,
  useMapEvents,
} from 'react-leaflet';
import {
  CISNEROS_CENTER_COORDS,
  estimateDeliveryEta,
  estimateRoadDistanceKm,
  getBusinessCoordinates,
  getOrderDeliveryCoordinates,
  isCourierOperational,
  type BusinessRecord,
  type CourierRecord,
  type OrderRecord,
} from '../data/directory';
import {
  CISNEROS_NORDESTE_BOUNDS,
  ESRI_SATELLITE_URL,
  MAP_MAX_ZOOM,
  MAP_MIN_ZOOM,
  OSM_STREETS_URL,
  getCourierEffectiveCoords,
  getTransportMeta,
  type BaseMapLayerMode,
  type LiveOrderRouteItem,
} from '../utils/mapHelpers';
import {
  MapSignalFallbackNotice,
  ensureSafeLeafletDefaultIcon,
  useTileResilience,
} from './mapResilience';

ensureSafeLeafletDefaultIcon();

export {
  ESRI_SATELLITE_URL,
  OSM_STREETS_URL,
  getCourierEffectiveCoords,
  getTransportMeta,
  type BaseMapLayerMode,
  type LiveOrderRouteItem,
};

const PIN_ICON_CACHE = new Map<string, L.DivIcon>();

/**
 * Crea y reutiliza en caché un pin circular nítido usando L.divIcon
 * (evita recreación del DOM del marcador y parpadeos al actualizar GPS).
 */
export function createMapPinIcon(
  emoji: string,
  bgHex: string,
  ringHex = '#ffffff',
  highlighted = false,
  sizePx = 36,
): L.DivIcon {
  const cacheKey = `${emoji}|${bgHex}|${ringHex}|${highlighted ? '1' : '0'}|${sizePx}`;
  const cached = PIN_ICON_CACHE.get(cacheKey);
  if (cached) return cached;

  const innerPx = Math.max(24, sizePx - 2);
  const fontPx = Math.round(innerPx * 0.48);
  const haloStyle = highlighted
    ? `box-shadow:0 0 0 4px rgba(27,67,50,0.22), 0 4px 12px rgba(15,23,42,0.34);`
    : `box-shadow:0 4px 12px rgba(15,23,42,0.34);`;

  const icon = L.divIcon({
    className: 'atennto-leaflet-pin',
    html: `<div style="position:relative;width:${sizePx}px;height:${sizePx}px;display:flex;align-items:center;justify-content:center;">
      <div style="position:relative;width:${innerPx}px;height:${innerPx}px;border-radius:9999px;background:${bgHex};border:2.5px solid ${ringHex};${haloStyle}display:flex;align-items:center;justify-content:center;font-size:${fontPx}px;line-height:1;">
        ${emoji}
      </div>
    </div>`,
    iconSize: [sizePx, sizePx],
    iconAnchor: [sizePx / 2, sizePx / 2],
    popupAnchor: [0, -(sizePx / 2)],
  });

  PIN_ICON_CACHE.set(cacheKey, icon);
  return icon;
}

/**
 * Genera una trayectoria suave con curvatura topográfica entre dos puntos
 * para representar visualmente el recorrido rural entre comercio y vereda.
 */
export function buildCurvedRoutePositions(
  from: { lat: number; lng: number },
  to: { lat: number; lng: number },
  curveSign = 1,
): [number, number][] {
  const dLat = to.lat - from.lat;
  const dLng = to.lng - from.lng;
  const dist = Math.hypot(dLat, dLng);

  if (dist < 0.00035) {
    return [
      [from.lat, from.lng],
      [to.lat, to.lng],
    ];
  }

  // Vector perpendicular suave para simular curva vial/topográfica en montaña
  const offset = Math.min(dist * 0.14, 0.0045) * curveSign;
  const perpLat = (-dLng / dist) * offset;
  const perpLng = (dLat / dist) * offset;

  const ctrlLat = (from.lat + to.lat) / 2 + perpLat;
  const ctrlLng = (from.lng + to.lng) / 2 + perpLng;

  const steps = 12;
  const pts: [number, number][] = [];
  for (let i = 0; i <= steps; i += 1) {
    const t = i / steps;
    const inv = 1 - t;
    const lat =
      inv * inv * from.lat + 2 * inv * t * ctrlLat + t * t * to.lat;
    const lng =
      inv * inv * from.lng + 2 * inv * t * ctrlLng + t * t * to.lng;
    pts.push([Number(lat.toFixed(6)), Number(lng.toFixed(6))]);
  }
  return pts;
}

/**
 * Mantiene los tiles de Leaflet sincronizados dentro de modales, drawers y pestañas:
 * ejecuta invalidateSize escalonado y seguro tras transiciones CSS y al cambiar tamaño/orientación.
 */
export function MapResizeController() {
  const map = useMap();
  const lastSizeRef = useRef<{ w: number; h: number }>({ w: 0, h: 0 });

  useEffect(() => {
    const container = map.getContainer();
    let debounceTimer: number | null = null;
    let active = true;

    const safeInvalidate = () => {
      if (!active || !container || !container.isConnected) return;
      const rect = container.getBoundingClientRect();
      const w = Math.round(rect.width);
      const h = Math.round(rect.height);
      if (w <= 0 || h <= 0) return;
      lastSizeRef.current = { w, h };
      try {
        map.invalidateSize({ pan: false });
      } catch {
        // Ignorar si el mapa se está desmontando durante cierre rápido del modal
      }
    };

    const t1 = window.setTimeout(safeInvalidate, 120);
    const t2 = window.setTimeout(safeInvalidate, 320);
    const t3 = window.setTimeout(safeInvalidate, 620);

    const handleVisibilityOrOrient = () => {
      if (typeof document !== 'undefined' && document.hidden) return;
      if (debounceTimer !== null) window.clearTimeout(debounceTimer);
      debounceTimer = window.setTimeout(safeInvalidate, 160);
    };

    window.addEventListener('orientationchange', handleVisibilityOrOrient);
    document.addEventListener('visibilitychange', handleVisibilityOrOrient);

    let observer: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver((entries) => {
        const entry = entries[0];
        if (!entry) return;
        const w = Math.round(entry.contentRect.width);
        const h = Math.round(entry.contentRect.height);
        if (
          w === 0 ||
          h === 0 ||
          (w === lastSizeRef.current.w && h === lastSizeRef.current.h)
        ) {
          return;
        }
        lastSizeRef.current = { w, h };
        if (debounceTimer !== null) {
          window.clearTimeout(debounceTimer);
        }
        debounceTimer = window.setTimeout(safeInvalidate, 140);
      });
      observer.observe(container);
    }

    return () => {
      active = false;
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.clearTimeout(t3);
      if (debounceTimer !== null) {
        window.clearTimeout(debounceTimer);
      }
      window.removeEventListener('orientationchange', handleVisibilityOrOrient);
      document.removeEventListener('visibilitychange', handleVisibilityOrOrient);
      observer?.disconnect();
    };
  }, [map]);

  return null;
}

export function MapViewportController({
  boundsPoints,
  focusCenter,
  focusZoom = 16,
  fitKey,
}: {
  boundsPoints?: [number, number][];
  focusCenter?: { lat: number; lng: number } | null;
  focusZoom?: number;
  fitKey?: string | number;
}) {
  const map = useMap();
  const lastAppliedKeyRef = useRef<string | number | undefined>(undefined);

  useEffect(() => {
    if (lastAppliedKeyRef.current === fitKey) {
      return;
    }
    lastAppliedKeyRef.current = fitKey;

    if (focusCenter) {
      map.flyTo([focusCenter.lat, focusCenter.lng], focusZoom, {
        duration: 0.5,
      });
      return;
    }

    if (boundsPoints && boundsPoints.length > 0) {
      if (boundsPoints.length === 1) {
        map.setView(boundsPoints[0], 15, { animate: true });
      } else {
        const bounds = L.latLngBounds(boundsPoints);
        map.fitBounds(bounds, { padding: [42, 42], maxZoom: 16 });
      }
    }
  }, [map, boundsPoints, focusCenter, focusZoom, fitKey]);

  return null;
}

export function MapClickController({
  onClick,
}: {
  onClick: (lat: number, lng: number) => void;
}) {
  const onClickRef = useRef(onClick);
  onClickRef.current = onClick;

  useMapEvents({
    click(e) {
      onClickRef.current(
        Number(e.latlng.lat.toFixed(6)),
        Number(e.latlng.lng.toFixed(6)),
      );
    },
  });
  return null;
}

export interface LiveOperationsMapProps {
  mode: 'control_tower' | 'order_tracking' | 'courier_route';
  routes: LiveOrderRouteItem[];
  couriers: CourierRecord[];
  businesses?: BusinessRecord[];
  selectedOrderId?: string | null;
  selectedCourierId?: string | null;
  mapLayer?: BaseMapLayerMode;
  showCouriers?: boolean;
  showRoutes?: boolean;
  showAllBusinesses?: boolean;
  fitTrigger?: number;
  heightClassName?: string;
  onSelectOrder?: (orderId: string) => void;
  onSelectCourier?: (courierId: string) => void;
  ariaLabel?: string;
}

export function LiveOperationsMap({
  mode,
  routes,
  couriers,
  businesses = [],
  selectedOrderId = null,
  selectedCourierId = null,
  mapLayer = 'streets',
  showCouriers = true,
  showRoutes = true,
  showAllBusinesses = false,
  fitTrigger = 0,
  heightClassName = 'h-[420px] sm:h-[480px]',
  onSelectOrder,
  onSelectCourier,
  ariaLabel = 'Mapa operativo Leaflet de rutas y mandaderos en Cisneros',
}: LiveOperationsMapProps) {
  const tileResilience = useTileResilience(mapLayer);
  const tileUrl =
    mapLayer === 'satellite' ? ESRI_SATELLITE_URL : OSM_STREETS_URL;
  const tileAttribution =
    mapLayer === 'satellite'
      ? '&copy; Esri World Imagery'
      : '&copy; OpenStreetMap';

  // Índice rápido de pedidos activos por mandadero para enriquecer popups GPS
  const activeOrderByCourierId = useMemo(() => {
    const map = new Map<string, LiveOrderRouteItem>();
    routes.forEach((item) => {
      if (
        item.order.courierId &&
        item.order.status !== 'Entregado' &&
        !item.order.cancelledByAdmin
      ) {
        map.set(item.order.courierId, item);
      }
    });
    return map;
  }, [routes]);

  // Calcular puntos clave para encuadre inteligente del viewport
  const { boundsPoints, focusCenter, fitKey } = useMemo(() => {
    if (selectedCourierId) {
      const idx = couriers.findIndex((c) => c.id === selectedCourierId);
      if (idx >= 0) {
        return {
          boundsPoints: undefined,
          focusCenter: getCourierEffectiveCoords(couriers[idx], idx),
          fitKey: `courier-${selectedCourierId}-${fitTrigger}`,
        };
      }
    }

    const pts: [number, number][] = [];
    const targetRoutes = selectedOrderId
      ? routes.filter((r) => r.order.id === selectedOrderId)
      : routes;

    targetRoutes.forEach(({ order, business, courier }) => {
      const storeCoords = getBusinessCoordinates(business);
      const deliveryCoords = getOrderDeliveryCoordinates(order);
      pts.push([storeCoords.lat, storeCoords.lng]);
      pts.push([deliveryCoords.lat, deliveryCoords.lng]);

      const courierVisible =
        showCouriers &&
        courier &&
        (mode === 'control_tower' ||
          (order.status !== 'Entregado' &&
            order.courierRouteStage !== 'Entregado' &&
            !order.cancelledByAdmin));
      if (courierVisible && courier) {
        const cPos = getCourierEffectiveCoords(courier);
        pts.push([cPos.lat, cPos.lng]);
      }
    });

    if (pts.length === 0 && showCouriers) {
      couriers.forEach((c, i) => {
        if (c.inService && isCourierOperational(c)) {
          const p = getCourierEffectiveCoords(c, i);
          pts.push([p.lat, p.lng]);
        }
      });
    }

    if (pts.length === 0) {
      pts.push([CISNEROS_CENTER_COORDS.lat, CISNEROS_CENTER_COORDS.lng]);
    }

    return {
      boundsPoints: pts,
      focusCenter: null,
      fitKey: `${mode}-${selectedOrderId || 'all'}-${fitTrigger}`,
    };
  }, [
    mode,
    routes,
    couriers,
    selectedOrderId,
    selectedCourierId,
    showCouriers,
    fitTrigger,
  ]);

  const routeBusinessIds = useMemo(
    () => new Set(routes.map((r) => r.business.id)),
    [routes],
  );

  return (
    <div
      className={`${heightClassName} w-full rounded-xl overflow-hidden border border-slate-200 relative isolate z-[1] bg-slate-100`}
      aria-label={ariaLabel}
    >
      <MapSignalFallbackNotice
        isOffline={tileResilience.isOffline}
        tilesDegraded={tileResilience.tilesDegraded}
        zoneLabel="Cisneros"
        onRetry={tileResilience.retryTiles}
      />
      <MapContainer
        center={[CISNEROS_CENTER_COORDS.lat, CISNEROS_CENTER_COORDS.lng]}
        zoom={14}
        minZoom={MAP_MIN_ZOOM}
        maxZoom={MAP_MAX_ZOOM}
        maxBounds={CISNEROS_NORDESTE_BOUNDS}
        maxBoundsViscosity={0.85}
        scrollWheelZoom
        className="h-full w-full"
      >
        <TileLayer
          key={`${mapLayer}-${tileResilience.tileRetryKey}`}
          url={tileUrl}
          attribution={tileAttribution}
          maxZoom={MAP_MAX_ZOOM}
          keepBuffer={1}
          updateWhenIdle
          updateWhenZooming={false}
          eventHandlers={{
            load: tileResilience.handleTileLoad,
            tileerror: tileResilience.handleTileError,
          }}
        />

        <MapResizeController />
        <MapViewportController
          boundsPoints={boundsPoints}
          focusCenter={focusCenter}
          fitKey={fitKey}
        />

        {/* Capa opcional de todos los comercios en Torre de Control */}
        {showAllBusinesses &&
          businesses
            .filter((b) => !routeBusinessIds.has(b.id))
            .map((biz) => {
              const coords = getBusinessCoordinates(biz);
              return (
                <Marker
                  key={`biz-bg-${biz.id}`}
                  position={[coords.lat, coords.lng]}
                  icon={createMapPinIcon('🏪', '#475569', '#ffffff', false, 26)}
                >
                  <Tooltip direction="top" offset={[0, -12]}>
                    {biz.nombre} · {biz.sector}
                  </Tooltip>
                </Marker>
              );
            })}

        {/* Rutas de pedidos: Comercio ↔ Vereda/Dirección del comprador */}
        {showRoutes &&
          routes.map(({ order, business, courier }, idx) => {
            const storeCoords = getBusinessCoordinates(business);
            const deliveryCoords = getOrderDeliveryCoordinates(order);
            const isSelected =
              mode !== 'control_tower' ||
              !selectedOrderId ||
              selectedOrderId === order.id;

            const isOrderInRoute =
              order.status !== 'Entregado' &&
              order.courierRouteStage !== 'Entregado' &&
              !order.cancelledByAdmin;

            const hasLiveCourier =
              showCouriers &&
              Boolean(courier) &&
              (mode === 'control_tower' ? Boolean(courier?.inService) : isOrderInRoute);

            const courierPos =
              hasLiveCourier && courier
                ? getCourierEffectiveCoords(courier, idx)
                : null;

            const roadKm = estimateRoadDistanceKm(storeCoords, deliveryCoords);
            const eta = estimateDeliveryEta({
              courierCoords: courierPos ?? storeCoords,
              storeCoords,
              deliveryCoords,
              transportMode:
                courier?.transportMode ?? order.courierTransport ?? 'moto',
              packageTier: order.packageTier,
            });

            const mainRoutePositions = buildCurvedRoutePositions(
              storeCoords,
              deliveryCoords,
              idx % 2 === 0 ? 1 : -1,
            );

            // Tramo de aproximación del mandadero (si aún va hacia el comercio o hacia la entrega)
            const pickedUp =
              order.courierRouteStage === 'Recogido en local' ||
              order.courierRouteStage === 'En camino';

            const courierApproachPositions = courierPos
              ? buildCurvedRoutePositions(
                  courierPos,
                  pickedUp ? deliveryCoords : storeCoords,
                  idx % 2 === 0 ? -1 : 1,
                )
              : null;

            return (
              <Fragment key={`route-${order.id}`}>
                {/* Línea principal Comercio → Vereda / Dirección del Comprador */}
                <Polyline
                  positions={mainRoutePositions}
                  pathOptions={{
                    color: isSelected ? '#6B1724' : '#457B9D',
                    weight: isSelected ? 4.5 : 2.5,
                    opacity: isSelected ? 0.88 : 0.45,
                    dashArray: pickedUp ? undefined : '8 6',
                  }}
                  eventHandlers={
                    onSelectOrder
                      ? {
                          click: () => onSelectOrder(order.id),
                        }
                      : undefined
                  }
                >
                  <Tooltip sticky>
                    <div className="text-xs leading-snug">
                      <p className="font-bold text-[#1D3557]">
                        {order.code} · {business.nombre}
                      </p>
                      <p className="text-slate-600">
                        Destino: {order.deliveryZone || 'Cisneros'} · {roadKm}{' '}
                        km (~{eta.totalMin} min)
                      </p>
                    </div>
                  </Tooltip>
                </Polyline>

                {/* Tramo activo del mandadero en tiempo real */}
                {courierApproachPositions && isSelected && isOrderInRoute && (
                  <Polyline
                    positions={courierApproachPositions}
                    pathOptions={{
                      color: '#1B4332',
                      weight: 4,
                      opacity: 0.92,
                      dashArray: '5 5',
                    }}
                  />
                )}

                {/* Marcador 1: Comercio (Punto de recogida) */}
                <Marker
                  position={[storeCoords.lat, storeCoords.lng]}
                  icon={createMapPinIcon(
                    '🏪',
                    '#6B1724',
                    isSelected ? '#FDE68A' : '#ffffff',
                    false,
                    isSelected ? 36 : 30,
                  )}
                  zIndexOffset={isSelected ? 400 : 200}
                  eventHandlers={
                    onSelectOrder
                      ? {
                          click: () => onSelectOrder(order.id),
                        }
                      : undefined
                  }
                >
                  <Popup>
                    <div className="text-xs space-y-1 min-w-[180px]">
                      <p className="font-bold text-[#6B1724]">
                        1. Recogida · {business.nombre}
                      </p>
                      <p className="text-slate-600">{business.direccion}</p>
                      <p className="font-mono text-[11px] text-slate-500">
                        Orden {order.code} · {roadKm} km al destino
                      </p>
                    </div>
                  </Popup>
                </Marker>

                {/* Marcador 2: Vereda / Dirección del Comprador */}
                <Marker
                  position={[deliveryCoords.lat, deliveryCoords.lng]}
                  icon={createMapPinIcon(
                    '🏁',
                    '#1D3557',
                    isSelected ? '#BFDBFE' : '#ffffff',
                    false,
                    isSelected ? 36 : 30,
                  )}
                  zIndexOffset={isSelected ? 410 : 210}
                  eventHandlers={
                    onSelectOrder
                      ? {
                          click: () => onSelectOrder(order.id),
                        }
                      : undefined
                  }
                >
                  <Popup>
                    <div className="text-xs space-y-1 min-w-[190px]">
                      <p className="font-bold text-[#1D3557]">
                        2. Entrega · {order.deliveryZone || 'Casco urbano'}
                      </p>
                      <p className="text-slate-700 font-medium">
                        {order.customerAddress}
                      </p>
                      {order.shortReference && (
                        <p className="text-[#6B1724] font-semibold">
                          Ref: “{order.shortReference}”
                        </p>
                      )}
                      <p className="text-slate-500">
                        {order.customerName} · {order.code} (~{eta.totalMin} min)
                      </p>
                    </div>
                  </Popup>
                </Marker>
              </Fragment>
            );
          })}

        {/* Marcadores GPS de los mandaderos en tiempo real */}
        {showCouriers &&
          couriers.map((courier, idx) => {
            const assignedItem = activeOrderByCourierId.get(courier.id);

            // En rastreo de comprador, el GPS del mandadero SOLO aparece si tiene pedido activo en ruta
            if (mode === 'order_tracking') {
              if (!assignedItem) return null;
              const ord = assignedItem.order;
              if (
                ord.status === 'Entregado' ||
                ord.courierRouteStage === 'Entregado' ||
                ord.cancelledByAdmin
              ) {
                return null;
              }
            }

            const pos = getCourierEffectiveCoords(courier, idx);
            const transport = getTransportMeta(courier.transportMode);
            const isOnline =
              courier.inService && isCourierOperational(courier);
            const isFocused = selectedCourierId === courier.id;

            const bgHex = !isOnline
              ? '#64748B'
              : assignedItem
                ? '#1B4332'
                : '#2D6A4F';

            return (
              <Fragment key={`courier-gps-${courier.id}`}>
                {isOnline &&
                  typeof courier.gpsAccuracy === 'number' &&
                  courier.gpsAccuracy > 0 && (
                    <Circle
                      center={[pos.lat, pos.lng]}
                      radius={Math.min(Math.max(courier.gpsAccuracy, 18), 120)}
                      pathOptions={{
                        color: '#1B4332',
                        fillColor: '#10B981',
                        fillOpacity: 0.14,
                        weight: 1,
                      }}
                    />
                  )}

                <Marker
                  position={[pos.lat, pos.lng]}
                  icon={createMapPinIcon(
                    transport.emoji,
                    bgHex,
                    isFocused ? '#FDE68A' : '#6EE7B7',
                    isOnline && (Boolean(assignedItem) || mode === 'control_tower'),
                    isFocused ? 42 : 38,
                  )}
                  zIndexOffset={isFocused ? 950 : 750}
                  eventHandlers={
                    onSelectCourier
                      ? {
                          click: () => onSelectCourier(courier.id),
                        }
                      : undefined
                  }
                >
                  <Tooltip direction="top" offset={[0, -18]}>
                    {transport.emoji} {courier.nombre}
                    {assignedItem
                      ? ` · ${assignedItem.order.code}`
                      : isOnline
                        ? ' · En servicio'
                        : ' · Fuera de servicio'}
                  </Tooltip>
                  <Popup>
                    <div className="text-xs space-y-1 min-w-[195px]">
                      <p className="font-bold text-[#1B4332]">
                        {transport.emoji} {courier.nombre}
                      </p>
                      <p className="text-slate-700">
                        {transport.label}
                        {courier.placa ? ` · Placa ${courier.placa}` : ''} ·{' '}
                        {isOnline ? 'En servicio' : 'Fuera de servicio'}
                      </p>
                      {assignedItem ? (
                        <p className="font-semibold text-[#1D3557]">
                          Pedido {assignedItem.order.code}:{' '}
                          {assignedItem.business.nombre} →{' '}
                          {assignedItem.order.deliveryZone || 'Cisneros'}
                        </p>
                      ) : (
                        <p className="text-slate-500">
                          Disponible para despachos en Cisneros
                        </p>
                      )}
                      <p className="font-mono text-[11px] text-slate-500">
                        GPS: {pos.lat.toFixed(5)}, {pos.lng.toFixed(5)}
                        {courier.gpsAccuracy
                          ? ` (±${courier.gpsAccuracy}m)`
                          : ''}
                      </p>
                      {courier.gpsUpdatedAt && (
                        <p className="font-mono text-[11px] text-[#1B4332]">
                          Actualizado:{' '}
                          {new Date(courier.gpsUpdatedAt).toLocaleTimeString(
                            'es-CO',
                            {
                              hour: '2-digit',
                              minute: '2-digit',
                              second: '2-digit',
                            },
                          )}
                        </p>
                      )}
                    </div>
                  </Popup>
                </Marker>
              </Fragment>
            );
          })}
      </MapContainer>
    </div>
  );
}
