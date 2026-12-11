import { readSheet } from 'read-excel-file/browser';
import writeXlsxFile, { type Row, type SheetData } from 'write-excel-file/browser';
import {
  SECTOR_DEFAULT_PHOTO,
  normalizeDirectoryHashtag,
  toLocalDateIso,
  type BusinessPlan,
  type BusinessPublicStatus,
  type BusinessRecord,
  type MacroSector,
} from '../data/directory';

export const MAX_EXCEL_FILE_BYTES = 10 * 1024 * 1024; // 10 MB
export const MAX_EXCEL_ROWS = 5000;

export type ExcelImportMode = 'fusionar' | 'reemplazar';

export interface ParsedExcelRowPreview {
  rowNumber: number;
  action: 'nuevo' | 'actualizar' | 'sin_cambios';
  business: BusinessRecord;
  changedFields: string[];
}

export interface ExcelRowWarning {
  rowNumber: number;
  reason: string;
}

export interface ExcelParsePreviewResult {
  ok: boolean;
  error?: string;
  fileName: string;
  totalRowsRead: number;
  rows: ParsedExcelRowPreview[];
  warnings: ExcelRowWarning[];
  summary: {
    nuevos: number;
    actualizados: number;
    sinCambios: number;
    advertencias: number;
  };
}

const VALID_SECTORS: MacroSector[] = [
  'Gastronomía',
  'Hospedaje',
  'Comercio',
  'Turismo y Rieles',
  'Servicios y Envíos',
];

const VALID_PLANS: BusinessPlan[] = ['vecino', 'parcero', 'socio', 'padrino'];
const VALID_STATUSES: BusinessPublicStatus[] = [
  'activo',
  'pendiente_aprobacion',
  'suspendido',
  'oculto',
];

function stripAccents(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function normalizeHeaderKey(raw: unknown): string {
  return stripAccents(String(raw ?? ''))
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

function cellToString(value: unknown): string {
  if (value === null || value === undefined) return '';
  if (value instanceof Date) return value.toISOString();
  return String(value).trim();
}

function sanitizeSafeHttpUrl(raw: string): string | undefined {
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return undefined;
  } catch {
    return undefined;
  }
}

function sanitizeExportFormulaCell(value: string): string {
  const s = value ?? '';
  if (/^[=+\-@\t\r]/.test(s)) {
    return `'${s}`;
  }
  return s;
}

function normalizeSector(raw: string, fallback: MacroSector = 'Comercio'): MacroSector {
  const cleaned = stripAccents(raw);
  if (!cleaned) return fallback;
  if (cleaned.includes('gastro') || cleaned.includes('comida') || cleaned.includes('restaur') || cleaned.includes('cafe') || cleaned.includes('panad')) {
    return 'Gastronomía';
  }
  if (cleaned.includes('hosped') || cleaned.includes('hotel') || cleaned.includes('hostal') || cleaned.includes('finca') || cleaned.includes('glamp')) {
    return 'Hospedaje';
  }
  if (cleaned.includes('turism') || cleaned.includes('riel') || cleaned.includes('charco') || cleaned.includes('recre')) {
    return 'Turismo y Rieles';
  }
  if (cleaned.includes('servic') || cleaned.includes('envio') || cleaned.includes('mecan') || cleaned.includes('salud') || cleaned.includes('corresp') || cleaned.includes('tall')) {
    return 'Servicios y Envíos';
  }
  if (cleaned.includes('comerc') || cleaned.includes('tiend') || cleaned.includes('ferret') || cleaned.includes('drogu') || cleaned.includes('superm')) {
    return 'Comercio';
  }
  const exact = VALID_SECTORS.find((s) => stripAccents(s) === cleaned);
  return exact ?? fallback;
}

function normalizePlan(raw: string, fallback: BusinessPlan = 'vecino'): BusinessPlan {
  const cleaned = stripAccents(raw);
  if (!cleaned) return fallback;
  const exact = VALID_PLANS.find((p) => p === cleaned);
  if (exact) return exact;
  if (cleaned.includes('padrin')) return 'padrino';
  if (cleaned.includes('soci')) return 'socio';
  if (cleaned.includes('parcer')) return 'parcero';
  return fallback;
}

function normalizePublicStatus(
  raw: string,
  fallback: BusinessPublicStatus = 'activo',
): BusinessPublicStatus {
  const cleaned = stripAccents(raw);
  if (!cleaned) return fallback;
  const exact = VALID_STATUSES.find((st) => st === cleaned);
  if (exact) return exact;
  if (cleaned.includes('pend')) return 'pendiente_aprobacion';
  if (cleaned.includes('susp') || cleaned.includes('inact')) return 'suspendido';
  if (cleaned.includes('ocult') || cleaned.includes('priv')) return 'oculto';
  if (cleaned.includes('act') || cleaned.includes('publ')) return 'activo';
  return fallback;
}

function parseOptionalCoord(raw: string, min: number, max: number): number | undefined {
  const cleaned = raw.trim().replace(',', '.');
  if (!cleaned) return undefined;
  const num = Number(cleaned);
  if (!Number.isFinite(num) || num < min || num > max) return undefined;
  return Number(num.toFixed(6));
}

function normalizeExcelColombiaPhone(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  const digits = trimmed.replace(/\D/g, '').replace(/^0+/, '');
  if (!digits) return '';
  if (digits.startsWith('57')) {
    const rest = digits.slice(2).replace(/^0+/, '');
    if (rest.length === 10 && rest.startsWith('3')) {
      return `57${rest}`;
    }
    return digits;
  }
  if (digits.length === 10 && digits.startsWith('3')) {
    return `57${digits}`;
  }
  return digits;
}

function parseTagsCell(raw: string): string[] {
  if (!raw.trim()) return [];
  const parts = raw
    .split(/[|,;]+/)
    .map((part) => normalizeDirectoryHashtag(part))
    .filter(Boolean);
  return Array.from(new Set(parts));
}

function parseCsvText(rawText: string): string[][] {
  const text = rawText.replace(/^\uFEFF/, '');
  const firstLine = text.split(/\r?\n/, 1)[0] ?? '';
  const commaCount = (firstLine.match(/,/g) ?? []).length;
  const semiCount = (firstLine.match(/;/g) ?? []).length;
  const delimiter = semiCount > commaCount ? ';' : ',';

  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      row.push(field);
      field = '';
    } else if (ch === '\n') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else if (ch !== '\r') {
      field += ch;
    }
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows.filter((r) => r.some((cell) => cell.trim().length > 0));
}

