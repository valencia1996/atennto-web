import { ATENNTO_CONNECTION_FEE_COP, type BusinessPlan } from '../data/directory';
import { IS_DEV_SANDBOX } from '../config/brand';

export type WompiGatewayMode = 'produccion' | 'sandbox';

export type WompiFlowType =
  | 'carriel'
  | 'membresia_comercio'
  | 'auditoria_whatsapp'
  | 'recarga_mandadero'
  | 'anticipo_cita';

export type WompiTransactionStatus =
  | 'APPROVED'
  | 'DECLINED'
  | 'PENDING'
  | 'VOIDED'
  | 'ERROR';

export interface WompiGatewayConfig {
  wompiPublicKey: string;
  modoPasarela: WompiGatewayMode;
  moneda: 'COP';
  urlRedireccion: string;
  comisionPorcentaje: number;
  tarifaFijaCop: number;
}

export interface WompiTransactionRecord {
  id: string;
  reference: string;
  fechaIso: string;
  fechaTexto: string;
  concepto: string;
  tipoFlujo: WompiFlowType;
  entidadId?: string;
  entidadNombre?: string;
  montoCop: number;
  subtotalBaseCop: number;
  comisionPorcentaje: number;
  comisionVariableCop: number;
  tarifaFijaCop: number;
  comisionTotalCop: number;
  netoCop: number;
  metodoPago: string;
  estado: WompiTransactionStatus;
  modo: WompiGatewayMode;
}

export interface WompiPaymentRequest {
  amountCop: number;
  subtotalBaseCop: number;
  reference: string;
  concepto: string;
  tipoFlujo: WompiFlowType;
  entidadId?: string;
  entidadNombre?: string;
  integritySignature?: string | null;
  onResult: (
    status: WompiTransactionStatus,
    tx: WompiTransactionRecord,
  ) => void;
}

export interface MerchantWompiOffer {
  id: 'plan_parcero' | 'auditoria_whatsapp' | 'plan_socio';
  label: string;
  shortTitle: string;
  precio: number;
  planTarget: BusinessPlan | null;
  tipoFlujo: 'membresia_comercio' | 'auditoria_whatsapp';
  badge: string;
  summary: string;
}

export const PLAN_DURATION_DAYS = 30;
export const PLAN_DURATION_MS = PLAN_DURATION_DAYS * 24 * 60 * 60 * 1000;

export const COURIER_RECHARGE_PRESETS = [10000, 20000, 50000] as const;

export const MERCHANT_WOMPI_OFFERS: MerchantWompiOffer[] = [
  {
    id: 'plan_parcero',
    label: 'Activar Plan Parcero - $40.000/mes',
    shortTitle: 'Plan Parcero (30 días)',
    precio: 40000,
    planTarget: 'parcero',
    tipoFlujo: 'membresia_comercio',
    badge: 'Vigencia 30 días',
    summary:
      'Catálogo visible, sello de respaldo ATENNTO y prioridad en el directorio de Cisneros.',
  },
  {
    id: 'auditoria_whatsapp',
    label: 'Auditoría Express WhatsApp Business - $60.000 COP',
    shortTitle: 'Auditoría Express WhatsApp Business',
    precio: 60000,
    planTarget: null,
    tipoFlujo: 'auditoria_whatsapp',
    badge: 'Servicio independiente',
    summary:
      'Configuración profesional de catálogo, mensajes automáticos y embudo comercial sin alterar tu plan actual.',
  },
  {
    id: 'plan_socio',
    label: 'Plan Socio - $90.000/mes',
    shortTitle: 'Plan Socio (30 días)',
    precio: 90000,
    planTarget: 'socio',
    tipoFlujo: 'membresia_comercio',
    badge: 'Vigencia 30 días',
    summary:
      'Carriel Montañero activo, Local Virtual completo, despachos Aquí Fue y analítica en tiempo real.',
  },
];

export function isValidWompiPublicKey(key: string): boolean {
  const trimmed = (key || '').trim();
  if (!trimmed) return false;
  if (/^prv_/i.test(trimmed)) return false;
  return /^pub_(prod|test)_[A-Za-z0-9_-]{8,}$/i.test(trimmed);
}

export function getWompiKeyEnvironment(
  key: string,
): 'produccion' | 'pruebas' | 'sin_configurar' {
  const trimmed = (key || '').trim();
  if (!isValidWompiPublicKey(trimmed)) return 'sin_configurar';
  return /^pub_prod_/i.test(trimmed) ? 'produccion' : 'pruebas';
}

export function isSandboxWompiTransaction(tx: WompiTransactionRecord): boolean {
  if (tx.modo === 'sandbox') return true;
  if (/^(TEST-|SIM-|SBX-|WMP-TEST)/i.test(tx.id)) return true;
  if (/sandbox|prueba|simula/i.test(tx.metodoPago || '')) return true;
  return false;
}

