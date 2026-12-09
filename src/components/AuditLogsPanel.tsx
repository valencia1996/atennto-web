import { Fragment, useEffect, useMemo, useState } from 'react';
import {
  Calendar,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Clock,
  Copy,
  Download,
  RotateCcw,
  Search,
} from 'lucide-react';
import {
  toLocalDateIso,
  type AdminAuditCategory,
  type AdminAuditLog,
} from '../data/directory';

interface AuditLogsPanelProps {
  auditLogs: AdminAuditLog[];
  adminEmail: string;
  onCopyCsv: (csvText: string, successMessage: string) => void;
  onNotify?: (message: string) => void;
}

export const AUDIT_CATEGORY_META: Record<
  AdminAuditCategory,
  { label: string; shortLabel: string; classes: string }
> = {
  plan: {
    label: 'Plan',
    shortLabel: 'Plan',
    classes: 'bg-rose-50 text-[#6B1724] border-[#6B1724]/30',
  },
  estado: {
    label: 'Estado',
    shortLabel: 'Estado',
    classes: 'bg-amber-50 text-amber-800 border-amber-300',
  },
  credenciales: {
    label: 'Credenciales',
    shortLabel: 'Credenciales',
    classes: 'bg-sky-50 text-[#1D3557] border-sky-200',
  },
  reputacion: {
    label: 'Reputación',
    shortLabel: 'Reputación',
    classes: 'bg-purple-50 text-purple-800 border-purple-200',
  },
  escrow: {
    label: 'Despachos',
    shortLabel: 'Despachos',
    classes: 'bg-emerald-50 text-[#1B4332] border-[#1B4332]/30',
  },
  mandadero: {
    label: 'Mandadero',
    shortLabel: 'Mandadero',
    classes: 'bg-slate-100 text-[#1D3557] border-slate-300',
  },
  edicion: {
    label: 'Edición',
    shortLabel: 'Edición',
    classes: 'bg-slate-100 text-slate-700 border-slate-300',
  },
  transaccionesSospechosas: {
    label: 'Alertas Financieras',
    shortLabel: 'Alertas',
    classes: 'bg-rose-100 text-[#6B1724] border-[#6B1724]/40',
  },
};

export const AUDIT_FILTER_CATEGORIES: Array<{
  id: 'todos' | AdminAuditCategory;
  label: string;
}> = [
  { id: 'todos', label: 'Todas' },
  { id: 'plan', label: 'Plan' },
  { id: 'estado', label: 'Estado' },
  { id: 'credenciales', label: 'Credenciales' },
  { id: 'reputacion', label: 'Reputación' },
  { id: 'escrow', label: 'Despachos' },
  { id: 'mandadero', label: 'Mandadero' },
  { id: 'edicion', label: 'Edición' },
  { id: 'transaccionesSospechosas', label: 'Alertas' },
];

