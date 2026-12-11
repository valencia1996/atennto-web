import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import {
  ArrowLeft,
  Compass,
  Crosshair,
  ExternalLink,
  Layers,
  Loader2,
  MapPin,
  Navigation,
  Search,
  Sparkles,
  Store,
  X,
} from 'lucide-react';
import {
  SECTOR_DEFAULT_PHOTO,
  estimateRoadDistanceKm,
  isBusinessPubliclyActive,
  type BusinessPlan,
  type BusinessRating,
  type BusinessRecord,
} from '../data/directory';
import { getBusinessAttentionStats } from './CocoStamp';
import {
  CISNEROS_NORDESTE_BOUNDS,
  ESRI_SATELLITE_URL,
  MAP_MAX_ZOOM,
  MAP_MIN_ZOOM,
  OSM_STREETS_URL,
  parseSafeCoordinates,
  type BaseMapLayerMode,
} from '../utils/mapHelpers';
import {
  MapSignalFallbackNotice,
  ensureSafeLeafletDefaultIcon,
  useTileResilience,
} from './mapResilience';

ensureSafeLeafletDefaultIcon();

const MAX_PUBLIC_MAP_PINS = 120;
const PLAN_PIN_PRIORITY: Record<BusinessPlan, number> = {
  padrino: 4,
  socio: 3,
  parcero: 2,
  vecino: 1,
};

declare global {
  interface Window {
    atenntoMap?: L.Map | null;
  }
}

const CISNEROS_PARK_COORDS = {
  lat: 6.5385,
  lng: -75.0877,
};

interface PublicCisnerosMapViewProps {
  businesses: BusinessRecord[];
  ratings: BusinessRating[];
  onEnterLocal: (businessId: string) => void;
  onBackToDirectory: () => void;
}

type PublicMapCategoryId =
  | 'todos'
  | 'restaurantes'
  | 'tiendas'
  | 'hospedaje'
  | 'servicios';

interface UserGpsLocation {
  lat: number;
  lng: number;
  accuracy?: number;
}

const PUBLIC_MAP_CATEGORIES: Array<{
  id: PublicMapCategoryId;
  label: string;
}> = [
  { id: 'todos', label: 'Todos' },
  { id: 'restaurantes', label: 'Restaurantes' },
  { id: 'tiendas', label: 'Tiendas' },
  { id: 'hospedaje', label: 'Hospedaje' },
  { id: 'servicios', label: 'Servicios' },
];

const PLAN_VISUAL_META: Record<
  BusinessPlan,
  {
    label: string;
    pinHex: string;
    badgeBg: string;
    badgeText: string;
    zOffset: number;
  }
> = {
  vecino: {
    label: 'Vecino',
    pinHex: '#6B1724',
    badgeBg: '#FDF2F4',
    badgeText: '#6B1724',
    zOffset: 0,
  },
  parcero: {
    label: 'Parcero',
    pinHex: '#1B4332',
    badgeBg: '#ECFDF5',
    badgeText: '#1B4332',
    zOffset: 100,
  },
  socio: {
    label: 'Socio',
    pinHex: '#1D3557',
    badgeBg: '#EFF6FF',
    badgeText: '#1D3557',
    zOffset: 200,
  },
  padrino: {
    label: 'Padrino ★',
    pinHex: '#D97706',
    badgeBg: '#FFFBEB',
    badgeText: '#92400E',
    zOffset: 500,
  },
};

const PUBLIC_PIN_ICON_CACHE = new Map<string, L.DivIcon>();

/**
 * Extrae coordenadas válidas reales del comercio, ignorando de forma segura
 * valores nulos, vacíos (""), NaN, (0,0) o fuera de rango geográfico.
 */
function resolveValidatedBusinessCoords(
  biz: BusinessRecord,
): { lat: number; lng: number } | null {
  return parseSafeCoordinates(biz.lat, biz.lng, biz.mapsQuery);
}

function getPublicBusinessPinIcon(plan: BusinessPlan): L.DivIcon {
  const cached = PUBLIC_PIN_ICON_CACHE.get(plan);
  if (cached) return cached;

  let icon: L.DivIcon;

  if (plan === 'padrino') {
    // Blanco / Dorado con resplandor y estrella dorada
    icon = L.divIcon({
      className: 'atennto-public-pin-padrino',
      html: `<div style="position:relative;width:40px;height:46px;display:flex;align-items:flex-start;justify-content:center;">
        <div style="position:absolute;top:0;left:50%;transform:translateX(-50%);width:36px;height:36px;border-radius:9999px;background:radial-gradient(circle, rgba(245,158,11,0.5) 0%, rgba(245,158,11,0) 72%);"></div>
        <div style="position:relative;margin-top:2px;width:30px;height:30px;border-radius:9999px 9999px 9999px 4px;transform:rotate(-45deg);background:linear-gradient(135deg,#FFFFFF 0%,#FEF3C7 55%,#F59E0B 100%);border:2.5px solid #D97706;box-shadow:0 0 0 3px rgba(245,158,11,0.34), 0 6px 14px rgba(15,23,42,0.34);display:flex;align-items:center;justify-content:center;">
          <span style="transform:rotate(45deg);color:#B45309;font-size:15px;line-height:1;font-weight:900;">★</span>
        </div>
      </div>`,
      iconSize: [40, 46],
      iconAnchor: [20, 40],
      popupAnchor: [0, -36],
    });
  } else {
    const color = PLAN_VISUAL_META[plan].pinHex;
    icon = L.divIcon({
      className: `atennto-public-pin-${plan}`,
      html: `<div style="position:relative;width:32px;height:38px;display:flex;align-items:flex-start;justify-content:center;">
        <div style="position:relative;margin-top:2px;width:26px;height:26px;border-radius:9999px 9999px 9999px 3px;transform:rotate(-45deg);background:${color};border:2.5px solid #ffffff;box-shadow:0 4px 10px rgba(15,23,42,0.32);display:flex;align-items:center;justify-content:center;">
          <span style="transform:rotate(45deg);width:8px;height:8px;border-radius:9999px;background:#ffffff;display:block;"></span>
        </div>
      </div>`,
      iconSize: [32, 38],
      iconAnchor: [16, 34],
      popupAnchor: [0, -30],
    });
  }

  PUBLIC_PIN_ICON_CACHE.set(plan, icon);
  return icon;
}

