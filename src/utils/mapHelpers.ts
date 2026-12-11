import {
  CISNEROS_CENTER_COORDS,
  TRANSPORT_MODES,
  type BusinessRecord,
  type CourierRecord,
  type OrderRecord,
  type TransportModeId,
} from '../data/directory';

export type BaseMapLayerMode = 'streets' | 'satellite';

export const OSM_STREETS_URL =
  'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png';
export const ESRI_SATELLITE_URL =
  'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}';

/**
 * Límites geográficos seguros para Cisneros y el Nordeste antioqueño:
 * evita que el usuario arrastre o descargue tiles inútiles fuera de la región en 2G/3G.
 */
export const CISNEROS_NORDESTE_BOUNDS: [[number, number], [number, number]] = [
  [6.24, -75.44],
  [6.88, -74.72],
];

export const MAP_MIN_ZOOM = 12;
export const MAP_MAX_ZOOM = 18;

export interface LiveOrderRouteItem {
  order: OrderRecord;
  business: BusinessRecord;
  courier: CourierRecord | null;
}

export function getTransportMeta(mode?: TransportModeId) {
  return (
    TRANSPORT_MODES.find((m) => m.id === mode) ??
    TRANSPORT_MODES.find((m) => m.id === 'moto')!
  );
}

/**
 * Valida estrictamente un par lat/lng descartando null, undefined, "", NaN, (0,0) y rangos imposibles.
 */
export function parseSafeCoordinates(
  rawLat: unknown,
  rawLng: unknown,
  fallbackMapsQuery?: string,
): { lat: number; lng: number } | null {
  const parsePart = (val: unknown): number | null => {
    if (typeof val === 'number') {
      return Number.isFinite(val) ? val : null;
    }
    if (typeof val === 'string') {
      const trimmed = val.trim();
      if (!trimmed) return null;
      const num = Number(trimmed);
      return Number.isFinite(num) ? num : null;
    }
    return null;
  };

  const lat = parsePart(rawLat);
  const lng = parsePart(rawLng);
  if (
    lat !== null &&
    lng !== null &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180 &&
    (Math.abs(lat) > 0.01 || Math.abs(lng) > 0.01)
  ) {
    return { lat, lng };
  }

  if (typeof fallbackMapsQuery === 'string' && fallbackMapsQuery.trim()) {
    const match = fallbackMapsQuery
      .trim()
      .match(/^(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)$/);
    if (match) {
      const qLat = Number(match[1]);
      const qLng = Number(match[2]);
      if (
        Number.isFinite(qLat) &&
        Number.isFinite(qLng) &&
        qLat >= -90 &&
        qLat <= 90 &&
        qLng >= -180 &&
        qLng <= 180 &&
        (Math.abs(qLat) > 0.01 || Math.abs(qLng) > 0.01)
      ) {
        return { lat: qLat, lng: qLng };
      }
    }
  }

  return null;
}

/**
 * Parsea un input numérico de latitud o longitud evitando que cadena vacía "" evalúe a 0.
 */
export function parseCoordinateDraftInput(
  rawValue: string,
  fallback: number,
  axis: 'lat' | 'lng',
): number {
  const trimmed = rawValue.trim();
  if (!trimmed || trimmed === '-' || trimmed === '.' || trimmed === '-.') {
    return fallback;
  }
  const num = Number(trimmed);
  if (!Number.isFinite(num)) return fallback;
  if (axis === 'lat' && (num < -90 || num > 90 || Math.abs(num) < 0.01)) {
    return fallback;
  }
  if (axis === 'lng' && (num < -180 || num > 180 || Math.abs(num) < 0.01)) {
    return fallback;
  }
  return num;
}

export function isBusinessLocationCalibrated(business: BusinessRecord): boolean {
  const coords = parseSafeCoordinates(business.lat, business.lng);
  if (!coords) {
    return false;
  }
  const nearDefault =
    Math.abs(coords.lat - CISNEROS_CENTER_COORDS.lat) < 0.00005 &&
    Math.abs(coords.lng - CISNEROS_CENTER_COORDS.lng) < 0.00005;
  return !nearDefault;
}

export function getCourierEffectiveCoords(
  courier: CourierRecord,
  fallbackIndex = 0,
): { lat: number; lng: number } {
  const valid = parseSafeCoordinates(courier.lat, courier.lng);
  if (valid) {
    return valid;
  }
  const latOffset = ((fallbackIndex % 5) - 2) * 0.0011;
  const lngOffset = (fallbackIndex % 2 === 0 ? 1 : -1) * 0.0012;
  return {
    lat: Number((CISNEROS_CENTER_COORDS.lat + latOffset).toFixed(6)),
    lng: Number((CISNEROS_CENTER_COORDS.lng + lngOffset).toFixed(6)),
  };
}
