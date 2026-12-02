import type { CocoStampScore } from './cocoStamps';
import type {
  AppointmentPaymentMode,
  AppointmentRecord,
  AppointmentStatus,
  BusinessBookingConfig,
  CatalogItem,
  DayScheduleSlot,
  HomeServiceZoneOption,
  ManualTimeBlock,
  OfferType,
  ServiceModalitiesConfig,
  ServiceModality,
} from '../types/booking';
import { CISNEROS_ZONAS, DEFAULT_BUSINESS_BOOKING_CONFIG } from '../types/booking';

export { CISNEROS_ZONAS, DEFAULT_BUSINESS_BOOKING_CONFIG };
export type {
  AppointmentPaymentMode,
  AppointmentRecord,
  AppointmentStatus,
  BusinessBookingConfig,
  CatalogItem,
  DayScheduleSlot,
  HomeServiceZoneOption,
  ManualTimeBlock,
  OfferType,
  ServiceModalitiesConfig,
  ServiceModality,
};

export type MacroSector =
  | 'Gastronomía'
  | 'Hospedaje'
  | 'Comercio'
  | 'Turismo y Rieles'
  | 'Servicios y Envíos';

export type BaseDirectoryTag =
  | '#ComidaTípica'
  | '#Charcos'
  | '#HistoriaFerrocarril'
  | '#Corresponsal'
  | '#VehículosSobreRieles'
  | '#Mecánica'
  | '#Hospedaje';

export type DirectoryTag = string;

export interface DailyTagRecord {
  id: string;
  tag: DirectoryTag;
  label: string;
  description?: string;
  activeDateIso: string;
  expiresMode: 'solo_hoy' | 'permanente';
  active: boolean;
  sectorHint?: MacroSector | 'Todos';
  createdAt: string;
  createdAtTs: number;
  createdBy: string;
}

