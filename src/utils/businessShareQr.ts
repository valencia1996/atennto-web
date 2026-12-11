import QRCode from 'qrcode';
import type { BusinessRecord } from '../data/directory';

export function slugifyBusinessName(raw: string): string {
  return String(raw || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function buildBusinessDirectUrl(
  business: Pick<BusinessRecord, 'id'>,
): string {
  const origin =
    typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin
      : 'https://atennto.co';
  return `${origin}/?comercio=${encodeURIComponent(business.id)}`;
}

export function matchBusinessByQueryParam(
  businesses: BusinessRecord[],
  rawParam: string | null | undefined,
): BusinessRecord | undefined {
  const query = String(rawParam || '').trim();
  if (!query || businesses.length === 0) return undefined;

  const exactId = businesses.find((b) => b.id === query);
  if (exactId) return exactId;

  const lowered = query.toLowerCase();
  const ciId = businesses.find((b) => b.id.toLowerCase() === lowered);
  if (ciId) return ciId;

  const normalizedSlug = slugifyBusinessName(query);
  if (!normalizedSlug) return undefined;

  return businesses.find(
    (b) =>
      slugifyBusinessName(b.id) === normalizedSlug ||
      slugifyBusinessName(b.nombre) === normalizedSlug,
  );
}

export async function copyBusinessDirectUrl(
  business: Pick<BusinessRecord, 'id'>,
): Promise<{ ok: boolean; url: string }> {
  const url = buildBusinessDirectUrl(business);
  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(url);
      return { ok: true, url };
    }
  } catch {
    // Fallback below
  }

  try {
    if (typeof document !== 'undefined') {
      const textarea = document.createElement('textarea');
      textarea.value = url;
      textarea.setAttribute('readonly', 'true');
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      const copied = document.execCommand('copy');
      document.body.removeChild(textarea);
      return { ok: copied, url };
    }
  } catch {
    // Ignore fallback error
  }

  return { ok: false, url };
}

function drawWrappedCenteredText(
  ctx: CanvasRenderingContext2D,
  text: string,
  centerX: number,
  startY: number,
  maxWidth: number,
  lineHeight: number,
  maxLines: number,
): number {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return startY;

  const lines: string[] = [];
  let current = words[0];

  for (let i = 1; i < words.length; i += 1) {
    const candidate = `${current} ${words[i]}`;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      lines.push(current);
      current = words[i];
      if (lines.length === maxLines - 1) {
        const rest = [current, ...words.slice(i + 1)].join(' ');
        let clipped = rest;
        while (
          clipped.length > 3 &&
          ctx.measureText(`${clipped}…`).width > maxWidth
        ) {
          clipped = clipped.slice(0, -1);
        }
        lines.push(clipped === rest ? rest : `${clipped.trim()}…`);
        current = '';
        break;
      }
    }
  }
  if (current) lines.push(current);

  lines.forEach((line, idx) => {
    ctx.fillText(line, centerX, startY + idx * lineHeight);
  });

  return startY + lines.length * lineHeight;
}

export async function downloadBusinessQrPng(
  business: Pick<BusinessRecord, 'id' | 'nombre' | 'sector'>,
): Promise<{ ok: boolean; filename: string; url: string }> {
  const url = buildBusinessDirectUrl(business);
  const slug = slugifyBusinessName(business.nombre || business.id) || 'comercio';
  const filename = `qr-atennto-${slug}.png`;

  const cardWidth = 800;
  const cardHeight = 980;
  const qrSize = 520;

  const qrCanvas = document.createElement('canvas');
  await QRCode.toCanvas(qrCanvas, url, {
    width: qrSize,
    margin: 2,
    errorCorrectionLevel: 'M',
    color: {
      dark: '#1D3557',
      light: '#FFFFFF',
    },
  });

  const canvas = document.createElement('canvas');
  canvas.width = cardWidth;
  canvas.height = cardHeight;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('No se pudo inicializar el lienzo para generar el QR.');
  }

  // White print-ready background
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, cardWidth, cardHeight);

  // Subtle frame for easy cutting/printing
  ctx.strokeStyle = '#E2E8F0';
  ctx.lineWidth = 4;
  ctx.strokeRect(18, 18, cardWidth - 36, cardHeight - 36);

  // Top ATENNTO burgundy header band
  ctx.fillStyle = '#6B1724';
  ctx.fillRect(18, 18, cardWidth - 36, 112);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#FFFFFF';
  ctx.font = 'bold 34px system-ui, -apple-system, BlinkMacSystemFont, sans-serif';
  ctx.fillText('ATENNTO · CISNEROS', cardWidth / 2, 62);

  ctx.fillStyle = '#FDE8EA';
  ctx.font = '600 18px system-ui, -apple-system, BlinkMacSystemFont, sans-serif';
  ctx.fillText('LOCAL VIRTUAL Y PEDIDOS EN LÍNEA', cardWidth / 2, 98);

  // Business name and sector
  ctx.fillStyle = '#1D3557';
  ctx.font = 'bold 36px system-ui, -apple-system, BlinkMacSystemFont, sans-serif';
  const afterTitleY = drawWrappedCenteredText(
    ctx,
    business.nombre || 'Comercio Aliado',
    cardWidth / 2,
    188,
    cardWidth - 110,
    44,
    2,
  );

  if (business.sector) {
    ctx.fillStyle = '#1B4332';
    ctx.font = '600 20px system-ui, -apple-system, BlinkMacSystemFont, sans-serif';
    ctx.fillText(business.sector, cardWidth / 2, afterTitleY + 12);
  }

  // QR frame + QR image
  const qrTop = 286;
  const qrLeft = Math.round((cardWidth - qrSize) / 2);

  ctx.fillStyle = '#F8FAFC';
  ctx.fillRect(qrLeft - 22, qrTop - 22, qrSize + 44, qrSize + 44);
  ctx.strokeStyle = '#CBD5E1';
  ctx.lineWidth = 3;
  ctx.strokeRect(qrLeft - 22, qrTop - 22, qrSize + 44, qrSize + 44);

  ctx.drawImage(qrCanvas, qrLeft, qrTop, qrSize, qrSize);

  // Footer instructions
  ctx.fillStyle = '#1D3557';
  ctx.font = 'bold 24px system-ui, -apple-system, BlinkMacSystemFont, sans-serif';
  ctx.fillText(
    'Escanea con tu cámara para ver la ficha',
    cardWidth / 2,
    qrTop + qrSize + 64,
  );

  ctx.fillStyle = '#475569';
  ctx.font = '500 19px system-ui, -apple-system, BlinkMacSystemFont, sans-serif';
  ctx.fillText(
    'Catálogo, horarios, citas y pedidos en ATENNTO',
    cardWidth / 2,
    qrTop + qrSize + 98,
  );

  ctx.fillStyle = '#64748B';
  ctx.font = '500 15px ui-monospace, SFMono-Regular, Menlo, monospace';
  const shortUrl = url.length > 62 ? `${url.slice(0, 59)}…` : url;
  ctx.fillText(shortUrl, cardWidth / 2, qrTop + qrSize + 136);

  const dataUrl = canvas.toDataURL('image/png');
  const link = document.createElement('a');
  link.href = dataUrl;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);

  return { ok: true, filename, url };
}
