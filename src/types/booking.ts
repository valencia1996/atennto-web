export type OfferType = 'PRODUCTO_FISICO' | 'SERVICIO_CITA' | 'MANDADO_EXPRESS';

export type ServiceModality = 'en_local' | 'a_domicilio';

export interface HomeServiceZoneOption {
  id: string;
  name: string;
  extraCop: number;
  bufferMin: number;
  isRural?: boolean;
}

/**
 * Zonas y veredas de Cisneros con recargos y margen de traslado estándar
 * para servicios profesionales a domicilio (independiente de la Red Aquí Fue).
 */
export const CISNEROS_ZONAS: HomeServiceZoneOption[] = [
  { id: 'urbano', name: 'Casco Urbano (Cisneros)', extraCop: 0, bufferMin: 15, isRural: false },
  { id: 'estacion', name: 'Sector La Estación / Parque Principal', extraCop: 0, bufferMin: 15, isRural: false },
  { id: 'vereda_bella_vista', name: 'Vereda Bella Vista', extraCop: 8000, bufferMin: 35, isRural: true },
  { id: 'vereda_campo_alegre', name: 'Vereda Campo Alegre', extraCop: 10000, bufferMin: 45, isRural: true },
  { id: 'vereda_el_porvenir', name: 'Vereda El Porvenir', extraCop: 12000, bufferMin: 45, isRural: true },
];

export interface ServiceModalitiesConfig {
  enLocal: boolean;
  aDomicilio: boolean;
}

export interface CatalogItem {
  id: string;
  nombre: string;
  descripcion: string;
  precio: string;
  escala?: string;
  fotos: string[];
  // Campos opcionales retrocompatibles para servicios con cita previa
  offerType?: OfferType;
  durationMinutes?: number;
  simultaneousCapacity?: number;
  serviceModalities?: ServiceModalitiesConfig;
  homeServiceExtraCop?: number;
  requiresDepositForHome?: boolean;
  depositPercentage?: number;
}

export interface DayScheduleSlot {
  enabled: boolean;
  start: string; // HH:mm ej: "08:00"
  end: string;   // HH:mm ej: "18:00"
  breakStart?: string; // HH:mm ej: "12:00"
  breakEnd?: string;   // HH:mm ej: "14:00"
}

export interface ManualTimeBlock {
  id: string;
  date: string;       // YYYY-MM-DD
  startTime: string;  // HH:mm
  endTime: string;    // HH:mm
  reason?: string;
  createdAt: string;
}

export interface BusinessBookingConfig {
  enabled: boolean;
  allowEnLocal: boolean;
  allowADomicilio: boolean;
  defaultDurationMinutes: number;
  slotIntervalMinutes: number;
  simultaneousCapacity: number;
  requireDepositForHome: boolean;
  depositPercentage: number; // ej: 30%
  customZoneExtras?: Record<string, number>;
  /**
   * 0 = Domingo, 1 = Lunes, ..., 6 = Sábado
   */
  weeklySchedule: Record<number, DayScheduleSlot>;
  manualBlocks: ManualTimeBlock[];
}

export const DEFAULT_BUSINESS_BOOKING_CONFIG: BusinessBookingConfig = {
  enabled: false,
  allowEnLocal: true,
  allowADomicilio: true,
  defaultDurationMinutes: 45,
  slotIntervalMinutes: 30,
  simultaneousCapacity: 1,
  requireDepositForHome: false,
  depositPercentage: 30,
  weeklySchedule: {
    0: { enabled: false, start: '09:00', end: '13:00' },
    1: { enabled: true, start: '08:00', end: '18:00', breakStart: '12:00', breakEnd: '14:00' },
    2: { enabled: true, start: '08:00', end: '18:00', breakStart: '12:00', breakEnd: '14:00' },
    3: { enabled: true, start: '08:00', end: '18:00', breakStart: '12:00', breakEnd: '14:00' },
    4: { enabled: true, start: '08:00', end: '18:00', breakStart: '12:00', breakEnd: '14:00' },
    5: { enabled: true, start: '08:00', end: '18:00', breakStart: '12:00', breakEnd: '14:00' },
    6: { enabled: true, start: '08:00', end: '16:00' },
  },
  manualBlocks: [],
};

export type AppointmentStatus =
  | 'pendiente_confirmacion'
  | 'confirmada'
  | 'reprogramada'
  | 'completada'
  | 'cancelada';

export type AppointmentPaymentMode =
  | 'pago_en_sitio'
  | 'anticipo_wompi'
  | 'pago_total_wompi';

export interface AppointmentRecord {
  id: string;
  code: string; // ej: "CIT-4821"
  businessId: string;
  businessName: string;
  businessPhone: string;
  serviceId: string;
  serviceName: string;
  modality: ServiceModality;
  date: string;            // YYYY-MM-DD
  startTime: string;       // HH:mm
  endTime: string;         // HH:mm
  durationMinutes: number;
  travelBufferMinutes: number;
  servicePriceCop: number;
  travelExtraCop: number;
  totalCop: number;
  depositCop: number;
  paymentMode: AppointmentPaymentMode;
  wompiReference?: string;
  wompiPaid?: boolean;
  zoneId?: string;
  zoneName?: string;
  clientAddress?: string;
  clientReference?: string;
  clientLat?: number;
  clientLng?: number;
  buyerId?: string;
  clientName: string;
  clientPhone: string;
  clientNotes?: string;
  status: AppointmentStatus;
  habeasDataAccepted: boolean;
  createdAt: string;
  updatedAt?: string;
  merchantNotes?: string;
}