export function normalizeDirectoryHashtag(raw: string): string {
  const cleaned = raw
    .trim()
    .replace(/^#+/, '')
    .replace(/[^a-zA-Z0-9áéíóúÁÉÍÓÚñÑüÜ\s_-]/g, ' ')
    .trim();
  if (!cleaned) return '';
  const words = cleaned.split(/[\s_-]+/).filter(Boolean);
  if (words.length === 1) {
    const word = words[0];
    return `#${word.charAt(0).toUpperCase()}${word.slice(1)}`;
  }
  const camel = words
    .map((w) => `${w.charAt(0).toUpperCase()}${w.slice(1)}`)
    .join('');
  return `#${camel}`;
}

export type BusinessPlan = 'vecino' | 'parcero' | 'socio' | 'padrino';

export const ATENNTO_CONNECTION_FEE_COP = 1000;

export type PaymentMethodId =
  | 'contra_entrega'
  | 'transferencia_directa'
  | 'billeteras'
  | 'pasarela_wompi'
  | 'corresponsal_efecty';

export const PAYMENT_METHOD_LABELS: Record<PaymentMethodId, string> = {
  contra_entrega: 'Efectivo Contra Entrega Rural',
  transferencia_directa:
    'Transferencia Directa Nequi / Bancolombia al entregar',
  billeteras: 'Transferencia Directa Nequi / Bancolombia al entregar',
  pasarela_wompi: 'Pago Seguro en Línea (Wompi · Nequi / PSE / Tarjetas)',
  corresponsal_efecty: 'Efectivo Contra Entrega Rural',
};

export type TransportModeId =
  | 'a_pie'
  | 'bicicleta'
  | 'patineta'
  | 'moto'
  | 'motocarro'
  | 'bestia'
  | 'campero'
  | 'lancha';

export type PackageTierId = 'bolsillo' | 'mochila' | 'mercado' | 'carga';

export interface TransportModeConfig {
  id: TransportModeId;
  label: string;
  emoji: string;
  hint: string;
  avgSpeedKmh: number;
  baseWaitMin: number;
  maxWeightKg: number;
  capacityLabel: string;
}

export const SPEED_MATRIX: Record<TransportModeId, number> = {
  a_pie: 4,
  bicicleta: 12,
  patineta: 15,
  moto: 35,
  motocarro: 30,
  bestia: 6,
  campero: 40,
  lancha: 20,
};

export const TRANSPORT_SPEEDS_KMH = SPEED_MATRIX;

export const TRANSPORT_MODES: TransportModeConfig[] = [
  {
    id: 'a_pie',
    label: 'A pie',
    emoji: '🚶',
    hint: 'Casco urbano cercano',
    avgSpeedKmh: TRANSPORT_SPEEDS_KMH.a_pie,
    baseWaitMin: 5,
    maxWeightKg: 8,
    capacityLabel: 'Hasta 8 kg (Bolsillo / Mochila urbana)',
  },
  {
    id: 'bicicleta',
    label: 'Bicicleta',
    emoji: '🚲',
    hint: 'Calles y vías pavimentadas',
    avgSpeedKmh: TRANSPORT_SPEEDS_KMH.bicicleta,
    baseWaitMin: 6,
    maxWeightKg: 10,
    capacityLabel: 'Hasta 10 kg (Bolsillo / Mochila)',
  },
  {
    id: 'patineta',
    label: 'Patineta',
    emoji: '🛴',
    hint: 'Centro y trayectos cortos',
    avgSpeedKmh: TRANSPORT_SPEEDS_KMH.patineta,
    baseWaitMin: 5,
    maxWeightKg: 8,
    capacityLabel: 'Hasta 8 kg (Bolsillo / Mochila urbana)',
  },
  {
    id: 'moto',
    label: 'Moto / Mototaxi',
    emoji: '🛵',
    hint: 'Urbano y trocha rápida',
    avgSpeedKmh: TRANSPORT_SPEEDS_KMH.moto,
    baseWaitMin: 6,
    maxWeightKg: 22,
    capacityLabel: 'Hasta 22 kg (Incluye Mercado / Caja)',
  },
  {
    id: 'motocarro',
    label: 'Motocarro',
    emoji: '🛺',
    hint: 'Urbano, veredas y carga media',
    avgSpeedKmh: TRANSPORT_SPEEDS_KMH.motocarro,
    baseWaitMin: 7,
    maxWeightKg: 90,
    capacityLabel: 'Hasta 90 kg (Mercado, Cajas y Carga)',
  },
  {
    id: 'bestia',
    label: 'Mula / Bestia / Caballo',
    emoji: '🐎',
    hint: 'Caminos de herradura y laderas',
    avgSpeedKmh: TRANSPORT_SPEEDS_KMH.bestia,
    baseWaitMin: 10,
    maxWeightKg: 60,
    capacityLabel: 'Hasta 60 kg (Trocha y Carga pesada)',
  },
  {
    id: 'campero',
    label: 'Campero / Carro',
    emoji: '🛻',
    hint: 'Veredas y carga pesada',
    avgSpeedKmh: TRANSPORT_SPEEDS_KMH.campero,
    baseWaitMin: 8,
    maxWeightKg: 120,
    capacityLabel: 'Hasta 120 kg (Toda carga / Agro)',
  },
  {
    id: 'lancha',
    label: 'Lancha / Bote',
    emoji: '🚤',
    hint: 'Riberas y pasos de río',
    avgSpeedKmh: TRANSPORT_SPEEDS_KMH.lancha,
    baseWaitMin: 10,
    maxWeightKg: 80,
    capacityLabel: 'Hasta 80 kg (Riberas y Carga)',
  },
];

export interface PackageTierConfig {
  id: PackageTierId;
  label: string;
  shortLabel: string;
  emoji: string;
  weightRange: string;
  description: string;
  tariffMultiplier: number;
  baseWaitMin: number;
  allowedModes: TransportModeId[];
}

export const PACKAGE_TIERS: PackageTierConfig[] = [
  {
    id: 'bolsillo',
    label: 'Bolsillo / Medicina',
    shortLabel: 'Bolsillo',
    emoji: '💊',
    weightRange: 'Hasta 2 kg',
    description: 'Sobres, medicamentos, llaves o accesorios pequeños',
    tariffMultiplier: 1.0,
    baseWaitMin: 5,
    allowedModes: [
      'a_pie',
      'bicicleta',
      'patineta',
      'moto',
      'motocarro',
      'bestia',
      'campero',
      'lancha',
    ],
  },
  {
    id: 'mochila',
    label: 'Mochila / Comida',
    shortLabel: 'Mochila',
    emoji: '🎒',
    weightRange: '2 a 8 kg',
    description: 'Almuerzos, panadería, pedidos de restaurante o bolsa mediana',
    tariffMultiplier: 1.15,
    baseWaitMin: 7,
    allowedModes: [
      'a_pie',
      'bicicleta',
      'patineta',
      'moto',
      'motocarro',
      'bestia',
      'campero',
      'lancha',
    ],
  },
  {
    id: 'mercado',
    label: 'Mercado / Caja',
    shortLabel: 'Mercado',
    emoji: '🛒',
    weightRange: '8 a 20 kg',
    description: 'Mercado familiar, varias bolsas o cajas voluminosas',
    tariffMultiplier: 1.35,
    baseWaitMin: 11,
    allowedModes: ['moto', 'motocarro', 'bestia', 'campero', 'lancha'],
  },
  {
    id: 'carga',
    label: 'Carga Pesada / Agro',
    shortLabel: 'Carga pesada',
    emoji: '📦',
    weightRange: '20 a 60+ kg',
    description: 'Bultos, ferretería, concentrados o insumos de finca',
    tariffMultiplier: 1.65,
    baseWaitMin: 15,
    allowedModes: ['motocarro', 'bestia', 'campero', 'lancha'],
  },
];

export interface DeliveryZoneOption {
  id: string;
  label: string;
  fee: number;
  kind: 'Urbano' | 'Veredal';
}

export const CISNEROS_DELIVERY_ZONES: DeliveryZoneOption[] = [
  {
    id: 'urbano-cisneros',
    label: 'Casco urbano de Cisneros',
    fee: 5000,
    kind: 'Urbano',
  },
  {
    id: 'vereda-el-limon',
    label: 'Vereda El Limón',
    fee: 8000,
    kind: 'Veredal',
  },
  {
    id: 'vereda-sabaletas',
    label: 'Vereda Sabaletas',
    fee: 9000,
    kind: 'Veredal',
  },
  {
    id: 'vereda-la-quiebra',
    label: 'Vereda La Quiebra',
    fee: 12000,
    kind: 'Veredal',
  },
  {
    id: 'vereda-el-silencio',
    label: 'Vereda El Silencio',
    fee: 12000,
    kind: 'Veredal',
  },
  {
    id: 'veredas-aledanas',
    label: 'Veredas aledañas / Río Nus',
    fee: 15000,
    kind: 'Veredal',
  },
];

export type CourierRouteStage =
  | 'Pendiente'
  | 'Recogido en local'
  | 'En camino'
  | 'Entregado';

export interface BuyerRecord {
  id: string;
  nombre: string;
  whatsapp: string;
  email?: string;
  direccion: string;
  vereda: string;
  password: string;
}

export interface CourierPayoutAccount {
  bank: 'Nequi' | 'Daviplata' | 'Bancolombia a la Mano';
  accountNumber: string;
  holderName: string;
  documentId: string;
}

export type UserRole = 'owner' | 'courier' | 'buyer' | 'superadmin';

export type CanonicalUserRole =
  | 'comprador'
  | 'comerciante'
  | 'mandadero'
  | 'superadmin';

export const ATENNTO_SESSION_STORAGE_KEY = 'atennto_session';

export type GuardedSpaView =
  | 'gateway_bienvenida'
  | 'directorio'
  | 'mapa_publico'
  | 'local'
  | 'panel'
  | 'seguimiento'
  | 'mi_cuenta'
  | 'mandadero'
  | 'superadmin_dashboard';

export interface SessionTransportInfo {
  tipo: TransportModeId;
  placa?: string;
  estado: 'activo' | 'inactivo';
  lat?: number;
  lng?: number;
}

export interface UserSession {
  // Campos canónicos de sesión por perfil (appState.userSession)
  id: string | null;
  nombre: string | null;
  telefono: string | null;
  rol: CanonicalUserRole | null;
  comercios: string[]; // Solo si rol === 'comerciante'
  transporte: SessionTransportInfo | null; // Solo si rol === 'mandadero'
  datosBancarios: ReceiverBankAccount | CourierPayoutAccount | null; // Cuentas privadas de dispersión
  // Campos compatibles con módulos legados
  role: UserRole | null;
  userId: string | null;
  email: string | null;
  displayName: string | null;
}

export function mapLegacyRoleToCanonical(
  role: UserRole | null | undefined,
): CanonicalUserRole | null {
  switch (role) {
    case 'buyer':
      return 'comprador';
    case 'owner':
      return 'comerciante';
    case 'courier':
      return 'mandadero';
    case 'superadmin':
      return 'superadmin';
    default:
      return null;
  }
}

export function mapCanonicalRoleToLegacy(
  rol: CanonicalUserRole | null | undefined,
): UserRole | null {
  switch (rol) {
    case 'comprador':
      return 'buyer';
    case 'comerciante':
      return 'owner';
    case 'mandadero':
      return 'courier';
    case 'superadmin':
      return 'superadmin';
    default:
      return null;
  }
}

export function buildEmptyUserSession(): UserSession {
  return {
    id: null,
    nombre: null,
    telefono: null,
    rol: null,
    comercios: [],
    transporte: null,
    datosBancarios: null,
    role: null,
    userId: null,
    email: null,
    displayName: null,
  };
}

export function hasValidUserSession(
  session: UserSession | null | undefined,
): boolean {
  return Boolean(session && session.rol !== null);
}

export function normalizeUserSession(raw: unknown): UserSession {
  const empty = buildEmptyUserSession();
  if (!raw || typeof raw !== 'object') return empty;
  const r = raw as Partial<UserSession>;
  const rol: CanonicalUserRole | null =
    r.rol ?? mapLegacyRoleToCanonical(r.role) ?? null;
  const role: UserRole | null =
    r.role ?? mapCanonicalRoleToLegacy(rol) ?? null;
  const id = r.id ?? r.userId ?? null;
  const nombre = r.nombre ?? r.displayName ?? null;
  return {
    id,
    nombre,
    telefono: r.telefono ?? null,
    rol,
    comercios:
      rol === 'comerciante' && Array.isArray(r.comercios) ? r.comercios : [],
    transporte: rol === 'mandadero' ? (r.transporte ?? null) : null,
    datosBancarios:
      rol === 'comerciante' || rol === 'mandadero'
        ? (r.datosBancarios ?? null)
        : null,
    role,
    userId: id,
    email: r.email ?? null,
    displayName: nombre,
  };
}

export function canRoleAccessView(
  view: GuardedSpaView,
  rol: CanonicalUserRole | null,
): boolean {
  if (
    view === 'directorio' ||
    view === 'mapa_publico' ||
    view === 'local' ||
    view === 'gateway_bienvenida'
  ) {
    return true;
  }
  if (view === 'superadmin_dashboard') return rol === 'superadmin';
  if (view === 'panel') return rol === 'comerciante';
  if (view === 'mandadero') return rol === 'mandadero';
  if (view === 'mi_cuenta') return rol === 'comprador';
  if (view === 'seguimiento') {
    // Visitantes con pedidos de su sesión, compradores registrados o superadmin
    return rol === 'comprador' || rol === 'superadmin' || rol === null;
  }
  return false;
}

export function getDefaultViewForRole(
  rol: CanonicalUserRole | null,
): GuardedSpaView {
  switch (rol) {
    case 'superadmin':
      return 'superadmin_dashboard';
    case 'comerciante':
      return 'panel';
    case 'mandadero':
      return 'mandadero';
    case 'comprador':
    default:
      return 'directorio';
  }
}

export const SPA_VIEW_TO_HASH: Record<GuardedSpaView, string> = {
  gateway_bienvenida: '#bienvenida',
  directorio: '#directorio',
  mapa_publico: '#mapa_publico',
  local: '#local',
  seguimiento: '#seguimiento',
  mi_cuenta: '#mi_cuenta',
  panel: '#panel_comercio',
  mandadero: '#panel_mandadero',
  superadmin_dashboard: '#superadmin_dashboard',
};

export function parseHashToSpaView(rawHash: string): GuardedSpaView | null {
  const clean = rawHash.replace(/^#\/?/, '').trim().toLowerCase();
  if (!clean) return null;
  if (clean === 'bienvenida' || clean === 'gateway_bienvenida') {
    return 'gateway_bienvenida';
  }
  if (clean === 'directorio') return 'directorio';
  if (clean === 'mapa_publico' || clean === 'mapa') return 'mapa_publico';
  if (clean === 'panel_comercio' || clean === 'panel' || clean === 'comerciante') {
    return 'panel';
  }
  if (
    clean === 'panel_mandadero' ||
    clean === 'mandadero' ||
    clean === 'aqui_fue'
  ) {
    return 'mandadero';
  }
  if (
    clean === 'superadmin_dashboard' ||
    clean === 'torre_de_control' ||
    clean === 'admin'
  ) {
    return 'superadmin_dashboard';
  }
  if (
    clean === 'mi_cuenta' ||
    clean === 'mi-cuenta' ||
    clean === 'mi_historial' ||
    clean === 'historial'
  ) {
    return 'mi_cuenta';
  }
  if (clean === 'seguimiento') return 'seguimiento';
  if (clean === 'local') return 'local';
  return null;
}

export const SUPERADMIN_ACCOUNT = {
  id: 'superadmin-atennto',
  nombre: 'Director General ATENNTO',
  username: 'admin',
  email: 'admin@atennto.co',
  telefono: '3145678900',
};

export type BusinessPublicStatus =
  | 'activo'
  | 'pendiente_aprobacion'
  | 'suspendido'
  | 'oculto';

export type CourierModerationStatus =
  | 'pendiente_aprobacion'
  | 'pendiente'
  | 'activo'
  | 'aprobado'
  | 'rechazado'
  | 'suspendido'
  | 'desactivado';

export type CourierTrustLevel = 'novato' | 'verificado' | 'padrino';

export interface CourierTrustLevelConfig {
  id: CourierTrustLevel;
  levelNumber: 1 | 2 | 3;
  label: string;
  shortLabel: string;
  subtitle: string;
  minDeliveries: number;
  nextMilestoneDeliveries: number | null;
  maxMerchandiseValue: number | null;
  allowsVeredas: boolean;
  allowsMultistore: boolean;
  summaryRule: string;
}

export const COURIER_TRUST_LEVELS: Record<
  CourierTrustLevel,
  CourierTrustLevelConfig
> = {
  novato: {
    id: 'novato',
    levelNumber: 1,
    label: 'Nivel 1 · Novato',
    shortLabel: 'Novato',
    subtitle: 'Primeros 20 pedidos',
    minDeliveries: 0,
    nextMilestoneDeliveries: 20,
    maxMerchandiseValue: 30000,
    allowsVeredas: false,
    allowsMultistore: false,
    summaryRule:
      'Pedidos urbanos con valor de mercancía hasta $30.000 COP (1 comercio).',
  },
  verificado: {
    id: 'verificado',
    levelNumber: 2,
    label: 'Nivel 2 · Verificado',
    shortLabel: 'Verificado',
    subtitle: '20 a 49 pedidos completados',
    minDeliveries: 20,
    nextMilestoneDeliveries: 50,
    maxMerchandiseValue: 80000,
    allowsVeredas: true,
    allowsMultistore: false,
    summaryRule:
      'Habilita mercancía hasta $80.000 COP y cobertura en rutas veredales.',
  },
  padrino: {
    id: 'padrino',
    levelNumber: 3,
    label: 'Nivel 3 · Mandadero Padrino',
    shortLabel: 'Mandadero Padrino',
    subtitle: '50+ pedidos · Confiable',
    minDeliveries: 50,
    nextMilestoneDeliveries: null,
    maxMerchandiseValue: null,
    allowsVeredas: true,
    allowsMultistore: true,
    summaryRule:
      'Acceso total a pedidos de alto valor, veredas y compras multitienda complejas.',
  },
};

export interface CourierDocumentCapture {
  fileName: string;
  dataUrl: string;
  capturedAt: number;
  simulated?: boolean;
}

export interface OfficialVerificationPortal {
  id: 'registraduria' | 'policia_judicial' | 'procuraduria' | 'rnmc' | 'runt';
  label: string;
  entity: string;
  url: string;
  copyTarget: 'cedula' | 'placa_o_cedula';
}

export const OFFICIAL_COLOMBIA_VERIFY_PORTALS: OfficialVerificationPortal[] = [
  {
    id: 'registraduria',
    label: 'Verificar Vigencia Cédula (Registraduría)',
    entity: 'Registraduría Nacional',
    url: 'https://www.registraduria.gov.co',
    copyTarget: 'cedula',
  },
  {
    id: 'policia_judicial',
    label: 'Antecedentes Judiciales (Policía Nal)',
    entity: 'Policía Nacional',
    url: 'https://antecedentes.policia.gov.co',
    copyTarget: 'cedula',
  },
  {
    id: 'procuraduria',
    label: 'Antecedentes Disciplinarios (Procuraduría)',
    entity: 'Procuraduría General',
    url: 'https://www.procuraduria.gov.co',
    copyTarget: 'cedula',
  },
  {
    id: 'rnmc',
    label: 'Medidas Correctivas RNMC (Policía Nal)',
    entity: 'Sistema RNMC',
    url: 'https://srvcnpc.policia.gov.co',
    copyTarget: 'cedula',
  },
  {
    id: 'runt',
    label: 'Historial de Conductor y Placa (RUNT)',
    entity: 'RUNT Colombia',
    url: 'https://www.runt.gov.co',
    copyTarget: 'placa_o_cedula',
  },
];

export interface CourierGpsPoint {
  id: string;
  lat: number;
  lng: number;
  gpsUpdatedAt: number;
  accuracy?: number;
  orderCode?: string;
  stage?: CourierRouteStage;
  source?: 'gps' | 'milestone';
}

export interface CourierRecord {
  id: string;
  nombre: string;
  telefono: string;
  email: string;
  password: string;
  inService: boolean;
  transportMode: TransportModeId;
  placa?: string;
  coverageZones: string[];
  lat?: number;
  lng?: number;
  gpsUpdatedAt?: number;
  gpsAccuracy?: number;
  gpsHistory?: CourierGpsPoint[];
  payoutAccount?: CourierPayoutAccount;
  status?: CourierModerationStatus;
  docsVerified?: boolean;
  bankVerified?: boolean;
  // Blindaje de seguridad y verificación antifraude
  cedula?: string;
  cedulaIssueDate?: string;
  residenceAddress?: string;
  referenceType?: 'comercio_afiliado' | 'lider_veredal';
  referenceName?: string;
  referencePhone?: string;
  soatExpiryDate?: string;
  rtmExpiryDate?: string;
  cedulaFrontPhoto?: CourierDocumentCapture;
  selfieWithCedulaPhoto?: CourierDocumentCapture;
  utilityBillPhoto?: CourierDocumentCapture;
  trustLevel?: CourierTrustLevel;
  completedDeliveries?: number;
  reputationPoints?: number;
  appliedAt?: number;
  securityReviewedAt?: number;
  securityReviewNote?: string;
  // Cupo operativo recargable vía Wompi para trabajar en Aquí Fue
  operationalCreditBalance?: number;
}

export function isCourierPendingStatus(
  status?: CourierModerationStatus,
): boolean {
  return status === 'pendiente_aprobacion' || status === 'pendiente';
}

export function isCourierRejectedStatus(
  status?: CourierModerationStatus,
): boolean {
  return status === 'rechazado';
}

export function isCourierSuspendedStatus(
  status?: CourierModerationStatus,
): boolean {
  return status === 'suspendido' || status === 'desactivado';
}

export function isCourierApprovedStatus(
  status?: CourierModerationStatus,
): boolean {
  return status === 'activo' || status === 'aprobado' || !status;
}

export function isCourierOperational(courier: Pick<CourierRecord, 'status'>): boolean {
  return isCourierApprovedStatus(courier.status);
}

export function normalizeCourierModerationStatus(
  status?: CourierModerationStatus,
): 'pendiente_aprobacion' | 'activo' | 'rechazado' | 'suspendido' {
  if (isCourierPendingStatus(status)) return 'pendiente_aprobacion';
  if (isCourierRejectedStatus(status)) return 'rechazado';
  if (isCourierSuspendedStatus(status)) return 'suspendido';
  return 'activo';
}

export function requiresVehicleSecurityDocs(mode: TransportModeId): boolean {
  return mode === 'moto' || mode === 'motocarro' || mode === 'campero';
}

export function generateDeliveryOtpPin(): string {
  return String(Math.floor(1000 + Math.random() * 9000));
}

const TRUST_LEVEL_ORDER: Record<CourierTrustLevel, number> = {
  novato: 1,
  verificado: 2,
  padrino: 3,
};

export function computeEffectiveCourierTrustLevel(
  courier: Pick<CourierRecord, 'trustLevel' | 'completedDeliveries'>,
  completedOrdersInState = 0,
): CourierTrustLevel {
  const deliveries = Math.max(
    courier.completedDeliveries ?? 0,
    completedOrdersInState,
  );
  const byDeliveries: CourierTrustLevel =
    deliveries >= 50 ? 'padrino' : deliveries >= 20 ? 'verificado' : 'novato';
  const assigned = courier.trustLevel ?? 'novato';
  return TRUST_LEVEL_ORDER[assigned] >= TRUST_LEVEL_ORDER[byDeliveries]
    ? assigned
    : byDeliveries;
}

export function evaluateCourierTrustForOrder(params: {
  courier: CourierRecord;
  order: OrderRecord;
  batchStoreCount?: number;
  completedOrdersInState?: number;
}): {
  eligible: boolean;
  reason?: string;
  requiredLevel?: CourierTrustLevel;
  currentLevel: CourierTrustLevel;
} {
  const currentLevel = computeEffectiveCourierTrustLevel(
    params.courier,
    params.completedOrdersInState ?? 0,
  );

  if (!isCourierOperational(params.courier)) {
    const normalized = normalizeCourierModerationStatus(params.courier.status);
    return {
      eligible: false,
      currentLevel,
      reason:
        normalized === 'pendiente_aprobacion'
          ? 'Tu cuenta está pendiente de validación documental y antecedentes por Seguridad ATENNTO.'
          : normalized === 'rechazado'
            ? 'Tu postulación no fue aprobada por el equipo de seguridad.'
            : 'Tu cuenta de mandadero se encuentra suspendida temporalmente.',
    };
  }

  const levelCfg = COURIER_TRUST_LEVELS[currentLevel];
  const merchandiseValue =
    typeof params.order.productsSubtotal === 'number'
      ? params.order.productsSubtotal
      : Math.max(
          0,
          params.order.totalAmount -
            (params.order.deliveryFee ?? 0) -
            (params.order.connectionFee ?? 0),
        );
  const isVereda = isOrderVeredal(params.order.deliveryZone);
  const isMultistore = (params.batchStoreCount ?? 1) > 1;

  if (isMultistore && !levelCfg.allowsMultistore) {
    return {
      eligible: false,
      currentLevel,
      requiredLevel: 'padrino',
      reason: `Bloqueado para ${levelCfg.label}: las compras multitienda (${params.batchStoreCount} locales) requieren Nivel 3 (Mandadero Padrino).`,
    };
  }

  if (isVereda && !levelCfg.allowsVeredas) {
    return {
      eligible: false,
      currentLevel,
      requiredLevel: 'verificado',
      reason: `Bloqueado para ${levelCfg.label}: las rutas veredales se habilitan a partir del Nivel 2 (Verificado).`,
    };
  }

  if (
    levelCfg.maxMerchandiseValue !== null &&
    merchandiseValue > levelCfg.maxMerchandiseValue
  ) {
    const nextRequired: CourierTrustLevel =
      merchandiseValue > 80000 ? 'padrino' : 'verificado';
    return {
      eligible: false,
      currentLevel,
      requiredLevel: nextRequired,
      reason: `Bloqueado para ${levelCfg.label}: mercancía de ${formatCop(merchandiseValue)} supera tu tope de ${formatCop(levelCfg.maxMerchandiseValue)} (requiere ${COURIER_TRUST_LEVELS[nextRequired].label}).`,
    };
  }

  return { eligible: true, currentLevel };
}

const MAX_COURIER_GPS_HISTORY = 600;

export function appendCourierGpsPoint(
  history: CourierGpsPoint[] | undefined,
  point: Omit<CourierGpsPoint, 'id'>,
): CourierGpsPoint[] {
  if (
    !Number.isFinite(point.lat) ||
    !Number.isFinite(point.lng) ||
    !Number.isFinite(point.gpsUpdatedAt)
  ) {
    return Array.isArray(history) ? history : [];
  }

  const base = Array.isArray(history) ? history : [];
  const last = base[base.length - 1];

  if (
    last &&
    !point.orderCode &&
    !point.stage &&
    Math.abs(last.lat - point.lat) < 0.00004 &&
    Math.abs(last.lng - point.lng) < 0.00004 &&
    Math.abs(point.gpsUpdatedAt - last.gpsUpdatedAt) < 15_000
  ) {
    return base;
  }

  const nextPoint: CourierGpsPoint = {
    id: `gps-${point.gpsUpdatedAt}-${base.length + 1}`,
    lat: Number(point.lat.toFixed(6)),
    lng: Number(point.lng.toFixed(6)),
    gpsUpdatedAt: point.gpsUpdatedAt,
    accuracy:
      typeof point.accuracy === 'number' && Number.isFinite(point.accuracy)
        ? Math.round(point.accuracy)
        : undefined,
    orderCode: point.orderCode,
    stage: point.stage,
    source: point.source ?? 'gps',
  };

  const merged = [...base, nextPoint].sort(
    (a, b) => a.gpsUpdatedAt - b.gpsUpdatedAt,
  );
  return merged.length > MAX_COURIER_GPS_HISTORY
    ? merged.slice(merged.length - MAX_COURIER_GPS_HISTORY)
    : merged;
}

export function getCourierNormalizedGpsPoints(
  courier: CourierRecord,
): CourierGpsPoint[] {
  const rawHistory = Array.isArray(courier.gpsHistory)
    ? courier.gpsHistory.filter(
        (pt) =>
          pt &&
          typeof pt.lat === 'number' &&
          Number.isFinite(pt.lat) &&
          typeof pt.lng === 'number' &&
          Number.isFinite(pt.lng) &&
          typeof pt.gpsUpdatedAt === 'number' &&
          Number.isFinite(pt.gpsUpdatedAt),
      )
    : [];

  const points: CourierGpsPoint[] = [...rawHistory];

  if (
    typeof courier.lat === 'number' &&
    Number.isFinite(courier.lat) &&
    typeof courier.lng === 'number' &&
    Number.isFinite(courier.lng) &&
    typeof courier.gpsUpdatedAt === 'number' &&
    Number.isFinite(courier.gpsUpdatedAt)
  ) {
    const alreadyPresent = points.some(
      (pt) =>
        Math.abs(pt.gpsUpdatedAt - courier.gpsUpdatedAt!) < 2000 &&
        Math.abs(pt.lat - courier.lat!) < 0.00005 &&
        Math.abs(pt.lng - courier.lng!) < 0.00005,
    );
    if (!alreadyPresent) {
      points.push({
        id: `gps-live-${courier.id}-${courier.gpsUpdatedAt}`,
        lat: Number(courier.lat.toFixed(6)),
        lng: Number(courier.lng.toFixed(6)),
        gpsUpdatedAt: courier.gpsUpdatedAt,
        accuracy: courier.gpsAccuracy,
        source: 'gps',
      });
    }
  }

  return points.sort((a, b) => a.gpsUpdatedAt - b.gpsUpdatedAt);
}

export interface CourierTransaction {
  id: string;
  courierId: string;
  type: 'freight_hold' | 'freight_release' | 'courier_payout' | 'freight_refund';
  concept: string;
  amount: number;
  status: 'En Custodia' | 'Disponible' | 'Cobrado' | 'Anulado';
  createdAt: string;
  orderId?: string;
}

export type CarrielDestinoTipo = 'urbano' | 'vereda';

export interface CarrielBolsilloItem {
  id: string;
  productoId: string;
  comercioId: string;
  comercioNombre: string;
  nombre: string;
  precio: string;
  unitAmount: number;
  cantidad: number;
  foto: string;
}

export interface CarrielBolsillo {
  id: string;
  nombre: string;
  icono: string;
  destino: CarrielDestinoTipo;
  zonaId: string;
  direccionDestino: string;
  items: CarrielBolsilloItem[];
}

export interface CarrielState {
  bolsillos: CarrielBolsillo[];
}

export type CarrielItem = CarrielBolsilloItem;

export const CARRIEL_POCKET_ICONS: string[] = [
  '🥩',
  '💊',
  '🍲',
  '🛍️',
  '🔧',
  '☕',
  '🎁',
  '📦',
  '🌾',
  '🐾',
];

export const INITIAL_CARRIEL_STATE: CarrielState = {
  bolsillos: [
    {
      id: 'b_mercado',
      nombre: 'Mercado y Comida',
      icono: '🥩',
      destino: 'urbano',
      zonaId: 'urbano-cisneros',
      direccionDestino: '',
      items: [],
    },
    {
      id: 'b_encargos',
      nombre: 'Farmacia y Mandados',
      icono: '💊',
      destino: 'urbano',
      zonaId: 'urbano-cisneros',
      direccionDestino: '',
      items: [],
    },
  ],
};

export function classifyPocketCargo(icono: string, nombre: string): string {
  const n = nombre.toLowerCase();
  if (
    icono === '💊' ||
    n.includes('farmacia') ||
    n.includes('drogu') ||
    n.includes('medic') ||
    n.includes('salud')
  ) {
    return 'Medicamentos / Cuidado delicado';
  }
  if (
    icono === '🥩' ||
    icono === '🍲' ||
    icono === '☕' ||
    n.includes('mercado') ||
    n.includes('comida') ||
    n.includes('carne') ||
    n.includes('alimento') ||
    n.includes('café') ||
    n.includes('pan')
  ) {
    return 'Alimentos / Frescos y térmicos';
  }
  if (
    icono === '🔧' ||
    icono === '🌾' ||
    n.includes('ferreter') ||
    n.includes('agro') ||
    n.includes('pesad') ||
    n.includes('herramient') ||
    n.includes('insumo')
  ) {
    return 'Carga pesada / Ferretería o Agro';
  }
  return 'Encargo general / Paquetería';
}

export function getZoneForPocket(bolsillo: Pick<CarrielBolsillo, 'destino' | 'zonaId'>): DeliveryZoneOption {
  if (bolsillo.destino === 'urbano') {
    return CISNEROS_DELIVERY_ZONES[0];
  }
  const matched = CISNEROS_DELIVERY_ZONES.find(
    (z) => z.id === bolsillo.zonaId && z.kind === 'Veredal',
  );
  return matched ?? CISNEROS_DELIVERY_ZONES[1];
}

export function normalizeCarrielState(raw: unknown): CarrielState {
  if (
    raw &&
    typeof raw === 'object' &&
    !Array.isArray(raw) &&
    Array.isArray((raw as CarrielState).bolsillos)
  ) {
    const bolsillos = (raw as CarrielState).bolsillos.map((b, idx) => {
      const destino: CarrielDestinoTipo =
        b.destino === 'vereda' ? 'vereda' : 'urbano';
      const defaultZone =
        destino === 'vereda' ? CISNEROS_DELIVERY_ZONES[1].id : 'urbano-cisneros';
      return {
        id: b.id || `b_${idx}_${Date.now()}`,
        nombre: b.nombre || `Bolsillo ${idx + 1}`,
        icono: b.icono || '📦',
        destino,
        zonaId: b.zonaId || defaultZone,
        direccionDestino: b.direccionDestino || '',
        items: Array.isArray(b.items)
          ? b.items.map((it) => ({
              id: String(it.id || `ci-${Date.now()}`),
              productoId: String(
                it.productoId ||
                  (it as unknown as { catalogItemId?: string }).catalogItemId ||
                  it.id ||
                  '',
              ),
              comercioId: String(
                it.comercioId ||
                  (it as unknown as { businessId?: string }).businessId ||
                  '',
              ),
              comercioNombre: String(
                it.comercioNombre ||
                  (it as unknown as { businessName?: string }).businessName ||
                  'Comercio Cisneros',
              ),
              nombre: String(it.nombre || 'Producto'),
              precio: String(it.precio || '$0 COP'),
              unitAmount: Number(it.unitAmount || 0),
              cantidad: Math.max(
                1,
                Number(
                  it.cantidad ??
                    (it as unknown as { quantity?: number }).quantity ??
                    1,
                ),
              ),
              foto: String(it.foto || ''),
            }))
          : [],
      };
    });
    return { bolsillos };
  }

  // Migración automática si había un arreglo plano legado en localStorage
  if (Array.isArray(raw) && raw.length > 0) {
    const migratedItems: CarrielBolsilloItem[] = raw.map((it, idx) => ({
      id: String(it.id || `ci-mig-${idx}`),
      productoId: String(it.productoId || it.catalogItemId || it.id || ''),
      comercioId: String(it.comercioId || it.businessId || ''),
      comercioNombre: String(
        it.comercioNombre || it.businessName || 'Comercio Cisneros',
      ),
      nombre: String(it.nombre || 'Producto'),
      precio: String(it.precio || '$0 COP'),
      unitAmount: Number(it.unitAmount || 0),
      cantidad: Math.max(1, Number(it.cantidad ?? it.quantity ?? 1)),
      foto: String(it.foto || ''),
    }));
    return {
      bolsillos: INITIAL_CARRIEL_STATE.bolsillos.map((b, idx) =>
        idx === 0 ? { ...b, items: migratedItems } : { ...b, items: [] },
      ),
    };
  }

  return INITIAL_CARRIEL_STATE;
}

export type OrderStatus =
  | 'Despacho Solicitado'
  | 'Recibido'
  | 'Aceptado'
  | 'En Preparación'
  | 'Listo / En Camino'
  | 'Entregado';

export type EscrowState = 'retenido' | 'liberado' | 'reembolsado';

export interface OwnerRecord {
  id: string;
  nombre: string;
  telefono: string;
  email: string;
  password: string;
  role?: 'owner' | 'superadmin';
}

export interface BrandColors {
  primary: string;
  accent: string;
}

export interface SocialLinks {
  instagram?: string;
  facebook?: string;
  tiktok?: string;
  web?: string;
}

// CatalogItem se importa y re-exporta desde ../types/booking para unificar productos físicos y servicios con cita previa.

export interface ReceiverBankAccount {
  bank: 'Bancolombia' | 'Nequi' | 'Daviplata' | 'Bancolombia a la Mano';
  accountType: 'Ahorros' | 'Corriente' | 'Billetera Móvil';
  accountNumber: string;
  holderName: string;
  documentId: string;
}

export interface AtenntoBillingConfig {
  method: 'Tarjeta (Wompi)' | 'PSE (Wompi)' | 'Nequi (Wompi)';
  reference: string;
  autoCrossBalance: boolean;
}

export interface WalletTransaction {
  id: string;
  businessId: string;
  type:
    | 'escrow_hold'
    | 'escrow_release'
    | 'bank_payout'
    | 'membership_offset'
    | 'escrow_refund';
  concept: string;
  amount: number;
  status: 'En Custodia' | 'Disponible' | 'Procesada' | 'Reembolsada';
  createdAt: string;
  orderId?: string;
}

export interface BusinessRating {
  id: string;
  businessId: string;
  orderId: string;
  customerName: string;
  score: CocoStampScore;
  comment?: string;
  createdAt: string;
  hiddenByAdmin?: boolean;
  adminNote?: string;
}

export interface OrderPocketItem {
  productoId: string;
  comercioId: string;
  comercioNombre: string;
  nombre: string;
  precio: string;
  unitAmount: number;
  cantidad: number;
}

export interface OrderPocketSummary {
  bolsilloId: string;
  bolsilloNombre: string;
  bolsilloIcono: string;
  categoriaCarga: string;
  destino: CarrielDestinoTipo;
  zonaLabel: string;
  direccionDestino?: string;
  items: OrderPocketItem[];
}

export interface OrderRecord {
  id: string;
  code: string; // #AT-XXXX
  businessId: string;
  buyerId?: string;
  customerName: string;
  customerPhone: string;
  customerAddress: string;
  shortReference?: string;
  deliveryZone?: string;
  deliveryFee?: number;
  cargoType?: string;
  packageTier?: PackageTierId;
  estimatedMinutes?: number;
  estimatedDistanceKm?: number;
  itemName: string;
  quantity: number;
  unitPrice: string;
  unitAmount: number;
  productsSubtotal?: number;
  connectionFee?: number;
  totalAmount: number;
  paymentMethod: PaymentMethodId;
  cashGivenAmount?: number;
  cashChangeAmount?: number;
  paidOnDelivery?: boolean;
  dispatchModel?: 'despacho_directo';
  notes?: string;
  status: OrderStatus;
  escrowState: EscrowState;
  escrowFeeReleased?: boolean;
  customerConfirmed: boolean;
  cancelledByAdmin?: boolean;
  adminResolutionNote?: string;
  priority: 'Alta' | 'Normal';
  createdAt: string;
  createdAtTs: number;
  ratingScore?: CocoStampScore;
  courierId?: string;
  courierName?: string;
  courierTransport?: TransportModeId;
  courierRouteStage?: CourierRouteStage;
  lat?: number;
  lng?: number;
  carrielBatchCode?: string;
  bolsillos?: OrderPocketSummary[];
  // Protocolo de custodia con código OTP de 4 dígitos (visible solo para el cliente)
  deliveryPin?: string;
  pinVerifiedAt?: number;
  deliveredAt?: number;
  // Trazabilidad de pago digital en línea vía Wompi
  paidOnline?: boolean;
  wompiTransactionId?: string;
  wompiReference?: string;
  wompiPaymentMethodType?: string;
}

export interface OmnichannelMessage {
  id: string;
  businessId: string;
  channel: 'WhatsApp' | 'Instagram' | 'Facebook';
  sender: string;
  text: string;
  timestamp: string;
  replied?: boolean;
  cocoDraft?: string;
}

export interface ErpStaffMember {
  id: string;
  nombre: string;
  cargo: string;
  turno: string;
  activo: boolean;
}

export interface ErpInventoryItem {
  id: string;
  producto: string;
  stock: number;
  minimo: number;
  unidad: string;
}

export interface ErpAccountingEntry {
  id: string;
  concepto: string;
  tipo: 'Ingreso' | 'Egreso';
  monto: number;
  fecha: string;
}

export interface ErpData {
  staff: ErpStaffMember[];
  inventory: ErpInventoryItem[];
  accounting: ErpAccountingEntry[];
}

export const KYB_PENDING_MAX_ITEM_PRICE_COP = 80000;

export type BusinessKybModality = 'formal' | 'tradicional';

export type BusinessKybStatus =
  | 'pendiente_verificacion'
  | 'aprobado_formal'
  | 'aprobado_tradicional'
  | 'rechazado'
  | 'suspendido';

export interface MerchantDocumentCapture {
  fileName: string;
  dataUrl: string;
  mimeType?: string;
  capturedAt: number;
  simulated?: boolean;
}

export interface BusinessKybProfile {
  modality: BusinessKybModality;
  submittedAt: number;
  reviewedAt?: number;
  reviewNote?: string;
  // Opción A: Negocio Formal / Empresa Constituida
  legalName?: string;
  nit?: string;
  legalRepCedula?: string;
  mercantileRegistration?: string;
  rntNumber?: string;
  rutDocument?: MerchantDocumentCapture;
  // Opción B: Comercio Tradicional / Economía Popular
  ownerFullName?: string;
  ownerCedula?: string;
  ownerCedulaIssueDate?: string;
  addressReference?: string;
  communityReferenceType?: 'comercio_atennto' | 'lider_veredal';
  communityReferenceName?: string;
  communityReferencePhone?: string;
  counterSelfiePhoto?: MerchantDocumentCapture;
  utilityBillPhoto?: MerchantDocumentCapture;
}

export interface OfficialMerchantVerifyPortal {
  id: 'rues' | 'registraduria' | 'rnt';
  label: string;
  entity: string;
  url: string;
  copyTarget: 'nit_or_name' | 'cedula' | 'rnt_or_name';
}

export const OFFICIAL_MERCHANT_VERIFY_PORTALS: OfficialMerchantVerifyPortal[] = [
  {
    id: 'rues',
    label: 'Consultar Matrícula Mercantil (RUES)',
    entity: 'Confecámaras · RUES',
    url: 'https://www.rues.org.co',
    copyTarget: 'nit_or_name',
  },
  {
    id: 'registraduria',
    label: 'Verificar Vigencia Cédula (Registraduría)',
    entity: 'Registraduría Nacional',
    url: 'https://www.registraduria.gov.co',
    copyTarget: 'cedula',
  },
  {
    id: 'rnt',
    label: 'Verificar RNT (MinCIT)',
    entity: 'MinCIT · Registro Nacional de Turismo',
    url: 'https://rnt.confecamaras.co/establecimientos',
    copyTarget: 'rnt_or_name',
  },
];

export interface BusinessRecord {
  id: string;
  ownerId: string;
  nombre: string;
  sector: MacroSector;
  sectorOriginal?: string;
  categoria?: string;
  tags: DirectoryTag[];
  plan: BusinessPlan;
  planSinAsignar?: boolean;
  aliadoVerificado?: boolean;
  publicStatus?: BusinessPublicStatus;
  // Sistema de Verificación Dual KYB (Formal vs Tradicional)
  kybStatus?: BusinessKybStatus;
  kyb?: BusinessKybProfile;
  direccion: string;
  telefono: string;
  descripcion: string;
  foto: string;
  logo?: string;
  email?: string;
  mapsQuery?: string;
  mapsUrl?: string;
  lat?: number;
  lng?: number;
  horario?: string;
  // Campos exclusivos para planes !== "vecino"
  brandColors?: BrandColors;
  redes?: SocialLinks;
  catalog?: CatalogItem[];
  // Campos de visibilidad / operación avanzada
  adHeadline?: string;
  erp?: ErpData;
  // Configuración financiera en Billetera y Cuentas
  receiverAccount?: ReceiverBankAccount;
  billingConfig?: AtenntoBillingConfig;
  // Vigencia de membresía activada vía Wompi (30 días) y Auditoría Express WhatsApp independiente
  planValidUntil?: number;
  whatsappAuditContracted?: {
    active: boolean;
    dateTs: number;
    transactionId: string;
  };
  // Configuración opcional de Agenda y Citas (En local / A domicilio)
  bookingConfig?: BusinessBookingConfig;
}

export function getEffectiveBusinessKybStatus(
  business: Pick<
    BusinessRecord,
    'kybStatus' | 'publicStatus' | 'plan' | 'sector' | 'nombre'
  >,
): BusinessKybStatus {
  if (business.kybStatus) {
    if (
      business.publicStatus === 'suspendido' &&
      business.kybStatus !== 'rechazado'
    ) {
      return 'suspendido';
    }
    return business.kybStatus;
  }
  if (business.publicStatus === 'suspendido') {
    return 'suspendido';
  }
  const looksFormal =
    business.sector === 'Hospedaje' ||
    business.plan === 'padrino' ||
    /hotel|hostal|cl[ií]nica|ferreter[ií]a|cooperativa|banco|droguer[ií]a|supermercado|s\.a\.s|ltda|inmobiliaria|constructora/i.test(
      business.nombre,
    );
  return looksFormal ? 'aprobado_formal' : 'aprobado_tradicional';
}

export function isBusinessPendingKyb(
  business: Pick<
    BusinessRecord,
    'kybStatus' | 'publicStatus' | 'plan' | 'sector' | 'nombre'
  >,
): boolean {
  return getEffectiveBusinessKybStatus(business) === 'pendiente_verificacion';
}

export function isBusinessKybVerified(
  business: Pick<
    BusinessRecord,
    'kybStatus' | 'publicStatus' | 'plan' | 'sector' | 'nombre'
  >,
): boolean {
  const st = getEffectiveBusinessKybStatus(business);
  return st === 'aprobado_formal' || st === 'aprobado_tradicional';
}

export function isBusinessKybRejected(
  business: Pick<
    BusinessRecord,
    'kybStatus' | 'publicStatus' | 'plan' | 'sector' | 'nombre'
  >,
): boolean {
  return getEffectiveBusinessKybStatus(business) === 'rechazado';
}

export const ATENNTO_WHATSAPP = '573145678900';
export const ATENNTO_INSTAGRAM = '@atennto_cisneros';
export const ATENNTO_EMAIL = 'hola@atennto.co';

export const DEFAULT_BRAND_COLORS: BrandColors = {
  primary: '#6B1724',
  accent: '#1B4332',
};

export const PLAN_MONTHLY_PRICE_COP: Record<BusinessPlan, number> = {
  vecino: 0,
  parcero: 40000,
  socio: 90000,
  padrino: 250000,
};

export function parseCopPrice(priceStr: string): number {
  const safeStr = typeof priceStr === 'string' ? priceStr : String(priceStr ?? '');
  const firstSegment = safeStr.split(/–|-|\ba\b/i)[0] ?? safeStr;
  const digits = firstSegment.replace(/\D/g, '');
  const parsed = Number(digits);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 20000;
}

export function formatCop(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  return `$${safe.toLocaleString('es-CO')} COP`;
}

export function hasPhoneContact(raw: string): boolean {
  return raw.replace(/\D/g, '').length >= 7;
}

export function getWhatsAppDigits(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (digits.length < 7) return '';
  if (digits.length === 10) return `57${digits}`;
  return digits;
}

export function formatContactDisplay(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (digits.length < 7) return 'Sin WhatsApp';
  const local =
    digits.startsWith('57') && digits.length === 12 ? digits.slice(2) : digits;
  if (local.length === 10) {
    return `${local.slice(0, 3)} ${local.slice(3, 6)} ${local.slice(6)}`;
  }
  return raw;
}

export const SECTOR_DEFAULT_PHOTO: Record<MacroSector, string> = {
  Gastronomía: '/src/assets/images/biz_fonda_cafe_1794939495246.jpg',
  Hospedaje: '/src/assets/images/biz_hotel_nus_1794939496413.jpg',
  Comercio: '/src/assets/images/biz_comercio_taller_1794939496970.jpg',
  'Turismo y Rieles': '/src/assets/images/hero_cisneros_railroad_1794938401763.jpg',
  'Servicios y Envíos': '/src/assets/images/ecosistema_aqui_fue_1794938402836.jpg',
};

export const MACRO_SECTORS: Array<{
  id: 'Todos' | MacroSector;
  label: string;
  emoji: string;
}> = [
  { id: 'Todos', label: 'Todos', emoji: '' },
  { id: 'Gastronomía', label: 'Gastronomía', emoji: '🍲' },
  { id: 'Hospedaje', label: 'Hospedaje', emoji: '🏨' },
  { id: 'Comercio', label: 'Comercio', emoji: '🛍️' },
  { id: 'Turismo y Rieles', label: 'Turismo y Rieles', emoji: '🚂' },
  { id: 'Servicios y Envíos', label: 'Servicios y Envíos', emoji: '🛵' },
];

export const DIRECTORY_TAGS: DirectoryTag[] = [
  '#ComidaTípica',
  '#Charcos',
  '#HistoriaFerrocarril',
  '#Corresponsal',
  '#VehículosSobreRieles',
  '#Mecánica',
  '#Hospedaje',
];

export const PLAN_RANK: Record<BusinessPlan, number> = {
  padrino: 4,
  socio: 3,
  parcero: 2,
  vecino: 1,
};

function slugifyOwnerHandle(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '.')
    .replace(/^\.+|\.+$/g, '')
    .slice(0, 28);
}

function hashDeterministicPin(seed: string): string {
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i += 1) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const normalized = (hash >>> 0) % 9000;
  return String(1000 + normalized);
}

