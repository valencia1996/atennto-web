import type { MediaUploadResult } from './types';

const MAX_UPLOAD_BYTES = 500 * 1024; // 500 KB strict target for rural 4G & lightweight storage
const MAX_IMAGE_DIMENSION = 1280;

function estimateDataUrlBytes(dataUrl: string): number {
  const commaIdx = dataUrl.indexOf(',');
  if (commaIdx === -1) return dataUrl.length;
  const base64 = dataUrl.slice(commaIdx + 1);
  return Math.ceil((base64.length * 3) / 4);
}

/**
 * Compresses any camera/gallery image into a crisp JPEG under 500 KB.
 */
export async function compressImageUnder500Kb(
  file: File,
): Promise<{ dataUrl: string; bytes: number; mimeType: string }> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('El archivo seleccionado no es una imagen válida.'));
    };
    img.onload = () => {
      try {
        const scale = Math.min(1, MAX_IMAGE_DIMENSION / Math.max(img.width, img.height));
        let width = Math.max(1, Math.round(img.width * scale));
        let height = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas no disponible para compresión de imagen.'));
          return;
        }

        const renderAt = (w: number, h: number, q: number) => {
          canvas.width = w;
          canvas.height = h;
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(0, 0, w, h);
          ctx.drawImage(img, 0, 0, w, h);
          const url = canvas.toDataURL('image/jpeg', q);
          return { url, bytes: estimateDataUrlBytes(url) };
        };

        let quality = 0.82;
        let current = renderAt(width, height, quality);

        while (current.bytes > MAX_UPLOAD_BYTES && quality > 0.42) {
          quality = Math.max(0.4, Number((quality - 0.1).toFixed(2)));
          current = renderAt(width, height, quality);
        }

        // Si una foto de cámara muy detallada aún supera 500 KB, reducir dimensiones progresivamente
        while (current.bytes > MAX_UPLOAD_BYTES && Math.max(width, height) > 520) {
          width = Math.max(320, Math.round(width * 0.78));
          height = Math.max(320, Math.round(height * 0.78));
          current = renderAt(width, height, Math.min(quality, 0.7));
        }

        resolve({ dataUrl: current.url, bytes: current.bytes, mimeType: 'image/jpeg' });
      } finally {
        URL.revokeObjectURL(objectUrl);
      }
    };
    img.src = objectUrl;
  });
}

/**
 * Decoupled media upload adapter:
 * Ready to upload to `/api/media/upload` (S3 / R2 / Cloudinary signed URL) when configured,
 * falling back cleanly to compressed (< 500 KB) data URLs during local/SQLite operation.
 */
export async function uploadMediaAsset(
  file: File,
  folder: 'kyc' | 'kyb' | 'catalog' | 'avatars',
): Promise<MediaUploadResult> {
  const compressed = await compressImageUnder500Kb(file);

  const remoteUploadEnabled =
    typeof import.meta !== 'undefined' &&
    import.meta.env?.VITE_ENABLE_REMOTE_MEDIA_UPLOAD === 'true';

  if (remoteUploadEnabled) {
    try {
      const res = await fetch('/api/media/upload', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          folder,
          mimeType: compressed.mimeType,
          dataUrl: compressed.dataUrl,
        }),
      });
      if (res.ok) {
        const json = (await res.json()) as { url?: string };
        if (json.url) {
          return {
            url: json.url,
            bytes: compressed.bytes,
            mimeType: compressed.mimeType,
            storage: 'remote',
          };
        }
      }
    } catch {
      // Fallback safely to compressed inline dataUrl
    }
  }

  return {
    url: compressed.dataUrl,
    bytes: compressed.bytes,
    mimeType: compressed.mimeType,
    storage: 'compressed_inline',
  };
}
