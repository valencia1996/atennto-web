import { Fragment, memo, useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import {
  Circle,
  MapContainer,
  Marker,
  Popup,
  TileLayer,
  Tooltip,
  useMap,
} from 'react-leaflet';
import { Compass, Layers, RotateCcw } from 'lucide-react';
import {
  CISNEROS_CENTER_COORDS,
  TRANSPORT_MODES,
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
  isBusinessLocationCalibrated,
  parseSafeCoordinates,
  type BaseMapLayerMode,
} from '../utils/mapHelpers';
import {
  LiveOperationsMap,
  MapClickController,
  MapResizeController,
  createMapPinIcon,
} from './LiveOperationsMap';
import {
  MapSignalFallbackNotice,
  ensureSafeLeafletDefaultIcon,
  useTileResilience,
} from './mapResilience';

ensureSafeLeafletDefaultIcon();

export { isBusinessLocationCalibrated };

function PanToCoords({ lat, lng }: { lat: number; lng: number }) {
  const map = useMap();
  useEffect(() => {
    const center = map.getCenter();
    if (
      Math.abs(center.lat - lat) > 0.00008 ||
      Math.abs(center.lng - lng) > 0.00008
    ) {
      map.panTo([lat, lng], { animate: true });
    }
  }, [map, lat, lng]);
  return null;
}

function MapTouchDragController({ enabled }: { enabled: boolean }) {
  const map = useMap();
  useEffect(() => {
    if (enabled) {
      map.dragging.enable();
    } else {
      map.dragging.disable();
    }
  }, [map, enabled]);
  return null;
}

interface CheckoutLocationMapProps {
  lat: number;
  lng: number;
  onChangeCoords: (lat: number, lng: number) => void;
  allowSatellite?: boolean;
  popupTitle?: string;
  onResetToZone?: () => void;
  resetZoneLabel?: string;
  zoneLabel?: string;
}

const CheckoutLocationMapBase = function CheckoutLocationMap({
  lat,
  lng,
  onChangeCoords,
  allowSatellite = false,
  popupTitle = 'Punto exacto de entrega',
  onResetToZone,
  resetZoneLabel = 'Usar centro de la vereda',
  zoneLabel,
}: CheckoutLocationMapProps) {
  const [layerMode, setLayerMode] = useState<BaseMapLayerMode>('streets');
  const [isTouchDevice, setIsTouchDevice] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return (
      window.matchMedia?.('(pointer: coarse)')?.matches ||
      'ontouchstart' in window
    );
  });
  const [touchPanUnlocked, setTouchPanUnlocked] = useState<boolean>(false);

  const onChangeCoordsRef = useRef(onChangeCoords);
  onChangeCoordsRef.current = onChangeCoords;
  const onResetToZoneRef = useRef(onResetToZone);
  onResetToZoneRef.current = onResetToZone;

  const safeCoords = useMemo(
    () => parseSafeCoordinates(lat, lng) ?? CISNEROS_CENTER_COORDS,
    [lat, lng],
  );

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(pointer: coarse)');
    setIsTouchDevice(mq.matches || 'ontouchstart' in window);
  }, []);

  const draggingEnabled = !isTouchDevice || touchPanUnlocked;
  const tileResilience = useTileResilience(layerMode);

  const tileUrl =
    layerMode === 'satellite' ? ESRI_SATELLITE_URL : OSM_STREETS_URL;
  const tileAttribution =
    layerMode === 'satellite'
      ? '&copy; Esri World Imagery'
      : '&copy; OpenStreetMap';

  const pinIcon = useMemo(
    () => createMapPinIcon('📍', '#6B1724', '#ffffff', false, 36),
    [],
  );

  const stableHandleClick = useMemo(
    () => (nextLat: number, nextLng: number) => {
      onChangeCoordsRef.current(nextLat, nextLng);
    },
    [],
  );

  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
        <span className="text-slate-600 font-medium">
          {allowSatellite
            ? 'Arrastra el pin o haz clic sobre el techo real del comercio'
            : isTouchDevice && !touchPanUnlocked
              ? 'Toca el mapa para mover el pin (deslizar desplaza el formulario)'
              : 'Toca el mapa o arrastra el pin rojo hasta tu punto exacto'}
        </span>

        <div className="flex flex-wrap items-center gap-1.5">
          {isTouchDevice && (
            <button
              type="button"
              onClick={() => setTouchPanUnlocked((v) => !v)}
              className={`px-2.5 py-1 rounded-lg border font-semibold transition-colors ${
                touchPanUnlocked
                  ? 'bg-[#1B4332] text-white border-[#1B4332]'
                  : 'bg-white text-[#1D3557] border-slate-300 hover:bg-slate-100'
              }`}
            >
              {touchPanUnlocked ? 'Listo (desplazar)' : 'Ajustar pin / Mover mapa'}
            </button>
          )}
          {onResetToZone && (
            <button
              type="button"
              onClick={() => onResetToZoneRef.current?.()}
              className="px-2.5 py-1 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 font-semibold transition-colors"
            >
              {resetZoneLabel}
            </button>
          )}
          {allowSatellite && (
            <div className="inline-flex rounded-lg border border-slate-300 overflow-hidden bg-white">
              <button
                type="button"
                onClick={() => setLayerMode('streets')}
                className={`px-2.5 py-1 font-semibold transition-colors ${
                  layerMode === 'streets'
                    ? 'bg-[#1D3557] text-white'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                Calles
              </button>
              <button
                type="button"
                onClick={() => setLayerMode('satellite')}
                className={`px-2.5 py-1 font-semibold border-l border-slate-300 transition-colors ${
                  layerMode === 'satellite'
                    ? 'bg-[#6B1724] text-white'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                Satélite real
              </button>
            </div>
          )}
        </div>
      </div>

      <div
        className={`h-52 sm:h-56 w-full rounded-xl overflow-hidden border border-slate-300 relative isolate z-[1] bg-slate-100 ${
          !draggingEnabled ? 'atennto-map-touch-scroll touch-pan-y' : ''
        }`}
        aria-label="Mapa interactivo para fijar ubicación en Cisneros"
      >
        <MapSignalFallbackNotice
          isOffline={tileResilience.isOffline}
          tilesDegraded={tileResilience.tilesDegraded}
          zoneLabel={zoneLabel}
          onRetry={tileResilience.retryTiles}
        />

        <MapContainer
          center={[safeCoords.lat, safeCoords.lng]}
          zoom={16}
          minZoom={MAP_MIN_ZOOM}
          maxZoom={MAP_MAX_ZOOM}
          maxBounds={CISNEROS_NORDESTE_BOUNDS}
          maxBoundsViscosity={0.85}
          scrollWheelZoom={false}
          dragging={draggingEnabled}
          className={`h-full w-full ${!draggingEnabled ? 'touch-pan-y' : ''}`}
        >
          <TileLayer
            key={`${layerMode}-${tileResilience.tileRetryKey}`}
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
          <MapTouchDragController enabled={draggingEnabled} />
          <PanToCoords lat={safeCoords.lat} lng={safeCoords.lng} />
          <MapClickController onClick={stableHandleClick} />

          <Marker
            position={[safeCoords.lat, safeCoords.lng]}
            draggable
            icon={pinIcon}
            eventHandlers={{
              dragend(e) {
                const pos = (e.target as L.Marker).getLatLng();
                onChangeCoordsRef.current(
                  Number(pos.lat.toFixed(6)),
                  Number(pos.lng.toFixed(6)),
                );
              },
            }}
          >
            <Popup>
              <div className="text-xs">
                <p className="font-bold text-[#1D3557]">{popupTitle}</p>
                <p className="text-slate-600">
                  {zoneLabel ? `${zoneLabel} · ` : ''}Arrastra este marcador o
                  toca el mapa
                </p>
              </div>
            </Popup>
          </Marker>
        </MapContainer>
      </div>
    </div>
  );
};

