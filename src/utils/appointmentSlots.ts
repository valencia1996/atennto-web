import {
  AppointmentRecord,
  BusinessBookingConfig,
  CISNEROS_ZONAS,
  DEFAULT_BUSINESS_BOOKING_CONFIG,
  HomeServiceZoneOption,
  ServiceModality,
} from '../types/booking';

export interface AvailableTimeSlot {
  startTime: string; // HH:mm
  endTime: string;   // HH:mm
  label: string;     // ej: "9:30 a. m."
  available: boolean;
  reason?: string;
  remainingCapacity: number;
}

export function parsePrecioCop(raw: string | number | undefined): number {
  if (typeof raw === 'number') {
    return Number.isFinite(raw) ? Math.max(0, Math.round(raw)) : 0;
  }
  if (!raw) return 0;
  const digits = String(raw).replace(/[^\d]/g, '');
  if (!digits) return 0;
  const parsed = Number.parseInt(digits, 10);
  return Number.isFinite(parsed) ? parsed : 0;
}

export function parseTimeToMinutes(timeStr: string): number {
  const [hStr = '0', mStr = '0'] = timeStr.split(':');
  const h = Number.parseInt(hStr, 10);
  const m = Number.parseInt(mStr, 10);
  if (Number.isNaN(h) || Number.isNaN(m)) return 0;
  return h * 60 + m;
}

