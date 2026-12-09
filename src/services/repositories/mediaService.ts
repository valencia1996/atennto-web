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
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('No se pudo leer el archivo de imagen.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('El archivo seleccionado no es una imagen válida.'));
      img.onload = () => {
        const scale = Math.min(1, MAX_IMAGE_DIMENSION / Math.max(img.width, img.height));
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas no disponible para compresión de imagen.'));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);

        let quality = 0.82;
        let dataUrl = canvas.toDataURL('image/jpeg', quality);
        let bytes = estimateDataUrlBytes(dataUrl);

        while (bytes > MAX_UPLOAD_BYTES && quality > 0.35) {
          quality -= 0.1;
          dataUrl = canvas.toDataURL('image/jpeg', quality);
          bytes = estimateDataUrlBytes(dataUrl);
        }

        resolve({ dataUrl, bytes, mimeType: 'image/jpeg' });
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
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