// Evita re-renderizar o re-descargar tiles al teclear en formularios padre (dirección/notas)
export const CheckoutLocationMap = memo(
  CheckoutLocationMapBase,
  (prev, next) =>
    prev.lat === next.lat &&
    prev.lng === next.lng &&
    prev.allowSatellite === next.allowSatellite &&
    prev.popupTitle === next.popupTitle &&
    prev.resetZoneLabel === next.resetZoneLabel &&
    prev.zoneLabel === next.zoneLabel &&
    Boolean(prev.onResetToZone) === Boolean(next.onResetToZone),
);

interface SuperadminBusinessesMapProps {
  businesses: BusinessRecord[];
  couriers: CourierRecord[];
  activeOrderCountsByBusiness: Record<string, number>;
  selectedBusinessId: string | null;
  selectedCoords: { lat: number; lng: number };
  showActiveCouriers: boolean;
  mapLayer: BaseMapLayerMode;
  onSelectBusiness: (businessId: string) => void;
  onMoveSelectedCoords: (lat: number, lng: number) => void;
}

export function SuperadminBusinessesMap({
  businesses,
  couriers,
  activeOrderCountsByBusiness,
  selectedBusinessId,
  selectedCoords,
  showActiveCouriers,
  mapLayer,
  onSelectBusiness,
  onMoveSelectedCoords,
}: SuperadminBusinessesMapProps) {
  const tileResilience = useTileResilience(mapLayer);
  const safeSelectedCoords = useMemo(
    () =>
      parseSafeCoordinates(selectedCoords.lat, selectedCoords.lng) ??
      CISNEROS_CENTER_COORDS,
    [selectedCoords.lat, selectedCoords.lng],
  );
  const tileUrl =
    mapLayer === 'satellite' ? ESRI_SATELLITE_URL : OSM_STREETS_URL;
  const tileAttribution =
    mapLayer === 'satellite'
      ? '&copy; Esri World Imagery'
      : '&copy; OpenStreetMap';

  const activeCouriers = useMemo(
    () => couriers.filter((c) => c.inService && isCourierOperational(c)),
    [couriers],
  );

  return (
    <div
      className="h-[380px] sm:h-[460px] w-full rounded-xl overflow-hidden border border-slate-300 relative isolate z-[1] bg-slate-100"
      aria-label="Mapa de calibración real de comercios y mandaderos en vivo en Cisneros"
    >
      <MapSignalFallbackNotice
        isOffline={tileResilience.isOffline}
        tilesDegraded={tileResilience.tilesDegraded}
        zoneLabel="Cisneros"
        onRetry={tileResilience.retryTiles}
      />
      <MapContainer
        center={[safeSelectedCoords.lat, safeSelectedCoords.lng]}
        zoom={16}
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
        <PanToCoords
          lat={safeSelectedCoords.lat}
          lng={safeSelectedCoords.lng}
        />
        <MapClickController onClick={onMoveSelectedCoords} />

        {businesses.map((biz) => {
          const coords = getBusinessCoordinates(biz);
          const isSelected = biz.id === selectedBusinessId;
          const activeOrders = activeOrderCountsByBusiness[biz.id] ?? 0;
          const calibrated = isBusinessLocationCalibrated(biz);

          if (isSelected) {
            return (
              <Fragment key={biz.id}>
                {activeOrders > 0 && (
                  <Circle
                    center={[selectedCoords.lat, selectedCoords.lng]}
                    radius={55 + Math.min(activeOrders * 18, 90)}
                    pathOptions={{
                      color: '#D97706',
                      fillColor: '#F59E0B',
                      fillOpacity: 0.22,
                      weight: 1.5,
                    }}
                  />
                )}
                <Marker
                  position={[selectedCoords.lat, selectedCoords.lng]}
                  draggable
                  zIndexOffset={1000}
                  icon={createMapPinIcon('📍', '#6B1724', '#FDE68A', true, 42)}
                  eventHandlers={{
                    dragend(e) {
                      const pos = (e.target as L.Marker).getLatLng();
                      onMoveSelectedCoords(
                        Number(pos.lat.toFixed(6)),
                        Number(pos.lng.toFixed(6)),
                      );
                    },
                  }}
                >
                  <Popup>
                    <div className="text-xs leading-snug space-y-0.5">
                      <p className="font-bold text-[#6B1724]">{biz.nombre}</p>
                      <p className="text-slate-600">
                        Arrastra este pin o haz clic en el mapa para ajustar su
                        sitio real
                      </p>
                      {activeOrders > 0 && (
                        <p className="font-bold text-amber-700">
                          {activeOrders} pedido(s) activo(s)
                        </p>
                      )}
                    </div>
                  </Popup>
                </Marker>
              </Fragment>
            );
          }

          const bgHex =
            activeOrders > 0 ? '#B45309' : calibrated ? '#1B4332' : '#475569';
          const emoji = activeOrders > 0 ? '🔥' : calibrated ? '🏪' : '📍';

          return (
            <Fragment key={biz.id}>
              {activeOrders > 0 && (
                <Circle
                  center={[coords.lat, coords.lng]}
                  radius={55 + Math.min(activeOrders * 18, 90)}
                  pathOptions={{
                    color: '#D97706',
                    fillColor: '#F59E0B',
                    fillOpacity: 0.2,
                    weight: 1.5,
                  }}
                />
              )}
              <Marker
                position={[coords.lat, coords.lng]}
                icon={createMapPinIcon(
                  emoji,
                  bgHex,
                  '#ffffff',
                  activeOrders > 0,
                  30,
                )}
                eventHandlers={{
                  click(e) {
                    L.DomEvent.stopPropagation(e);
                    onSelectBusiness(biz.id);
                  },
                }}
              >
                <Tooltip direction="top" offset={[0, -14]}>
                  {biz.nombre}
                  {activeOrders > 0
                    ? ` · ${activeOrders} pedido(s)`
                    : calibrated
                      ? ' · Calibrado'
                      : ' · Sin calibrar'}
                </Tooltip>
              </Marker>
            </Fragment>
          );
        })}

        {showActiveCouriers &&
          activeCouriers.map((c, idx) => {
            const pos = getCourierEffectiveCoords(c, idx);
            const mode = getTransportMeta(c.transportMode);

            return (
              <Marker
                key={`live-courier-${c.id}`}
                position={[pos.lat, pos.lng]}
                zIndexOffset={650}
                icon={createMapPinIcon(
                  mode.emoji,
                  '#1D3557',
                  '#6EE7B7',
                  true,
                  34,
                )}
              >
                <Popup>
                  <div className="text-xs leading-snug space-y-0.5">
                    <p className="font-bold text-[#1B4332]">{c.nombre}</p>
                    <p className="text-slate-700">
                      {mode.emoji} {mode.label}
                      {c.placa ? ` · ${c.placa}` : ''}
                    </p>
                    <p className="text-slate-500">En servicio en Cisneros</p>
                  </div>
                </Popup>
              </Marker>
            );
          })}
      </MapContainer>
    </div>
  );
}

