/**
 * Utilidades de validación estricta de URLs externas y de medios en el frontend.
 * Bloquea esquemas peligrosos (javascript:, vbscript:, data:text/html, data:image/svg+xml, //protocol-relative)
 * exigiendo protocolo https:// o http:// (y rutas internas seguras o imágenes raster base64 para medios).
 */

const SAFE_RASTER_DATA_IMAGE_RE =
  /^data:image\/(?:png|jpe?g|webp|gif);base64,[A-Za-z0-9+/=\s]+$/i;

const SAFE_INTERNAL_PATH_RE = /^\/(?!\/)[^\s"'<>\\]*$/;

export function sanitizeSafeExternalUrl(raw?: string | null): string {
  if (typeof raw !== 'string') return '';
  const cleaned = raw.replace(/[\u0000-\u001F\u007F]/g, '').trim();
  if (!cleaned) return '';
  try {
    const parsed = new URL(cleaned);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return '';
    }
    return parsed.toString().slice(0, 2048);
  } catch {
    return '';
  }
}

export function sanitizeSafeMediaUrl(
  raw?: string | null,
  { allowDataImage = true }: { allowDataImage?: boolean } = {},
): string {
  if (typeof raw !== 'string') return '';
  const cleaned = raw.replace(/[\u0000-\u001F\u007F]/g, '').trim();
  if (!cleaned) return '';

  if (allowDataImage && SAFE_RASTER_DATA_IMAGE_RE.test(cleaned)) {
    return cleaned;
  }

  if (SAFE_INTERNAL_PATH_RE.test(cleaned)) {
    return cleaned.slice(0, 2048);
  }

  return sanitizeSafeExternalUrl(cleaned);
}