function extractCleanBusinessPhone(rawPhone: string): string {
  const digits = (rawPhone || '').replace(/\D/g, '');
  if (digits.length >= 12 && digits.startsWith('57')) {
    return digits.slice(2, 12);
  }
  if (digits.length >= 7) {
    return digits;
  }
  return 'Sin WhatsApp';
}

export function ensureRealMerchantProfiles(
  rawBusinesses: BusinessRecord[],
  existingOwners: OwnerRecord[],
): { businesses: BusinessRecord[]; owners: OwnerRecord[]; createdCount: number } {
  const ownerMap = new Map<string, OwnerRecord>();
  const usedEmails = new Set<string>();
  const nextOwners: OwnerRecord[] = [];

  existingOwners.forEach((owner) => {
    if (!owner || !owner.id) return;
    if (owner.id === 'owner-julian' || owner.id === 'owner-andres') return;
    ownerMap.set(owner.id, owner);
    if (owner.email) {
      usedEmails.add(owner.email.trim().toLowerCase());
    }
    nextOwners.push(owner);
  });

  let createdCount = 0;
  const nextBusinesses = rawBusinesses.map((biz, idx) => {
    const hasValidRealOwner =
      biz.ownerId &&
      biz.ownerId !== 'owner-julian' &&
      biz.ownerId !== 'owner-andres' &&
      ownerMap.has(biz.ownerId);

    if (hasValidRealOwner) {
      return biz;
    }

    const baseHandle = slugifyOwnerHandle(biz.nombre) || `comercio.${idx + 1}`;
    let emailCandidate = `${baseHandle}@atennto.co`;
    let suffix = 2;
    while (usedEmails.has(emailCandidate)) {
      emailCandidate = `${baseHandle}.${suffix}@atennto.co`;
      suffix += 1;
    }
    usedEmails.add(emailCandidate);

    const ownerId = `owner-${biz.id}`;
    const pin = hashDeterministicPin(`${biz.id}::${biz.nombre}`);
    const newOwner: OwnerRecord = {
      id: ownerId,
      nombre: `Titular ${biz.nombre}`,
      telefono: extractCleanBusinessPhone(biz.telefono),
      email: emailCandidate,
      password: `Cisneros#${pin}`,
    };

    ownerMap.set(ownerId, newOwner);
    nextOwners.push(newOwner);
    createdCount += 1;

    return {
      ...biz,
      ownerId,
    };
  });

  return {
    businesses: nextBusinesses,
    owners: nextOwners,
    createdCount,
  };
}

