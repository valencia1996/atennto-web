import { useEffect, useMemo, useState } from 'react';
import L from 'leaflet';
import {
  CircleMarker,
  MapContainer,
  Marker,
  Polyline,
  Popup,
  TileLayer,
  Tooltip,
  useMap,
} from 'react-leaflet';
import {
  Calendar,
  ChevronLeft,
  ChevronRight,
  Clock,
  Compass,
  Download,
  History,
  Layers,
  MapPin,
  Navigation,
  RotateCcw,
  Route,
  Truck,
} from 'lucide-react';
import {
  CISNEROS_CENTER_COORDS,
  estimateRoadDistanceKm,
  getCourierNormalizedGpsPoints,
  toLocalDateIso,
  type CourierGpsPoint,
  type CourierRecord,
} from '../data/directory';
import {
  CISNEROS_NORDESTE_BOUNDS,
  ESRI_SATELLITE_URL,
  MAP_MAX_ZOOM,
  MAP_MIN_ZOOM,
  OSM_STREETS_URL,
  getTransportMeta,
  type BaseMapLayerMode,
} from '../utils/mapHelpers';
import {
  MapResizeController,
  createMapPinIcon,
} from './LiveOperationsMap';
import {
  MapSignalFallbackNotice,
  ensureSafeLeafletDefaultIcon,
  useTileResilience,
} from './mapResilience';

ensureSafeLeafletDefaultIcon();

interface CourierGpsHistoryPanelProps {
  couriers: CourierRecord[];
  initialCourierId?: string | null;
  onNotify?: (message: string) => void;
}

type DatePresetId = 'hoy' | '7d' | '30d' | 'todo';

interface EnrichedGpsPoint extends CourierGpsPoint {
  index: number;
  segmentKm: number;
  cumulativeKm: number;
}