export function minutesToTimeStr(totalMinutes: number): string {
  const clamped = Math.max(0, Math.min(23 * 60 + 59, Math.round(totalMinutes)));
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function formatTime12h(timeStr: string): string {
  const [hStr = '0', mStr = '00'] = timeStr.split(':');
  const h24 = Number.parseInt(hStr, 10);
  const m = Number.parseInt(mStr, 10);
  if (Number.isNaN(h24) || Number.isNaN(m)) return timeStr;
  const suffix = h24 >= 12 ? 'p. m.' : 'a. m.';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${String(m).padStart(2, '0')} ${suffix}`;
}

export function getColombiaTodayIso(): string {
  try {
    const formatter = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'America/Bogota',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    });
    return formatter.format(new Date());
  } catch {
    return new Date(Date.now() - 5 * 60 * 60 * 1000).toISOString().slice(0, 10);
  }
}

export function getColombiaCurrentMinutes(): number {
  try {
    const formatter = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'America/Bogota',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    });
    const parts = formatter.format(new Date());
    return parseTimeToMinutes(parts);
  } catch {
    const co = new Date(Date.now() - 5 * 60 * 60 * 1000);
    return co.getUTCHours() * 60 + co.getUTCMinutes();
  }
}

export function getDayOfWeekFromIsoDate(isoDate: string): number {
  const [y, m, d] = isoDate.split('-').map((n) => Number.parseInt(n, 10));
  if (!y || !m || !d) return 1;
  return new Date(y, m - 1, d).getDay();
}

export function getUpcomingDateOptions(daysCount = 14): Array<{
  iso: string;
  weekdayShort: string;
  dayNum: string;
  monthShort: string;
  dayOfWeek: number;
  isToday: boolean;
}> {
  const todayIso = getColombiaTodayIso();
  const [y, m, d] = todayIso.split('-').map((n) => Number.parseInt(n, 10));
  const baseDate = new Date(y, (m || 1) - 1, d || 1);
  const weekdays = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
  const months = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];

  const results = [];
  for (let i = 0; i < daysCount; i += 1) {
    const dt = new Date(baseDate.getFullYear(), baseDate.getMonth(), baseDate.getDate() + i);
    const iso = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
    results.push({
      iso,
      weekdayShort: weekdays[dt.getDay()],
      dayNum: String(dt.getDate()).padStart(2, '0'),
      monthShort: months[dt.getMonth()],
      dayOfWeek: dt.getDay(),
      isToday: i === 0,
    });
  }
  return results;
}

export function formatFriendlyDateEs(isoDate: string): string {
  const [y, m, d] = isoDate.split('-').map((n) => Number.parseInt(n, 10));
  if (!y || !m || !d) return isoDate;
  const dt = new Date(y, m - 1, d);
  const weekdays = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
  const months = [
    'enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio',
    'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre',
  ];
  return `${weekdays[dt.getDay()]} ${d} de ${months[dt.getMonth()]}`;
}

export function resolveHomeZone(zoneId?: string): HomeServiceZoneOption {
  return CISNEROS_ZONAS.find((z) => z.id === zoneId) || CISNEROS_ZONAS[0];
}

function intervalsOverlap(startA: number, endA: number, startB: number, endB: number): boolean {
  return startA < endB && startB < endA;
}

export interface ComputeSlotsParams {
  date: string; // YYYY-MM-DD
  bookingConfig?: BusinessBookingConfig;
  existingAppointments: AppointmentRecord[];
  businessId: string;
  durationMinutes: number;
  simultaneousCapacity?: number;
  modality: ServiceModality;
  zoneBufferMinutes?: number;
}

/**
 * Calcula los horarios realmente disponibles para un día, aplicando:
 * - Jornada semanal y descansos del negocio.
 * - Bloqueos manuales ("Bloquear horas hoy").
 * - Citas ya reservadas (no canceladas) respetando capacidad simultánea.
 * - Margen de traslado (ida y regreso) automático para servicios A DOMICILIO.
 */
export function getAvailableSlotsForDate({
  date,
  bookingConfig,
  existingAppointments,
  businessId,
  durationMinutes,
  simultaneousCapacity,
  modality,
  zoneBufferMinutes = 0,
}: ComputeSlotsParams): AvailableTimeSlot[] {
  const cfg = bookingConfig || DEFAULT_BUSINESS_BOOKING_CONFIG;
  const dayOfWeek = getDayOfWeekFromIsoDate(date);
  const daySchedule = cfg.weeklySchedule?.[dayOfWeek];

  if (!daySchedule || !daySchedule.enabled) {
    return [];
  }

  const workStart = parseTimeToMinutes(daySchedule.start);
  const workEnd = parseTimeToMinutes(daySchedule.end);
  const breakStart = daySchedule.breakStart ? parseTimeToMinutes(daySchedule.breakStart) : null;
  const breakEnd = daySchedule.breakEnd ? parseTimeToMinutes(daySchedule.breakEnd) : null;

  const duration = Math.max(15, durationMinutes || cfg.defaultDurationMinutes || 45);
  const step = Math.max(15, cfg.slotIntervalMinutes || 30);
  const capacity = Math.max(1, simultaneousCapacity || cfg.simultaneousCapacity || 1);
  const requestedBuffer = modality === 'a_domicilio' ? Math.max(0, zoneBufferMinutes) : 0;

  const todayIso = getColombiaTodayIso();
  const nowMinutes = getColombiaCurrentMinutes();
  const minLeadMinutes = modality === 'a_domicilio' ? Math.max(30, requestedBuffer + 15) : 15;

  const dayManualBlocks = (cfg.manualBlocks || []).filter((b) => b.date === date);
  const activeDayAppointments = existingAppointments.filter(
    (apt) =>
      apt.businessId === businessId &&
      apt.date === date &&
      apt.status !== 'cancelada'
  );

  const slots: AvailableTimeSlot[] = [];

  for (let startMin = workStart; startMin + duration <= workEnd; startMin += step) {
    const endMin = startMin + duration;
    // Ventana ocupada real incluyendo ida y regreso si es a domicilio
    const effectiveStart = startMin - requestedBuffer;
    const effectiveEnd = endMin + requestedBuffer;

    let available = true;
    let reason: string | undefined;

    // 1. Verificar que si es hoy, no haya pasado el horario (+ margen de anticipación)
    if (date === todayIso && startMin < nowMinutes + minLeadMinutes) {
      available = false;
      reason = 'Horario muy próximo o pasado';
    }

    // 2. Verificar jornada laboral con margen de salida para domicilio
    if (available && modality === 'a_domicilio' && (effectiveStart < workStart - 15 || effectiveEnd > workEnd + 30)) {
      available = false;
      reason = 'Sin margen de traslado dentro de jornada';
    }

    // 3. Verificar pausa de almuerzo / descanso
    if (
      available &&
      breakStart !== null &&
      breakEnd !== null &&
      intervalsOverlap(effectiveStart, effectiveEnd, breakStart, breakEnd)
    ) {
      available = false;
      reason = 'Horario de descanso del profesional';
    }

    // 4. Verificar bloqueos manuales del comercio
    if (available) {
      const blockedByManual = dayManualBlocks.find((blk) =>
        intervalsOverlap(
          effectiveStart,
          effectiveEnd,
          parseTimeToMinutes(blk.startTime),
          parseTimeToMinutes(blk.endTime)
        )
      );
      if (blockedByManual) {
        available = false;
        reason = blockedByManual.reason || 'Bloqueado por el negocio';
      }
    }

    // 5. Verificar colisión contra citas existentes (teniendo en cuenta el buffer de las citas a domicilio ya agendadas)
    let overlappingCount = 0;
    if (available) {
      for (const existing of activeDayAppointments) {
        const exBuf = existing.modality === 'a_domicilio' ? Math.max(0, existing.travelBufferMinutes || 0) : 0;
        const exStart = parseTimeToMinutes(existing.startTime) - exBuf;
        const exEnd = parseTimeToMinutes(existing.endTime) + exBuf;
        if (intervalsOverlap(effectiveStart, effectiveEnd, exStart, exEnd)) {
          overlappingCount += 1;
        }
      }
      if (overlappingCount >= capacity) {
        available = false;
        reason = 'Cupo ocupado';
      }
    }

    const startTime = minutesToTimeStr(startMin);
    const endTime = minutesToTimeStr(endMin);

    slots.push({
      startTime,
      endTime,
      label: formatTime12h(startTime),
      available,
      reason,
      remainingCapacity: available ? Math.max(0, capacity - overlappingCount) : 0,
    });
  }

  return slots;
}

export function normalizeColombiaWhatsApp(phone: string): string {
  const digits = (phone || '').replace(/\D/g, '').replace(/^0+/, '');
  if (!digits) return '';
  if (digits.startsWith('57')) {
    const rest = digits.slice(2).replace(/^0+/, '');
    if (rest.length === 10 && (rest.startsWith('3') || rest.startsWith('60'))) {
      return `57${rest}`;
    }
    if (digits.length === 12) return digits;
  }
  if (digits.length === 10 && (digits.startsWith('3') || digits.startsWith('60'))) {
    return `57${digits}`;
  }
  if (digits.length >= 10 && digits.length <= 15) {
    return digits.startsWith('57') ? digits : `57${digits.slice(-10)}`;
  }
  return '';
}

export function buildAppointmentWhatsAppMessage(appointment: AppointmentRecord): string {
  const modalityLabel =
    appointment.modality === 'a_domicilio'
      ? 'A DOMICILIO (profesional se desplaza)'
      : 'EN LOCAL (cliente asiste al establecimiento)';

  const lines = [
    `Hola *${appointment.businessName}*, deseo confirmar mi *cita* agendada desde *ATENNTO*:`,
    '',
    `📌 *Código de cita:* ${appointment.code}`,
    `🛎️ *Servicio:* ${appointment.serviceName}`,
    `📅 *Fecha:* ${formatFriendlyDateEs(appointment.date)} (${appointment.date})`,
    `⏰ *Hora:* ${formatTime12h(appointment.startTime)} a ${formatTime12h(appointment.endTime)} (${appointment.durationMinutes} min)`,
    `📍 *Modalidad:* ${modalityLabel}`,
  ];

  if (appointment.modality === 'a_domicilio') {
    lines.push(`🗺️ *Zona / Vereda:* ${appointment.zoneName || 'Cisneros'}`);
    if (appointment.clientAddress) {
      lines.push(`🏠 *Dirección:* ${appointment.clientAddress}`);
    }
    if (appointment.clientReference) {
      lines.push(`🧭 *Referencia:* ${appointment.clientReference}`);
    }
    if (
      typeof appointment.clientLat === 'number' &&
      Number.isFinite(appointment.clientLat) &&
      typeof appointment.clientLng === 'number' &&
      Number.isFinite(appointment.clientLng)
    ) {
      lines.push(
        `📍 *Pin GPS:* https://www.google.com/maps/search/?api=1&query=${appointment.clientLat.toFixed(6)},${appointment.clientLng.toFixed(6)}`
      );
    }
    if (appointment.travelExtraCop > 0) {
      lines.push(`🚗 *Recargo traslado:* $${appointment.travelExtraCop.toLocaleString('es-CO')} COP`);
    }
  }

  lines.push('');
  lines.push(`👤 *Cliente:* ${appointment.clientName}`);
  lines.push(`📱 *WhatsApp:* ${appointment.clientPhone}`);
  if (appointment.clientNotes?.trim()) {
    lines.push(`📝 *Nota:* ${appointment.clientNotes.trim()}`);
  }
  lines.push(`💵 *Total estimado:* $${appointment.totalCop.toLocaleString('es-CO')} COP`);

  if (appointment.paymentMode === 'anticipo_wompi' && appointment.depositCop > 0) {
    lines.push(
      `💳 *Anticipo Wompi:* $${appointment.depositCop.toLocaleString('es-CO')} COP ${
        appointment.wompiPaid ? '(Pagado)' : '(Por confirmar)'
      }`
    );
  } else if (appointment.paymentMode === 'pago_total_wompi') {
    lines.push(`💳 *Pago Wompi:* ${appointment.wompiPaid ? 'Pagado en línea' : 'Pendiente de pago en línea'}`);
  } else {
    lines.push('💳 *Pago:* Directamente con el establecimiento');
  }

  lines.push('');
  lines.push('Quedo atento(a) a la confirmación de mi cita. ¡Muchas gracias!');
  return lines.join('\n');
}