// Estado inicial limpio de producción (Clean Slate): listo para registros reales o carga masiva Excel
export const INITIAL_OWNERS: OwnerRecord[] = [];

export const DIRECTORY_BUSINESSES: BusinessRecord[] = [];

export const INITIAL_COURIERS: CourierRecord[] = [];

export const INITIAL_ORDERS: OrderRecord[] = [];

export const INITIAL_WALLET_TRANSACTIONS: WalletTransaction[] = [];

export const INITIAL_RATINGS: BusinessRating[] = [];

export const INITIAL_OMNICHANNEL_MESSAGES: OmnichannelMessage[] = [];

export const INITIAL_BUYERS: BuyerRecord[] = [];

export interface BusinessAttractionMetric {
  visits: number;
  whatsappClicks: number;
}

export function buildInitialBusinessMetrics(
  businesses: BusinessRecord[],
): Record<string, BusinessAttractionMetric> {
  const metrics: Record<string, BusinessAttractionMetric> = {};
  businesses.forEach((biz) => {
    metrics[biz.id] = { visits: 0, whatsappClicks: 0 };
  });
  return metrics;
}

export const INITIAL_SECTOR_SEARCHES: Record<MacroSector, number> = {
  Gastronomía: 0,
  Comercio: 0,
  Hospedaje: 0,
  'Turismo y Rieles': 0,
  'Servicios y Envíos': 0,
};