function escapeCsvCell(value: string | number | null | undefined): string {
  const str = String(value ?? '').replace(/\r?\n/g, ' ');
  if (/[",;\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function buildAuditLogsCsv(logs: AdminAuditLog[]): string {
  const sorted = [...logs].sort((a, b) => b.createdAtTs - a.createdAtTs);
  const headers = [
    'ID Evento',
    'Fecha Registro',
    'Marca Temporal ISO',
    'Administrador',
    'Correo Administrador',
    'Categoría',
    'Acción',
    'Objetivo',
    'Detalle',
  ];

  const rows = sorted.map((log) => {
    const isoDate = Number.isFinite(log.createdAtTs)
      ? new Date(log.createdAtTs).toISOString()
      : '';
    return [
      escapeCsvCell(log.id),
      escapeCsvCell(log.createdAt),
      escapeCsvCell(isoDate),
      escapeCsvCell(log.actorName),
      escapeCsvCell(log.actorEmail),
      escapeCsvCell(AUDIT_CATEGORY_META[log.category]?.label ?? log.category),
      escapeCsvCell(log.action),
      escapeCsvCell(log.targetLabel),
      escapeCsvCell(log.detail),
    ].join(',');
  });

  return [headers.map(escapeCsvCell).join(','), ...rows].join('\r\n');
}

function parseLocalDateBound(
  isoDate: string,
  bound: 'start' | 'end',
): number | null {
  const parts = isoDate.split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) {
    return null;
  }
  const [year, month, day] = parts;
  return bound === 'start'
    ? new Date(year, month - 1, day, 0, 0, 0, 0).getTime()
    : new Date(year, month - 1, day, 23, 59, 59, 999).getTime();
}

function getRelativeLocalDateIso(offsetDays: number): string {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  return toLocalDateIso(d.getTime());
}

export function exportAuditLogsToCsv(
  logs: AdminAuditLog[],
  options?: {
    categorySlug?: string;
    startDate?: string;
    endDate?: string;
  },
): { filename: string; count: number; csvContent: string } {
  const csvContent = buildAuditLogsCsv(logs);
  const todayPart = toLocalDateIso(Date.now());
  const catSuffix =
    options?.categorySlug && options.categorySlug !== 'todos'
      ? `-${options.categorySlug}`
      : '';
  const rangePart =
    options?.startDate && options?.endDate
      ? `${options.startDate}_a_${options.endDate}`
      : options?.startDate
        ? `desde_${options.startDate}`
        : options?.endDate
          ? `hasta_${options.endDate}`
          : todayPart;
  const filename = `atennto-auditoria${catSuffix}-${rangePart}.csv`;

  const blob = new Blob(['\uFEFF' + csvContent], {
    type: 'text/csv;charset=utf-8;',
  });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.style.display = 'none';
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);

  return {
    filename,
    count: logs.length,
    csvContent,
  };
}

