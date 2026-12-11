import { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Compass,
  ExternalLink,
  Flame,
  Layers,
  LocateFixed,
  MapPin,
  Navigation,
  Save,
  Search,
  Truck,
} from 'lucide-react';
import {
  CISNEROS_CENTER_COORDS,
  MACRO_SECTORS,
  buildGoogleMapsDirectionsUrl,
  getBusinessCoordinates,
  isCourierOperational,
  type BusinessRecord,
  type CourierRecord,
  type MacroSector,
  type OrderRecord,
} from '../data/directory';
import {
  isBusinessLocationCalibrated,
  parseCoordinateDraftInput,
} from '../utils/mapHelpers';
import { LazySuperadminBusinessesMap } from './LazyLeafletMaps';

interface BusinessLocationCalibratorProps {
  businesses: BusinessRecord[];
  couriers: CourierRecord[];
  orders: OrderRecord[];
  initialBusinessId?: string | null;
  onSaveBusinessLocation: (updated: BusinessRecord) => void;
  onNotify: (message: string) => void;
}

type CalibrationFilter = 'todos' | 'pendientes' | 'calibrados' | 'activos';

export function BusinessLocationCalibrator({
  businesses,
  couriers,
  orders,
  initialBusinessId = null,
  onSaveBusinessLocation,
  onNotify,
}: BusinessLocationCalibratorProps) {
  const [search, setSearch] = useState('');
  const [sectorFilter, setSectorFilter] = useState<'Todos' | MacroSector>(
    'Todos',
  );
  const [calFilter, setCalFilter] = useState<CalibrationFilter>('todos');
  const [mapLayer, setMapLayer] = useState<'streets' | 'satellite'>('satellite');
  const [showActiveCouriers, setShowActiveCouriers] = useState(true);

  const [selectedId, setSelectedId] = useState<string>(
    () => initialBusinessId || businesses[0]?.id || '',
  );
  const [draftAddress, setDraftAddress] = useState('');
  const [draftLat, setDraftLat] = useState(String(CISNEROS_CENTER_COORDS.lat));
  const [draftLng, setDraftLng] = useState(String(CISNEROS_CENTER_COORDS.lng));
  const [gpsStatus, setGpsStatus] = useState<string | null>(null);
  const [locatingGps, setLocatingGps] = useState(false);

  useEffect(() => {
    if (initialBusinessId && businesses.some((b) => b.id === initialBusinessId)) {
      setSelectedId(initialBusinessId);
    }
  }, [initialBusinessId, businesses]);

  const activeOrderCountsByBusiness = useMemo(() => {
    const counts: Record<string, number> = {};
    orders.forEach((o) => {
      if (o.status !== 'Entregado' && !o.cancelledByAdmin) {
        counts[o.businessId] = (counts[o.businessId] ?? 0) + 1;
      }
    });
    return counts;
  }, [orders]);

  const activeCouriers = useMemo(
    () => couriers.filter((c) => c.inService && isCourierOperational(c)),
    [couriers],
  );

  const calibratedCount = useMemo(
    () => businesses.filter((b) => isBusinessLocationCalibrated(b)).length,
    [businesses],
  );

  const activeBizCount = useMemo(
    () => Object.keys(activeOrderCountsByBusiness).length,
    [activeOrderCountsByBusiness],
  );

  const selectedBusiness = useMemo(
    () =>
      businesses.find((b) => b.id === selectedId) ?? businesses[0] ?? null,
    [businesses, selectedId],
  );

  useEffect(() => {
    if (!selectedBusiness) return;
    const coords = getBusinessCoordinates(selectedBusiness);
    setDraftAddress(selectedBusiness.direccion);
    setDraftLat(coords.lat.toFixed(6));
    setDraftLng(coords.lng.toFixed(6));
    setGpsStatus(null);
  }, [selectedBusiness?.id]);

  const filteredBusinesses = useMemo(() => {
    const q = search.trim().toLowerCase();
    return businesses.filter((b) => {
      const calibrated = isBusinessLocationCalibrated(b);
      const hasActiveOrder = (activeOrderCountsByBusiness[b.id] ?? 0) > 0;
      if (calFilter === 'pendientes' && calibrated) return false;
      if (calFilter === 'calibrados' && !calibrated) return false;
      if (calFilter === 'activos' && !hasActiveOrder) return false;
      if (sectorFilter !== 'Todos' && b.sector !== sectorFilter) return false;
      if (!q) return true;
      return (
        b.nombre.toLowerCase().includes(q) ||
        b.direccion.toLowerCase().includes(q) ||
        (b.categoria ?? '').toLowerCase().includes(q)
      );
    });
  }, [
    businesses,
    search,
    sectorFilter,
    calFilter,
    activeOrderCountsByBusiness,
  ]);

  const effectiveCoords = useMemo(
    () => ({
      lat: parseCoordinateDraftInput(
        draftLat,
        CISNEROS_CENTER_COORDS.lat,
        'lat',
      ),
      lng: parseCoordinateDraftInput(
        draftLng,
        CISNEROS_CENTER_COORDS.lng,
        'lng',
      ),
    }),
    [draftLat, draftLng],
  );

  const handleUseCurrentGps = () => {
    setGpsStatus(null);
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setGpsStatus(
        'Tu navegador no soporta geolocalización GPS. Arrastra el pin en el mapa satelital.',
      );
      return;
    }
    setLocatingGps(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setDraftLat(pos.coords.latitude.toFixed(6));
        setDraftLng(pos.coords.longitude.toFixed(6));
        setGpsStatus(
          `GPS real capturado (±${Math.round(pos.coords.accuracy)} m). Revisa el pin y guarda.`,
        );
        setLocatingGps(false);
      },
      () => {
        setGpsStatus(
          'No se pudo leer el GPS del dispositivo. Activa el permiso de ubicación o ajusta el pin manualmente.',
        );
        setLocatingGps(false);
      },
      { enableHighAccuracy: true, timeout: 6500, maximumAge: 30000 },
    );
  };

  const commitSave = (jumpToNextUncalibrated: boolean) => {
    if (!selectedBusiness) return;
    const lat = Number(draftLat);
    const lng = Number(draftLng);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
      setGpsStatus('Ingresa coordenadas válidas de latitud y longitud.');
      return;
    }

    const fixedLat = Number(lat.toFixed(6));
    const fixedLng = Number(lng.toFixed(6));
    const updated: BusinessRecord = {
      ...selectedBusiness,
      direccion: draftAddress.trim() || selectedBusiness.direccion,
      lat: fixedLat,
      lng: fixedLng,
    };
    onSaveBusinessLocation(updated);
    onNotify(
      `Ubicación real guardada para "${updated.nombre}" (${fixedLat.toFixed(5)}, ${fixedLng.toFixed(5)}).`,
    );

    if (jumpToNextUncalibrated) {
      const nextPending = businesses.find(
        (b) => b.id !== selectedBusiness.id && !isBusinessLocationCalibrated(b),
      );
      if (nextPending) {
        setSelectedId(nextPending.id);
      } else {
        setGpsStatus('Todos los comercios del listado ya están calibrados.');
      }
    }
  };

  const progressPct =
    businesses.length > 0
      ? Math.round((calibratedCount / businesses.length) * 100)
      : 0;

  return (
    <section className="space-y-5">
      {/* Cabecera de Torre de Control: Mapa en Vivo + Progreso de Calibración */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="font-display text-xl font-bold text-[#1D3557]">
              Mapa Real de Cisneros · Calibración de Comercios y Calor en Vivo
            </h2>
            <p className="text-xs sm:text-sm text-slate-600">
              Arrastra el pin vinotinto o haz clic sobre el techo real en vista
              Satélite para fijar la ubicación exacta de cada negocio. También
              monitorea mandaderos activos y comercios con pedidos en curso.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <div className="inline-flex rounded-lg border border-slate-300 overflow-hidden bg-white">
              <button
                type="button"
                onClick={() => setMapLayer('streets')}
                className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold transition-colors ${
                  mapLayer === 'streets'
                    ? 'bg-[#1D3557] text-white'
                    : 'text-slate-700 hover:bg-slate-100'
                }`}
              >
                <Layers className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Calles (OSM)</span>
              </button>
              <button
                type="button"
                onClick={() => setMapLayer('satellite')}
                className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold border-l border-slate-300 transition-colors ${
                  mapLayer === 'satellite'
                    ? 'bg-[#6B1724] text-white'
                    : 'text-slate-700 hover:bg-slate-100'
                }`}
              >
                <Compass className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Satélite real</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => setShowActiveCouriers((v) => !v)}
              aria-pressed={showActiveCouriers}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border text-xs font-semibold transition-colors ${
                showActiveCouriers
                  ? 'bg-[#1B4332] text-white border-[#1B4332]'
                  : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
              }`}
            >
              <Truck className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Mandaderos en vivo ({activeCouriers.length})</span>
            </button>
          </div>
        </div>

        {/* Indicadores rápidos */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="rounded-xl border border-slate-200 bg-[#F8F9FA] p-3.5 flex items-center justify-between gap-3">
            <div>
              <p className="text-[11px] font-semibold text-slate-500">
                Comercios calibrados en sitio real
              </p>
              <p className="font-mono text-lg font-bold text-[#1B4332] tabular-nums">
                {calibratedCount} / {businesses.length} ({progressPct}%)
              </p>
            </div>
            <CheckCircle2
              className="w-5 h-5 text-[#1B4332] shrink-0"
              aria-hidden="true"
            />
          </div>

          <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-3.5 flex items-center justify-between gap-3">
            <div>
              <p className="text-[11px] font-semibold text-[#1B4332]">
                Mandaderos activos en Cisneros
              </p>
              <p className="font-mono text-lg font-bold text-[#1B4332] tabular-nums">
                {activeCouriers.length} en servicio
              </p>
            </div>
            <Navigation
              className="w-5 h-5 text-[#1B4332] shrink-0"
              aria-hidden="true"
            />
          </div>

          <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3.5 flex items-center justify-between gap-3">
            <div>
              <p className="text-[11px] font-semibold text-amber-900">
                Comercios con pedidos en curso
              </p>
              <p className="font-mono text-lg font-bold text-amber-800 tabular-nums">
                {activeBizCount} activos ahora
              </p>
            </div>
            <Flame
              className="w-5 h-5 text-amber-600 shrink-0"
              aria-hidden="true"
            />
          </div>
        </div>
      </div>

      {/* Layout principal: Lista izquierda + Mapa y Ficha de Calibración derecha */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Columna izquierda: selector de comercios */}
        <div className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-4 space-y-3">
          <div className="relative">
            <Search
              className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2"
              aria-hidden="true"
            />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar comercio o dirección..."
              className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-300 text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-[#6B1724]"
            />
          </div>

          <div className="grid grid-cols-2 gap-1.5 text-[11px]">
            {(
              [
                { id: 'todos', label: `Todos (${businesses.length})` },
                {
                  id: 'pendientes',
                  label: `Sin calibrar (${businesses.length - calibratedCount})`,
                },
                { id: 'calibrados', label: `Calibrados (${calibratedCount})` },
                { id: 'activos', label: `Con pedidos (${activeBizCount})` },
              ] as Array<{ id: CalibrationFilter; label: string }>
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setCalFilter(opt.id)}
                className={`px-2.5 py-1.5 rounded-lg border font-semibold transition-colors ${
                  calFilter === opt.id
                    ? 'bg-[#1D3557] text-white border-[#1D3557]'
                    : 'bg-[#F8F9FA] text-slate-700 border-slate-200 hover:bg-slate-100'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <select
            value={sectorFilter}
            onChange={(e) =>
              setSectorFilter(e.target.value as 'Todos' | MacroSector)
            }
            aria-label="Filtrar comercios por sector"
            className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs bg-white text-[#1D3557] font-semibold"
          >
            <option value="Todos">Todos los sectores</option>
            {MACRO_SECTORS.filter((s) => s.id !== 'Todos').map((s) => (
              <option key={s.id} value={s.id}>
                {s.label}
              </option>
            ))}
          </select>

          <div className="max-h-[460px] overflow-y-auto divide-y divide-slate-100 border border-slate-200 rounded-lg">
            {filteredBusinesses.length === 0 ? (
              <p className="p-4 text-xs text-slate-500 text-center">
                No hay comercios que coincidan con este filtro.
              </p>
            ) : (
              filteredBusinesses.map((biz) => {
                const isSelected = biz.id === selectedBusiness?.id;
                const calibrated = isBusinessLocationCalibrated(biz);
                const activeCount = activeOrderCountsByBusiness[biz.id] ?? 0;

                return (
                  <button
                    key={biz.id}
                    type="button"
                    onClick={() => setSelectedId(biz.id)}
                    className={`w-full text-left px-3 py-2.5 transition-colors space-y-0.5 ${
                      isSelected
                        ? 'bg-[#6B1724]/10 border-l-4 border-[#6B1724]'
                        : 'hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-[#1D3557] truncate">
                        {biz.nombre}
                      </span>
                      <span
                        className={`text-[10px] font-bold px-1.5 py-0.5 rounded shrink-0 ${
                          activeCount > 0
                            ? 'bg-amber-100 text-amber-900'
                            : calibrated
                              ? 'bg-emerald-100 text-[#1B4332]'
                              : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        {activeCount > 0
                          ? `🔥 ${activeCount}`
                          : calibrated
                            ? 'Calibrado'
                            : 'Base'}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 truncate">
                      {biz.direccion}
                    </p>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Columna derecha: Mapa + controles de ajuste fino */}
        <div className="lg:col-span-8 space-y-4">
          <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600">
              <div className="flex flex-wrap items-center gap-3">
                <span className="inline-flex items-center gap-1 font-semibold text-[#6B1724]">
                  <span aria-hidden="true">📍</span> Comercio seleccionado
                  (arrastrable)
                </span>
                <span className="inline-flex items-center gap-1 font-semibold text-[#1B4332]">
                  <span aria-hidden="true">🏪</span> Calibrado
                </span>
                <span className="inline-flex items-center gap-1 font-semibold text-amber-800">
                  <span aria-hidden="true">🔥</span> Pedido en curso
                </span>
                <span className="inline-flex items-center gap-1 font-semibold text-[#1D3557]">
                  <span aria-hidden="true">🛵</span> Mandadero en vivo
                </span>
              </div>
              <span className="font-mono text-[11px] text-slate-500">
                Clic en el mapa = mover pin
              </span>
            </div>

            <LazySuperadminBusinessesMap
              businesses={businesses}
              couriers={couriers}
              activeOrderCountsByBusiness={activeOrderCountsByBusiness}
              selectedBusinessId={selectedBusiness?.id ?? null}
              selectedCoords={effectiveCoords}
              showActiveCouriers={showActiveCouriers}
              mapLayer={mapLayer}
              onSelectBusiness={(id) => setSelectedId(id)}
              onMoveSelectedCoords={(lat, lng) => {
                setDraftLat(lat.toFixed(6));
                setDraftLng(lng.toFixed(6));
              }}
            />
          </div>

          {selectedBusiness && (
            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-3">
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wide text-[#6B1724]">
                    Ajuste manual en sitio real
                  </p>
                  <h3 className="font-display text-lg font-bold text-[#1D3557]">
                    {selectedBusiness.nombre}
                  </h3>
                  <p className="text-xs text-slate-500">
                    {selectedBusiness.sector} · {selectedBusiness.categoria}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={locatingGps}
                    onClick={handleUseCurrentGps}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#1B4332] hover:bg-[#143325] text-white text-xs font-semibold min-h-[38px] disabled:opacity-60"
                  >
                    <LocateFixed className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>
                      {locatingGps
                        ? 'Leyendo GPS...'
                        : 'Usar mi GPS actual (estoy en el local)'}
                    </span>
                  </button>

                  <a
                    href={buildGoogleMapsDirectionsUrl(
                      effectiveCoords.lat,
                      effectiveCoords.lng,
                    )}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 px-3 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-xs font-semibold text-[#1D3557] min-h-[38px]"
                  >
                    <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Ver en Google Maps</span>
                  </a>
                </div>
              </div>

              {gpsStatus && (
                <p className="text-xs font-semibold text-[#1B4332] bg-emerald-50 border border-[#1B4332]/25 rounded-lg px-3 py-2">
                  {gpsStatus}
                </p>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-3 space-y-1">
                  <label className="block text-xs font-semibold text-[#1D3557]">
                    Dirección / Referencia física real en Cisneros
                  </label>
                  <div className="relative">
                    <MapPin
                      className="w-4 h-4 text-[#6B1724] absolute left-3 top-1/2 -translate-y-1/2"
                      aria-hidden="true"
                    />
                    <input
                      type="text"
                      value={draftAddress}
                      onChange={(e) => setDraftAddress(e.target.value)}
                      className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-300 text-sm"
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-[#1D3557]">
                    Latitud real
                  </label>
                  <input
                    type="number"
                    step="0.000001"
                    value={draftLat}
                    onChange={(e) => setDraftLat(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 font-mono text-xs tabular-nums"
                  />
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-[#1D3557]">
                    Longitud real
                  </label>
                  <input
                    type="number"
                    step="0.000001"
                    value={draftLng}
                    onChange={(e) => setDraftLng(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 font-mono text-xs tabular-nums"
                  />
                </div>

                <div className="flex items-end">
                  <button
                    type="button"
                    onClick={() => {
                      setDraftLat(CISNEROS_CENTER_COORDS.lat.toFixed(6));
                      setDraftLng(CISNEROS_CENTER_COORDS.lng.toFixed(6));
                    }}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-[#F8F9FA] hover:bg-slate-100 text-xs font-semibold text-[#1D3557] min-h-[38px]"
                  >
                    Centrar en Cisneros
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => commitSave(false)}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-[#6B1724] hover:bg-[#58121D] text-white text-xs sm:text-sm font-semibold min-h-[42px]"
                >
                  <Save className="w-4 h-4" aria-hidden="true" />
                  <span>Guardar ubicación real</span>
                </button>
                <button
                  type="button"
                  onClick={() => commitSave(true)}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-[#1D3557] hover:bg-[#162944] text-white text-xs sm:text-sm font-semibold min-h-[42px]"
                >
                  <span>Guardar y siguiente sin calibrar</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
