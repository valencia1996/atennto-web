/**
 * Escapa celdas CSV neutralizando inyección de fórmulas en Excel, LibreOffice y Google Sheets.
 * Cualquier celda que inicie con =, +, -, @, tabulador (\t) o retorno de carro (\r)
 * (incluidos espacios previos seguidos de fórmula) se antepone con comilla simple (').
 */
export function escapeCsvCell(
  value: string | number | boolean | null | undefined,
): string {
  const raw = value === null || value === undefined ? '' : String(value);
  const neutralized = /^[=+\-@\t\r]|^\s+[=+\-@]/.test(raw) ? `'${raw}` : raw;
  const normalized = neutralized.replace(/\r?\n/g, ' ');
  if (/[",;\t\r\n]/.test(normalized)) {
    return `"${normalized.replace(/"/g, '""')}"`;
  }
  return normalized;
}