export function AuditLogsPanel({
  auditLogs,
  adminEmail,
  onCopyCsv,
  onNotify,
}: AuditLogsPanelProps) {
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<
    'todos' | AdminAuditCategory
  >('todos');
  const [actorFilter, setActorFilter] = useState<'todos' | 'otros' | 'mios'>(
    'todos',
  );
  const [startDate, setStartDate] = useState<string>('');
  const [endDate, setEndDate] = useState<string>('');
  const [pageSize, setPageSize] = useState<number>(10);
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [exportFeedback, setExportFeedback] = useState<string | null>(null);

  const todayIso = useMemo(() => toLocalDateIso(Date.now()), []);
  const invalidDateRange = Boolean(startDate && endDate && startDate > endDate);

  const auditSummary = useMemo(() => {
    const normalizedMe = adminEmail.trim().toLowerCase();
    const sorted = [...auditLogs].sort((a, b) => b.createdAtTs - a.createdAtTs);
    const countsByCategory: Record<AdminAuditCategory, number> = {
      plan: 0,
      estado: 0,
      credenciales: 0,
      reputacion: 0,
      escrow: 0,
      mandadero: 0,
      edicion: 0,
      transaccionesSospechosas: 0,
    };
    sorted.forEach((log) => {
      countsByCategory[log.category] = (countsByCategory[log.category] ?? 0) + 1;
    });
    return {
      sorted,
      countsByCategory,
      planChanges: countsByCategory.plan,
      statusChanges: countsByCategory.estado,
      credentialsChanges: countsByCategory.credenciales,
      reputationChanges: countsByCategory.reputacion,
      escrowActions: countsByCategory.escrow,
      otherAdminsCount: sorted.filter(
        (l) => l.actorEmail.trim().toLowerCase() !== normalizedMe,
      ).length,
    };
  }, [auditLogs, adminEmail]);

  const filteredLogs = useMemo(() => {
    if (invalidDateRange) return [];
    const q = search.trim().toLowerCase();
    const normalizedMe = adminEmail.trim().toLowerCase();
    const startTs = startDate ? parseLocalDateBound(startDate, 'start') : null;
    const endTs = endDate ? parseLocalDateBound(endDate, 'end') : null;

    return auditSummary.sorted.filter((log) => {
      if (categoryFilter !== 'todos' && log.category !== categoryFilter) {
        return false;
      }
      if (startTs !== null && log.createdAtTs < startTs) {
        return false;
      }
      if (endTs !== null && log.createdAtTs > endTs) {
        return false;
      }
      const isMe = log.actorEmail.trim().toLowerCase() === normalizedMe;
      if (actorFilter === 'otros' && isMe) return false;
      if (actorFilter === 'mios' && !isMe) return false;
      if (!q) return true;
      return `${log.actorName} ${log.actorEmail} ${log.action} ${log.targetLabel} ${log.detail}`
        .toLowerCase()
        .includes(q);
    });
  }, [
    auditSummary.sorted,
    search,
    categoryFilter,
    actorFilter,
    startDate,
    endDate,
    invalidDateRange,
    adminEmail,
  ]);

  const hasDateRange = Boolean(startDate || endDate);
  const hasActiveFilters =
    categoryFilter !== 'todos' ||
    actorFilter !== 'todos' ||
    search.trim() !== '' ||
    hasDateRange;

  const totalPages = Math.max(1, Math.ceil(filteredLogs.length / pageSize));

  useEffect(() => {
    setCurrentPage(1);
  }, [search, categoryFilter, actorFilter, startDate, endDate, pageSize]);

  useEffect(() => {
    if (currentPage > totalPages) {
      setCurrentPage(totalPages);
    }
  }, [currentPage, totalPages]);

  const paginatedLogs = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredLogs.slice(start, start + pageSize);
  }, [filteredLogs, currentPage, pageSize]);

  const startIndex =
    filteredLogs.length === 0 ? 0 : (currentPage - 1) * pageSize + 1;
  const endIndex = Math.min(filteredLogs.length, currentPage * pageSize);

  const handleApplyDatePreset = (preset: 'all' | 'today' | '7d' | '30d') => {
    setExportFeedback(null);
    if (preset === 'all') {
      setStartDate('');
      setEndDate('');
      return;
    }
    if (preset === 'today') {
      setStartDate(todayIso);
      setEndDate(todayIso);
      return;
    }
    if (preset === '7d') {
      setStartDate(getRelativeLocalDateIso(-6));
      setEndDate(todayIso);
      return;
    }
    setStartDate(getRelativeLocalDateIso(-29));
    setEndDate(todayIso);
  };

  const handleDownloadCsv = (exportAll = false) => {
    if (!exportAll && invalidDateRange) {
      setExportFeedback(
        'La fecha inicial no puede ser posterior a la fecha final. Corrige el rango para descargar.',
      );
      return;
    }
    const targetLogs = exportAll ? auditSummary.sorted : filteredLogs;
    const { filename, count } = exportAuditLogsToCsv(targetLogs, {
      categorySlug: exportAll ? 'completo' : categoryFilter,
      startDate: exportAll ? undefined : startDate || undefined,
      endDate: exportAll ? undefined : endDate || undefined,
    });
    const rangeNotice =
      !exportAll && (startDate || endDate)
        ? ` · rango ${startDate || 'inicio'} a ${endDate || 'hoy'}`
        : '';
    const message = `Reporte CSV descargado: ${filename} (${count} registro${count === 1 ? '' : 's'}${rangeNotice}).`;
    setExportFeedback(message);
    onNotify?.(message);
  };

  const handleCopyCsvClick = () => {
    const csvContent = buildAuditLogsCsv(filteredLogs);
    onCopyCsv(
      csvContent,
      `Bitácora CSV con ${filteredLogs.length} evento(s) copiada al portapapeles.`,
    );
  };

  const handleResetFilters = () => {
    setCategoryFilter('todos');
    setActorFilter('todos');
    setStartDate('');
    setEndDate('');
    setSearch('');
  };

  return (
    <section className="space-y-5">
      {/* KPIs superiores */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 sm:gap-4">
        <button
          type="button"
          onClick={() => setCategoryFilter('todos')}
          className={`text-left bg-white border rounded-xl p-4 space-y-1 transition-colors ${
            categoryFilter === 'todos'
              ? 'border-[#1D3557] ring-1 ring-[#1D3557]/20'
              : 'border-slate-200 hover:border-slate-300'
          }`}
        >
          <p className="text-xs font-semibold text-[#1D3557]">
            Total auditados
          </p>
          <p className="font-mono text-2xl font-bold text-[#1D3557] tabular-nums">
            {auditLogs.length}
          </p>
          <p className="text-[11px] text-slate-500 tabular-nums">
            {auditSummary.otherAdminsCount} por otros admins
          </p>
        </button>

        <button
          type="button"
          onClick={() =>
            setCategoryFilter((prev) => (prev === 'plan' ? 'todos' : 'plan'))
          }
          className={`text-left bg-white border rounded-xl p-4 space-y-1 transition-colors ${
            categoryFilter === 'plan'
              ? 'border-[#6B1724] ring-1 ring-[#6B1724]/25'
              : 'border-slate-200 hover:border-[#6B1724]/40'
          }`}
        >
          <p className="text-xs font-semibold text-[#6B1724]">Plan</p>
          <p className="font-mono text-2xl font-bold text-[#6B1724] tabular-nums">
            {auditSummary.planChanges}
          </p>
          <p className="text-[11px] text-slate-500">Membresías y lotes</p>
        </button>

        <button
          type="button"
          onClick={() =>
            setCategoryFilter((prev) =>
              prev === 'estado' ? 'todos' : 'estado',
            )
          }
          className={`text-left bg-white border rounded-xl p-4 space-y-1 transition-colors ${
            categoryFilter === 'estado'
              ? 'border-amber-500 ring-1 ring-amber-500/25'
              : 'border-slate-200 hover:border-amber-400'
          }`}
        >
          <p className="text-xs font-semibold text-amber-800">Estado</p>
          <p className="font-mono text-2xl font-bold text-[#1D3557] tabular-nums">
            {auditSummary.statusChanges}
          </p>
          <p className="text-[11px] text-slate-500">Activaciones y pausas</p>
        </button>

        <button
          type="button"
          onClick={() =>
            setCategoryFilter((prev) =>
              prev === 'credenciales' ? 'todos' : 'credenciales',
            )
          }
          className={`text-left bg-white border rounded-xl p-4 space-y-1 transition-colors ${
            categoryFilter === 'credenciales'
              ? 'border-[#1D3557] ring-1 ring-[#1D3557]/25'
              : 'border-slate-200 hover:border-sky-400'
          }`}
        >
          <p className="text-xs font-semibold text-[#1D3557]">Credenciales</p>
          <p className="font-mono text-2xl font-bold text-[#1D3557] tabular-nums">
            {auditSummary.credentialsChanges}
          </p>
          <p className="text-[11px] text-slate-500">Accesos y contraseñas</p>
        </button>

        <button
          type="button"
          onClick={() =>
            setCategoryFilter((prev) =>
              prev === 'reputacion' ? 'todos' : 'reputacion',
            )
          }
          className={`text-left bg-white border rounded-xl p-4 space-y-1 transition-colors col-span-2 sm:col-span-1 ${
            categoryFilter === 'reputacion'
              ? 'border-purple-600 ring-1 ring-purple-600/25'
              : 'border-slate-200 hover:border-purple-400'
          }`}
        >
          <p className="text-xs font-semibold text-purple-800">Reputación</p>
          <p className="font-mono text-2xl font-bold text-purple-900 tabular-nums">
            {auditSummary.reputationChanges}
          </p>
          <p className="text-[11px] text-slate-500">Auditoría sellos COCO</p>
        </button>
      </div>

      {/* Tabla paginada con filtros por categoría y exportación CSV */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-display text-lg font-bold text-[#1D3557]">
                Logs de Auditoría y Trazabilidad
              </h2>
              <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[#1B4332]">
                <span
                  className="w-2 h-2 rounded-full bg-[#1B4332]"
                  aria-hidden="true"
                />
                <span>Tiempo real</span>
              </span>
            </div>
            <p className="text-xs sm:text-sm text-slate-600">
              Filtra eventos por categoría (Plan, Estado, Credenciales,
              Reputación y más) o descarga el reporte oficial en formato CSV.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 self-start lg:self-center shrink-0">
            <button
              type="button"
              disabled={invalidDateRange}
              onClick={() => handleDownloadCsv(false)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#6B1724] hover:bg-[#58121D] disabled:opacity-50 disabled:cursor-not-allowed text-white text-xs font-semibold transition-colors whitespace-nowrap min-h-[38px]"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              <span>
                Descargar CSV
                {hasActiveFilters
                  ? ` (${filteredLogs.length})`
                  : ` (${auditLogs.length})`}
              </span>
            </button>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={() => handleDownloadCsv(true)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#1D3557]/30 bg-white hover:bg-slate-50 text-xs font-semibold text-[#1D3557] transition-colors whitespace-nowrap min-h-[38px]"
              >
                <Download className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Descargar todo ({auditLogs.length})</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleCopyCsvClick}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 bg-[#F8F9FA] hover:bg-slate-100 text-xs font-semibold text-[#1D3557] transition-colors whitespace-nowrap min-h-[38px]"
            >
              <Copy className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Copiar CSV</span>
            </button>
          </div>
        </div>

        {/* Selector de rango de fechas para filtrar y descargar el reporte CSV */}
        <div className="bg-[#F8F9FA] border border-slate-200 rounded-xl p-3.5 space-y-3">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 flex-1 max-w-xl">
              <div className="space-y-1">
                <label
                  htmlFor="audit-date-start"
                  className="text-[11px] font-bold text-[#1D3557] flex items-center gap-1.5"
                >
                  <Calendar className="w-3.5 h-3.5 text-[#6B1724]" aria-hidden="true" />
                  <span>Fecha inicio del reporte</span>
                </label>
                <input
                  id="audit-date-start"
                  type="date"
                  value={startDate}
                  max={endDate || todayIso}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs sm:text-sm font-mono text-[#1D3557] focus:outline-none focus:border-[#6B1724]"
                />
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="audit-date-end"
                  className="text-[11px] font-bold text-[#1D3557] flex items-center gap-1.5"
                >
                  <Calendar className="w-3.5 h-3.5 text-[#1B4332]" aria-hidden="true" />
                  <span>Fecha fin del reporte</span>
                </label>
                <input
                  id="audit-date-end"
                  type="date"
                  value={endDate}
                  min={startDate || undefined}
                  max={todayIso}
                  onChange={(e) => setEndDate(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs sm:text-sm font-mono text-[#1D3557] focus:outline-none focus:border-[#6B1724]"
                />
              </div>
            </div>

            <div
              className="flex flex-wrap items-center gap-1.5"
              role="group"
              aria-label="Rangos rápidos de fecha"
            >
              {[
                {
                  id: 'today' as const,
                  label: 'Hoy',
                  active: startDate === todayIso && endDate === todayIso,
                },
                {
                  id: '7d' as const,
                  label: 'Últimos 7 días',
                  active:
                    startDate === getRelativeLocalDateIso(-6) &&
                    endDate === todayIso,
                },
                {
                  id: '30d' as const,
                  label: 'Últimos 30 días',
                  active:
                    startDate === getRelativeLocalDateIso(-29) &&
                    endDate === todayIso,
                },
                {
                  id: 'all' as const,
                  label: 'Todo el historial',
                  active: !startDate && !endDate,
                },
              ].map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  aria-pressed={preset.active}
                  onClick={() => handleApplyDatePreset(preset.id)}
                  className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border transition-colors whitespace-nowrap min-h-[34px] ${
                    preset.active
                      ? 'bg-[#1B4332] text-white border-[#1B4332]'
                      : 'bg-white text-[#1D3557] border-slate-300 hover:border-[#1B4332]/50'
                  }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          {invalidDateRange && (
            <p
              role="alert"
              className="text-xs font-semibold text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2"
            >
              Rango inválido: la fecha inicio ({startDate}) no puede ser posterior
              a la fecha fin ({endDate}).
            </p>
          )}
        </div>

        {exportFeedback && (
          <div
            role="status"
            className="text-xs font-semibold text-[#1B4332] bg-emerald-50 border border-[#1B4332]/25 rounded-lg px-3.5 py-2"
          >
            {exportFeedback}
          </div>
        )}

        {/* Botones de filtro por categoría con contadores en vivo */}
        <div
          className="flex flex-wrap items-center gap-1.5"
          role="group"
          aria-label="Filtrar eventos por categoría"
        >
          {AUDIT_FILTER_CATEGORIES.map((cat) => {
            const active = categoryFilter === cat.id;
            const count =
              cat.id === 'todos'
                ? auditLogs.length
                : auditSummary.countsByCategory[cat.id];
            return (
              <button
                key={cat.id}
                type="button"
                aria-pressed={active}
                onClick={() => setCategoryFilter(cat.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors whitespace-nowrap min-h-[34px] ${
                  active
                    ? 'bg-[#1D3557] text-white border-[#1D3557]'
                    : 'bg-[#F8F9FA] text-slate-700 border-slate-200 hover:border-[#1D3557]/40'
                }`}
              >
                <span>{cat.label}</span>
                <span
                  className={`font-mono text-[11px] tabular-nums ${
                    active ? 'text-white/85' : 'text-slate-500'
                  }`}
                >
                  ({count})
                </span>
              </button>
            );
          })}

          {hasActiveFilters && (
            <button
              type="button"
              onClick={handleResetFilters}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-[#6B1724] hover:bg-rose-50 transition-colors whitespace-nowrap min-h-[34px]"
            >
              <RotateCcw className="w-3 h-3" aria-hidden="true" />
              <span>Limpiar filtros</span>
            </button>
          )}
        </div>

        {/* Buscador, filtro por administrador y filas por página */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <div className="md:col-span-6 relative">
            <Search
              className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2"
              aria-hidden="true"
            />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar por administrador, comercio, pedido o detalle..."
              className="w-full pl-10 pr-4 py-2 rounded-lg border border-slate-300 text-xs sm:text-sm bg-[#F8F9FA]"
            />
          </div>

          <div className="md:col-span-4">
            <select
              aria-label="Filtrar por administrador"
              value={actorFilter}
              onChange={(e) =>
                setActorFilter(e.target.value as 'todos' | 'otros' | 'mios')
              }
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs sm:text-sm bg-white"
            >
              <option value="todos">Todos los administradores</option>
              <option value="otros">Solo otros administradores</option>
              <option value="mios">Solo mi sesión actual</option>
            </select>
          </div>

          <div className="md:col-span-2">
            <select
              aria-label="Eventos por página"
              value={pageSize}
              onChange={(e) => setPageSize(Number(e.target.value))}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs sm:text-sm bg-white font-mono"
            >
              <option value={10}>10 / pág</option>
              <option value={20}>20 / pág</option>
              <option value={50}>50 / pág</option>
            </select>
          </div>
        </div>

        {/* Tabla paginada con detalles expandibles */}
        {paginatedLogs.length === 0 ? (
          <p className="text-xs sm:text-sm text-slate-500 py-10 text-center border border-dashed border-slate-200 rounded-xl">
            No hay eventos de auditoría que coincidan con los filtros actuales.
          </p>
        ) : (
          <>
            {/* Tarjetas expandibles en móvil (< 768px) */}
            <div className="md:hidden border border-slate-200 rounded-xl divide-y divide-slate-200 overflow-hidden bg-white">
              {paginatedLogs.map((log) => {
                const meta = AUDIT_CATEGORY_META[log.category];
                const isExpanded = expandedId === log.id;
                const isCurrentAdmin =
                  log.actorEmail.trim().toLowerCase() ===
                  adminEmail.trim().toLowerCase();

                return (
                  <article
                    key={`mobile-${log.id}`}
                    className={isExpanded ? 'bg-[#FAF6F0]/75' : 'bg-white'}
                  >
                    <button
                      type="button"
                      aria-expanded={isExpanded}
                      onClick={() =>
                        setExpandedId((prev) =>
                          prev === log.id ? null : log.id,
                        )
                      }
                      className="w-full text-left p-3.5 space-y-2 min-h-[44px]"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`inline-block px-2 py-0.5 rounded border text-[11px] font-bold ${meta.classes}`}
                        >
                          {meta.label}
                        </span>
                        <span className="inline-flex items-center gap-1 font-mono text-[11px] text-slate-500 tabular-nums">
                          <Clock className="w-3 h-3 shrink-0" aria-hidden="true" />
                          <span>{log.createdAt}</span>
                        </span>
                      </div>

                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0 space-y-0.5">
                          <p className="text-xs font-bold text-[#0F172A]">
                            {log.action}
                          </p>
                          <p className="text-xs font-semibold text-[#6B1724] truncate">
                            {log.targetLabel}
                          </p>
                          <p className="text-[11px] text-slate-600">
                            Por {log.actorName}
                          </p>
                        </div>
                        <span className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-200 bg-white text-[11px] font-semibold text-[#1D3557] shrink-0">
                          <span>{isExpanded ? 'Ocultar' : 'Ver'}</span>
                          {isExpanded ? (
                            <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
                          ) : (
                            <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
                          )}
                        </span>
                      </div>
                    </button>

                    {isExpanded && (
                      <div className="px-3.5 pb-3.5 pt-2 border-t border-dashed border-slate-300 space-y-2.5 text-xs">
                        <p className="text-slate-800 leading-relaxed">
                          {log.detail}
                        </p>
                        <div className="bg-white border border-slate-200 rounded-lg p-2.5 space-y-1 text-[11px]">
                          <p className="text-slate-500">
                            ID:{' '}
                            <span className="font-mono text-[#1D3557]">
                              {log.id}
                            </span>
                          </p>
                          <p className="text-slate-500 break-all">
                            Actor:{' '}
                            <span className="font-mono text-[#1D3557]">
                              {log.actorEmail}
                            </span>
                          </p>
                          <p className="text-slate-500">
                            Marca:{' '}
                            <span className="font-mono tabular-nums text-[#1D3557]">
                              {new Date(log.createdAtTs).toLocaleString('es-CO')}
                            </span>
                          </p>
                          <p className="font-semibold">
                            Origen:{' '}
                            <span
                              className={
                                isCurrentAdmin
                                  ? 'text-[#1D3557]'
                                  : 'text-amber-800'
                              }
                            >
                              {isCurrentAdmin ? 'Sesión actual' : 'Otro administrador'}
                            </span>
                          </p>
                        </div>
                      </div>
                    )}
                  </article>
                );
              })}
            </div>

            {/* Tabla en tablet y escritorio (>= 768px) */}
            <div className="hidden md:block overflow-x-auto border border-slate-200 rounded-xl">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="bg-[#F8FAFC] border-b border-slate-200 text-slate-600">
                <tr>
                  <th className="py-2.5 px-3 font-semibold whitespace-nowrap">
                    Fecha / Hora
                  </th>
                  <th className="py-2.5 px-3 font-semibold whitespace-nowrap">
                    Categoría
                  </th>
                  <th className="py-2.5 px-3 font-semibold">Acción</th>
                  <th className="py-2.5 px-3 font-semibold">Objetivo</th>
                  <th className="py-2.5 px-3 font-semibold whitespace-nowrap">
                    Administrador
                  </th>
                  <th className="py-2.5 px-3 font-semibold text-right whitespace-nowrap">
                    Detalle
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {paginatedLogs.map((log) => {
                  const meta = AUDIT_CATEGORY_META[log.category];
                  const isExpanded = expandedId === log.id;
                  const isCurrentAdmin =
                    log.actorEmail.trim().toLowerCase() ===
                    adminEmail.trim().toLowerCase();

                  return (
                    <Fragment key={log.id}>
                      <tr
                        onClick={() =>
                          setExpandedId((prev) =>
                            prev === log.id ? null : log.id,
                          )
                        }
                        className={`cursor-pointer transition-colors ${
                          isExpanded ? 'bg-[#FAF6F0]/80' : 'hover:bg-slate-50'
                        }`}
                      >
                        <td className="py-2.5 px-3 font-mono text-[11px] text-slate-600 tabular-nums whitespace-nowrap">
                          <span className="inline-flex items-center gap-1">
                            <Clock className="w-3 h-3 text-slate-400" aria-hidden="true" />
                            <span>{log.createdAt}</span>
                          </span>
                        </td>
                        <td className="py-2.5 px-3 whitespace-nowrap">
                          <span
                            className={`inline-block px-2 py-0.5 rounded border text-[11px] font-bold ${meta.classes}`}
                          >
                            {meta.label}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 font-semibold text-[#1D3557]">
                          {log.action}
                        </td>
                        <td className="py-2.5 px-3 font-semibold text-[#6B1724]">
                          {log.targetLabel}
                        </td>
                        <td className="py-2.5 px-3 text-slate-700 whitespace-nowrap">
                          <span className="font-medium">{log.actorName}</span>
                        </td>
                        <td className="py-2.5 px-3 text-right whitespace-nowrap">
                          <button
                            type="button"
                            aria-expanded={isExpanded}
                            onClick={(e) => {
                              e.stopPropagation();
                              setExpandedId((prev) =>
                                prev === log.id ? null : log.id,
                              );
                            }}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-200 bg-white hover:bg-slate-100 text-[11px] font-semibold text-[#1D3557]"
                          >
                            <span>{isExpanded ? 'Ocultar' : 'Ver'}</span>
                            {isExpanded ? (
                              <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
                            ) : (
                              <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
                            )}
                          </button>
                        </td>
                      </tr>

                      {isExpanded && (
                        <tr className="bg-[#FAF6F0]">
                          <td colSpan={6} className="px-4 py-3.5 border-t border-dashed border-slate-300">
                            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                              <div className="md:col-span-2 space-y-1">
                                <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500">
                                  Descripción completa del evento
                                </p>
                                <p className="text-slate-800 leading-relaxed">
                                  {log.detail}
                                </p>
                              </div>
                              <div className="space-y-1 bg-white border border-slate-200 rounded-lg p-2.5">
                                <p className="text-[11px] text-slate-500">
                                  ID Evento:{' '}
                                  <span className="font-mono text-[#1D3557]">
                                    {log.id}
                                  </span>
                                </p>
                                <p className="text-[11px] text-slate-500">
                                  Correo actor:{' '}
                                  <span className="font-mono text-[#1D3557]">
                                    {log.actorEmail}
                                  </span>
                                </p>
                                <p className="text-[11px] text-slate-500">
                                  Marca exacta:{' '}
                                  <span className="font-mono tabular-nums text-[#1D3557]">
                                    {new Date(log.createdAtTs).toLocaleString(
                                      'es-CO',
                                    )}
                                  </span>
                                </p>
                                <p className="text-[11px] font-semibold">
                                  Origen:{' '}
                                  <span
                                    className={
                                      isCurrentAdmin
                                        ? 'text-[#1D3557]'
                                        : 'text-amber-800'
                                    }
                                  >
                                    {isCurrentAdmin
                                      ? 'Sesión actual'
                                      : 'Otro administrador'}
                                  </span>
                                </p>
                              </div>
                            </div>
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
            </div>
          </>
        )}

        {/* Controles de paginación */}
        {filteredLogs.length > 0 && (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1 text-xs">
            <p className="font-mono text-slate-600 tabular-nums">
              Mostrando {startIndex}–{endIndex} de {filteredLogs.length} evento(s)
              {totalPages > 1 ? ` · Página ${currentPage} de ${totalPages}` : ''}
            </p>

            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                disabled={currentPage <= 1}
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                className="inline-flex items-center gap-1 px-3 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed font-semibold text-[#1D3557] min-h-[40px]"
              >
                <ChevronLeft className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Anterior</span>
              </button>

              {Array.from({ length: totalPages }, (_, idx) => idx + 1)
                .filter(
                  (page) =>
                    page === 1 ||
                    page === totalPages ||
                    Math.abs(page - currentPage) <= 1,
                )
                .map((page, idx, arr) => {
                  const prevPage = arr[idx - 1];
                  const showEllipsis = prevPage && page - prevPage > 1;
                  return (
                    <Fragment key={page}>
                      {showEllipsis && (
                        <span className="px-1.5 text-slate-400">…</span>
                      )}
                      <button
                        type="button"
                        onClick={() => setCurrentPage(page)}
                        className={`w-8 h-8 rounded-lg font-mono font-bold tabular-nums border transition-colors ${
                          currentPage === page
                            ? 'bg-[#6B1724] text-white border-[#6B1724]'
                            : 'bg-white text-[#1D3557] border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        {page}
                      </button>
                    </Fragment>
                  );
                })}

              <button
                type="button"
                disabled={currentPage >= totalPages}
                onClick={() =>
                  setCurrentPage((p) => Math.min(totalPages, p + 1))
                }
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed font-semibold text-[#1D3557] min-h-[34px]"
              >
                <span>Siguiente</span>
                <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