type CanonicalField =
  | 'id'
  | 'nombre'
  | 'sector'
  | 'categoria'
  | 'plan'
  | 'estado'
  | 'direccion'
  | 'telefono'
  | 'descripcion'
  | 'horario'
  | 'email'
  | 'tags'
  | 'lat'
  | 'lng'
  | 'foto'
  | 'mapsUrl';

const HEADER_ALIASES: Record<CanonicalField, string[]> = {
  id: ['id', 'codigo', 'cod', 'business_id', 'id_comercio'],
  nombre: ['nombre', 'comercio', 'nombre_comercio', 'nombre_del_comercio', 'local', 'negocio', 'razon_social'],
  sector: ['sector', 'macro_sector', 'macrosector'],
  categoria: ['categoria', 'subcategoria', 'actividad', 'tipo', 'rubro'],
  plan: ['plan', 'membresia', 'nivel'],
  estado: ['estado', 'public_status', 'estado_publico', 'visibilidad'],
  direccion: ['direccion', 'ubicacion', 'address', 'barrio'],
  telefono: ['telefono', 'whatsapp', 'celular', 'contacto', 'tel', 'movil'],
  descripcion: ['descripcion', 'detalle', 'resena', 'resumen'],
  horario: ['horario', 'horarios', 'atencion'],
  email: ['email', 'correo', 'correo_electronico', 'mail'],
  tags: ['etiquetas', 'tags', 'hashtags'],
  lat: ['lat', 'latitud', 'latitude'],
  lng: ['lng', 'lon', 'longitud', 'longitude'],
  foto: ['foto', 'imagen', 'foto_url', 'url_foto', 'portada'],
  mapsUrl: ['maps_url', 'mapa', 'google_maps', 'enlace_mapa'],
};