interface CourierRouteMapProps {
  courierCoords?: { lat: number; lng: number };
  courierEmoji: string;
  courierName: string;
  storeCoords: { lat: number; lng: number };
  storeName: string;
  deliveryCoords: { lat: number; lng: number };
  deliveryLabel: string;
  showCourierPin?: boolean;
}

export function CourierRouteMap({
  courierCoords,
  courierEmoji,
  courierName,
  storeCoords,
  storeName,
  deliveryCoords,
  deliveryLabel,
  showCourierPin = false,
}: CourierRouteMapProps) {
  const [mapLayer, setMapLayer] = useState<BaseMapLayerMode>('streets');
  const [fitTrigger, setFitTrigger] = useState(0);

  const matchedTransportMode = useMemo(
    () =>
      TRANSPORT_MODES.find((m) => m.emoji === courierEmoji)?.id ?? 'moto',
    [courierEmoji],
  );

  const roadKm = useMemo(
    () => estimateRoadDistanceKm(storeCoords, deliveryCoords),
    [storeCoords, deliveryCoords],
  );

  // Construir objetos ligeros para delegar el renderizado a LiveOperationsMap (react-leaflet)
  const syntheticBusiness = useMemo<BusinessRecord>(
    () => ({
      id: 'route-store',
      ownerId: 'route-owner',
      nombre: storeName,
      sector: 'Comercio',
      tags: [],
      plan: 'socio',
      telefono: '',
      direccion: storeName,
      foto: '',
      descripcion: '',
      lat: storeCoords.lat,
      lng: storeCoords.lng,
    }),
    [storeName, storeCoords.lat, storeCoords.lng],
  );

  const syntheticOrder = useMemo<OrderRecord>(
    () => ({
      id: 'route-order',
      code: 'RUTA',
      businessId: 'route-store',
      itemName: 'Mandado activo',
      quantity: 1,
      unitPrice: '$0',
      unitAmount: 0,
      totalAmount: 0,
      customerName: 'Entrega',
      customerPhone: '',
      customerAddress: deliveryLabel,
      deliveryZone: deliveryLabel,
      paymentMethod: 'billeteras',
      status: 'Listo / En Camino',
      escrowState: 'retenido',
      customerConfirmed: false,
      priority: 'Normal',
      createdAt: '',
      createdAtTs: Date.now(),
      courierId: showCourierPin ? 'route-courier' : undefined,
      courierName: showCourierPin ? courierName : undefined,
      courierTransport: matchedTransportMode,
      courierRouteStage: 'En camino',
      lat: deliveryCoords.lat,
      lng: deliveryCoords.lng,
    }),
    [
      deliveryLabel,
      showCourierPin,
      courierName,
      matchedTransportMode,
      deliveryCoords.lat,
      deliveryCoords.lng,
    ],
  );

  const syntheticCourier = useMemo<CourierRecord | null>(() => {
    if (!showCourierPin) return null;
    const pos = courierCoords ?? storeCoords;
    return {
      id: 'route-courier',
      nombre: courierName,
      telefono: '',
      email: '',
      password: '',
      inService: true,
      transportMode: matchedTransportMode,
      coverageZones: [],
      lat: pos.lat,
      lng: pos.lng,
      gpsUpdatedAt: Date.now(),
    };
  }, [
    showCourierPin,
    courierCoords,
    storeCoords,
    courierName,
    matchedTransportMode,
  ]);

  const routeItems = useMemo(
    () => [
      {
        order: syntheticOrder,
        business: syntheticBusiness,
        courier: syntheticCourier,
      },
    ],
    [syntheticOrder, syntheticBusiness, syntheticCourier],
  );

  const courierList = useMemo(
    () => (syntheticCourier ? [syntheticCourier] : []),
    [syntheticCourier],
  );

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
        <span className="font-mono text-slate-600 tabular-nums">
          Distancia estimada: {roadKm} km · Comercio → Entrega
        </span>
        <div className="flex items-center gap-1.5">
          <div className="inline-flex rounded-lg border border-slate-300 overflow-hidden bg-white">
            <button
              type="button"
              onClick={() => setMapLayer('streets')}
              className={`inline-flex items-center gap-1 px-2 py-1 font-semibold transition-colors ${
                mapLayer === 'streets'
                  ? 'bg-[#1D3557] text-white'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              <Layers className="w-3 h-3" aria-hidden="true" />
              <span>Calles</span>
            </button>
            <button
              type="button"
              onClick={() => setMapLayer('satellite')}
              className={`inline-flex items-center gap-1 px-2 py-1 font-semibold border-l border-slate-300 transition-colors ${
                mapLayer === 'satellite'
                  ? 'bg-[#6B1724] text-white'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              <Compass className="w-3 h-3" aria-hidden="true" />
              <span>Satélite</span>
            </button>
          </div>
          <button
            type="button"
            onClick={() => setFitTrigger((n) => n + 1)}
            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 font-semibold"
            title="Reencuadrar la ruta completa"
          >
            <RotateCcw className="w-3 h-3" aria-hidden="true" />
            <span>Encuadrar</span>
          </button>
        </div>
      </div>

      <LiveOperationsMap
        mode="courier_route"
        routes={routeItems}
        couriers={courierList}
        mapLayer={mapLayer}
        showCouriers={showCourierPin}
        showRoutes
        fitTrigger={fitTrigger}
        heightClassName="h-56 sm:h-64"
        ariaLabel="Mapa interno Leaflet de los dos puntos clave: recolección y entrega"
      />
    </div>
  );
}

interface CustomerLiveTrackerMapProps {
  order: OrderRecord;
  business: BusinessRecord;
  courier: CourierRecord | null;
}

export function CustomerLiveTrackerMap({
  order,
  business,
  courier,
}: CustomerLiveTrackerMapProps) {
  const [mapLayer, setMapLayer] = useState<BaseMapLayerMode>('streets');
  const [fitTrigger, setFitTrigger] = useState(0);

  const storeCoords = getBusinessCoordinates(business);
  const deliveryCoords = getOrderDeliveryCoordinates(order);
  const roadKm = estimateRoadDistanceKm(storeCoords, deliveryCoords);
  const transportMeta = getTransportMeta(
    courier?.transportMode ?? order.courierTransport,
  );

  // Privacidad estricta: el marcador GPS del mandadero SOLO es visible mientras el pedido está activamente en ruta
  const hasAssignedCourier = Boolean(order.courierId || courier);
  const isCourierLiveVisible =
    hasAssignedCourier &&
    order.status !== 'Entregado' &&
    order.courierRouteStage !== 'Entregado' &&
    !order.cancelledByAdmin;

  const effectiveCourier = useMemo<CourierRecord | null>(() => {
    if (!isCourierLiveVisible) return null;
    if (courier) return courier;
    return {
      id: order.courierId || 'assigned-courier',
      nombre: order.courierName || 'Mandadero',
      telefono: '',
      email: '',
      password: '',
      inService: true,
      transportMode: order.courierTransport || 'moto',
      coverageZones: [],
      lat: Number(((storeCoords.lat + deliveryCoords.lat) / 2).toFixed(6)),
      lng: Number(((storeCoords.lng + deliveryCoords.lng) / 2).toFixed(6)),
    };
  }, [
    isCourierLiveVisible,
    courier,
    order.courierId,
    order.courierName,
    order.courierTransport,
    storeCoords.lat,
    storeCoords.lng,
    deliveryCoords.lat,
    deliveryCoords.lng,
  ]);

  const trackerRoutes = useMemo(
    () => [{ order, business, courier: effectiveCourier }],
    [order, business, effectiveCourier],
  );

  const trackerCouriers = useMemo(
    () => (effectiveCourier ? [effectiveCourier] : []),
    [effectiveCourier],
  );

  return (
    <div className="space-y-3">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-slate-600">
          <span className="inline-flex items-center gap-1 font-semibold text-[#6B1724]">
            <span aria-hidden="true">🏪</span> {business.nombre}
          </span>
          <span aria-hidden="true" className="text-slate-300">
            ·
          </span>
          {isCourierLiveVisible && (
            <>
              <span className="inline-flex items-center gap-1 font-semibold text-[#1B4332]">
                <span aria-hidden="true">{transportMeta.emoji}</span>{' '}
                {order.courierName || courier?.nombre} ({transportMeta.label})
              </span>
              <span aria-hidden="true" className="text-slate-300">
                ·
              </span>
            </>
          )}
          <span className="inline-flex items-center gap-1 font-semibold text-[#1D3557]">
            <span aria-hidden="true">🏁</span>{' '}
            {order.deliveryZone || 'Tu entrega'} ({roadKm} km)
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {isCourierLiveVisible && courier?.gpsUpdatedAt ? (
            <span className="font-mono text-[11px] text-[#1B4332] tabular-nums">
              GPS en vivo:{' '}
              {new Date(courier.gpsUpdatedAt).toLocaleTimeString('es-CO', {
                hour: '2-digit',
                minute: '2-digit',
                second: '2-digit',
              })}
            </span>
          ) : order.status === 'Entregado' ? (
            <span className="text-[11px] font-semibold text-slate-500">
              GPS cerrado tras la entrega
            </span>
          ) : null}

          <div className="inline-flex rounded-lg border border-slate-300 overflow-hidden bg-white text-[11px]">
            <button
              type="button"
              onClick={() => setMapLayer('streets')}
              className={`px-2.5 py-1 font-semibold transition-colors ${
                mapLayer === 'streets'
                  ? 'bg-[#1D3557] text-white'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              Calles
            </button>
            <button
              type="button"
              onClick={() => setMapLayer('satellite')}
              className={`px-2.5 py-1 font-semibold border-l border-slate-300 transition-colors ${
                mapLayer === 'satellite'
                  ? 'bg-[#6B1724] text-white'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              Satélite
            </button>
          </div>

          <button
            type="button"
            onClick={() => setFitTrigger((n) => n + 1)}
            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-[11px] font-semibold text-slate-700"
            title="Centrar mapa en toda la ruta del pedido"
          >
            <RotateCcw className="w-3 h-3" aria-hidden="true" />
            <span>Encuadrar</span>
          </button>
        </div>
      </div>

      <LiveOperationsMap
        mode="order_tracking"
        routes={trackerRoutes}
        couriers={trackerCouriers}
        mapLayer={mapLayer}
        showCouriers={isCourierLiveVisible}
        showRoutes
        fitTrigger={fitTrigger}
        heightClassName="h-64 sm:h-72"
        ariaLabel="Mapa de rastreo en vivo Leaflet del mandadero y entrega"
      />
    </div>
  );
}