export type AdminAuditCategory =
  | 'plan'
  | 'estado'
  | 'escrow'
  | 'edicion'
  | 'mandadero'
  | 'credenciales'
  | 'reputacion';

export interface AdminAuditLog {
  id: string;
  actorName: string;
  actorEmail: string;
  category: AdminAuditCategory;
  action: string;
  targetLabel: string;
  detail: string;
  createdAt: string;
  createdAtTs: number;
}

export const INITIAL_ADMIN_AUDIT_LOGS: AdminAuditLog[] = [];

export const MIN_SUSPICIOUS_THRESHOLD_COP = 10_000;
export const MAX_SUSPICIOUS_THRESHOLD_COP = 100_000_000;

export interface AuditEventAutoLogFlags {
  plan: boolean;
  estado: boolean;
  escrow: boolean;
  edicion: boolean;
  mandadero: boolean;
  credenciales: boolean;
  reputacion: boolean;
  transaccionesSospechosas: boolean;
}

export interface AuditSettingsConfig {
  suspiciousThresholdCop: number;
  flagHighValueCashOrders: boolean;
  flagRapidCancellations: boolean;
  autoLogEvents: AuditEventAutoLogFlags;
  updatedAt?: string;
  updatedBy?: string;
}

export const DEFAULT_AUDIT_SETTINGS_CONFIG: AuditSettingsConfig = {
  suspiciousThresholdCop: 500_000,
  flagHighValueCashOrders: true,
  flagRapidCancellations: true,
  autoLogEvents: {
    plan: true,
    estado: true,
    escrow: true,
    edicion: true,
    mandadero: true,
    credenciales: true,
    reputacion: true,
    transaccionesSospechosas: true,
  },
};