function resolveHeaderColumnMap(headerRow: unknown[]): Map<CanonicalField, number> {
  const normalizedHeaders = headerRow.map((cell) => normalizeHeaderKey(cell));
  const map = new Map<CanonicalField, number>();

  (Object.keys(HEADER_ALIASES) as CanonicalField[]).forEach((field) => {
    const aliases = HEADER_ALIASES[field];
    const exactIdx = normalizedHeaders.findIndex((h) => aliases.includes(h));
    if (exactIdx >= 0) {
      map.set(field, exactIdx);
    }
  });

  return map;
}

function slugifyId(name: string, index: number): string {
  const base = stripAccents(name)
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 36);
  return `biz-xls-${base || 'comercio'}-${Date.now().toString(36)}-${index}`;
}

export async function parseBusinessesExcelFile(
  file: File,
  existingBusinesses: BusinessRecord[],
): Promise<ExcelParsePreviewResult> {
  const emptyResult = (error: string): ExcelParsePreviewResult => ({
    ok: false,
    error,
    fileName: file.name,
    totalRowsRead: 0,
    rows: [],
    warnings: [],
    summary: { nuevos: 0, actualizados: 0, sinCambios: 0, advertencias: 0 },
  });

  if (file.size > MAX_EXCEL_FILE_BYTES) {
    return emptyResult(
      'El archivo excede el límite permitido de 10 MB. Divide el archivo o elimina hojas innecesarias.',
    );
  }

  const lowerName = file.name.toLowerCase();
  const isCsv = lowerName.endsWith('.csv');
  const isXlsx = lowerName.endsWith('.xlsx');

  if (!isXlsx && !isCsv) {
    return emptyResult(
      'Formato no compatible. Sube un archivo Excel (.xlsx) o CSV (.csv). Si tienes un .xls antiguo, guárdalo en Excel como Libro de Excel (.xlsx).',
    );
  }

  let rawRows: unknown[][] = [];
  try {
    if (isXlsx) {
      rawRows = await readSheet(file);
    } else {
      const text = await file.text();
      rawRows = parseCsvText(text);
    }
  } catch {
    return emptyResult(
      'No fue posible leer el documento Excel. Verifica que el archivo no esté dañado ni protegido con contraseña.',
    );
  }

  if (rawRows.length < 2) {
    return emptyResult(
      'El documento no contiene filas de datos debajo de los encabezados.',
    );
  }

  if (rawRows.length - 1 > MAX_EXCEL_ROWS) {
    return emptyResult(
      `El documento tiene más de ${MAX_EXCEL_ROWS.toLocaleString('es-CO')} filas. Reduce el archivo a un máximo de ${MAX_EXCEL_ROWS.toLocaleString('es-CO')} registros.`,
    );
  }

  const colMap = resolveHeaderColumnMap(rawRows[0]);
  if (!colMap.has('nombre')) {
    return emptyResult(
      'No se encontró la columna obligatoria "Nombre" (o "Comercio"). Descarga la plantilla oficial .xlsx para ver los encabezados esperados.',
    );
  }

  const existingById = new Map<string, BusinessRecord>();
  const existingByName = new Map<string, BusinessRecord>();
  existingBusinesses.forEach((biz) => {
    existingById.set(biz.id.trim(), biz);
    existingByName.set(stripAccents(biz.nombre), biz);
  });

  const rows: ParsedExcelRowPreview[] = [];
  const warnings: ExcelRowWarning[] = [];
  const seenIdsInSheet = new Set<string>();

  const getCell = (row: unknown[], field: CanonicalField): string => {
    const idx = colMap.get(field);
    if (idx === undefined) return '';
    return cellToString(row[idx]);
  };

  for (let i = 1; i < rawRows.length; i += 1) {
    const rawRow = rawRows[i];
    const rowNumber = i + 1;
    if (!Array.isArray(rawRow) || rawRow.every((c) => cellToString(c) === '')) {
      continue;
    }

    const nombre = getCell(rawRow, 'nombre');
    if (nombre.length < 2) {
      warnings.push({
        rowNumber,
        reason: 'Fila omitida: el campo "Nombre" está vacío o es demasiado corto.',
      });
      continue;
    }

    const rawId = getCell(rawRow, 'id');
    const matched =
      (rawId ? existingById.get(rawId) : undefined) ??
      existingByName.get(stripAccents(nombre));

    const resolvedId = matched?.id || rawId || slugifyId(nombre, i);
    if (seenIdsInSheet.has(resolvedId)) {
      warnings.push({
        rowNumber,
        reason: `Fila omitida: "${nombre}" está duplicado dentro del mismo archivo.`,
      });
      continue;
    }
    seenIdsInSheet.add(resolvedId);

    const rawSector = getCell(rawRow, 'sector');
    const rawCategoria = getCell(rawRow, 'categoria');
    const rawPlan = getCell(rawRow, 'plan');
    const rawEstado = getCell(rawRow, 'estado');
    const rawDireccion = getCell(rawRow, 'direccion');
    const rawTelefono = normalizeExcelColombiaPhone(getCell(rawRow, 'telefono'));
    const rawDescripcion = getCell(rawRow, 'descripcion');
    const rawHorario = getCell(rawRow, 'horario');
    const rawEmail = getCell(rawRow, 'email').toLowerCase();
    const rawTags = getCell(rawRow, 'tags');
    const rawLat = getCell(rawRow, 'lat');
    const rawLng = getCell(rawRow, 'lng');
    const rawFoto = getCell(rawRow, 'foto');
    const rawMapsUrl = getCell(rawRow, 'mapsUrl');

    const parsedLat = rawLat ? parseOptionalCoord(rawLat, -90, 90) : undefined;
    const parsedLng = rawLng ? parseOptionalCoord(rawLng, -180, 180) : undefined;
    if ((rawLat && parsedLat === undefined) || (rawLng && parsedLng === undefined)) {
      warnings.push({
        rowNumber,
        reason: `Coordenadas GPS inválidas en "${nombre}" (se conservó la ubicación previa/por defecto).`,
      });
    }

    const safeFoto = rawFoto ? sanitizeSafeHttpUrl(rawFoto) : undefined;
    const safeMapsUrl = rawMapsUrl ? sanitizeSafeHttpUrl(rawMapsUrl) : undefined;

    if (matched) {
      const nextSector = rawSector
        ? normalizeSector(rawSector, matched.sector)
        : matched.sector;
      const nextPlan = rawPlan ? normalizePlan(rawPlan, matched.plan) : matched.plan;
      const nextStatus = rawEstado
        ? normalizePublicStatus(rawEstado, matched.publicStatus ?? 'activo')
        : matched.publicStatus ?? 'activo';
      const nextTags = rawTags ? parseTagsCell(rawTags) : matched.tags;

      const updated: BusinessRecord = {
        ...matched,
        nombre,
        sector: nextSector,
        categoria: rawCategoria || matched.categoria,
        plan: nextPlan,
        planSinAsignar: rawPlan ? false : matched.planSinAsignar,
        publicStatus: nextStatus,
        direccion: rawDireccion || matched.direccion,
        telefono: rawTelefono || matched.telefono,
        descripcion: rawDescripcion || matched.descripcion,
        horario: rawHorario || matched.horario,
        email: rawEmail || matched.email,
        tags: nextTags,
        lat: parsedLat ?? matched.lat,
        lng: parsedLng ?? matched.lng,
        foto: safeFoto ?? matched.foto,
        mapsUrl: safeMapsUrl ?? matched.mapsUrl,
      };

      const changedFields: string[] = [];
      if (updated.nombre !== matched.nombre) changedFields.push('Nombre');
      if (updated.sector !== matched.sector) changedFields.push('Sector');
      if ((updated.categoria ?? '') !== (matched.categoria ?? '')) {
        changedFields.push('Categoría');
      }
      if (updated.plan !== matched.plan) changedFields.push('Plan');
      if ((updated.publicStatus ?? 'activo') !== (matched.publicStatus ?? 'activo')) {
        changedFields.push('Estado');
      }
      if (updated.direccion !== matched.direccion) changedFields.push('Dirección');
      if (updated.telefono !== matched.telefono) changedFields.push('Teléfono');
      if (updated.descripcion !== matched.descripcion) {
        changedFields.push('Descripción');
      }
      if ((updated.horario ?? '') !== (matched.horario ?? '')) {
        changedFields.push('Horario');
      }
      if ((updated.email ?? '') !== (matched.email ?? '')) {
        changedFields.push('Correo');
      }
      if (updated.lat !== matched.lat || updated.lng !== matched.lng) {
        changedFields.push('GPS');
      }
      if (updated.foto !== matched.foto) changedFields.push('Foto');
      if (updated.tags.join('|') !== matched.tags.join('|')) {
        changedFields.push('Etiquetas');
      }

      rows.push({
        rowNumber,
        action: changedFields.length > 0 ? 'actualizar' : 'sin_cambios',
        business: updated,
        changedFields,
      });
    } else {
      const nextSector = normalizeSector(rawSector, 'Comercio');
      const nextPlan = normalizePlan(rawPlan, 'vecino');
      const nextStatus = normalizePublicStatus(rawEstado, 'activo');
      const created: BusinessRecord = {
        id: resolvedId,
        ownerId: `owner-${resolvedId}`,
        nombre,
        sector: nextSector,
        categoria: rawCategoria || nextSector,
        tags: parseTagsCell(rawTags),
        plan: nextPlan,
        planSinAsignar: !rawPlan,
        publicStatus: nextStatus,
        direccion: rawDireccion || 'Cisneros, Antioquia',
        telefono: rawTelefono || 'Por confirmar',
        descripcion:
          rawDescripcion ||
          `${nombre} en Cisneros, Antioquia. Comercio registrado en el directorio oficial ATENNTO.`,
        foto: safeFoto ?? SECTOR_DEFAULT_PHOTO[nextSector],
        email: rawEmail || undefined,
        horario: rawHorario || undefined,
        lat: parsedLat,
        lng: parsedLng,
        mapsUrl: safeMapsUrl,
      };
      rows.push({
        rowNumber,
        action: 'nuevo',
        business: created,
        changedFields: ['Nuevo registro'],
      });
    }
  }

  if (rows.length === 0) {
    return emptyResult(
      'No se encontraron comercios válidos para importar en el archivo.',
    );
  }

  const nuevos = rows.filter((r) => r.action === 'nuevo').length;
  const actualizados = rows.filter((r) => r.action === 'actualizar').length;
  const sinCambios = rows.filter((r) => r.action === 'sin_cambios').length;

  return {
    ok: true,
    fileName: file.name,
    totalRowsRead: rawRows.length - 1,
    rows,
    warnings,
    summary: {
      nuevos,
      actualizados,
      sinCambios,
      advertencias: warnings.length,
    },
  };
}