function parseLocalDateBoundary(isoDate: string, endOfDay: boolean): number | null {
  if (!isoDate || !/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return null;
  const [y, m, d] = isoDate.split('-').map(Number);
  if (!y || !m || !d) return null;
  const dt = endOfDay
    ? new Date(y, m - 1, d, 23, 59, 59, 999)
    : new Date(y, m - 1, d, 0, 0, 0, 0);
  const ms = dt.getTime();
  return Number.isFinite(ms) ? ms : null;
}

function shiftDaysFromTodayIso(daysDelta: number): string {
  const dt = new Date();
  dt.setDate(dt.getDate() + daysDelta);
  return toLocalDateIso(dt.getTime());
}

function formatDurationSpan(ms: number): string {
  if (!Number.isFinite(ms) || ms <= 0) return '0 min';
  const totalMinutes = Math.round(ms / 60_000);
  if (totalMinutes < 1) {
    const secs = Math.max(1, Math.round(ms / 1000));
    return `${secs} s`;
  }
  const days = Math.floor(totalMinutes / (60 * 24));
  const hours = Math.floor((totalMinutes % (60 * 24)) / 60);
  const mins = totalMinutes % 60;
  if (days > 0) return `${days}d ${hours}h ${mins}m`;
  if (hours > 0) return `${hours}h ${mins}m`;
  return `${mins} min`;
}

function formatGpsTimestampFull(ts: number): string {
  return new Date(ts).toLocaleString('es-CO', {
    timeZone: 'America/Bogota',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

function formatGpsTimeShort(ts: number): string {
  return new Date(ts).toLocaleTimeString('es-CO', {
    timeZone: 'America/Bogota',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

function formatGpsDateShort(ts: number): string {
  return new Date(ts).toLocaleDateString('es-CO', {
    timeZone: 'America/Bogota',
    day: '2-digit',
    month: 'short',
  });
}

function escapeCsvCell(value: string | number | undefined): string {
  const str = value === undefined || value === null ? '' : String(value);
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function RouteHistoryCameraController({
  points,
  focusedPoint,
  fitTrigger,
}: {
  points: EnrichedGpsPoint[];
  focusedPoint: EnrichedGpsPoint | null;
  fitTrigger: number;
}) {
  const map = useMap();

  useEffect(() => {
    if (points.length === 0) {
      map.setView([CISNEROS_CENTER_COORDS.lat, CISNEROS_CENTER_COORDS.lng], 14, {
        animate: true,
      });
      return;
    }

    if (points.length === 1) {
      map.setView([points[0].lat, points[0].lng], 16, { animate: true });
      return;
    }

    const bounds = L.latLngBounds(points.map((pt) => [pt.lat, pt.lng] as [number, number]));
    if (bounds.isValid()) {
      map.fitBounds(bounds, {
        padding: [42, 42],
        maxZoom: 17,
        animate: true,
      });
    }
  }, [map, points, fitTrigger]);

  useEffect(() => {
    if (!focusedPoint) return;
    const currentZoom = map.getZoom();
    map.flyTo([focusedPoint.lat, focusedPoint.lng], Math.max(currentZoom, 16), {
      duration: 0.45,
    });
  }, [map, focusedPoint]);

  return null;
}

export function CourierGpsHistoryPanel({
  couriers,
  initialCourierId,
  onNotify,
}: CourierGpsHistoryPanelProps) {
  const [selectedCourierId, setSelectedCourierId] = useState<string>(() => {
    if (initialCourierId && couriers.some((c) => c.id === initialCourierId)) {
      return initialCourierId;
    }
    const withPoints = couriers.find(
      (c) => getCourierNormalizedGpsPoints(c).length > 0,
    );
    return withPoints?.id ?? couriers[0]?.id ?? '';
  });

  const [preset, setPreset] = useState<DatePresetId>('7d');
  const [startDate, setStartDate] = useState<string>(() =>
    shiftDaysFromTodayIso(-6),
  );
  const [endDate, setEndDate] = useState<string>(() =>
    toLocalDateIso(Date.now()),
  );
  const [mapLayer, setMapLayer] = useState<BaseMapLayerMode>('streets');
  const tileResilience = useTileResilience(mapLayer);
  const [focusedPointId, setFocusedPointId] = useState<string | null>(null);
  const [fitTrigger, setFitTrigger] = useState(0);

  // Sincronizar cuando el Superadmin salta desde el mapa en vivo hacia un mandadero específico
  useEffect(() => {
    if (initialCourierId && couriers.some((c) => c.id === initialCourierId)) {
      setSelectedCourierId(initialCourierId);
      setFocusedPointId(null);
      setFitTrigger((n) => n + 1);
    }
  }, [initialCourierId, couriers]);

  // Asegurar que siempre haya un mandadero válido seleccionado si cambia la lista
  useEffect(() => {
    if (couriers.length === 0) {
      if (selectedCourierId !== '') setSelectedCourierId('');
      return;
    }
    if (!couriers.some((c) => c.id === selectedCourierId)) {
      const withPoints = couriers.find(
        (c) => getCourierNormalizedGpsPoints(c).length > 0,
      );
      setSelectedCourierId(withPoints?.id ?? couriers[0].id);
    }
  }, [couriers, selectedCourierId]);

  const courierPointsCountMap = useMemo(() => {
    const map = new Map<string, number>();
    couriers.forEach((c) => {
      map.set(c.id, getCourierNormalizedGpsPoints(c).length);
    });
    return map;
  }, [couriers]);

  const selectedCourier = useMemo(
    () => couriers.find((c) => c.id === selectedCourierId) ?? null,
    [couriers, selectedCourierId],
  );

  const allCourierPoints = useMemo<CourierGpsPoint[]>(() => {
    if (!selectedCourier) return [];
    return getCourierNormalizedGpsPoints(selectedCourier);
  }, [selectedCourier]);

  const isInvalidDateRange = useMemo(() => {
    if (preset === 'todo') return false;
    const startMs = parseLocalDateBoundary(startDate, false);
    const endMs = parseLocalDateBoundary(endDate, true);
    if (startMs === null || endMs === null) return false;
    return startMs > endMs;
  }, [preset, startDate, endDate]);

  const filteredPoints = useMemo<EnrichedGpsPoint[]>(() => {
    if (!selectedCourier || isInvalidDateRange) return [];

    const startMs =
      preset === 'todo' ? null : parseLocalDateBoundary(startDate, false);
    const endMs =
      preset === 'todo' ? null : parseLocalDateBoundary(endDate, true);

    const inRange = allCourierPoints.filter((pt) => {
      if (startMs !== null && pt.gpsUpdatedAt < startMs) return false;
      if (endMs !== null && pt.gpsUpdatedAt > endMs) return false;
      return true;
    });

    let cumulative = 0;
    return inRange.map((pt, idx) => {
      let segmentKm = 0;
      if (idx > 0) {
        const prev = inRange[idx - 1];
        segmentKm = estimateRoadDistanceKm(
          { lat: prev.lat, lng: prev.lng },
          { lat: pt.lat, lng: pt.lng },
        );
        cumulative = Number((cumulative + segmentKm).toFixed(2));
      }
      return {
        ...pt,
        index: idx + 1,
        segmentKm,
        cumulativeKm: cumulative,
      };
    });
  }, [selectedCourier, allCourierPoints, preset, startDate, endDate, isInvalidDateRange]);

  // Limpiar punto enfocado si ya no pertenece al rango filtrado
  useEffect(() => {
    if (
      focusedPointId &&
      !filteredPoints.some((pt) => pt.id === focusedPointId)
    ) {
      setFocusedPointId(null);
    }
  }, [filteredPoints, focusedPointId]);

  const focusedPoint = useMemo(
    () => filteredPoints.find((pt) => pt.id === focusedPointId) ?? null,
    [filteredPoints, focusedPointId],
  );

  const focusedIdx = useMemo(
    () =>
      focusedPointId
        ? filteredPoints.findIndex((pt) => pt.id === focusedPointId)
        : -1,
    [filteredPoints, focusedPointId],
  );

  const polylinePositions = useMemo<[number, number][]>(
    () => filteredPoints.map((pt) => [pt.lat, pt.lng]),
    [filteredPoints],
  );

  const routeStats = useMemo(() => {
    const count = filteredPoints.length;
    const totalKm = count > 0 ? filteredPoints[count - 1].cumulativeKm : 0;
    const firstTs = count > 0 ? filteredPoints[0].gpsUpdatedAt : null;
    const lastTs = count > 0 ? filteredPoints[count - 1].gpsUpdatedAt : null;
    const durationMs =
      firstTs !== null && lastTs !== null ? Math.max(0, lastTs - firstTs) : 0;
    const milestoneCount = filteredPoints.filter(
      (pt) => pt.source === 'milestone' || Boolean(pt.orderCode),
    ).length;
    return {
      count,
      totalKm,
      firstTs,
      lastTs,
      durationMs,
      milestoneCount,
      gpsOnlyCount: count - milestoneCount,
    };
  }, [filteredPoints]);

  const startIcon = useMemo(
    () => createMapPinIcon('🟢', '#1B4332', '#ffffff', false, 34),
    [],
  );
  const endIcon = useMemo(
    () => createMapPinIcon('🏁', '#6B1724', '#ffffff', true, 36),
    [],
  );
  const singleIcon = useMemo(
    () => createMapPinIcon('📍', '#1D3557', '#ffffff', true, 36),
    [],
  );

  const applyPreset = (nextPreset: DatePresetId) => {
    setPreset(nextPreset);
    setFocusedPointId(null);
    const today = toLocalDateIso(Date.now());
    if (nextPreset === 'hoy') {
      setStartDate(today);
      setEndDate(today);
    } else if (nextPreset === '7d') {
      setStartDate(shiftDaysFromTodayIso(-6));
      setEndDate(today);
    } else if (nextPreset === '30d') {
      setStartDate(shiftDaysFromTodayIso(-29));
      setEndDate(today);
    } else {
      if (allCourierPoints.length > 0) {
        setStartDate(toLocalDateIso(allCourierPoints[0].gpsUpdatedAt));
        setEndDate(
          toLocalDateIso(
            allCourierPoints[allCourierPoints.length - 1].gpsUpdatedAt,
          ),
        );
      }
    }
    setFitTrigger((n) => n + 1);
  };

  const handleStepWaypoint = (delta: -1 | 1) => {
    if (filteredPoints.length === 0) return;
    if (focusedIdx === -1) {
      setFocusedPointId(
        delta === 1
          ? filteredPoints[0].id
          : filteredPoints[filteredPoints.length - 1].id,
      );
      return;
    }
    const nextIdx = Math.min(
      filteredPoints.length - 1,
      Math.max(0, focusedIdx + delta),
    );
    setFocusedPointId(filteredPoints[nextIdx].id);
  };

  const handleExportRouteCsv = () => {
    if (!selectedCourier || filteredPoints.length === 0) return;
    const headers = [
      'orden',
      'mandadero',
      'gpsUpdatedAt_epoch',
      'fecha_hora_local',
      'fecha_iso',
      'latitud',
      'longitud',
      'precision_m',
      'distancia_tramo_km',
      'distancia_acumulada_km',
      'origen',
      'orden_codigo',
      'etapa_ruta',
    ];
    const rows = filteredPoints.map((pt) => [
      pt.index,
      selectedCourier.nombre,
      pt.gpsUpdatedAt,
      formatGpsTimestampFull(pt.gpsUpdatedAt),
      new Date(pt.gpsUpdatedAt).toISOString(),
      pt.lat.toFixed(6),
      pt.lng.toFixed(6),
      pt.accuracy ?? '',
      pt.segmentKm.toFixed(2),
      pt.cumulativeKm.toFixed(2),
      pt.source === 'milestone' ? 'Hito de entrega' : 'GPS en vivo',
      pt.orderCode ?? '',
      pt.stage ?? '',
    ]);

    const csvBody = [
      headers.map(escapeCsvCell).join(','),
      ...rows.map((r) => r.map(escapeCsvCell).join(',')),
    ].join('\r\n');

    const blob = new Blob([`\uFEFF${csvBody}`], {
      type: 'text/csv;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const slug = selectedCourier.nombre
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '');
    const rangeTag =
      preset === 'todo' ? 'historico-completo' : `${startDate}-a-${endDate}`;
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `ruta-gps-${slug || selectedCourier.id}-${rangeTag}.csv`;
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
    URL.revokeObjectURL(url);

    onNotify?.(
      `CSV de ruta GPS exportado (${filteredPoints.length} puntos de ${selectedCourier.nombre}).`,
    );
  };

  const selectedTransport = selectedCourier
    ? getTransportMeta(selectedCourier.transportMode)
    : null;

  return (
    <section
      id="torre-historial-gps-mandadero"
      className="bg-white border border-slate-200 rounded-xl p-5 space-y-4"
    >
      {/* Encabezado y controles principales */}
      <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-3">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-[#6B1724] inline-flex items-center gap-1.5">
            <History className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Trazabilidad de recorridos · gpsUpdatedAt</span>
          </p>
          <h2 className="text-lg font-extrabold text-[#1D3557] mt-0.5">
            Historial de ubicaciones GPS por mandadero
          </h2>
          <p className="text-xs text-slate-600">
            Selecciona un mandadero y un rango de fechas para reconstruir su
            ruta cronológica en Leaflet usando las marcas de tiempo{' '}
            <code className="font-mono text-[11px] bg-slate-100 px-1 py-0.5 rounded text-[#1D3557]">
              gpsUpdatedAt
            </code>
            .
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div className="inline-flex rounded-lg border border-slate-300 bg-slate-50 p-0.5">
            <button
              type="button"
              onClick={() => setMapLayer('streets')}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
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
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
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
            onClick={() => {
              setFocusedPointId(null);
              setFitTrigger((n) => n + 1);
            }}
            disabled={filteredPoints.length === 0}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-50 text-xs font-semibold text-slate-700 whitespace-nowrap"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Encuadrar ruta</span>
          </button>

          <button
            type="button"
            onClick={handleExportRouteCsv}
            disabled={!selectedCourier || filteredPoints.length === 0}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#1B4332] hover:bg-[#143326] disabled:opacity-50 text-white text-xs font-bold whitespace-nowrap transition-colors"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Exportar ruta CSV</span>
          </button>
        </div>
      </div>

      {/* Barra de filtros: Mandadero + Rango de fechas + Presets */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 p-3.5 rounded-lg bg-[#F8F9FA] border border-slate-200">
        <div className="lg:col-span-4 space-y-1">
          <label
            htmlFor="gps-history-courier-select"
            className="text-[11px] font-bold uppercase tracking-wide text-slate-600 inline-flex items-center gap-1"
          >
            <Truck className="w-3.5 h-3.5 text-[#1B4332]" aria-hidden="true" />
            <span>Mandadero</span>
          </label>
          <select
            id="gps-history-courier-select"
            value={selectedCourierId}
            onChange={(e) => {
              setSelectedCourierId(e.target.value);
              setFocusedPointId(null);
              setFitTrigger((n) => n + 1);
            }}
            disabled={couriers.length === 0}
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-[#1D3557] focus:outline-none focus:ring-2 focus:ring-[#6B1724]/30 focus:border-[#6B1724]"
          >
            {couriers.length === 0 ? (
              <option value="">No hay mandaderos registrados</option>
            ) : (
              couriers.map((courier) => {
                const mode = getTransportMeta(courier.transportMode);
                const pts = courierPointsCountMap.get(courier.id) ?? 0;
                return (
                  <option key={courier.id} value={courier.id}>
                    {mode.emoji} {courier.nombre}
                    {courier.placa ? ` (${courier.placa})` : ''} · {pts}{' '}
                    {pts === 1 ? 'punto GPS' : 'puntos GPS'}
                  </option>
                );
              })
            )}
          </select>
        </div>

        <div className="lg:col-span-2 space-y-1">
          <label
            htmlFor="gps-history-start-date"
            className="text-[11px] font-bold uppercase tracking-wide text-slate-600 inline-flex items-center gap-1"
          >
            <Calendar className="w-3.5 h-3.5 text-[#6B1724]" aria-hidden="true" />
            <span>Desde</span>
          </label>
          <input
            id="gps-history-start-date"
            type="date"
            value={startDate}
            onChange={(e) => {
              setStartDate(e.target.value);
              setPreset('7d');
              setFocusedPointId(null);
            }}
            className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-mono text-slate-800 tabular-nums focus:outline-none focus:ring-2 focus:ring-[#6B1724]/30 focus:border-[#6B1724]"
          />
        </div>

        <div className="lg:col-span-2 space-y-1">
          <label
            htmlFor="gps-history-end-date"
            className="text-[11px] font-bold uppercase tracking-wide text-slate-600 inline-flex items-center gap-1"
          >
            <Calendar className="w-3.5 h-3.5 text-[#6B1724]" aria-hidden="true" />
            <span>Hasta</span>
          </label>
          <input
            id="gps-history-end-date"
            type="date"
            value={endDate}
            onChange={(e) => {
              setEndDate(e.target.value);
              setPreset('7d');
              setFocusedPointId(null);
            }}
            className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-mono text-slate-800 tabular-nums focus:outline-none focus:ring-2 focus:ring-[#6B1724]/30 focus:border-[#6B1724]"
          />
        </div>

        <div className="lg:col-span-4 space-y-1">
          <span className="text-[11px] font-bold uppercase tracking-wide text-slate-600 block">
            Rango rápido
          </span>
          <div className="grid grid-cols-4 gap-1.5">
            {(
              [
                { id: 'hoy', label: 'Hoy' },
                { id: '7d', label: '7 días' },
                { id: '30d', label: '30 días' },
                { id: 'todo', label: 'Todo' },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => applyPreset(item.id)}
                className={`px-2 py-2 rounded-lg text-xs font-semibold border transition-colors whitespace-nowrap ${
                  preset === item.id
                    ? 'bg-[#6B1724] text-white border-[#6B1724]'
                    : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {isInvalidDateRange && (
        <div
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-semibold text-red-700"
        >
          La fecha inicial (&ldquo;Desde&rdquo;) no puede ser posterior a la
          fecha final (&ldquo;Hasta&rdquo;). Ajusta el rango para trazar la ruta.
        </div>
      )}

      {/* Tarjetas de resumen del recorrido */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-lg border border-slate-200 bg-[#F8F9FA] p-3">
          <p className="text-[11px] font-semibold text-slate-500">
            Puntos GPS en rango
          </p>
          <p className="text-xl font-extrabold text-[#1D3557] font-mono tabular-nums mt-0.5">
            {routeStats.count}
          </p>
          <p className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
            {routeStats.gpsOnlyCount} señal GPS · {routeStats.milestoneCount}{' '}
            hitos
          </p>
        </div>

        <div className="rounded-lg border border-slate-200 bg-[#F8F9FA] p-3">
          <p className="text-[11px] font-semibold text-slate-500">
            Distancia estimada
          </p>
          <p className="text-xl font-extrabold text-[#1B4332] font-mono tabular-nums mt-0.5">
            {routeStats.totalKm.toFixed(2)} km
          </p>
          <p className="text-[11px] text-slate-500 mt-0.5">
            {selectedTransport
              ? `${selectedTransport.emoji} ${selectedTransport.label}`
              : 'Sin vehículo'}
          </p>
        </div>

        <div className="rounded-lg border border-slate-200 bg-[#F8F9FA] p-3">
          <p className="text-[11px] font-semibold text-slate-500">
            Duración trazada
          </p>
          <p className="text-xl font-extrabold text-[#6B1724] font-mono tabular-nums mt-0.5">
            {formatDurationSpan(routeStats.durationMs)}
          </p>
          <p className="text-[11px] text-slate-500 mt-0.5">
            Entre primer y último registro
          </p>
        </div>

        <div className="rounded-lg border border-slate-200 bg-[#F8F9FA] p-3">
          <p className="text-[11px] font-semibold text-slate-500">
            Ventana gpsUpdatedAt
          </p>
          <p className="text-xs font-bold text-[#1D3557] font-mono tabular-nums mt-1 truncate">
            {routeStats.firstTs
              ? `${formatGpsDateShort(routeStats.firstTs)} ${formatGpsTimeShort(routeStats.firstTs)}`
              : '—'}
          </p>
          <p className="text-xs font-bold text-slate-600 font-mono tabular-nums truncate">
            {routeStats.lastTs
              ? `→ ${formatGpsDateShort(routeStats.lastTs)} ${formatGpsTimeShort(routeStats.lastTs)}`
              : 'Sin registros en rango'}
          </p>
        </div>
      </div>

      {/* Mapa Leaflet + Línea de tiempo cronológica */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        <div className="xl:col-span-8 space-y-2">
          <div className="relative isolate z-[1] rounded-xl overflow-hidden border border-slate-300 bg-slate-100 h-[440px]">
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
              className="w-full h-full z-0"
            >
              <MapResizeController />
              <RouteHistoryCameraController
                points={filteredPoints}
                focusedPoint={focusedPoint}
                fitTrigger={fitTrigger}
              />

              <TileLayer
                key={`${mapLayer}-${tileResilience.tileRetryKey}`}
                url={
                  mapLayer === 'satellite'
                    ? ESRI_SATELLITE_URL
                    : OSM_STREETS_URL
                }
                attribution={
                  mapLayer === 'satellite'
                    ? 'Tiles &copy; Esri &mdash; World Imagery'
                    : '&copy; OpenStreetMap contributors'
                }
                maxZoom={MAP_MAX_ZOOM}
                keepBuffer={1}
                updateWhenIdle
                updateWhenZooming={false}
                eventHandlers={{
                  load: tileResilience.handleTileLoad,
                  tileerror: tileResilience.handleTileError,
                }}
              />

              {/* Polilínea cronológica de la ruta según gpsUpdatedAt */}
              {polylinePositions.length >= 2 && (
                <>
                  <Polyline
                    positions={polylinePositions}
                    pathOptions={{
                      color: '#ffffff',
                      weight: 7,
                      opacity: 0.78,
                      lineCap: 'round',
                      lineJoin: 'round',
                    }}
                  />
                  <Polyline
                    positions={polylinePositions}
                    pathOptions={{
                      color: '#6B1724',
                      weight: 4,
                      opacity: 0.95,
                      lineCap: 'round',
                      lineJoin: 'round',
                    }}
                  />
                </>
              )}

              {/* Puntos intermedios clicables */}
              {filteredPoints.map((pt, idx) => {
                const isFirst = idx === 0;
                const isLast = idx === filteredPoints.length - 1;
                const isSelected = pt.id === focusedPointId;
                const isMilestone =
                  pt.source === 'milestone' || Boolean(pt.orderCode);

                // Inicio y fin usan pines dedicados Marker; intermedios usan CircleMarker ligero
                if (isFirst || isLast) {
                  const icon =
                    filteredPoints.length === 1
                      ? singleIcon
                      : isFirst
                        ? startIcon
                        : endIcon;
                  const roleLabel =
                    filteredPoints.length === 1
                      ? 'Única ubicación registrada'
                      : isFirst
                        ? 'Inicio del recorrido'
                        : 'Última ubicación en rango';

                  return (
                    <Marker
                      key={pt.id}
                      position={[pt.lat, pt.lng]}
                      icon={icon}
                      eventHandlers={{
                        click: () => setFocusedPointId(pt.id),
                      }}
                    >
                      <Tooltip direction="top" offset={[0, -18]}>
                        <span className="font-mono text-[11px] font-semibold">
                          #{pt.index} · {formatGpsTimeShort(pt.gpsUpdatedAt)}
                        </span>
                      </Tooltip>
                      <Popup>
                        <div className="space-y-1 text-xs min-w-[205px]">
                          <p className="font-bold text-[#1D3557]">
                            #{pt.index} · {roleLabel}
                          </p>
                          <p className="font-mono text-[11px] text-slate-700">
                            {formatGpsTimestampFull(pt.gpsUpdatedAt)}
                          </p>
                          <p className="font-mono text-[11px] text-slate-500">
                            {pt.lat.toFixed(6)}, {pt.lng.toFixed(6)}
                            {pt.accuracy ? ` (±${pt.accuracy} m)` : ''}
                          </p>
                          {pt.orderCode && (
                            <p className="text-[11px] font-semibold text-[#6B1724]">
                              Orden {pt.orderCode}
                              {pt.stage ? ` · ${pt.stage}` : ''}
                            </p>
                          )}
                          <p className="text-[11px] font-semibold text-[#1B4332]">
                            Recorrido acumulado: {pt.cumulativeKm.toFixed(2)} km
                          </p>
                        </div>
                      </Popup>
                    </Marker>
                  );
                }

                return (
                  <CircleMarker
                    key={pt.id}
                    center={[pt.lat, pt.lng]}
                    radius={isSelected ? 9 : isMilestone ? 7 : 5}
                    pathOptions={{
                      color: isSelected ? '#1D3557' : '#ffffff',
                      weight: isSelected ? 3 : 2,
                      fillColor: isSelected
                        ? '#F59E0B'
                        : isMilestone
                          ? '#1B4332'
                          : '#6B1724',
                      fillOpacity: 0.95,
                    }}
                    eventHandlers={{
                      click: () => setFocusedPointId(pt.id),
                    }}
                  >
                    <Tooltip direction="top" offset={[0, -6]}>
                      <span className="font-mono text-[11px] font-semibold">
                        #{pt.index} · {formatGpsTimeShort(pt.gpsUpdatedAt)}
                        {pt.orderCode ? ` · ${pt.orderCode}` : ''}
                      </span>
                    </Tooltip>
                    <Popup>
                      <div className="space-y-1 text-xs min-w-[205px]">
                        <p className="font-bold text-[#1D3557]">
                          Punto #{pt.index} ·{' '}
                          {isMilestone ? 'Hito de entrega' : 'Registro GPS'}
                        </p>
                        <p className="font-mono text-[11px] text-slate-700">
                          {formatGpsTimestampFull(pt.gpsUpdatedAt)}
                        </p>
                        <p className="font-mono text-[11px] text-slate-500">
                          {pt.lat.toFixed(6)}, {pt.lng.toFixed(6)}
                          {pt.accuracy ? ` (±${pt.accuracy} m)` : ''}
                        </p>
                        {pt.orderCode && (
                          <p className="text-[11px] font-semibold text-[#6B1724]">
                            Orden {pt.orderCode}
                            {pt.stage ? ` · ${pt.stage}` : ''}
                          </p>
                        )}
                        <p className="text-[11px] text-slate-600">
                          Tramo: +{pt.segmentKm.toFixed(2)} km · Acumulado:{' '}
                          <strong className="text-[#1B4332]">
                            {pt.cumulativeKm.toFixed(2)} km
                          </strong>
                        </p>
                      </div>
                    </Popup>
                  </CircleMarker>
                );
              })}
            </MapContainer>

            {/* Leyenda discreta sobre el mapa */}
            <div className="pointer-events-none absolute bottom-3 left-3 z-10 flex flex-wrap items-center gap-2 rounded-lg bg-white/95 border border-slate-200 px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 shadow-sm">
              <span className="inline-flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-full bg-[#1B4332]" />
                <span>Inicio</span>
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-4 h-1 rounded-full bg-[#6B1724]" />
                <span>Ruta gpsUpdatedAt</span>
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-full bg-[#6B1724]" />
                <span>Punto / Fin</span>
              </span>
            </div>
          </div>
        </div>

        {/* Columna derecha: línea de tiempo cronológica interactiva */}
        <div className="xl:col-span-4 flex flex-col bg-[#F8F9FA] border border-slate-200 rounded-xl p-3 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-xs font-extrabold text-[#1D3557] uppercase tracking-wide inline-flex items-center gap-1.5">
                <Route className="w-3.5 h-3.5 text-[#6B1724]" aria-hidden="true" />
                <span>Bitácora cronológica</span>
              </h3>
              <p className="text-[11px] text-slate-500">
                Haz clic en un registro para ubicarlo en el mapa
              </p>
            </div>

            {filteredPoints.length > 0 && (
              <div className="inline-flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => handleStepWaypoint(-1)}
                  disabled={focusedIdx === 0}
                  title="Punto anterior"
                  aria-label="Punto anterior"
                  className="p-1.5 rounded-md border border-slate-300 bg-white hover:bg-slate-100 disabled:opacity-40 text-slate-700"
                >
                  <ChevronLeft className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => handleStepWaypoint(1)}
                  disabled={focusedIdx === filteredPoints.length - 1}
                  title="Siguiente punto"
                  aria-label="Siguiente punto"
                  className="p-1.5 rounded-md border border-slate-300 bg-white hover:bg-slate-100 disabled:opacity-40 text-slate-700"
                >
                  <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>
            )}
          </div>

          <div className="flex-1 max-h-[372px] overflow-y-auto divide-y divide-slate-200 bg-white border border-slate-200 rounded-lg">
            {!selectedCourier ? (
              <div className="p-6 text-center space-y-1.5">
                <Truck
                  className="w-6 h-6 text-slate-400 mx-auto"
                  aria-hidden="true"
                />
                <p className="text-xs font-bold text-[#1D3557]">
                  Sin mandaderos disponibles
                </p>
                <p className="text-[11px] text-slate-500">
                  Cuando registres mandaderos en la plataforma podrás auditar
                  sus recorridos históricos aquí.
                </p>
              </div>
            ) : filteredPoints.length === 0 ? (
              <div className="p-6 text-center space-y-2.5">
                <MapPin
                  className="w-6 h-6 text-slate-400 mx-auto"
                  aria-hidden="true"
                />
                <div className="space-y-1">
                  <p className="text-xs font-bold text-[#1D3557]">
                    Sin registros GPS en este rango
                  </p>
                  <p className="text-[11px] text-slate-500">
                    {allCourierPoints.length > 0
                      ? `${selectedCourier.nombre} tiene ${allCourierPoints.length} ${
                          allCourierPoints.length === 1
                            ? 'ubicación registrada'
                            : 'ubicaciones registradas'
                        } fuera de las fechas seleccionadas.`
                      : `Aún no se han guardado coordenadas gpsUpdatedAt para ${selectedCourier.nombre}. Los puntos se registran automáticamente cuando activa "En servicio" o reporta hitos de entrega.`}
                  </p>
                </div>
                {allCourierPoints.length > 0 && preset !== 'todo' && (
                  <button
                    type="button"
                    onClick={() => applyPreset('todo')}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#1D3557] hover:bg-[#152842] text-white text-xs font-semibold"
                  >
                    <Navigation className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Ver todo el historial ({allCourierPoints.length})</span>
                  </button>
                )}
              </div>
            ) : (
              filteredPoints.map((pt, idx) => {
                const isSelected = pt.id === focusedPointId;
                const isFirst = idx === 0;
                const isLast = idx === filteredPoints.length - 1;
                const isMilestone =
                  pt.source === 'milestone' || Boolean(pt.orderCode);

                return (
                  <button
                    key={pt.id}
                    type="button"
                    onClick={() => setFocusedPointId(pt.id)}
                    className={`w-full text-left p-2.5 space-y-1 transition-colors ${
                      isSelected
                        ? 'bg-amber-50/90 border-l-4 border-l-[#6B1724]'
                        : 'hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="inline-flex items-center gap-1.5 font-bold text-[#1D3557]">
                        <span
                          className={`inline-flex items-center justify-center min-w-[22px] h-[20px] px-1 rounded text-[10px] font-mono font-bold text-white tabular-nums ${
                            isFirst
                              ? 'bg-[#1B4332]'
                              : isLast
                                ? 'bg-[#6B1724]'
                                : 'bg-[#1D3557]'
                          }`}
                        >
                          #{pt.index}
                        </span>
                        <span className="font-mono text-[11px] tabular-nums">
                          {formatGpsTimeShort(pt.gpsUpdatedAt)}
                        </span>
                      </span>
                      <span className="font-mono text-[10px] text-slate-500 tabular-nums shrink-0 inline-flex items-center gap-1">
                        <Clock className="w-3 h-3" aria-hidden="true" />
                        <span>{formatGpsDateShort(pt.gpsUpdatedAt)}</span>
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-2 font-mono text-[10px] text-slate-600 tabular-nums">
                      <span>
                        {pt.lat.toFixed(5)}, {pt.lng.toFixed(5)}
                        {pt.accuracy ? ` · ±${pt.accuracy}m` : ''}
                      </span>
                      <span className="font-semibold text-[#1B4332] shrink-0">
                        {idx === 0
                          ? 'Inicio'
                          : `+${pt.segmentKm.toFixed(2)} km`}
                      </span>
                    </div>

                    {(isMilestone || isFirst || isLast) && (
                      <div className="flex flex-wrap items-center gap-1.5 pt-0.5 text-[10px]">
                        {pt.orderCode && (
                          <span className="font-mono font-bold text-[#6B1724] bg-rose-50 border border-rose-200 px-1.5 py-0.5 rounded">
                            {pt.orderCode}
                            {pt.stage ? ` · ${pt.stage}` : ''}
                          </span>
                        )}
                        {isFirst && filteredPoints.length > 1 && (
                          <span className="font-semibold text-[#1B4332]">
                            Punto de partida
                          </span>
                        )}
                        {isLast && filteredPoints.length > 1 && (
                          <span className="font-semibold text-[#6B1724]">
                            Fin ({pt.cumulativeKm.toFixed(2)} km)
                          </span>
                        )}
                      </div>
                    )}
                  </button>
                );
              })
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