export function normalizeAuditSettingsConfig(
  raw: unknown,
): AuditSettingsConfig {
  if (!raw || typeof raw !== 'object') {
    return {
      ...DEFAULT_AUDIT_SETTINGS_CONFIG,
      autoLogEvents: { ...DEFAULT_AUDIT_SETTINGS_CONFIG.autoLogEvents },
    };
  }
  const obj = raw as Partial<AuditSettingsConfig>;
  const rawThreshold = Number(obj.suspiciousThresholdCop);
  const suspiciousThresholdCop = Number.isFinite(rawThreshold)
    ? Math.round(
        Math.min(
          MAX_SUSPICIOUS_THRESHOLD_COP,
          Math.max(MIN_SUSPICIOUS_THRESHOLD_COP, rawThreshold),
        ),
      )
    : DEFAULT_AUDIT_SETTINGS_CONFIG.suspiciousThresholdCop;

  const rawEvents =
    obj.autoLogEvents && typeof obj.autoLogEvents === 'object'
      ? (obj.autoLogEvents as Partial<AuditEventAutoLogFlags>)
      : {};

  return {
    suspiciousThresholdCop,
    flagHighValueCashOrders:
      typeof obj.flagHighValueCashOrders === 'boolean'
        ? obj.flagHighValueCashOrders
        : DEFAULT_AUDIT_SETTINGS_CONFIG.flagHighValueCashOrders,
    flagRapidCancellations:
      typeof obj.flagRapidCancellations === 'boolean'
        ? obj.flagRapidCancellations
        : DEFAULT_AUDIT_SETTINGS_CONFIG.flagRapidCancellations,
    autoLogEvents: {
      plan:
        typeof rawEvents.plan === 'boolean'
          ? rawEvents.plan
          : DEFAULT_AUDIT_SETTINGS_CONFIG.autoLogEvents.plan,
      estado:
        typeof rawEvents.estado === 'boolean'
          ? rawEvents.estado
          : DEFAULT_AUDIT_SETTINGS_CONFIG.autoLogEvents.estado,
      escrow:
        typeof rawEvents.escrow === 'boolean'
          ? rawEvents.escrow
          : DEFAULT_AUDIT_SETTINGS_CONFIG.autoLogEvents.escrow,
      edicion:
        typeof rawEvents.edicion === 'boolean'
          ? rawEvents.edicion
          : DEFAULT_AUDIT_SETTINGS_CONFIG.autoLogEvents.edicion,
      mandadero:
        typeof rawEvents.mandadero === 'boolean'
          ? rawEvents.mandadero
          : DEFAULT_AUDIT_SETTINGS_CONFIG.autoLogEvents.mandadero,
      credenciales:
        typeof rawEvents.credenciales === 'boolean'
          ? rawEvents.credenciales
          : DEFAULT_AUDIT_SETTINGS_CONFIG.autoLogEvents.credenciales,
      reputacion:
        typeof rawEvents.reputacion === 'boolean'
          ? rawEvents.reputacion
          : DEFAULT_AUDIT_SETTINGS_CONFIG.autoLogEvents.reputacion,
      transaccionesSospechosas:
        typeof rawEvents.transaccionesSospechosas === 'boolean'
          ? rawEvents.transaccionesSospechosas
          : DEFAULT_AUDIT_SETTINGS_CONFIG.autoLogEvents
              .transaccionesSospechosas,
    },
    updatedAt: typeof obj.updatedAt === 'string' ? obj.updatedAt : undefined,
    updatedBy: typeof obj.updatedBy === 'string' ? obj.updatedBy : undefined,
  };
}