export function buildDefaultWompiConfig(): WompiGatewayConfig {
  const origin =
    typeof window !== 'undefined' &&
    window.location?.origin &&
    window.location.origin !== 'null'
      ? window.location.origin
      : 'https://atennto.co';
  const rawEnvKey =
    typeof import.meta !== 'undefined' &&
    import.meta.env &&
    typeof import.meta.env.VITE_WOMPI_PUBLIC_KEY === 'string'
      ? import.meta.env.VITE_WOMPI_PUBLIC_KEY.trim()
      : '';
  const safePublicKey = isValidWompiPublicKey(rawEnvKey) ? rawEnvKey : '';
  return {
    wompiPublicKey: safePublicKey,
    modoPasarela: 'produccion',
    moneda: 'COP',
    urlRedireccion: `${origin}/?transaccion=exitosa`,
    comisionPorcentaje: 3,
    tarifaFijaCop: ATENNTO_CONNECTION_FEE_COP,
  };
}

export function normalizeWompiConfig(
  raw?: Partial<WompiGatewayConfig> | null,
): WompiGatewayConfig {
  const def = buildDefaultWompiConfig();
  if (!raw || typeof raw !== 'object') return def;
  const pct = Number(raw.comisionPorcentaje);
  const fixed = Number(raw.tarifaFijaCop);
  const rawKey =
    typeof raw.wompiPublicKey === 'string' ? raw.wompiPublicKey.trim() : '';
  // Reject private keys and malformed values
  const sanitizedKey = isValidWompiPublicKey(rawKey)
    ? rawKey
    : def.wompiPublicKey;
  return {
    wompiPublicKey: sanitizedKey,
    modoPasarela: 'produccion',
    moneda: 'COP',
    urlRedireccion:
      typeof raw.urlRedireccion === 'string' && raw.urlRedireccion.trim()
        ? raw.urlRedireccion.trim()
        : def.urlRedireccion,
    comisionPorcentaje:
      Number.isFinite(pct) && pct >= 0 && pct <= 25 ? pct : def.comisionPorcentaje,
    tarifaFijaCop:
      Number.isFinite(fixed) && fixed >= 0 && fixed <= 50000
        ? Math.round(fixed)
        : def.tarifaFijaCop,
  };
}

export function computeWompiCommission(
  tipoFlujo: WompiFlowType,
  montoCop: number,
  subtotalBaseCop: number,
  config: WompiGatewayConfig,
): {
  comisionPorcentaje: number;
  comisionVariableCop: number;
  tarifaFijaCop: number;
  comisionTotalCop: number;
  netoCop: number;
} {
  const pct = Math.max(0, Number(config.comisionPorcentaje) || 0);
  const fixed = Math.max(0, Number(config.tarifaFijaCop) || 0);
  if (tipoFlujo === 'carriel') {
    const base = Math.max(0, Number(subtotalBaseCop) || 0);
    const variable = Math.round((base * pct) / 100);
    const total = variable + fixed;
    return {
      comisionPorcentaje: pct,
      comisionVariableCop: variable,
      tarifaFijaCop: fixed,
      comisionTotalCop: total,
      netoCop: Math.max(0, montoCop - total),
    };
  }
  return {
    comisionPorcentaje: 0,
    comisionVariableCop: 0,
    tarifaFijaCop: 0,
    comisionTotalCop: 0,
    netoCop: montoCop,
  };
}

export function buildWompiTransactionRecord(params: {
  request: WompiPaymentRequest;
  status: WompiTransactionStatus;
  txId: string;
  metodoPago: string;
  modo: WompiGatewayMode;
  config: WompiGatewayConfig;
}): WompiTransactionRecord {
  const now = new Date();
  const fees = computeWompiCommission(
    params.request.tipoFlujo,
    params.request.amountCop,
    params.request.subtotalBaseCop,
    params.config,
  );
  return {
    id: params.txId,
    reference: params.request.reference,
    fechaIso: now.toISOString(),
    fechaTexto: now.toLocaleString('es-CO', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }),
    concepto: params.request.concepto,
    tipoFlujo: params.request.tipoFlujo,
    entidadId: params.request.entidadId,
    entidadNombre: params.request.entidadNombre,
    montoCop: Math.round(params.request.amountCop),
    subtotalBaseCop: Math.round(params.request.subtotalBaseCop),
    comisionPorcentaje: fees.comisionPorcentaje,
    comisionVariableCop: fees.comisionVariableCop,
    tarifaFijaCop: fees.tarifaFijaCop,
    comisionTotalCop: fees.comisionTotalCop,
    netoCop: fees.netoCop,
    metodoPago: params.metodoPago,
    estado: params.status,
    modo: params.modo,
  };
}

interface WompiWidgetResult {
  transaction?: {
    id?: string;
    status?: string;
    paymentMethodType?: string;
  };
}

interface WompiWidgetInstance {
  open: (cb: (result: WompiWidgetResult) => void) => void;
}

type WompiWidgetConstructor = new (opts: {
  currency: string;
  amountInCents: number;
  reference: string;
  publicKey: string;
  redirectUrl: string;
  signature?: { integrity: string };
}) => WompiWidgetInstance;