function createPulsingUserLocationIcon(): L.DivIcon {
  return L.divIcon({
    className: 'atennto-user-gps-pin',
    html: `<div style="position:relative;width:128px;height:52px;display:flex;flex-direction:column;align-items:center;justify-content:flex-end;pointer-events:auto;">
      <div style="background:#1D4ED8;color:#ffffff;font-size:11px;font-weight:800;padding:3px 9px;border-radius:9999px;white-space:nowrap;box-shadow:0 4px 12px rgba(29,78,216,0.38);border:1.5px solid #ffffff;margin-bottom:4px;">
        Tú estás aquí
      </div>
      <div style="position:relative;width:22px;height:22px;display:flex;align-items:center;justify-content:center;">
        <div class="atennto-gps-pulse-ring" style="position:absolute;inset:0;border-radius:9999px;background:rgba(37,99,235,0.42);"></div>
        <div style="position:relative;width:14px;height:14px;border-radius:9999px;background:#2563EB;border:2.5px solid #ffffff;box-shadow:0 2px 6px rgba(15,23,42,0.4);"></div>
      </div>
    </div>`,
    iconSize: [128, 52],
    iconAnchor: [64, 41],
    popupAnchor: [0, -36],
  });
}

function matchesPublicCategory(
  biz: BusinessRecord,
  category: PublicMapCategoryId,
): boolean {
  if (category === 'todos') return true;
  if (category === 'restaurantes') return biz.sector === 'Gastronomía';
  if (category === 'tiendas') return biz.sector === 'Comercio';
  if (category === 'hospedaje') return biz.sector === 'Hospedaje';
  return (
    biz.sector === 'Servicios y Envíos' ||
    biz.sector === 'Turismo y Rieles'
  );
}

