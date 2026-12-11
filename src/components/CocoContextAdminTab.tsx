import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  BookOpen,
  CalendarClock,
  CheckCircle2,
  RefreshCw,
  Save,
  Sparkles,
} from 'lucide-react';
import {
  apiFetchAdminCocoContext,
  apiSaveAdminCocoContext,
  type CocoOfficialContext,
} from '../utils/apiClient';

interface CocoContextAdminTabProps {
  onNotify?: (message: string) => void;
}

const DEFAULT_HISTORY_MAX = 2500;
const DEFAULT_NEWS_MAX = 1500;
const OPTIMAL_HISTORY_CHARS = 1800;
const OPTIMAL_NEWS_CHARS = 1000;

function formatColombiaUpdatedAt(iso?: string | null): string | null {
  if (!iso) return null;
  const parsed = Date.parse(iso);
  if (!Number.isFinite(parsed)) return null;
  try {
    return new Intl.DateTimeFormat('es-CO', {
      timeZone: 'America/Bogota',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    }).format(new Date(parsed));
  } catch {
    return iso;
  }
}

export function CocoContextAdminTab({ onNotify }: CocoContextAdminTabProps) {
  const [historyTourism, setHistoryTourism] = useState('');
  const [newsEvents, setNewsEvents] = useState('');
  const [historyMaxChars, setHistoryMaxChars] = useState(DEFAULT_HISTORY_MAX);
  const [newsMaxChars, setNewsMaxChars] = useState(DEFAULT_NEWS_MAX);
  const [lastSaved, setLastSaved] = useState<CocoOfficialContext | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const loadContext = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const res = await apiFetchAdminCocoContext();
      if (!res.ok) {
        setError(
          res.error ||
            'No fue posible cargar el contexto oficial de COCO desde SQLite.',
        );
        return;
      }
      const ctx = res.context ?? {
        historyTourism: '',
        newsEvents: '',
        updatedAt: null,
        updatedBy: null,
      };
      setHistoryTourism(ctx.historyTourism ?? '');
      setNewsEvents(ctx.newsEvents ?? '');
      setLastSaved(ctx);
      if (res.limits?.historyTourismMaxChars) {
        setHistoryMaxChars(res.limits.historyTourismMaxChars);
      }
      if (res.limits?.newsEventsMaxChars) {
        setNewsMaxChars(res.limits.newsEventsMaxChars);
      }
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadContext();
  }, [loadContext]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (isSaving) return;
    setError(null);
    setSuccessMsg(null);
    setIsSaving(true);
    try {
      const res = await apiSaveAdminCocoContext({
        historyTourism,
        newsEvents,
      });
      if (!res.ok || res.status !== 200) {
        setError(
          res.error ||
            'El servidor no confirmó el guardado (200 OK). Revisa tu sesión de Superadmin e intenta nuevamente.',
        );
        return;
      }
      const saved = res.context ?? {
        historyTourism,
        newsEvents,
        updatedAt: new Date().toISOString(),
        updatedBy: null,
      };
      setHistoryTourism(saved.historyTourism ?? '');
      setNewsEvents(saved.newsEvents ?? '');
      setLastSaved(saved);
      const confirmation =
        'Contexto oficial de COCO guardado en SQLite y aplicado de inmediato en la memoria del servidor.';
      setSuccessMsg(confirmation);
      onNotify?.(confirmation);
    } finally {
      setIsSaving(false);
    }
  };

  const historyLen = historyTourism.length;
  const newsLen = newsEvents.length;
  const totalLen = historyLen + newsLen;
  const totalMax = historyMaxChars + newsMaxChars;
  const optimalTotal = OPTIMAL_HISTORY_CHARS + OPTIMAL_NEWS_CHARS;

  const isDirty =
    lastSaved !== null &&
    (historyTourism !== (lastSaved.historyTourism ?? '') ||
      newsEvents !== (lastSaved.newsEvents ?? ''));

  const updatedAtLabel = formatColombiaUpdatedAt(lastSaved?.updatedAt);

  return (
    <section
      aria-label="Contexto Oficial de COCO IA"
      className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-5"
    >
      {/* Encabezado */}
      <div className="flex flex-col md:flex-row md:items-start justify-between gap-4 border-b border-slate-100 pb-4">
        <div className="space-y-1">
          <p className="text-xs font-bold uppercase tracking-wider text-[#6B1724] inline-flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Conocimiento Verificado · site_settings (SQLite)</span>
          </p>
          <h2 className="font-display text-lg sm:text-xl font-bold text-[#1D3557]">
            Contexto Oficial de COCO IA
          </h2>
          <p className="text-xs sm:text-sm text-slate-600 max-w-3xl">
            COCO responde únicamente con los comercios activos de SQLite y la
            información que apruebes en estos dos bloques. Cualquier dato
            externo no registrado aquí quedará bloqueado para evitar inventos.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => void loadContext()}
            disabled={isLoading || isSaving}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-50 text-xs font-semibold text-slate-700 whitespace-nowrap"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            <span>Recargar</span>
          </button>
        </div>
      </div>

      {/* Resumen de consumo de caracteres / tokens */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="rounded-lg border border-slate-200 bg-[#F8F9FA] p-3">
          <p className="text-[11px] font-semibold text-slate-500">
            Presupuesto total de contexto
          </p>
          <p className="text-base font-extrabold font-mono tabular-nums text-[#1D3557] mt-0.5">
            {totalLen.toLocaleString('es-CO')} /{' '}
            {totalMax.toLocaleString('es-CO')} chars
          </p>
          <p
            className={`text-[11px] mt-0.5 font-medium ${
              totalLen <= optimalTotal ? 'text-[#1B4332]' : 'text-amber-700'
            }`}
          >
            {totalLen <= optimalTotal
              ? `Óptimo para ahorro de cuota (≤ ${optimalTotal.toLocaleString('es-CO')} chars)`
              : `Por encima de lo óptimo (${optimalTotal.toLocaleString('es-CO')} chars): consume más tokens por consulta`}
          </p>
        </div>

        <div className="rounded-lg border border-slate-200 bg-[#F8F9FA] p-3">
          <p className="text-[11px] font-semibold text-slate-500">
            Última actualización en SQLite
          </p>
          <p className="text-xs font-bold text-[#1D3557] mt-1">
            {updatedAtLabel ? `${updatedAtLabel} (COL)` : 'Sin guardar aún'}
          </p>
          <p className="text-[11px] text-slate-500 mt-0.5 truncate">
            {lastSaved?.updatedBy
              ? `Por: ${lastSaved.updatedBy}`
              : 'Caché de 60s con invalidación inmediata al guardar'}
          </p>
        </div>

        <div className="rounded-lg border border-slate-200 bg-[#F8F9FA] p-3">
          <p className="text-[11px] font-semibold text-slate-500">
            Control de precisión Gemini
          </p>
          <p className="text-xs font-bold text-[#1B4332] mt-1 font-mono">
            temperature: 0.2 · topP: 0.85
          </p>
          <p className="text-[11px] text-slate-500 mt-0.5">
            Cero improvisación fuera de SQLite y este panel
          </p>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-semibold text-red-700"
        >
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {successMsg && (
        <div
          role="status"
          className="flex items-start gap-2.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-semibold text-[#1B4332]"
        >
          <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
          <span>{successMsg}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-5">
        {/* Campo A: Historia, Territorio y Turismo Verificado */}
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label
              htmlFor="coco-context-history"
              className="text-xs sm:text-sm font-bold text-[#1D3557] inline-flex items-center gap-1.5"
            >
              <BookOpen className="w-4 h-4 text-[#6B1724]" aria-hidden="true" />
              <span>Historia, Territorio y Turismo Verificado</span>
            </label>
            <span
              className={`font-mono text-[11px] font-semibold tabular-nums ${
                historyLen > OPTIMAL_HISTORY_CHARS
                  ? 'text-amber-700'
                  : 'text-slate-500'
              }`}
            >
              {historyLen.toLocaleString('es-CO')} /{' '}
              {historyMaxChars.toLocaleString('es-CO')} caracteres (óptimo ≤{' '}
              {OPTIMAL_HISTORY_CHARS.toLocaleString('es-CO')})
            </span>
          </div>
          <p className="text-xs text-slate-500">
            Escribe datos verificados sobre la historia ferroviaria de Cisneros,
            veredas, atractivos naturales reales y aclaraciones importantes para
            visitantes (en viñetas breves).
          </p>
          <textarea
            id="coco-context-history"
            value={historyTourism}
            onChange={(e) => {
              setHistoryTourism(e.target.value.slice(0, historyMaxChars));
              setSuccessMsg(null);
            }}
            maxLength={historyMaxChars}
            rows={7}
            disabled={isLoading || isSaving}
            placeholder="Ej.:&#10;- Cisneros es un municipio del Nordeste antioqueño fundado alrededor de la estación del Ferrocarril de Antioquia.&#10;- Puntos verificados para visitar: Parque Principal, antigua Estación del Ferrocarril...&#10;- Aclaración: Los recorridos guiados solo deben contratarse con operadores activos en el directorio."
            className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#6B1724]/25 focus:border-[#6B1724] disabled:bg-slate-50"
          />
        </div>

        {/* Campo B: Novedades, Eventos y Contexto Temporal */}
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label
              htmlFor="coco-context-news"
              className="text-xs sm:text-sm font-bold text-[#1D3557] inline-flex items-center gap-1.5"
            >
              <CalendarClock
                className="w-4 h-4 text-[#1B4332]"
                aria-hidden="true"
              />
              <span>Novedades, Eventos y Contexto Temporal</span>
            </label>
            <span
              className={`font-mono text-[11px] font-semibold tabular-nums ${
                newsLen > OPTIMAL_NEWS_CHARS
                  ? 'text-amber-700'
                  : 'text-slate-500'
              }`}
            >
              {newsLen.toLocaleString('es-CO')} /{' '}
              {newsMaxChars.toLocaleString('es-CO')} caracteres (óptimo ≤{' '}
              {OPTIMAL_NEWS_CHARS.toLocaleString('es-CO')})
            </span>
          </div>
          <p className="text-xs text-slate-500">
            Agrega fiestas del mes, cierres viales, horarios especiales,
            campañas locales o avisos vigentes que COCO deba comunicar hoy.
          </p>
          <textarea
            id="coco-context-news"
            value={newsEvents}
            onChange={(e) => {
              setNewsEvents(e.target.value.slice(0, newsMaxChars));
              setSuccessMsg(null);
            }}
            maxLength={newsMaxChars}
            rows={5}
            disabled={isLoading || isSaving}
            placeholder="Ej.:&#10;- Este fin de semana: Mercado Campesino en el parque principal de 7:00 a.m. a 2:00 p.m.&#10;- Campaña vigente: Pide en varios comercios en un solo envío con el Carriel Montañero."
            className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#6B1724]/25 focus:border-[#6B1724] disabled:bg-slate-50"
          />
        </div>

        {/* Barra de acción */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-slate-100">
          <p className="text-xs text-slate-500">
            {isDirty
              ? 'Tienes cambios pendientes por guardar en SQLite.'
              : 'Sincronizado con el servidor SQLite.'}
          </p>

          <button
            type="submit"
            disabled={isLoading || isSaving}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-[#1B4332] hover:bg-[#143326] disabled:opacity-50 text-white text-sm font-bold transition-colors whitespace-nowrap"
          >
            <Save className="w-4 h-4" aria-hidden="true" />
            <span>
              {isSaving
                ? 'Guardando en SQLite...'
                : 'Guardar Contexto de COCO IA'}
            </span>
          </button>
        </div>
      </form>
    </section>
  );
}