export interface EscrowDailyEntry {
  dateIso: string;
  label: string;
  liberado: number;
  enDisputa: number;
  enCustodia: number;
  transactions: number;
}

export function toLocalDateIso(ts: number): string {
  const d = new Date(ts);
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export function buildEscrowDailyBaseline(days = 30): EscrowDailyEntry[] {
  const now = new Date();
  const baseDay = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const entries: EscrowDailyEntry[] = [];

  const months = [
    'ene',
    'feb',
    'mar',
    'abr',
    'may',
    'jun',
    'jul',
    'ago',
    'sep',
    'oct',
    'nov',
    'dic',
  ];

  // Base limpia en cero: los gráficos reflejan únicamente despachos y transacciones reales registradas.
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(baseDay);
    d.setDate(baseDay.getDate() - i);
    const dateIso = toLocalDateIso(d.getTime());
    const label = `${String(d.getDate()).padStart(2, '0')} ${months[d.getMonth()]}`;

    entries.push({
      dateIso,
      label,
      liberado: 0,
      enDisputa: 0,
      enCustodia: 0,
      transactions: 0,
    });
  }

  return entries;
}

export const CISNEROS_CENTER_COORDS = {
  lat: 6.539,
  lng: -75.0875,
};

export const ZONE_DEFAULT_COORDS: Record<string, { lat: number; lng: number }> =
  {
    'urbano-cisneros': { lat: 6.539, lng: -75.0875 },
    'vereda-el-limon': { lat: 6.5485, lng: -75.074 },
    'vereda-sabaletas': { lat: 6.531, lng: -75.1025 },
    'vereda-la-quiebra': { lat: 6.5195, lng: -75.118 },
    'vereda-el-silencio': { lat: 6.554, lng: -75.108 },
    'veredas-aledanas': { lat: 6.526, lng: -75.072 },
  };

export function parseLatLngPair(
  raw?: string,
): { lat: number; lng: number } | null {
  if (!raw) return null;
  const match = raw
    .trim()
    .match(/^(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)$/);
  if (!match) return null;
  const lat = Number(match[1]);
  const lng = Number(match[2]);
  if (
    !Number.isFinite(lat) ||
    !Number.isFinite(lng) ||
    lat < -90 ||
    lat > 90 ||
    lng < -180 ||
    lng > 180
  ) {
    return null;
  }
  return { lat, lng };
}

export function getBusinessCoordinates(
  biz?: Pick<BusinessRecord, 'id' | 'lat' | 'lng' | 'mapsQuery'> | null,
): { lat: number; lng: number } {
  if (
    biz &&
    typeof biz.lat === 'number' &&
    Number.isFinite(biz.lat) &&
    typeof biz.lng === 'number' &&
    Number.isFinite(biz.lng)
  ) {
    return { lat: biz.lat, lng: biz.lng };
  }

  const parsed = parseLatLngPair(biz?.mapsQuery);
  if (parsed) {
    return parsed;
  }

  const seed = biz?.id ?? 'cisneros-base';
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) {
    hash = (hash * 33 + seed.charCodeAt(i)) % 100000;
  }
  const latOffset = ((hash % 90) - 45) * 0.00008;
  const lngOffset = (((Math.floor(hash / 90) % 90) - 45) * 0.00009);
  return {
    lat: Number((CISNEROS_CENTER_COORDS.lat + latOffset).toFixed(6)),
    lng: Number((CISNEROS_CENTER_COORDS.lng + lngOffset).toFixed(6)),
  };
}

export function getZoneCoordinates(zoneIdOrLabel?: string): {
  lat: number;
  lng: number;
} {
  if (!zoneIdOrLabel) return CISNEROS_CENTER_COORDS;
  if (ZONE_DEFAULT_COORDS[zoneIdOrLabel]) {
    return ZONE_DEFAULT_COORDS[zoneIdOrLabel];
  }
  const lower = zoneIdOrLabel.toLowerCase();
  const matched = CISNEROS_DELIVERY_ZONES.find(
    (z) =>
      z.id.toLowerCase() === lower ||
      z.label.toLowerCase() === lower ||
      lower.includes(z.label.toLowerCase()),
  );
  if (matched && ZONE_DEFAULT_COORDS[matched.id]) {
    return ZONE_DEFAULT_COORDS[matched.id];
  }
  return CISNEROS_CENTER_COORDS;
}

export function getOrderDeliveryCoordinates(
  order: Pick<OrderRecord, 'lat' | 'lng' | 'deliveryZone'>,
): { lat: number; lng: number } {
  if (
    typeof order.lat === 'number' &&
    Number.isFinite(order.lat) &&
    typeof order.lng === 'number' &&
    Number.isFinite(order.lng)
  ) {
    return { lat: order.lat, lng: order.lng };
  }
  return getZoneCoordinates(order.deliveryZone);
}

