import { useCallback, useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { RefreshCw, WifiOff } from 'lucide-react';

let defaultIconPatched = false;

/**
 * Parchea L.Icon.Default con un SVG inline data-URI para que NINGÚN marcador
 * intente cargar rutas relativas rotas (marker-icon.png / marker-shadow.png)
 * tras npm run build.
 */
export function ensureSafeLeafletDefaultIcon(): void {
  if (defaultIconPatched) return;
  defaultIconPatched = true;

  const inlinePinSvg = `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="28" height="38" viewBox="0 0 28 38"><path d="M14 1C6.82 1 1 6.82 1 14c0 9.75 13 23 13 23s13-13.25 13-23C27 6.82 21.18 1 14 1z" fill="#6B1724" stroke="#ffffff" stroke-width="2"/><circle cx="14" cy="14" r="4.5" fill="#ffffff"/></svg>',
  )}`;

  const emptyShadowSvg = `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="1" height="1"/>',
  )}`;

  L.Icon.Default.mergeOptions({
    iconUrl: inlinePinSvg,
    iconRetinaUrl: inlinePinSvg,
    shadowUrl: emptyShadowSvg,
    iconSize: [28, 38],
    iconAnchor: [14, 38],
    popupAnchor: [0, -34],
    shadowSize: [1, 1],
  });
}

// Ejecutar parche inmediatamente al cargar el chunk lazy de Leaflet
ensureSafeLeafletDefaultIcon();

export interface TileFallbackState {
  isOffline: boolean;
  tilesDegraded: boolean;
  hasLoadedAnyTile: boolean;
  tileRetryKey: number;
  handleTileLoad: () => void;
  handleTileError: () => void;
  retryTiles: () => void;
}

/**
 * Detecta desconexión o demora/error al descargar tiles (señal rural 2G/3G u offline)
 * sin bloquear el mapa ni el pin manual.
 */
export function useTileResilience(layerKey: string): TileFallbackState {
  const [isOffline, setIsOffline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? !navigator.onLine : false,
  );
  const [hasLoadedAnyTile, setHasLoadedAnyTile] = useState(false);
  const [tilesDegraded, setTilesDegraded] = useState(false);
  const [tileRetryKey, setTileRetryKey] = useState(0);
  const errorCountRef = useRef(0);
  const loadedRef = useRef(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onOnline = () => {
      setIsOffline(false);
      setTilesDegraded(false);
      errorCountRef.current = 0;
      setTileRetryKey((k) => k + 1);
    };
    const onOffline = () => {
      setIsOffline(true);
      setTilesDegraded(true);
    };
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  useEffect(() => {
    errorCountRef.current = 0;
    loadedRef.current = false;
    setHasLoadedAnyTile(false);
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setIsOffline(true);
      setTilesDegraded(true);
      return;
    }
    setTilesDegraded(false);

    const slowTimer = window.setTimeout(() => {
      if (!loadedRef.current) {
        setTilesDegraded(true);
      }
    }, 4500);

    return () => {
      window.clearTimeout(slowTimer);
    };
  }, [layerKey, tileRetryKey]);

  const handleTileLoad = useCallback(() => {
    loadedRef.current = true;
    errorCountRef.current = 0;
    setHasLoadedAnyTile(true);
    setTilesDegraded(false);
  }, []);

  const handleTileError = useCallback(() => {
    errorCountRef.current += 1;
    if (!loadedRef.current || errorCountRef.current >= 3) {
      setTilesDegraded(true);
    }
  }, []);

  const retryTiles = useCallback(() => {
    errorCountRef.current = 0;
    loadedRef.current = false;
    setTilesDegraded(false);
    setTileRetryKey((k) => k + 1);
  }, []);

  return {
    isOffline,
    tilesDegraded,
    hasLoadedAnyTile,
    tileRetryKey,
    handleTileLoad,
    handleTileError,
    retryTiles,
  };
}

interface MapSignalFallbackNoticeProps {
  isOffline: boolean;
  tilesDegraded: boolean;
  zoneLabel?: string;
  onRetry?: () => void;
}

/**
 * Aviso discreto sobre la retícula cuando el mapa está offline o con señal muy débil.
 * Mantiene el pin 100% operativo sobre las coordenadas base.
 */
export function MapSignalFallbackNotice({
  isOffline,
  tilesDegraded,
  zoneLabel,
  onRetry,
}: MapSignalFallbackNoticeProps) {
  if (!isOffline && !tilesDegraded) return null;

  return (
    <div
      role="status"
      className="pointer-events-auto absolute top-2 left-2 right-2 sm:right-auto sm:max-w-xs z-[400] flex items-center justify-between gap-2 rounded-lg bg-white/95 border border-slate-300 px-2.5 py-1.5 text-[11px] font-semibold text-[#1D3557] shadow-sm"
    >
      <span className="inline-flex items-center gap-1.5 min-w-0">
        <WifiOff className="w-3.5 h-3.5 text-amber-700 shrink-0" aria-hidden="true" />
        <span className="truncate">
          {isOffline
            ? `Sin conexión · Pin activo${zoneLabel ? ` (${zoneLabel})` : ''}`
            : `Señal débil · Mapa en retícula${zoneLabel ? ` (${zoneLabel})` : ''}`}
        </span>
      </span>
      {!isOffline && onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-slate-300 bg-slate-50 hover:bg-slate-100 text-[10px] font-bold text-[#1D3557] shrink-0"
        >
          <RefreshCw className="w-3 h-3" aria-hidden="true" />
          <span>Reintentar</span>
        </button>
      )}
    </div>
  );
}
