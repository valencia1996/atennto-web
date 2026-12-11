import {
  ATENNTO_CONNECTION_FEE_COP,
  ATENNTO_WHATSAPP,
  PAYMENT_METHOD_LABELS,
  formatCop,
  type BusinessRecord,
  type OrderRecord,
} from '../data/directory';

export interface OrderFinancialBreakdown {
  productsSubtotal: number;
  deliveryFee: number;
  connectionFee: number;
  totalDoorAmount: number;
}

/**
 * Calcula el desglose transparente de una orden (compatible con despachos directos y órdenes previas).
 */
export function getOrderBreakdown(order: OrderRecord): OrderFinancialBreakdown {
  const deliveryFee = order.deliveryFee ?? 0;
  const connectionFee =
    typeof order.connectionFee === 'number'
      ? order.connectionFee
      : order.dispatchModel === 'despacho_directo'
        ? ATENNTO_CONNECTION_FEE_COP
        : 0;
  const productsSubtotal =
    typeof order.productsSubtotal === 'number'
      ? order.productsSubtotal
      : Math.max(0, order.totalAmount - deliveryFee - connectionFee);
  const totalDoorAmount = productsSubtotal + deliveryFee + connectionFee;

  return {
    productsSubtotal,
    deliveryFee,
    connectionFee,
    totalDoorAmount,
  };
}

/**
 * Construye una URL oficial de WhatsApp sanitizando caracteres no numéricos del teléfono.
 */
export function buildWhatsAppHref(phone: string, message: string): string {
  const digits = String(phone || '').replace(/\D/g, '').replace(/^0+/, '');
  let normalizedPhone = digits;
  if (digits.startsWith('57')) {
    const local = digits.slice(2).replace(/^0+/, '');
    if (local.length === 10) {
      normalizedPhone = `57${local}`;
    }
  } else if (digits.length === 10 && (digits.startsWith('3') || digits.startsWith('60'))) {
    normalizedPhone = `57${digits}`;
  }
  const target =
    normalizedPhone.length >= 10 && normalizedPhone.length <= 15
      ? normalizedPhone
      : ATENNTO_WHATSAPP;
  const cleanMessage = String(message || '')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .slice(0, 4000);
  return `https://wa.me/${target}?text=${encodeURIComponent(cleanMessage)}`;
}

/**
 * Genera el mensaje estructurado de comanda exclusivo para el comercio.
 * Nunca expone productos de otras tiendas del Carriel.
 */
export function buildMerchantComandaWhatsAppMessage(
  order: OrderRecord,
  business?: BusinessRecord | null,
): string {
  const breakdown = getOrderBreakdown(order);
  const storeName = business?.nombre ?? 'Comercio Aliado';

  const scopedPockets = (order.bolsillos ?? [])
    .map((pocket) => ({
      ...pocket,
      items: pocket.items.filter(
        (item) => !item.comercioId || item.comercioId === order.businessId,
      ),
    }))
    .filter((pocket) => pocket.items.length > 0);

  const productLines: string[] = [];
  if (scopedPockets.length > 0) {
    scopedPockets.forEach((pocket) => {
      productLines.push(`${pocket.bolsilloIcono} *${pocket.bolsilloNombre}* (${pocket.zonaLabel}):`);
      pocket.items.forEach((item) => {
        productLines.push(
          `  • ${item.nombre} x${item.cantidad} — ${formatCop(item.unitAmount * item.cantidad)}`,
        );
      });
    });
  } else {
    productLines.push(
      `  • ${order.itemName} (x${order.quantity}) — ${formatCop(breakdown.productsSubtotal)}`,
    );
  }

  const paymentSummary =
    order.paymentMethod === 'contra_entrega'
      ? order.cashGivenAmount && order.cashGivenAmount > 0
        ? `Efectivo contra entrega (cliente paga con ${formatCop(order.cashGivenAmount)} · cambio sugerido: ${formatCop(order.cashChangeAmount ?? Math.max(0, order.cashGivenAmount - breakdown.totalDoorAmount))})`
        : 'Efectivo contra entrega (pago exacto)'
      : PAYMENT_METHOD_LABELS[order.paymentMethod];

  const lines = [
    `📦 *NUEVA COMANDA ATENNTO ${order.code}*`,
    `Comercio: *${storeName}*`,
    `Estado: *Despacho Solicitado* (Liquidación contra entrega)`,
    '',
    '🧾 *Productos de tu local:*',
    ...productLines,
    '',
    `💵 *Valor productos (100% para tu local):* ${formatCop(breakdown.productsSubtotal)}`,
    `💳 *Forma de pago al entregar:* ${paymentSummary}`,
    '',
    '👤 *Datos de despacho:*',
    `• Cliente: ${order.customerName}`,
    `• WhatsApp cliente: ${order.customerPhone}`,
    `• Destino: ${order.deliveryZone ? `${order.deliveryZone} — ` : ''}${order.customerAddress}`,
    order.shortReference ? `• Punto de referencia: ${order.shortReference}` : null,
    order.notes ? `• Notas de empaque/entrega: ${order.notes}` : null,
    '',
    '🛵 Un mandadero de *Aquí Fue Logística* recogerá esta comanda en tu local.',
  ].filter((line): line is string => line !== null);

  return lines.join('\n');
}

/**
 * Genera el mensaje completo de copia de seguridad para que el cliente envíe
 * su orden (o lote multi-comercio del Carriel) a la Central de WhatsApp ATENNTO.
 */