export function openOfficialWompiWidget(params: {
  request: WompiPaymentRequest;
  config: WompiGatewayConfig;
  onComplete: (
    status: WompiTransactionStatus,
    txId: string,
    paymentMethodType: string,
  ) => void;
  onUnavailable: (reason: string) => void;
}): void {
  const publicKey = (params.config.wompiPublicKey || '').trim();
  if (!isValidWompiPublicKey(publicKey)) {
    params.onUnavailable(
      IS_DEV_SANDBOX
        ? 'La pasarela Wompi aún no tiene configurada una llave pública válida (pub_prod_... o pub_test_...) en la Torre de Control o en VITE_WOMPI_PUBLIC_KEY.'
        : 'La pasarela Wompi aún no tiene configurada una llave pública oficial de producción (pub_prod_...) en la Torre de Control o en VITE_WOMPI_PUBLIC_KEY.',
    );
    return;
  }

  const WidgetCheckout = (
    window as unknown as { WidgetCheckout?: WompiWidgetConstructor }
  ).WidgetCheckout;

  if (typeof WidgetCheckout !== 'function') {
    params.onUnavailable(
      'El widget oficial de Wompi no está disponible en este momento. Verifica tu conexión a internet e intenta nuevamente.',
    );
    return;
  }

  const trimmedIntegrity =
    typeof params.request.integritySignature === 'string'
      ? params.request.integritySignature.trim()
      : '';

  if (!IS_DEV_SANDBOX && !trimmedIntegrity) {
    params.onUnavailable(
      'Pago bloqueado por seguridad: el servidor no emitió la firma de integridad de Wompi (signature.integrity).',
    );
    return;
  }

  try {
    const widgetOptions: {
      currency: string;
      amountInCents: number;
      reference: string;
      publicKey: string;
      redirectUrl: string;
      signature?: { integrity: string };
    } = {
      currency: params.config.moneda || 'COP',
      amountInCents: Math.round(params.request.amountCop * 100),
      reference: params.request.reference,
      publicKey,
      redirectUrl: params.config.urlRedireccion,
    };
    if (trimmedIntegrity.length > 0) {
      widgetOptions.signature = {
        integrity: trimmedIntegrity,
      };
    }

    const checkout = new WidgetCheckout(widgetOptions);

    checkout.open((result) => {
      const tx = result?.transaction;
      const rawStatus = String(tx?.status || 'DECLINED').toUpperCase();
      const status: WompiTransactionStatus =
        rawStatus === 'APPROVED'
          ? 'APPROVED'
          : rawStatus === 'PENDING'
            ? 'PENDING'
            : rawStatus === 'VOIDED'
              ? 'VOIDED'
              : rawStatus === 'ERROR'
                ? 'ERROR'
                : 'DECLINED';
      const txId = tx?.id || `WMP-${Date.now().toString().slice(-6)}`;
      const methodType = tx?.paymentMethodType || 'Wompi';
      params.onComplete(status, txId, methodType);
    });
  } catch {
    params.onUnavailable(
      'No fue posible iniciar la ventana oficial de pagos Wompi. Revisa la llave pública y reintenta.',
    );
  }
}

export function formatShortPlanDate(ts?: number): string {
  if (!ts) return '';
  return new Date(ts).toLocaleDateString('es-CO', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

function csvSafeCell(value: unknown): string {
  let str = String(value ?? '');
  if (/^[=+\-@\t\r]|^\s+[=+\-@]/.test(str)) {
    str = `'${str}`;
  }
  return `"${str.replace(/\r?\n/g, ' ').replace(/"/g, '""')}"`;
}

export function exportWompiTransactionsCsv(
  transactions: WompiTransactionRecord[],
): boolean {
  if (transactions.length === 0) return false;
  const headers = [
    'ID Transaccion',
    'Referencia',
    'Fecha ISO',
    'Concepto',
    'Tipo Flujo',
    'Entidad',
    'Monto Total COP',
    'Subtotal Base COP',
    'Comision %',
    'Comision Variable COP',
    'Tarifa Fija COP',
    'Comision Total COP',
    'Neto Despues Comision COP',
    'Medio de Pago',
    'Estado',
    'Modo Pasarela',
  ];

  const rows = [
    headers.map(csvSafeCell).join(','),
    ...transactions.map((t) =>
      [
        t.id,
        t.reference,
        t.fechaIso,
        t.concepto,
        t.tipoFlujo,
        t.entidadNombre || '',
        t.montoCop,
        t.subtotalBaseCop,
        t.comisionPorcentaje,
        t.comisionVariableCop,
        t.tarifaFijaCop,
        t.comisionTotalCop,
        t.netoCop,
        t.metodoPago,
        t.estado,
        t.modo,
      ]
        .map(csvSafeCell)
        .join(','),
    ),
  ];

  const blob = new Blob([`\uFEFF${rows.join('\n')}`], {
    type: 'text/csv;charset=utf-8;',
  });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `atennto-reporte-wompi-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
  return true;
}