export function buildNextBusinessesFromExcel(
  existingBusinesses: BusinessRecord[],
  preview: ExcelParsePreviewResult,
  mode: ExcelImportMode,
): BusinessRecord[] {
  if (mode === 'reemplazar') {
    return preview.rows.map((r) => r.business);
  }

  const byId = new Map<string, BusinessRecord>();
  existingBusinesses.forEach((b) => byId.set(b.id, b));

  const newBusinesses: BusinessRecord[] = [];
  for (const row of preview.rows) {
    if (byId.has(row.business.id)) {
      byId.set(row.business.id, row.business);
    } else {
      newBusinesses.push(row.business);
    }
  }

  const mergedExisting = existingBusinesses.map(
    (b) => byId.get(b.id) ?? b,
  );
  return [...newBusinesses, ...mergedExisting];
}

const EXCEL_COLUMNS = [
  { width: 24 }, // ID
  { width: 32 }, // Nombre
  { width: 20 }, // Sector
  { width: 24 }, // Categoría
  { width: 14 }, // Plan
  { width: 14 }, // Estado
  { width: 32 }, // Dirección
  { width: 18 }, // Teléfono
  { width: 26 }, // Correo
  { width: 22 }, // Horario
  { width: 42 }, // Descripción
  { width: 28 }, // Etiquetas
  { width: 14 }, // Lat
  { width: 14 }, // Lng
  { width: 36 }, // Foto
];