export function buildGoogleMapsDirectionsUrl(
  lat: number,
  lng: number,
): string {
  return `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`;
}

export function buildWazeDirectionsUrl(lat: number, lng: number): string {
  return `https://waze.com/ul?ll=${lat},${lng}&navigate=yes`;
}

export function getTransportModeConfig(
  mode?: TransportModeId,
): TransportModeConfig {
  return (
    TRANSPORT_MODES.find((m) => m.id === mode) ??
    TRANSPORT_MODES.find((m) => m.id === 'moto')!
  );
}

export function getPackageTierConfig(tier?: PackageTierId): PackageTierConfig {
  return (
    PACKAGE_TIERS.find((t) => t.id === tier) ??
    PACKAGE_TIERS.find((t) => t.id === 'mochila')!
  );
}

export function inferPackageTierFromPockets(
  bolsillos: Pick<CarrielBolsillo, 'icono' | 'nombre' | 'items'>[],
): PackageTierId {
  const nonEmpty = bolsillos.filter((b) => b.items.length > 0);
  if (nonEmpty.length === 0) return 'bolsillo';

  const totalUnits = nonEmpty.reduce(
    (sum, b) => sum + b.items.reduce((s, it) => s + it.cantidad, 0),
    0,
  );

  const hasHeavyKeywords = nonEmpty.some((b) => {
    const text = `${b.nombre} ${b.items.map((i) => i.nombre).join(' ')}`.toLowerCase();
    return (
      b.icono === '🔧' ||
      b.icono === '🌾' ||
      text.includes('bulto') ||
      text.includes('ferreter') ||
      text.includes('cemento') ||
      text.includes('agro') ||
      text.includes('insumo')
    );
  });
  if (hasHeavyKeywords || totalUnits >= 10) return 'carga';

  const hasMarketKeywords = nonEmpty.some((b) => {
    const text = `${b.nombre} ${b.items.map((i) => i.nombre).join(' ')}`.toLowerCase();
    return (
      b.icono === '🥩' ||
      text.includes('mercado') ||
      text.includes('abarrote') ||
      text.includes('carne') ||
      text.includes('canasta')
    );
  });
  if (hasMarketKeywords && totalUnits >= 4) return 'mercado';
  if (totalUnits >= 5) return 'mercado';

  const isSmallPharma =
    totalUnits <= 2 &&
    nonEmpty.every((b) => {
      const text = b.nombre.toLowerCase();
      return (
        b.icono === '💊' ||
        text.includes('farmacia') ||
        text.includes('medic') ||
        text.includes('encargo')
      );
    });
  if (isSmallPharma) return 'bolsillo';

  return totalUnits <= 1 ? 'bolsillo' : 'mochila';
}

export function isOrderVeredal(deliveryZone?: string): boolean {
  if (!deliveryZone) return false;
  const lower = deliveryZone.toLowerCase();
  return (
    lower.includes('vereda') ||
    lower.includes('río nus') ||
    lower.includes('finca')
  );
}

export function isTransportEligibleForPackage(
  transportMode: TransportModeId,
  packageTier: PackageTierId = 'mochila',
  isVereda = false,
): { eligible: boolean; reason?: string } {
  const tier = getPackageTierConfig(packageTier);
  const mode = getTransportModeConfig(transportMode);

  if (!tier.allowedModes.includes(transportMode)) {
    const allowedLabels = tier.allowedModes
      .map((id) => getTransportModeConfig(id).label)
      .join(', ');
    return {
      eligible: false,
      reason: `Bloqueado para ${mode.label}: paquete "${tier.label}" (${tier.weightRange}) requiere ${allowedLabels}.`,
    };
  }

  if (
    isVereda &&
    (transportMode === 'a_pie' || transportMode === 'patineta') &&
    packageTier !== 'bolsillo'
  ) {
    return {
      eligible: false,
      reason: `Bloqueado en vereda para ${mode.label}: en ruta rural solo admite paquetes de bolsillo (≤2 kg).`,
    };
  }

  return { eligible: true };
}

export function haversineDistanceKm(
  a: { lat: number; lng: number },
  b: { lat: number; lng: number },
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const sinLat = Math.sin(dLat / 2);
  const sinLng = Math.sin(dLng / 2);
  const h =
    sinLat * sinLat + Math.cos(lat1) * Math.cos(lat2) * sinLng * sinLng;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

// Factor 1.30 refleja curvas y pendientes reales de Cisneros y sus veredas
export function estimateRoadDistanceKm(
  a: { lat: number; lng: number },
  b: { lat: number; lng: number },
): number {
  const straight = haversineDistanceKm(a, b);
  return Number(Math.max(0.25, straight * 1.3).toFixed(2));
}

export interface DeliveryEtaBreakdown {
  pickupKm: number;
  deliveryKm: number;
  totalKm: number;
  pickupMin: number;
  deliveryMin: number;
  waitMin: number;
  totalMin: number;
  speedKmh: number;
}

export const ETA_WAIT_MARGIN_MIN = 5;

/**
 * Calcula el tiempo estimado en minutos a partir de una distancia (km) y el
 * modo de transporte usando SPEED_MATRIX, sumando un margen base de espera de 5 min.
 */
export function calculateEta(
  distanceKm: number,
  mode: TransportModeId,
): number {
  const safeDistance =
    Number.isFinite(distanceKm) && distanceKm > 0 ? distanceKm : 0;
  const speedKmh = SPEED_MATRIX[mode] ?? SPEED_MATRIX.moto;
  const travelMinutes = Math.round((safeDistance / speedKmh) * 60);
  return travelMinutes + ETA_WAIT_MARGIN_MIN;
}

export function estimateDeliveryEta(params: {
  courierCoords: { lat: number; lng: number };
  storeCoords: { lat: number; lng: number };
  deliveryCoords: { lat: number; lng: number };
  transportMode: TransportModeId;
  packageTier?: PackageTierId;
}): DeliveryEtaBreakdown {
  const modeConfig = getTransportModeConfig(params.transportMode);
  const tier = getPackageTierConfig(params.packageTier);
  const speedKmh = SPEED_MATRIX[params.transportMode] ?? modeConfig.avgSpeedKmh;
  const pickupKm = estimateRoadDistanceKm(
    params.courierCoords,
    params.storeCoords,
  );
  const deliveryKm = estimateRoadDistanceKm(
    params.storeCoords,
    params.deliveryCoords,
  );
  const totalKm = Number((pickupKm + deliveryKm).toFixed(2));

  const pickupMin = Math.max(2, Math.round((pickupKm / speedKmh) * 60));
  const deliveryMin = Math.max(3, Math.round((deliveryKm / speedKmh) * 60));
  const waitMin = Math.max(
    ETA_WAIT_MARGIN_MIN,
    modeConfig.baseWaitMin,
    tier.baseWaitMin,
  );

  return {
    pickupKm,
    deliveryKm,
    totalKm,
    pickupMin,
    deliveryMin,
    waitMin,
    totalMin: pickupMin + deliveryMin + waitMin,
    speedKmh,
  };
}

export function calculateDynamicDeliveryFee(params: {
  baseZoneFee: number;
  packageTier: PackageTierId;
  distanceKm?: number;
}): {
  baseFee: number;
  distanceSurcharge: number;
  packageFactor: number;
  packageSurcharge: number;
  finalFee: number;
} {
  const tier = getPackageTierConfig(params.packageTier);
  const extraKm =
    typeof params.distanceKm === 'number' && params.distanceKm > 2.2
      ? params.distanceKm - 2.2
      : 0;
  const distanceSurcharge = Math.round((extraKm * 800) / 500) * 500;
  const subtotalBeforeFactor = params.baseZoneFee + distanceSurcharge;
  const rawFinal = subtotalBeforeFactor * tier.tariffMultiplier;
  const finalFee = Math.round(rawFinal / 500) * 500;
  const packageSurcharge = Math.max(0, finalFee - subtotalBeforeFactor);

  return {
    baseFee: params.baseZoneFee,
    distanceSurcharge,
    packageFactor: tier.tariffMultiplier,
    packageSurcharge,
    finalFee,
  };
}

export const OFFLINE_ROUTE_CACHE_KEY = 'atennto_offline_mandado_routes_v1';

export interface OfflineRouteCacheEntry {
  orderId: string;
  orderCode: string;
  cachedAt: number;
  storeName: string;
  storeAddress: string;
  storeLat: number;
  storeLng: number;
  deliveryZone: string;
  customerAddress: string;
  shortReference?: string;
  customerPhone: string;
  deliveryLat: number;
  deliveryLng: number;
  packageTier: PackageTierId;
}

export function readOfflineRouteCache(): Record<
  string,
  OfflineRouteCacheEntry
> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(OFFLINE_ROUTE_CACHE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function saveOfflineRouteCacheEntry(
  entry: OfflineRouteCacheEntry,
): Record<string, OfflineRouteCacheEntry> {
  const current = readOfflineRouteCache();
  const next = { ...current, [entry.orderId]: entry };
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(
        OFFLINE_ROUTE_CACHE_KEY,
        JSON.stringify(next),
      );
    } catch {
      // Ignorar cuota llena en modo offline
    }
  }
  return next;
}

export function removeOfflineRouteCacheEntry(
  orderId: string,
): Record<string, OfflineRouteCacheEntry> {
  const current = readOfflineRouteCache();
  if (!(orderId in current)) return current;
  const next = { ...current };
  delete next[orderId];
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(
        OFFLINE_ROUTE_CACHE_KEY,
        JSON.stringify(next),
      );
    } catch {
      // Ignorar
    }
  }
  return next;
}





