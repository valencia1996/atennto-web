import { useEffect, useRef, useState, type ChangeEvent, type DragEvent } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  RefreshCw,
  Upload,
  X,
} from 'lucide-react';
import type { BusinessRecord } from '../data/directory';
import {
  buildNextBusinessesFromExcel,
  downloadBusinessesExcelTemplate,
  exportBusinessesToExcel,
  parseBusinessesExcelFile,
  type ExcelImportMode,
  type ExcelParsePreviewResult,
} from '../utils/excelDatabaseSync';

interface ExcelDatabaseModalProps {
  isOpen: boolean;
  businesses: BusinessRecord[];
  onClose: () => void;
  onApplyExcelUpdate: (payload: {
    nextBusinesses: BusinessRecord[];
    mode: ExcelImportMode;
    confirmReplace?: boolean;
    fileName: string;
    nuevos: number;
    actualizados: number;
    sinCambios: number;
  }) =>
    | Promise<{ ok: boolean; message: string }>
    | { ok: boolean; message: string };
  onNotify: (msg: string) => void;
}

export function ExcelDatabaseModal({
  isOpen,
  businesses,
  onClose,
  onApplyExcelUpdate,
  onNotify,
}: ExcelDatabaseModalProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [parsing, setParsing] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState<ExcelParsePreviewResult | null>(null);
  const [importMode, setImportMode] = useState<ExcelImportMode>('fusionar');
  const [confirmReplace, setConfirmReplace] = useState(false);

  const resetModalState = () => {
    setError(null);
    setPreview(null);
    setImportMode('fusionar');
    setConfirmReplace(false);
    setIsDragging(false);
  };

  const handleClose = () => {
    resetModalState();
    onClose();
  };

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setError(null);
        setPreview(null);
        setImportMode('fusionar');
        setConfirmReplace(false);
        setIsDragging(false);
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const processFile = async (file: File) => {
    setError(null);
    setPreview(null);
    setConfirmReplace(false);
    setParsing(true);
    try {
      const result = await parseBusinessesExcelFile(file, businesses);
      if (!result.ok) {
        setError(result.error || 'No se pudo procesar el documento Excel.');
      } else {
        setPreview(result);
      }
    } finally {
      setParsing(false);
    }
  };

  const handleFileChange = (ev: ChangeEvent<HTMLInputElement>) => {
    const file = ev.target.files?.[0];
    ev.target.value = '';
    if (!file) return;
    void processFile(file);
  };

  const handleDrop = (ev: DragEvent<HTMLDivElement>) => {
    ev.preventDefault();
    setIsDragging(false);
    const file = ev.dataTransfer.files?.[0];
    if (!file) return;
    void processFile(file);
  };

  const handleExportCurrent = async () => {
    setExporting(true);
    try {
      const fileName = await exportBusinessesToExcel(businesses);
      onNotify(`Base de datos exportada a Excel (${fileName}).`);
    } catch {
      setError('No fue posible generar el archivo Excel en este momento.');
    } finally {
      setExporting(false);
    }
  };

  const handleDownloadTemplate = async () => {
    setExporting(true);
    try {
      const fileName = await downloadBusinessesExcelTemplate();
      onNotify(`Plantilla Excel descargada (${fileName}).`);
    } catch {
      setError('No fue posible descargar la plantilla Excel.');
    } finally {
      setExporting(false);
    }
  };

  const handleConfirmApply = async () => {
    if (!preview || !preview.ok) return;
    if (importMode === 'reemplazar' && !confirmReplace) {
      setError(
        'Confirma la casilla de reemplazo completo antes de sobrescribir toda la base.',
      );
      return;
    }

    setParsing(true);
    setError(null);
    try {
      const nextBusinesses = buildNextBusinessesFromExcel(
        businesses,
        preview,
        importMode,
      );
      const res = await onApplyExcelUpdate({
        nextBusinesses,
        mode: importMode,
        confirmReplace,
        fileName: preview.fileName,
        nuevos: preview.summary.nuevos,
        actualizados: preview.summary.actualizados,
        sinCambios: preview.summary.sinCambios,
      });

      if (res.ok) {
        onNotify(res.message);
        handleClose();
      } else {
        setError(res.message);
      }
    } finally {
      setParsing(false);
    }
  };

  const previewSlice = preview ? preview.rows.slice(0, 25) : [];

  return (
    <div
      className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center bg-black/55 p-0 sm:p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="excel-db-modal-title"
      onClick={handleClose}
    >
      <div
        className="w-full sm:w-[94vw] max-w-3xl max-h-[92dvh] sm:max-h-[85dvh] flex flex-col overflow-hidden rounded-t-2xl sm:rounded-2xl bg-white border border-slate-200 shadow-2xl sm:my-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sm:hidden w-10 h-1 bg-slate-300 rounded-full mx-auto mt-2.5 shrink-0" aria-hidden="true" />
        {/* Encabezado fijo */}
        <div className="shrink-0 px-4 sm:px-6 py-3.5 sm:py-4 border-b border-slate-200 bg-[#F8FAFC] flex items-start justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-[#1B4332] text-white flex items-center justify-center shrink-0">
              <FileSpreadsheet className="w-5 h-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#1B4332] break-words">
                Torre de Control · Sincronización Masiva
              </p>
              <h3
                id="excel-db-modal-title"
                className="font-display text-lg sm:text-xl font-bold text-[#0F172A] break-words leading-snug"
              >
                Actualizar Base de Datos desde Excel
              </h3>
              <p className="text-xs text-slate-600 mt-0.5">
                Descarga la base actual ({businesses.length} comercios), edítala
                en Excel y sube el archivo (.xlsx o .csv) cuando lo desees.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Cerrar ventana"
            className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-200/70 hover:text-slate-800 shrink-0"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {/* Cuerpo con scroll interno */}
        <div className="flex-1 overflow-y-auto overscroll-contain p-4 sm:p-6 space-y-5">
          {/* Paso 1: Descargar base actual o plantilla */}
          <div className="rounded-xl bg-[#F8F9FA] border border-slate-200 p-4 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <p className="text-xs font-bold uppercase tracking-wide text-[#1D3557]">
                  1. Prepara tu documento Excel
                </p>
                <p className="text-xs text-slate-600 mt-0.5">
                  Columnas compatibles: <span className="font-mono">ID</span>,{' '}
                  <span className="font-mono font-semibold">Nombre*</span>,{' '}
                  <span className="font-mono">Sector</span>,{' '}
                  <span className="font-mono">Categoría</span>,{' '}
                  <span className="font-mono">Plan</span>,{' '}
                  <span className="font-mono">Estado</span>,{' '}
                  <span className="font-mono">Dirección</span>,{' '}
                  <span className="font-mono">Teléfono</span>,{' '}
                  <span className="font-mono">Correo</span>,{' '}
                  <span className="font-mono">Horario</span>,{' '}
                  <span className="font-mono">Descripción</span>,{' '}
                  <span className="font-mono">Etiquetas</span>,{' '}
                  <span className="font-mono">Lat</span>,{' '}
                  <span className="font-mono">Lng</span>,{' '}
                  <span className="font-mono">Foto</span>.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  disabled={exporting}
                  onClick={() => void handleExportCurrent()}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#1B4332] hover:bg-[#143325] disabled:opacity-60 text-white text-xs font-semibold whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Descargar Base Actual (.xlsx)</span>
                </button>
                <button
                  type="button"
                  disabled={exporting}
                  onClick={() => void handleDownloadTemplate()}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white hover:bg-slate-100 border border-slate-300 text-[#1D3557] text-xs font-semibold whitespace-nowrap"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Descargar Plantilla (.xlsx)</span>
                </button>
              </div>
            </div>
          </div>

          {/* Paso 2: Subir archivo Excel */}
          <div className="space-y-2">
            <p className="text-xs font-bold uppercase tracking-wide text-[#1D3557]">
              2. Carga tu archivo Excel (.xlsx o .csv)
            </p>
            <input
              ref={fileInputRef}
              type="file"
              accept=".xlsx,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv"
              className="hidden"
              onChange={handleFileChange}
            />
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={handleDrop}
              onClick={() => fileInputRef.current?.click()}
              className={`cursor-pointer rounded-xl border-2 border-dashed p-6 text-center transition-colors ${
                isDragging
                  ? 'border-[#1B4332] bg-emerald-50/70'
                  : 'border-slate-300 bg-white hover:border-[#1D3557] hover:bg-slate-50/70'
              }`}
            >
              <div className="w-11 h-11 mx-auto rounded-xl bg-emerald-50 text-[#1B4332] flex items-center justify-center mb-2.5">
                {parsing ? (
                  <RefreshCw
                    className="w-5 h-5 animate-spin"
                    aria-hidden="true"
                  />
                ) : (
                  <Upload className="w-5 h-5" aria-hidden="true" />
                )}
              </div>
              <p className="text-sm font-bold text-[#1D3557]">
                {parsing
                  ? 'Analizando filas del archivo Excel...'
                  : preview
                    ? `Archivo cargado: ${preview.fileName} (clic para cambiar)`
                    : 'Arrastra tu documento Excel aquí o haz clic para seleccionarlo'}
              </p>
              <p className="text-xs text-slate-500 mt-1">
                Acepta libros <span className="font-mono">.xlsx</span> y{' '}
                <span className="font-mono">.csv</span> (máx. 10 MB · hasta
                5.000 comercios).
              </p>
            </div>
          </div>

          {error && (
            <div
              role="alert"
              className="rounded-xl bg-rose-50 border border-rose-200 px-4 py-3 text-xs sm:text-sm font-semibold text-rose-800 flex items-start gap-2.5"
            >
              <AlertTriangle
                className="w-4 h-4 mt-0.5 shrink-0"
                aria-hidden="true"
              />
              <span>{error}</span>
            </div>
          )}

          {/* Paso 3: Vista previa y selección de modo */}
          {preview && preview.ok && (
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-bold uppercase tracking-wide text-[#1D3557]">
                  3. Vista previa antes de actualizar
                </p>
                <span className="text-xs text-slate-500 tabular-nums">
                  {preview.rows.length} registros válidos leídos
                </span>
              </div>

              {/* Resumen de cambios */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-3.5 py-2.5">
                  <p className="text-[11px] font-semibold text-[#1B4332]">
                    Nuevos
                  </p>
                  <p className="text-xl font-extrabold text-[#1B4332] tabular-nums">
                    +{preview.summary.nuevos}
                  </p>
                </div>
                <div className="rounded-xl bg-blue-50 border border-blue-200 px-3.5 py-2.5">
                  <p className="text-[11px] font-semibold text-[#1D3557]">
                    Actualizados
                  </p>
                  <p className="text-xl font-extrabold text-[#1D3557] tabular-nums">
                    {preview.summary.actualizados}
                  </p>
                </div>
                <div className="rounded-xl bg-slate-50 border border-slate-200 px-3.5 py-2.5">
                  <p className="text-[11px] font-semibold text-slate-600">
                    Sin cambios
                  </p>
                  <p className="text-xl font-extrabold text-slate-700 tabular-nums">
                    {preview.summary.sinCambios}
                  </p>
                </div>
                <div className="rounded-xl bg-amber-50 border border-amber-200 px-3.5 py-2.5">
                  <p className="text-[11px] font-semibold text-amber-800">
                    Advertencias
                  </p>
                  <p className="text-xl font-extrabold text-amber-800 tabular-nums">
                    {preview.summary.advertencias}
                  </p>
                </div>
              </div>

              {/* Selector de modo de actualización */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    setImportMode('fusionar');
                    setConfirmReplace(false);
                    setError(null);
                  }}
                  className={`p-3 rounded-xl border text-left transition-colors ${
                    importMode === 'fusionar'
                      ? 'border-[#1B4332] bg-emerald-50/70'
                      : 'border-slate-200 bg-white hover:bg-slate-50'
                  }`}
                >
                  <p className="text-xs sm:text-sm font-bold text-[#1D3557]">
                    Actualizar y Agregar (Recomendado)
                  </p>
                  <p className="text-[11px] text-slate-600 mt-0.5">
                    Actualiza los comercios coincidentes por ID o Nombre, agrega
                    los nuevos y conserva intactos los demás locales.
                  </p>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setImportMode('reemplazar');
                    setError(null);
                  }}
                  className={`p-3 rounded-xl border text-left transition-colors ${
                    importMode === 'reemplazar'
                      ? 'border-[#6B1724] bg-rose-50/70'
                      : 'border-slate-200 bg-white hover:bg-slate-50'
                  }`}
                >
                  <p className="text-xs sm:text-sm font-bold text-[#6B1724]">
                    Reemplazar Base Completa
                  </p>
                  <p className="text-[11px] text-slate-600 mt-0.5">
                    Sustituye el directorio actual exclusivamente por los{' '}
                    {preview.rows.length} comercios contenidos en este Excel.
                  </p>
                </button>
              </div>

              {importMode === 'reemplazar' && (
                <label className="flex items-start gap-2.5 rounded-xl bg-rose-50 border border-rose-200 p-3 text-xs text-rose-900 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={confirmReplace}
                    onChange={(e) => setConfirmReplace(e.target.checked)}
                    className="mt-0.5 accent-[#6B1724]"
                  />
                  <span>
                    Confirmo que deseo reemplazar la base actual de{' '}
                    <strong>{businesses.length}</strong> comercios por los{' '}
                    <strong>{preview.rows.length}</strong> registros de este
                    documento Excel.
                  </span>
                </label>
              )}

              {/* Advertencias si existen */}
              {preview.warnings.length > 0 && (
                <div className="rounded-xl bg-amber-50 border border-amber-200 p-3 space-y-1.5">
                  <p className="text-xs font-bold text-amber-900">
                    Observaciones detectadas ({preview.warnings.length}):
                  </p>
                  <ul className="text-[11px] text-amber-800 space-y-0.5 max-h-24 overflow-y-auto list-disc pl-4">
                    {preview.warnings.slice(0, 15).map((w, idx) => (
                      <li key={`${w.rowNumber}-${idx}`}>
                        Fila {w.rowNumber}: {w.reason}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Vista previa responsiva: tarjetas en móvil, tabla en >= 640px */}
              <div className="border border-slate-200 rounded-xl overflow-hidden">
                <div className="sm:hidden divide-y divide-slate-200 max-h-60 overflow-y-auto bg-white">
                  {previewSlice.map((item) => (
                    <div
                      key={`mobile-prev-${item.rowNumber}-${item.business.id}`}
                      className="p-3 space-y-1 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-[#0F172A] truncate">
                          #{item.rowNumber} · {item.business.nombre}
                        </span>
                        {item.action === 'nuevo' ? (
                          <span className="inline-flex px-2 py-0.5 rounded-md text-[10px] font-bold bg-emerald-50 text-[#1B4332] border border-emerald-200 shrink-0">
                            Nuevo
                          </span>
                        ) : item.action === 'actualizar' ? (
                          <span className="inline-flex px-2 py-0.5 rounded-md text-[10px] font-bold bg-blue-50 text-[#1D3557] border border-blue-200 shrink-0">
                            Actualizar
                          </span>
                        ) : (
                          <span className="inline-flex px-2 py-0.5 rounded-md text-[10px] font-bold bg-slate-100 text-slate-600 shrink-0">
                            Sin cambios
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-600">
                        {item.business.sector} · Plan{' '}
                        <span className="capitalize">{item.business.plan}</span>
                      </p>
                      <p className="text-[11px] text-slate-500 truncate">
                        {item.changedFields.length > 0
                          ? `Cambios: ${item.changedFields.join(', ')}`
                          : 'Sin diferencias'}
                      </p>
                    </div>
                  ))}
                </div>

                <div className="hidden sm:block overflow-x-auto max-h-56">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead className="bg-[#F8FAFC] text-slate-600 sticky top-0 border-b border-slate-200">
                      <tr>
                        <th className="py-2 px-3 font-semibold">Fila</th>
                        <th className="py-2 px-3 font-semibold">Acción</th>
                        <th className="py-2 px-3 font-semibold">Comercio</th>
                        <th className="py-2 px-3 font-semibold">Sector</th>
                        <th className="py-2 px-3 font-semibold">Plan</th>
                        <th className="py-2 px-3 font-semibold">Cambios</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {previewSlice.map((item) => (
                        <tr key={`${item.rowNumber}-${item.business.id}`}>
                          <td className="py-2 px-3 font-mono text-slate-500 tabular-nums">
                            {item.rowNumber}
                          </td>
                          <td className="py-2 px-3 whitespace-nowrap">
                            {item.action === 'nuevo' ? (
                              <span className="inline-flex px-2 py-0.5 rounded-md text-[10px] font-bold bg-emerald-50 text-[#1B4332] border border-emerald-200">
                                Nuevo
                              </span>
                            ) : item.action === 'actualizar' ? (
                              <span className="inline-flex px-2 py-0.5 rounded-md text-[10px] font-bold bg-blue-50 text-[#1D3557] border border-blue-200">
                                Actualizar
                              </span>
                            ) : (
                              <span className="inline-flex px-2 py-0.5 rounded-md text-[10px] font-bold bg-slate-100 text-slate-600">
                                Sin cambios
                              </span>
                            )}
                          </td>
                          <td className="py-2 px-3 font-semibold text-[#0F172A] max-w-[180px] truncate">
                            {item.business.nombre}
                          </td>
                          <td className="py-2 px-3 text-slate-600 whitespace-nowrap">
                            {item.business.sector}
                          </td>
                          <td className="py-2 px-3 text-slate-600 capitalize">
                            {item.business.plan}
                          </td>
                          <td className="py-2 px-3 text-slate-500 max-w-[180px] truncate">
                            {item.changedFields.length > 0
                              ? item.changedFields.join(', ')
                              : 'Idéntico'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {preview.rows.length > previewSlice.length && (
                  <div className="px-3 py-2 bg-[#F8FAFC] border-t border-slate-200 text-[11px] text-slate-500">
                    Mostrando primeros {previewSlice.length} de{' '}
                    {preview.rows.length} comercios listos para sincronizar.
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Pie fijo */}
        <div className="shrink-0 px-4 sm:px-6 py-3.5 pb-[calc(0.875rem+env(safe-area-inset-bottom,0px))] sm:pb-3.5 border-t border-slate-200 bg-[#F8FAFC] flex flex-col-reverse sm:flex-row sm:items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={handleClose}
            className="w-full sm:w-auto px-4 py-2.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-xs sm:text-sm font-semibold text-slate-700 min-h-[44px]"
          >
            Cancelar
          </button>
          <button
            type="button"
            disabled={
              !preview ||
              !preview.ok ||
              parsing ||
              (importMode === 'reemplazar' && !confirmReplace)
            }
            onClick={handleConfirmApply}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#1B4332] hover:bg-[#143325] disabled:opacity-50 text-white text-xs sm:text-sm font-semibold transition-colors min-h-[44px]"
          >
            <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Aplicar actualización</span>
          </button>
        </div>
      </div>
    </div>
  );
}