const EXCEL_HEADER_ROW: Row = [
  { value: 'ID', fontWeight: 'bold' as const },
  { value: 'Nombre', fontWeight: 'bold' as const },
  { value: 'Sector', fontWeight: 'bold' as const },
  { value: 'Categoría', fontWeight: 'bold' as const },
  { value: 'Plan', fontWeight: 'bold' as const },
  { value: 'Estado', fontWeight: 'bold' as const },
  { value: 'Dirección', fontWeight: 'bold' as const },
  { value: 'Teléfono', fontWeight: 'bold' as const },
  { value: 'Correo', fontWeight: 'bold' as const },
  { value: 'Horario', fontWeight: 'bold' as const },
  { value: 'Descripción', fontWeight: 'bold' as const },
  { value: 'Etiquetas', fontWeight: 'bold' as const },
  { value: 'Lat', fontWeight: 'bold' as const },
  { value: 'Lng', fontWeight: 'bold' as const },
  { value: 'Foto', fontWeight: 'bold' as const },
];

function businessToExcelRow(biz: BusinessRecord): Row {
  return [
    { type: String, value: sanitizeExportFormulaCell(biz.id) },
    { type: String, value: sanitizeExportFormulaCell(biz.nombre) },
    { type: String, value: sanitizeExportFormulaCell(biz.sector) },
    { type: String, value: sanitizeExportFormulaCell(biz.categoria ?? '') },
    { type: String, value: sanitizeExportFormulaCell(biz.plan) },
    {
      type: String,
      value: sanitizeExportFormulaCell(biz.publicStatus ?? 'activo'),
    },
    { type: String, value: sanitizeExportFormulaCell(biz.direccion) },
    { type: String, value: sanitizeExportFormulaCell(biz.telefono) },
    { type: String, value: sanitizeExportFormulaCell(biz.email ?? '') },
    { type: String, value: sanitizeExportFormulaCell(biz.horario ?? '') },
    { type: String, value: sanitizeExportFormulaCell(biz.descripcion) },
    {
      type: String,
      value: sanitizeExportFormulaCell((biz.tags ?? []).join(', ')),
    },
    typeof biz.lat === 'number' && Number.isFinite(biz.lat)
      ? { type: Number, value: biz.lat }
      : null,
    typeof biz.lng === 'number' && Number.isFinite(biz.lng)
      ? { type: Number, value: biz.lng }
      : null,
    { type: String, value: sanitizeExportFormulaCell(biz.foto ?? '') },
  ];
}