export function buildCentralBackupWhatsAppMessage(
  batchOrders: OrderRecord[],
  businesses: BusinessRecord[],
): string {
  if (batchOrders.length === 0) return '';

  const primary = batchOrders[0];
  let totalProducts = 0;
  let totalFreight = 0;
  let totalConnection = 0;

  const storeBlocks = batchOrders.map((ord) => {
    const biz = businesses.find((b) => b.id === ord.businessId);
    const b = getOrderBreakdown(ord);
    totalProducts += b.productsSubtotal;
    totalFreight += b.deliveryFee;
    totalConnection += b.connectionFee;

    const scopedItems = (ord.bolsillos ?? []).flatMap((p) =>
      p.items.filter((it) => !it.comercioId || it.comercioId === ord.businessId),
    );
    const itemsText =
      scopedItems.length > 0
        ? scopedItems
            .map(
              (it) =>
                `   - ${it.nombre} (x${it.cantidad}): ${formatCop(it.unitAmount * it.cantidad)}`,
            )
            .join('\n')
        : `   - ${ord.itemName} (x${ord.quantity}): ${formatCop(b.productsSubtotal)}`;

    return `🏪 *${biz?.nombre ?? 'Comercio'}* (${ord.code})\n${itemsText}`;
  });

  const totalDoor = totalProducts + totalFreight + totalConnection;
  const paymentDetail =
    primary.paymentMethod === 'contra_entrega'
      ? primary.cashGivenAmount && primary.cashGivenAmount > 0
        ? `Efectivo Contra Entrega Rural (paga con ${formatCop(primary.cashGivenAmount)} · cambio: ${formatCop(Math.max(0, primary.cashGivenAmount - totalDoor))})`
        : 'Efectivo Contra Entrega Rural (pago exacto)'
      : PAYMENT_METHOD_LABELS[primary.paymentMethod];

  const orderCodes = batchOrders.map((o) => o.code).join(', ');

  const pinLines = batchOrders
    .filter((o) => Boolean(o.deliveryPin))
    .map((o) =>
      batchOrders.length > 1
        ? `• ${o.code}: *${o.deliveryPin}*`
        : `• Código PIN de Entrega (OTP): *${o.deliveryPin}*`,
    );

  const lines = [
    `🚀 *COPIA DE DESPACHO ATENNTO* (${orderCodes})`,
    primary.carrielBatchCode
      ? `🎒 Lote Carriel: ${primary.carrielBatchCode}`
      : null,
    `Estado: *Despacho Solicitado* · Pago en puerta`,
    '',
    ...(pinLines.length > 0
      ? [
          '🔐 *PROTOCOLO DE CUSTODIA OTP (SOLO PARA EL CLIENTE):*',
          ...pinLines,
          '_Dicta este PIN de 4 dígitos al mandadero únicamente al recibir tu pedido en la puerta._',
          '',
        ]
      : []),
    '📋 *Resumen por comercio:*',
    ...storeBlocks,
    '',
    '💰 *Desglose transparente (Pago al recibir):*',
    `• Valor productos (100% comercios): ${formatCop(totalProducts)}`,
    `• Flete y transporte Aquí Fue: ${formatCop(totalFreight)}`,
    `• Tarifa conexión tecnológica ATENNTO: ${formatCop(totalConnection)}`,
    `• *TOTAL A PAGAR EN LA PUERTA:* ${formatCop(totalDoor)}`,
    `• Método en destino: ${paymentDetail}`,
    '',
    '📍 *Entrega:*',
    `• Cliente: ${primary.customerName} (${primary.customerPhone})`,
    `• Zona / Dirección: ${primary.deliveryZone ? `${primary.deliveryZone} — ` : ''}${primary.customerAddress}`,
    primary.shortReference ? `• Referencia: ${primary.shortReference}` : null,
    primary.notes ? `• Notas: ${primary.notes}` : null,
  ].filter((line): line is string => line !== null);

  return lines.join('\n');
}

export interface TrackerStageDescriptor {
  index: 0 | 1 | 2 | 3;
  label: string;
  subtitle: string;
}

export const FOUR_STAGE_TRACKER_STEPS: TrackerStageDescriptor[] = [
  {
    index: 0,
    label: 'Pedido Enviado',
    subtitle:
      'Orden de despacho emitida y enrutada al comercio y a la red Aquí Fue',
  },
  {
    index: 1,
    label: 'Comercio Alistando',
    subtitle: 'El comercio está preparando y empacando tus bolsillos del Carriel',
  },
  {
    index: 2,
    label: 'Mandadero en Camino',
    subtitle:
      'Tu mandadero de Aquí Fue va en ruta hacia tu dirección o vereda en Cisneros',
  },
  {
    index: 3,
    label: 'Entregado y Pagado',
    subtitle:
      'Despacho liquidado en puerta · 5 Sellos de Tinta de COCO desbloqueados',
  },
];

/**
 * Mapea el estado operativo de la orden a las 4 etapas oficiales del rastreo:
 * [Pedido Enviado] -> [Comercio Alistando] -> [Mandadero en Camino] -> [Entregado y Pagado]
 */
export function getTrackerStageIndex(order: OrderRecord): 0 | 1 | 2 | 3 {
  if (
    order.status === 'Entregado' ||
    order.paidOnDelivery ||
    order.customerConfirmed ||
    order.courierRouteStage === 'Entregado'
  ) {
    return 3;
  }
  if (
    order.status === 'Listo / En Camino' ||
    order.courierRouteStage === 'En camino' ||
    order.courierRouteStage === 'Recogido en local'
  ) {
    return 2;
  }
  if (order.status === 'Aceptado' || order.status === 'En Preparación') {
    return 1;
  }
  return 0;
}