export function buildMerchantAppointmentReplyMessage(
  appointment: AppointmentRecord,
  action: 'confirmar' | 'reprogramar' | 'cancelar',
  extraNote?: string
): string {
  const fecha = formatFriendlyDateEs(appointment.date);
  const hora = formatTime12h(appointment.startTime);

  if (action === 'confirmar') {
    return [
      `Hola *${appointment.clientName}*, te saludamos de *${appointment.businessName}* (vía ATENNTO).`,
      `✅ Tu cita *${appointment.code}* para *${appointment.serviceName}* ha sido *CONFIRMADA*.`,
      `📅 *Fecha:* ${fecha}`,
      `⏰ *Hora:* ${hora}`,
      appointment.modality === 'a_domicilio'
        ? `🏠 *Modalidad:* Atención a domicilio en ${appointment.zoneName || 'tu dirección'} (${appointment.clientAddress || 'por confirmar'}).`
        : `🏢 *Modalidad:* Te esperamos en nuestro establecimiento.`,
      extraNote ? `📝 *Nota:* ${extraNote}` : '',
      '¡Te esperamos!',
    ]
      .filter(Boolean)
      .join('\n');
  }

  if (action === 'reprogramar') {
    return [
      `Hola *${appointment.clientName}*, te escribimos de *${appointment.businessName}* (vía ATENNTO).`,
      `🔄 Tu cita *${appointment.code}* (${appointment.serviceName}) fue *REPROGRAMADA*:`,
      `📅 *Nueva fecha:* ${fecha}`,
      `⏰ *Nueva hora:* ${hora}`,
      extraNote ? `📝 *Detalle:* ${extraNote}` : '',
      'Por favor confírmanos si este nuevo horario te sirve.',
    ]
      .filter(Boolean)
      .join('\n');
  }

  return [
    `Hola *${appointment.clientName}*, te escribimos de *${appointment.businessName}* (vía ATENNTO).`,
    `❌ Lamentablemente debemos cancelar/reagendar tu cita *${appointment.code}* (${appointment.serviceName}) del ${fecha} a las ${hora}.`,
    extraNote ? `📝 *Motivo:* ${extraNote}` : '',
    'Escríbenos por aquí para buscar otro horario disponible.',
  ]
    .filter(Boolean)
    .join('\n');
}