export async function exportBusinessesToExcel(
  businesses: BusinessRecord[],
): Promise<string> {
  const fileName = `ATENNTO_Base_Comercios_${toLocalDateIso(Date.now())}.xlsx`;
  const sheetData: SheetData = [
    EXCEL_HEADER_ROW,
    ...businesses.map((biz) => businessToExcelRow(biz)),
  ];
  await writeXlsxFile(sheetData, {
    sheet: 'Comercios',
    columns: EXCEL_COLUMNS,
  }).toFile(fileName);
  return fileName;
}

export async function downloadBusinessesExcelTemplate(): Promise<string> {
  const fileName = 'ATENNTO_Plantilla_Actualizacion_Comercios.xlsx';
  const exampleRows: SheetData = [
    [
      { type: String, value: '' },
      { type: String, value: 'Café de la Estación Cisneros' },
      { type: String, value: 'Gastronomía' },
      { type: String, value: 'Cafetería' },
      { type: String, value: 'parcero' },
      { type: String, value: 'activo' },
      { type: String, value: 'Parque Principal, Carrera 20 # 19-14' },
      { type: String, value: '3145550199' },
      { type: String, value: 'contacto@cafeestacion.co' },
      { type: String, value: 'Lun a Dom 7:00 a. m. - 8:00 p. m.' },
      {
        type: String,
        value: 'Café de origen del Nordeste antioqueño y repostería artesanal.',
      },
      { type: String, value: '#ComidaTípica, #HistoriaFerrocarril' },
      { type: Number, value: 6.5378 },
      { type: Number, value: -75.0882 },
      { type: String, value: '' },
    ],
    [
      { type: String, value: '' },
      { type: String, value: 'Ferretería El Riel' },
      { type: String, value: 'Comercio' },
      { type: String, value: 'Ferretería' },
      { type: String, value: 'vecino' },
      { type: String, value: 'activo' },
      { type: String, value: 'Calle 19 # 21-08, Cisneros' },
      { type: String, value: '3125550144' },
      { type: String, value: '' },
      { type: String, value: 'Lun a Sáb 7:30 a. m. - 6:00 p. m.' },
      {
        type: String,
        value: 'Herramientas, materiales de construcción y despachos a veredas.',
      },
      { type: String, value: '#Mecánica' },
      { type: Number, value: 6.5384 },
      { type: Number, value: -75.0875 },
      { type: String, value: '' },
    ],
  ];

  await writeXlsxFile([EXCEL_HEADER_ROW, ...exampleRows], {
    sheet: 'Comercios',
    columns: EXCEL_COLUMNS,
  }).toFile(fileName);
  return fileName;
}