function buildBusinessPopupNode(params: {
  biz: BusinessRecord;
  coords: { lat: number; lng: number };
  ratings: BusinessRating[];
  distanceFromUserKm?: number | null;
  onEnterLocal: (businessId: string) => void;
}): HTMLElement {
  const { biz, coords, ratings, distanceFromUserKm, onEnterLocal } = params;
  const planMeta = PLAN_VISUAL_META[biz.plan] ?? PLAN_VISUAL_META.vecino;
  const stats = getBusinessAttentionStats(biz.id, ratings);
  const fallbackPhoto =
    SECTOR_DEFAULT_PHOTO[biz.sector] || SECTOR_DEFAULT_PHOTO['Comercio'];
  const imageSrc =
    (biz.logo && biz.logo.trim()) ||
    (biz.foto && biz.foto.trim()) ||
    fallbackPhoto;

  const wrapper = document.createElement('div');
  wrapper.style.width = '268px';
  wrapper.style.fontFamily = 'inherit';

  // Cabecera: foto/logo + nombre + categoría
  const header = document.createElement('div');
  header.style.display = 'flex';
  header.style.alignItems = 'center';
  header.style.gap = '10px';
  header.style.marginBottom = '10px';

  const safeSvgFallback = `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="50" height="50" viewBox="0 0 50 50"><rect width="50" height="50" rx="10" fill="#1D3557"/><text x="50%" y="54%" dominant-baseline="middle" text-anchor="middle" fill="#FFFFFF" font-family="sans-serif" font-size="18" font-weight="700">${(biz.nombre || 'A').trim().charAt(0).toUpperCase()}</text></svg>`,
  )}`;

  const img = document.createElement('img');
  img.src = imageSrc;
  img.alt = biz.nombre;
  img.style.width = '50px';
  img.style.height = '50px';
  img.style.borderRadius = '10px';
  img.style.objectFit = 'cover';
  img.style.border = '1px solid #E2E8F0';
  img.style.flexShrink = '0';
  img.onerror = () => {
    img.onerror = null;
    img.src = safeSvgFallback;
  };
  header.appendChild(img);

  const infoCol = document.createElement('div');
  infoCol.style.minWidth = '0';
  infoCol.style.flex = '1';

  const titleEl = document.createElement('h3');
  titleEl.textContent = biz.nombre;
  titleEl.style.margin = '0';
  titleEl.style.fontSize = '14px';
  titleEl.style.fontWeight = '800';
  titleEl.style.color = '#1D3557';
  titleEl.style.lineHeight = '1.25';
  infoCol.appendChild(titleEl);

  const catEl = document.createElement('p');
  catEl.textContent = biz.categoria
    ? `${biz.categoria} · ${biz.sector}`
    : biz.sector;
  catEl.style.margin = '2px 0 0 0';
  catEl.style.fontSize = '11px';
  catEl.style.color = '#475569';
  catEl.style.lineHeight = '1.3';
  infoCol.appendChild(catEl);

  header.appendChild(infoCol);
  wrapper.appendChild(header);

  // Plan + Sello COCO + Distancia opcional
  const badgesRow = document.createElement('div');
  badgesRow.style.display = 'flex';
  badgesRow.style.flexWrap = 'wrap';
  badgesRow.style.alignItems = 'center';
  badgesRow.style.gap = '6px';
  badgesRow.style.marginBottom = '8px';

  const planBadge = document.createElement('span');
  planBadge.textContent = `Plan ${planMeta.label}`;
  planBadge.style.fontSize = '10px';
  planBadge.style.fontWeight = '800';
  planBadge.style.padding = '3px 7px';
  planBadge.style.borderRadius = '6px';
  planBadge.style.background = planMeta.badgeBg;
  planBadge.style.color = planMeta.badgeText;
  planBadge.style.border = `1px solid ${planMeta.pinHex}55`;
  badgesRow.appendChild(planBadge);

  const cocoBadge = document.createElement('span');
  if (stats.stamp && stats.averagePct !== null) {
    cocoBadge.textContent = `🐾 COCO ${stats.averagePct}% · ${stats.stamp.title}`;
    cocoBadge.style.background = '#F8FAFC';
    cocoBadge.style.color = stats.stamp.inkHex || '#1B4332';
    cocoBadge.style.border = `1px solid ${(stats.stamp.inkHex || '#1B4332')}33`;
  } else {
    cocoBadge.textContent = '🐾 Sello COCO · Verificado';
    cocoBadge.style.background = '#F8FAFC';
    cocoBadge.style.color = '#475569';
    cocoBadge.style.border = '1px solid #CBD5E1';
  }
  cocoBadge.style.fontSize = '10px';
  cocoBadge.style.fontWeight = '700';
  cocoBadge.style.padding = '3px 7px';
  cocoBadge.style.borderRadius = '6px';
  badgesRow.appendChild(cocoBadge);

  wrapper.appendChild(badgesRow);

  if (typeof distanceFromUserKm === 'number' && Number.isFinite(distanceFromUserKm)) {
    const distEl = document.createElement('p');
    distEl.textContent = `📏 A ${
      distanceFromUserKm < 1
        ? `${Math.round(distanceFromUserKm * 1000)} m`
        : `${distanceFromUserKm.toFixed(1)} km`
    } de tu ubicación`;
    distEl.style.margin = '0 0 6px 0';
    distEl.style.fontSize = '11px';
    distEl.style.fontWeight = '700';
    distEl.style.color = '#1B4332';
    wrapper.appendChild(distEl);
  }

  if (biz.direccion) {
    const addr = document.createElement('p');
    addr.textContent = `📍 ${biz.direccion}`;
    addr.style.margin = '0 0 10px 0';
    addr.style.fontSize = '11px';
    addr.style.color = '#64748B';
    addr.style.lineHeight = '1.3';
    wrapper.appendChild(addr);
  }

  // Botones: Entrar al Local + Ruta en Google Maps
  const actionsRow = document.createElement('div');
  actionsRow.style.display = 'grid';
  actionsRow.style.gridTemplateColumns = '1fr 1fr';
  actionsRow.style.gap = '6px';

  const localBtn = document.createElement('button');
  localBtn.type = 'button';
  localBtn.textContent = 'Entrar al Local';
  localBtn.style.background = '#6B1724';
  localBtn.style.color = '#ffffff';
  localBtn.style.border = 'none';
  localBtn.style.borderRadius = '8px';
  localBtn.style.padding = '8px 10px';
  localBtn.style.fontSize = '12px';
  localBtn.style.fontWeight = '700';
  localBtn.style.cursor = 'pointer';
  localBtn.style.textAlign = 'center';
  localBtn.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    onEnterLocal(biz.id);
  });
  actionsRow.appendChild(localBtn);

  const directionsLink = document.createElement('a');
  directionsLink.href = `https://www.google.com/maps/dir/?api=1&destination=${coords.lat},${coords.lng}`;
  directionsLink.target = '_blank';
  directionsLink.rel = 'noopener noreferrer';
  directionsLink.textContent = 'Ruta en Google Maps';
  directionsLink.style.display = 'inline-flex';
  directionsLink.style.alignItems = 'center';
  directionsLink.style.justifyContent = 'center';
  directionsLink.style.background = '#F1F5F9';
  directionsLink.style.color = '#1D3557';
  directionsLink.style.border = '1px solid #CBD5E1';
  directionsLink.style.borderRadius = '8px';
  directionsLink.style.padding = '8px 8px';
  directionsLink.style.fontSize = '11px';
  directionsLink.style.fontWeight = '700';
  directionsLink.style.textDecoration = 'none';
  directionsLink.style.textAlign = 'center';
  actionsRow.appendChild(directionsLink);

  wrapper.appendChild(actionsRow);
  return wrapper;
}

export function PublicCisnerosMapView({
  businesses,
  ratings,
  onEnterLocal,
  onBackToDirectory,
}: PublicCisnerosMapViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] =
    useState<PublicMapCategoryId>('todos');
  const [mapLayer, setMapLayer] = useState<BaseMapLayerMode>('streets');
  const tileResilience = useTileResilience(mapLayer);
  const [userLocation, setUserLocation] = useState<UserGpsLocation | null>(null);
  const [locatingGps, setLocatingGps] = useState(false);
  const [gpsFeedback, setGpsFeedback] = useState<string | null>(null);
  const [mapReady, setMapReady] = useState(false);

  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const tileLayerRef = useRef<L.TileLayer | null>(null);
  const markersLayerRef = useRef<L.LayerGroup | null>(null);
  const userLayerRef = useRef<L.LayerGroup | null>(null);
  const markerByIdRef = useRef<Map<string, L.Marker>>(new Map());
  const currentLayerModeRef = useRef<BaseMapLayerMode>('streets');
  const isMountedRef = useRef(true);
  const openPopupTimerRef = useRef<number | null>(null);
  const onEnterLocalRef = useRef(onEnterLocal);
  onEnterLocalRef.current = onEnterLocal;

  const tileHandlersRef = useRef({
    onLoad: tileResilience.handleTileLoad,
    onError: tileResilience.handleTileError,
  });
  tileHandlersRef.current = {
    onLoad: tileResilience.handleTileLoad,
    onError: tileResilience.handleTileError,
  };

  // Comercios activos con coordenadas válidas (ignora NaN, null, "", undefined y 0,0)
  const activeBusinessesWithCoords = useMemo(() => {
    const valid: Array<{ biz: BusinessRecord; coords: { lat: number; lng: number } }> = [];
    for (const biz of businesses) {
      if (!isBusinessPubliclyActive(biz)) continue;
      const coords = resolveValidatedBusinessCoords(biz);
      if (!coords) continue;
      valid.push({ biz, coords });
    }
    return valid;
  }, [businesses]);

  const categoryCounts = useMemo(() => {
    const counts: Record<PublicMapCategoryId, number> = {
      todos: activeBusinessesWithCoords.length,
      restaurantes: 0,
      tiendas: 0,
      hospedaje: 0,
      servicios: 0,
    };
    activeBusinessesWithCoords.forEach(({ biz }) => {
      if (matchesPublicCategory(biz, 'restaurantes')) counts.restaurantes += 1;
      if (matchesPublicCategory(biz, 'tiendas')) counts.tiendas += 1;
      if (matchesPublicCategory(biz, 'hospedaje')) counts.hospedaje += 1;
      if (matchesPublicCategory(biz, 'servicios')) counts.servicios += 1;
    });
    return counts;
  }, [activeBusinessesWithCoords]);

  const filteredBusinesses = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return activeBusinessesWithCoords.filter(({ biz }) => {
      if (!matchesPublicCategory(biz, selectedCategory)) return false;
      if (!q) return true;
      return (
        biz.nombre.toLowerCase().includes(q) ||
        (biz.categoria && biz.categoria.toLowerCase().includes(q)) ||
        biz.sector.toLowerCase().includes(q) ||
        (biz.direccion && biz.direccion.toLowerCase().includes(q)) ||
        biz.tags.some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [activeBusinessesWithCoords, selectedCategory, searchQuery]);

  // Tope seguro de pines simultáneos en móvil (priorizando plan + cercanía)
  const visibleMapBusinesses = useMemo(() => {
    if (filteredBusinesses.length <= MAX_PUBLIC_MAP_PINS) {
      return filteredBusinesses;
    }
    const refPoint = userLocation ?? CISNEROS_PARK_COORDS;
    return [...filteredBusinesses]
      .sort((a, b) => {
        const planDiff =
          (PLAN_PIN_PRIORITY[b.biz.plan] ?? 0) -
          (PLAN_PIN_PRIORITY[a.biz.plan] ?? 0);
        if (planDiff !== 0) return planDiff;
        return (
          estimateRoadDistanceKm(refPoint, a.coords) -
          estimateRoadDistanceKm(refPoint, b.coords)
        );
      })
      .slice(0, MAX_PUBLIC_MAP_PINS);
  }, [filteredBusinesses, userLocation]);

  const nearbyBusinesses = useMemo(() => {
    if (!userLocation) return [];
    return filteredBusinesses
      .map(({ biz, coords }) => ({
        biz,
        coords,
        distanceKm: estimateRoadDistanceKm(userLocation, coords),
      }))
      .sort((a, b) => a.distanceKm - b.distanceKm)
      .slice(0, 4);
  }, [filteredBusinesses, userLocation]);

  const activeBusinessesRef = useRef(activeBusinessesWithCoords);
  activeBusinessesRef.current = activeBusinessesWithCoords;

  const requestUserLocation = useCallback((isAutoInit = false) => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      if (isMountedRef.current) {
        setGpsFeedback('Ubicación desactivada. Mostrando el centro de Cisneros');
      }
      return;
    }

    if (isAutoInit && !navigator.onLine) {
      return;
    }

    setLocatingGps(true);
    if (!isAutoInit) {
      setGpsFeedback(null);
    }

    const onSuccess = (position: GeolocationPosition) => {
      if (!isMountedRef.current) return;
      const nextLoc: UserGpsLocation = {
        lat: position.coords.latitude,
        lng: position.coords.longitude,
        accuracy: Math.round(position.coords.accuracy),
      };
      setUserLocation(nextLoc);
      setLocatingGps(false);
      setGpsFeedback(null);

      const map = window.atenntoMap;
      if (!map) return;

      // Si el usuario está cerca de Cisneros (< 15 km), encuadrar su posición + comercios más cercanos
      const distToCisnerosKm = estimateRoadDistanceKm(
        nextLoc,
        CISNEROS_PARK_COORDS,
      );
      if (distToCisnerosKm <= 15 && activeBusinessesRef.current.length > 0) {
        const nearest = [...activeBusinessesRef.current]
          .map((entry) => ({
            ...entry,
            dist: estimateRoadDistanceKm(nextLoc, entry.coords),
          }))
          .sort((a, b) => a.dist - b.dist)
          .slice(0, 4);
        const bounds = L.latLngBounds([
          [nextLoc.lat, nextLoc.lng],
          ...nearest.map(
            (n) => [n.coords.lat, n.coords.lng] as [number, number],
          ),
        ]);
        map.fitBounds(bounds, { padding: [55, 55], maxZoom: 17, animate: true });
      } else {
        map.flyTo([nextLoc.lat, nextLoc.lng], 16, { duration: 0.65 });
      }
    };

    const onFinalFail = (err: GeolocationPositionError) => {
      if (!isMountedRef.current) return;
      setLocatingGps(false);
      setGpsFeedback(
        err.code === 1
          ? 'Permiso de ubicación desactivado. Mostrando el centro de Cisneros.'
          : 'Señal GPS débil en la zona. Mostrando el centro de Cisneros.',
      );
      const map = window.atenntoMap;
      if (map && !isAutoInit) {
        map.flyTo([CISNEROS_PARK_COORDS.lat, CISNEROS_PARK_COORDS.lng], 16, {
          duration: 0.5,
        });
      }
    };

    navigator.geolocation.getCurrentPosition(
      onSuccess,
      (err) => {
        if (err.code === 1 || !isMountedRef.current) {
          onFinalFail(err);
          return;
        }
        // Fallback rural de baja potencia/red cuando el satélite tarda
        navigator.geolocation.getCurrentPosition(onSuccess, onFinalFail, {
          enableHighAccuracy: false,
          timeout: 5_000,
          maximumAge: 180_000,
        });
      },
      {
        enableHighAccuracy: true,
        timeout: 6_000,
        maximumAge: 60_000,
      },
    );
  }, []);

  // 1. Ciclo de vida seguro de window.atenntoMap (destrucción previa + init + invalidateSize + límites regionales)
  useEffect(() => {
    isMountedRef.current = true;
    const container = mapContainerRef.current;
    if (!container) return;

    if (window.atenntoMap) {
      window.atenntoMap.remove();
      window.atenntoMap = null;
    }

    // Limpiar cualquier _leaflet_id residual del contenedor DOM
    const containerWithLeaflet = container as HTMLDivElement & {
      _leaflet_id?: number;
    };
    if (containerWithLeaflet._leaflet_id !== undefined) {
      delete containerWithLeaflet._leaflet_id;
    }

    const map = L.map(container, {
      center: [CISNEROS_PARK_COORDS.lat, CISNEROS_PARK_COORDS.lng],
      zoom: 16,
      minZoom: MAP_MIN_ZOOM,
      maxZoom: MAP_MAX_ZOOM,
      maxBounds: CISNEROS_NORDESTE_BOUNDS,
      maxBoundsViscosity: 0.85,
      zoomControl: true,
      scrollWheelZoom: true,
    });
    window.atenntoMap = map;

    const initialTile = L.tileLayer(OSM_STREETS_URL, {
      maxZoom: MAP_MAX_ZOOM,
      keepBuffer: 1,
      updateWhenIdle: true,
      updateWhenZooming: false,
      attribution: '© OpenStreetMap | ATENNTO Cisneros',
    })
      .on('load', () => tileHandlersRef.current.onLoad())
      .on('tileerror', () => tileHandlersRef.current.onError())
      .addTo(map);
    tileLayerRef.current = initialTile;
    currentLayerModeRef.current = 'streets';

    markersLayerRef.current = L.layerGroup().addTo(map);
    userLayerRef.current = L.layerGroup().addTo(map);
    setMapReady(true);

    // CRÍTICO: forzar redibujo de cuadros tras montar en el DOM para evitar pantallas grises
    const safeInvalidate = () => {
      if (!isMountedRef.current || !container.isConnected) return;
      try {
        window.atenntoMap?.invalidateSize({ pan: false });
      } catch {
        // Ignorar si se desmontó
      }
    };
    const invalidateTimer = window.setTimeout(safeInvalidate, 220);
    const settleTimer = window.setTimeout(safeInvalidate, 600);

    // Control de redimensionamiento sin bucles infinitos
    let lastW = Math.round(container.clientWidth);
    let lastH = Math.round(container.clientHeight);
    let resizeDebounce: number | null = null;

    const observer =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver((entries) => {
            const entry = entries[0];
            if (!entry) return;
            const nextW = Math.round(entry.contentRect.width);
            const nextH = Math.round(entry.contentRect.height);
            if (Math.abs(nextW - lastW) < 2 && Math.abs(nextH - lastH) < 2) {
              return;
            }
            lastW = nextW;
            lastH = nextH;
            if (resizeDebounce !== null) window.clearTimeout(resizeDebounce);
            resizeDebounce = window.setTimeout(safeInvalidate, 160);
          })
        : null;
    observer?.observe(container);

    // Solicitar geolocalización automáticamente al entrar a la vista
    const geoTimer = window.setTimeout(() => {
      requestUserLocation(true);
    }, 350);

    return () => {
      isMountedRef.current = false;
      window.clearTimeout(invalidateTimer);
      window.clearTimeout(settleTimer);
      window.clearTimeout(geoTimer);
      if (openPopupTimerRef.current !== null) {
        window.clearTimeout(openPopupTimerRef.current);
        openPopupTimerRef.current = null;
      }
      if (resizeDebounce !== null) window.clearTimeout(resizeDebounce);
      observer?.disconnect();
      markerByIdRef.current.clear();
      setMapReady(false);
      if (window.atenntoMap) {
        window.atenntoMap.remove();
        window.atenntoMap = null;
      }
      tileLayerRef.current = null;
      markersLayerRef.current = null;
      userLayerRef.current = null;
    };
  }, [requestUserLocation]);

  // 2. Cambiar capa Calles / Satélite o reintentar tiles cuando cambia modo/retry
  useEffect(() => {
    const map = window.atenntoMap;
    if (!map || !mapReady) return;
    if (
      currentLayerModeRef.current === mapLayer &&
      tileResilience.tileRetryKey === 0
    ) {
      return;
    }

    if (tileLayerRef.current) {
      map.removeLayer(tileLayerRef.current);
      tileLayerRef.current = null;
    }

    const nextTile = L.tileLayer(
      mapLayer === 'satellite' ? ESRI_SATELLITE_URL : OSM_STREETS_URL,
      {
        maxZoom: MAP_MAX_ZOOM,
        keepBuffer: 1,
        updateWhenIdle: true,
        updateWhenZooming: false,
        attribution:
          mapLayer === 'satellite'
            ? '© Esri World Imagery | ATENNTO Cisneros'
            : '© OpenStreetMap | ATENNTO Cisneros',
      },
    )
      .on('load', () => tileHandlersRef.current.onLoad())
      .on('tileerror', () => tileHandlersRef.current.onError())
      .addTo(map);
    nextTile.bringToBack();
    tileLayerRef.current = nextTile;
    currentLayerModeRef.current = mapLayer;
  }, [mapLayer, mapReady, tileResilience.tileRetryKey]);

  // 3. Pintar pines de comercios validados (hasta MAX_PUBLIC_MAP_PINS simultáneos) sin recrear el mapa
  useEffect(() => {
    const markersLayer = markersLayerRef.current;
    if (!markersLayer || !mapReady) return;

    markersLayer.clearLayers();
    markerByIdRef.current.clear();

    visibleMapBusinesses.forEach(({ biz, coords }) => {
      const planMeta = PLAN_VISUAL_META[biz.plan] ?? PLAN_VISUAL_META.vecino;
      const distKm = userLocation
        ? estimateRoadDistanceKm(userLocation, coords)
        : null;

      const marker = L.marker([coords.lat, coords.lng], {
        icon: getPublicBusinessPinIcon(biz.plan),
        zIndexOffset: planMeta.zOffset,
        title: biz.nombre,
      });

      marker.bindTooltip(
        biz.plan === 'padrino' ? `★ ${biz.nombre}` : biz.nombre,
        {
          direction: 'top',
          offset: [0, -28],
        },
      );

      marker.bindPopup(
        () =>
          buildBusinessPopupNode({
            biz,
            coords,
            ratings,
            distanceFromUserKm: distKm,
            onEnterLocal: (id) => onEnterLocalRef.current(id),
          }),
        {
          maxWidth: 296,
          minWidth: 268,
          closeButton: true,
        },
      );

      marker.addTo(markersLayer);
      markerByIdRef.current.set(biz.id, marker);
    });
  }, [visibleMapBusinesses, ratings, userLocation, mapReady]);

  // 4. Pin especial azul pulsante "Tú estás aquí" + círculo suave de precisión
  useEffect(() => {
    const userLayer = userLayerRef.current;
    if (!userLayer || !mapReady) return;
    userLayer.clearLayers();

    if (!userLocation) return;

    const accuracyRadius = Math.max(
      25,
      Math.min(userLocation.accuracy ?? 45, 280),
    );

    L.circle([userLocation.lat, userLocation.lng], {
      radius: accuracyRadius,
      color: '#2563EB',
      weight: 1.5,
      opacity: 0.55,
      fillColor: '#3B82F6',
      fillOpacity: 0.14,
    }).addTo(userLayer);

    L.marker([userLocation.lat, userLocation.lng], {
      icon: createPulsingUserLocationIcon(),
      zIndexOffset: 950,
    }).addTo(userLayer);
  }, [userLocation, mapReady]);

  const handleRecenterCisneros = useCallback(() => {
    const map = window.atenntoMap;
    if (!map) return;
    map.flyTo([CISNEROS_PARK_COORDS.lat, CISNEROS_PARK_COORDS.lng], 16, {
      duration: 0.55,
    });
  }, []);

  const handleFocusBusinessPin = useCallback(
    (biz: BusinessRecord, coords: { lat: number; lng: number }) => {
      const map = window.atenntoMap;
      const marker = markerByIdRef.current.get(biz.id);
      if (!map) return;
      map.flyTo([coords.lat, coords.lng], 17, { duration: 0.5 });
      if (marker) {
        if (openPopupTimerRef.current !== null) {
          window.clearTimeout(openPopupTimerRef.current);
        }
        openPopupTimerRef.current = window.setTimeout(() => {
          if (isMountedRef.current && window.atenntoMap) {
            marker.openPopup();
          }
        }, 420);
      }
    },
    [],
  );

  return (
    <section
      aria-label="Mapa interactivo de comercios en Cisneros"
      className="w-full bg-[#F8F9FA] pb-6"
    >
      {/* Encabezado sutil + buscador rápido + filtros por categoría */}
      <div className="bg-white border-b border-slate-200 px-4 sm:px-6 lg:px-8 py-3.5">
        <div className="max-w-7xl mx-auto space-y-3">
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
            <div className="flex items-start sm:items-center gap-3">
              <button
                type="button"
                onClick={onBackToDirectory}
                className="inline-flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-lg border border-slate-200 bg-[#F8F9FA] hover:bg-slate-100 text-xs font-semibold text-[#1D3557] shrink-0"
              >
                <ArrowLeft className="w-4 h-4" aria-hidden="true" />
                <span className="hidden sm:inline">Directorio</span>
              </button>
              <div>
                <h1 className="text-base sm:text-lg font-extrabold text-[#1D3557] leading-tight">
                  Explora Cisneros y sus comercios
                </h1>
                <p className="text-xs text-slate-500">
                  <span className="font-mono font-bold text-[#1B4332] tabular-nums">
                    {filteredBusinesses.length}
                  </span>{' '}
                  {filteredBusinesses.length === 1
                    ? 'comercio activo en el mapa'
                    : 'comercios activos en el mapa'}{' '}
                  · Toca cualquier pin para entrar al local o abrir Google Maps.
                </p>
              </div>
            </div>

            {/* Buscador rápido */}
            <div className="relative w-full md:w-80 shrink-0">
              <Search
                className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Buscar restaurante, hotel, tienda..."
                aria-label="Buscar comercio en el mapa"
                className="w-full pl-9 pr-8 py-2 rounded-lg border border-slate-300 bg-[#F8F9FA] focus:bg-white text-xs sm:text-sm text-[#1A1D20] placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#1B4332]/25 focus:border-[#1B4332]"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Limpiar búsqueda"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              )}
            </div>
          </div>

          {/* Filtros de categoría + leyenda de planes */}
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-2.5">
            <div className="relative min-w-0">
              <div
                role="tablist"
                aria-label="Filtrar comercios por categoría"
                className="flex items-center gap-1.5 overflow-x-auto pb-0.5 pr-8 scroll-smooth [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
              >
                {PUBLIC_MAP_CATEGORIES.map((cat) => {
                  const active = selectedCategory === cat.id;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setSelectedCategory(cat.id)}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors whitespace-nowrap shrink-0 min-h-[36px] ${
                        active
                          ? 'bg-[#6B1724] text-white border-[#6B1724]'
                          : 'bg-white text-slate-700 border-slate-200 hover:border-slate-300 hover:bg-slate-50'
                      }`}
                    >
                      <span>{cat.label}</span>
                      <span
                        className={`font-mono text-[11px] tabular-nums ${
                          active ? 'text-rose-100' : 'text-slate-400'
                        }`}
                      >
                        {categoryCounts[cat.id]}
                      </span>
                    </button>
                  );
                })}
              </div>
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-y-0 right-0 w-10 bg-gradient-to-l from-white via-white/85 to-transparent lg:hidden"
              />
            </div>

            {/* Leyenda visual por plan */}
            <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1 text-[11px] font-semibold text-slate-600">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-[#6B1724]" />
                <span>Vecino</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-[#1B4332]" />
                <span>Parcero</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-[#1D3557]" />
                <span>Socio</span>
              </span>
              <span className="inline-flex items-center gap-1 text-[#92400E]">
                <Sparkles className="w-3 h-3 text-amber-500" aria-hidden="true" />
                <span>Padrino</span>
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Contenedor del mapa aislado con stacking context propio (z-[1]) para no solapar header ni drawer */}
      <div className="max-w-7xl mx-auto px-0 sm:px-6 lg:px-8 sm:pt-4">
        <div className="relative isolate z-[1] w-full sm:rounded-2xl overflow-hidden border-y sm:border border-slate-200 bg-slate-200 shadow-sm">
          <MapSignalFallbackNotice
            isOffline={tileResilience.isOffline}
            tilesDegraded={tileResilience.tilesDegraded}
            zoneLabel="Cisneros"
            onRetry={tileResilience.retryTiles}
          />
          <div
            id="mapa-cisneros"
            ref={mapContainerRef}
            className="w-full h-[68dvh] sm:h-[70dvh] min-h-[440px] sm:min-h-[500px] z-0"
            aria-label="Mapa interactivo de Cisneros, Antioquia"
          />

          {/* Controles flotantes arriba a la derecha: Calles/Satélite + Parque Principal */}
          <div className="absolute top-3 right-3 z-10 flex flex-col sm:flex-row items-end sm:items-center gap-2">
            <div className="inline-flex rounded-lg border border-slate-300 bg-white/95 backdrop-blur-sm p-0.5 shadow-md">
              <button
                type="button"
                onClick={() => setMapLayer('streets')}
                className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
                  mapLayer === 'streets'
                    ? 'bg-[#1D3557] text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Layers className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Calles</span>
              </button>
              <button
                type="button"
                onClick={() => setMapLayer('satellite')}
                className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
                  mapLayer === 'satellite'
                    ? 'bg-[#1D3557] text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Compass className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Satélite</span>
              </button>
            </div>

            <button
              type="button"
              onClick={handleRecenterCisneros}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 bg-white/95 hover:bg-white text-xs font-semibold text-[#1D3557] shadow-md whitespace-nowrap"
            >
              <MapPin
                className="w-3.5 h-3.5 text-[#6B1724]"
                aria-hidden="true"
              />
              <span>Parque Principal</span>
            </button>
          </div>

          {/* Notificación suave de geolocalización */}
          {gpsFeedback && (
            <div
              role="status"
              className="absolute top-3 left-14 right-3 sm:right-auto sm:max-w-md z-10 flex items-center justify-between gap-2 rounded-lg bg-white/95 border border-slate-300 px-3.5 py-2 text-xs font-semibold text-[#1D3557] shadow-lg"
            >
              <span>{gpsFeedback}</span>
              <button
                type="button"
                onClick={() => setGpsFeedback(null)}
                aria-label="Cerrar aviso"
                className="text-slate-400 hover:text-slate-700 shrink-0"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          )}

          {/* Aviso si el filtro no encontró comercios */}
          {filteredBusinesses.length === 0 && (
            <div className="absolute inset-x-4 top-20 sm:left-1/2 sm:-translate-x-1/2 sm:inset-x-auto sm:w-96 z-10 rounded-xl bg-white/95 border border-slate-200 p-4 text-center shadow-lg space-y-2">
              <Store
                className="w-6 h-6 text-slate-400 mx-auto"
                aria-hidden="true"
              />
              <p className="text-xs font-bold text-[#1D3557]">
                No encontramos comercios con ese filtro en el mapa
              </p>
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setSelectedCategory('todos');
                }}
                className="inline-flex items-center justify-center px-3 py-1.5 rounded-lg bg-[#6B1724] text-white text-xs font-semibold hover:bg-[#58121D]"
              >
                Mostrar todos los comercios
              </button>
            </div>
          )}

          {/* Botón flotante destacado: Dónde estoy yo + cercanos */}
          <div className="absolute bottom-5 left-3 right-3 sm:left-4 sm:right-auto z-10 flex flex-col gap-2 pointer-events-none">
            <div className="flex items-center gap-2 pointer-events-auto">
              <button
                type="button"
                onClick={() => requestUserLocation(false)}
                disabled={locatingGps}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#1D3557] hover:bg-[#152842] disabled:opacity-75 text-white text-xs sm:text-sm font-bold shadow-xl border border-white/25 transition-colors min-h-[44px] whitespace-nowrap"
              >
                {locatingGps ? (
                  <Loader2
                    className="w-4 h-4 animate-spin shrink-0"
                    aria-hidden="true"
                  />
                ) : (
                  <Crosshair className="w-4 h-4 shrink-0" aria-hidden="true" />
                )}
                <span>
                  {locatingGps ? 'Buscando tu GPS...' : '📍 Dónde estoy yo'}
                </span>
              </button>
            </div>

            {userLocation && nearbyBusinesses.length > 0 && (
              <div className="pointer-events-auto w-full sm:w-96 bg-white/95 backdrop-blur-md border border-slate-200 rounded-xl p-3 shadow-xl space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-extrabold text-[#1D3557] inline-flex items-center gap-1.5">
                    <Navigation
                      className="w-3.5 h-3.5 text-blue-600"
                      aria-hidden="true"
                    />
                    <span>Comercios más cercanos a ti</span>
                  </p>
                  <button
                    type="button"
                    onClick={() => setUserLocation(null)}
                    aria-label="Ocultar cercanos"
                    className="text-slate-400 hover:text-slate-700"
                  >
                    <X className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>

                <div className="divide-y divide-slate-100 max-h-44 overflow-y-auto">
                  {nearbyBusinesses.map(({ biz, coords, distanceKm }) => (
                    <div
                      key={biz.id}
                      className="py-1.5 flex items-center justify-between gap-2"
                    >
                      <button
                        type="button"
                        onClick={() => handleFocusBusinessPin(biz, coords)}
                        className="text-left min-w-0 flex-1 hover:text-[#6B1724]"
                      >
                        <p className="text-xs font-bold text-[#1D3557] truncate">
                          {biz.plan === 'padrino' ? '★ ' : ''}
                          {biz.nombre}
                        </p>
                        <p className="text-[11px] text-slate-500 truncate">
                          {biz.categoria || biz.sector} ·{' '}
                          <span className="font-mono font-semibold text-[#1B4332] tabular-nums">
                            {distanceKm < 1
                              ? `${Math.round(distanceKm * 1000)} m`
                              : `${distanceKm.toFixed(1)} km`}
                          </span>
                        </p>
                      </button>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => onEnterLocal(biz.id)}
                          className="px-2.5 py-1 rounded-md bg-[#6B1724] hover:bg-[#58121D] text-white text-[11px] font-bold whitespace-nowrap"
                        >
                          Entrar al Local
                        </button>
                        <a
                          href={`https://www.google.com/maps/dir/?api=1&destination=${coords.lat},${coords.lng}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          title="Ruta en Google Maps"
                          aria-label={`Ruta en Google Maps a ${biz.nombre}`}
                          className="p-1.5 rounded-md border border-slate-200 bg-slate-50 hover:bg-slate-100 text-[#1D3557]"
                        >
                          <ExternalLink
                            className="w-3.5 h-3.5"
                            aria-hidden="true"
                          />
                        </a>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
