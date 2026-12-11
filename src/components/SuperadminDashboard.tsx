import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
} from 'react';
import {
  Activity,
  ArrowLeft,
  Award,
  BarChart3,
  Bell,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ClipboardList,
  Copy,
  CreditCard,
  Download,
  Edit3,
  Eye,
  EyeOff,
  FileSpreadsheet,
  FileText,
  Flame,
  Image as ImageIcon,
  KeyRound,
  Landmark,
  LayoutDashboard,
  LocateFixed,
  LogOut,
  MapPin,
  Megaphone,
  Menu,
  MessageCircle,
  PauseCircle,
  Plus,
  QrCode,
  RefreshCw,
  Search,
  Settings,
  Shield,
  ShieldAlert,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Store,
  Tag,
  Trash2,
  TrendingUp,
  Truck,
  Upload,
  UserCheck,
  Users,
  UserX,
  Wallet,
  X,
} from 'lucide-react';
import {
  copyBusinessDirectUrl,
  downloadBusinessQrPng,
} from '../utils/businessShareQr';
import { jsPDF } from 'jspdf';
import { compressImageUnder500Kb } from '../services/repositories/mediaService';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  CISNEROS_CENTER_COORDS,
  MACRO_SECTORS,
  PAYMENT_METHOD_LABELS,
  TRANSPORT_MODES,
  buildEscrowDailyBaseline,
  formatContactDisplay,
  formatCop,
  getBusinessCoordinates,
  isBusinessPendingKyb,
  isCourierPendingStatus,
  toLocalDateIso,
  DEFAULT_AUDIT_SETTINGS_CONFIG,
  type AdminAuditCategory,
  type AdminAuditLog,
  type AuditSettingsConfig,
  type BusinessAttractionMetric,
  type BusinessPlan,
  type BusinessPublicStatus,
  type BusinessRating,
  type BusinessRecord,
  type BuyerRecord,
  type CatalogItem,
  type CourierRecord,
  type CourierTransaction,
  type CourierTrustLevel,
  type DailyTagRecord,
  type DirectoryTag,
  type EscrowDailyEntry,
  type MacroSector,
  type OrderRecord,
  type OwnerRecord,
  type TransportModeId,
  type WalletTransaction,
} from '../data/directory';
import { AtenntoLogo } from './AtenntoLogo';
import {
  AUDIT_CATEGORY_META,
  AUDIT_FILTER_CATEGORIES,
  AuditLogsPanel,
  exportAuditLogsToCsv,
} from './AuditLogsPanel';
import { AuditConfigSection } from './AuditConfigSection';
import { ResilientImage } from './ResilientImage';
import { CocoRubberStamp, getBusinessAttentionStats } from './CocoStamp';
import { getOrderBreakdown } from '../utils/dispatchRouting';
import { BusinessLocationCalibrator } from './BusinessLocationCalibrator';
import {
  ControlTowerLiveMap,
  type RadarCourierMeta,
} from './ControlTowerLiveMap';
import {
  LazyCheckoutLocationMap,
  LazyCourierGpsHistoryPanel,
} from './LazyLeafletMaps';
import { parseCoordinateDraftInput } from '../utils/mapHelpers';
import { CourierSecurityAuditPanel } from './CourierSecurityAuditPanel';
import { MerchantKybAuditPanel } from './MerchantKybAuditPanel';
import { PlatformGrowthSummary } from './PlatformGrowthSummary';
import {
  DailyTagsPanel,
  type CreateDailyTagPayload,
} from './DailyTagsPanel';
import { WompiGatewayAdminTab } from './WompiGatewayAdminTab';
import { ControlTowerSecurityTab } from './ControlTowerSecurityTab';
import { ExcelDatabaseModal } from './ExcelDatabaseModal';
import { PushNotificationsControlPanel } from './PushNotificationsControlPanel';
import { SiteMediaAdminTab } from './SiteMediaAdminTab';
import { HomeGalleryAdminTab } from './HomeGalleryAdminTab';
import { ComplianceReadOnlyTab } from './ComplianceReadOnlyTab';
import { CocoContextAdminTab } from './CocoContextAdminTab';
import {
  DEFAULT_SITE_MEDIA_SETTINGS,
  type SiteMediaSettings,
} from '../utils/siteSettings';
import type { ExcelImportMode } from '../utils/excelDatabaseSync';
import type {
  GlobalBroadcastAudience,
  GlobalBroadcastCategory,
  GlobalBroadcastRecord,
  NotificationPermissionState,
  UserPushSubscriptionRecord,
} from '../utils/webNotifications';
import {
  isSandboxWompiTransaction,
  type WompiGatewayConfig,
  type WompiTransactionRecord,
} from '../utils/wompiGateway';
import {
  canReadAdminModule,
  canWriteAdminModule,
  getEffectiveAdminPermissions,
  type AdminAuthState,
  type AdminModule,
  type AdminPermissionsMap,
  type AdminProfileRecord,
  type AdminProfileRole,
} from '../utils/adminSecurity';
import {
  apiFetchAdminCourierRadar,
  type ServerCourierRadarEntry,
} from '../utils/apiClient';

type AdminSectionId =
  | 'resumen'
  | 'comercios'
  | 'logistica'
  | 'finanzas'
  | 'galeria'
  | 'marketing'
  | 'sistema';

type SuperadminTab =
  | 'metricas'
  | 'comercios'
  | 'auditoria_comercios'
  | 'calibracion_gps'
  | 'mandaderos'
  | 'seguridad_mandaderos'
  | 'finanzas'
  | 'pasarela_wompi'
  | 'reputacion'
  | 'auditoria'
  | 'mapa_gps'
  | 'galeria_portada'
  | 'banners_multimedia'
  | 'etiquetas'
  | 'notificaciones_push'
  | 'seguridad_torre'
  | 'contexto_coco'
  | 'cumplimiento_legal';

interface SuperadminDashboardProps {
  adminName: string;
  adminEmail: string;
  businesses: BusinessRecord[];
  owners: OwnerRecord[];
  couriers: CourierRecord[];
  buyers: BuyerRecord[];
  orders: OrderRecord[];
  carrielItemsCount: number;
  businessMetrics: Record<string, BusinessAttractionMetric>;
  sectorSearches: Record<MacroSector, number>;
  walletTransactions: WalletTransaction[];
  courierTransactions: CourierTransaction[];
  ratings: BusinessRating[];
  auditLogs: AdminAuditLog[];
  auditSettings?: AuditSettingsConfig;
  onSaveAuditSettings?: (
    next: AuditSettingsConfig,
  ) => Promise<{ ok: boolean; error?: string } | void> | void;
  onForceBusinessPlan: (
    businessId: string,
    plan: BusinessPlan,
  ) => Promise<{ ok: boolean; error?: string; merchant?: BusinessRecord } | void> | void;
  onBulkForceBusinessPlan?: (
    businessIds: string[],
    plan: BusinessPlan,
  ) => Promise<boolean | void> | void;
  onSetBusinessPublicStatus: (
    businessId: string,
    status: BusinessPublicStatus,
  ) => Promise<{ ok: boolean; error?: string; merchant?: BusinessRecord } | void> | void;
  onBulkSetBusinessPublicStatus?: (
    businessIds: string[],
    status: BusinessPublicStatus,
  ) => Promise<boolean | void> | void;
  onApproveBusinessFormal?: (
    businessId: string,
    note?: string,
  ) => Promise<{ ok: boolean; error?: string } | void> | void;
  onApproveBusinessTraditional?: (
    businessId: string,
    note?: string,
  ) => Promise<{ ok: boolean; error?: string } | void> | void;
  onRejectBusinessKyb?: (
    businessId: string,
    reason: string,
  ) => Promise<{ ok: boolean; error?: string } | void> | void;
  onSuspendBusinessKyb?: (
    businessId: string,
    reason?: string,
  ) => Promise<{ ok: boolean; error?: string } | void> | void;
  onValidateAndPublishPendingBusiness?: (
    businessId: string,
  ) => Promise<{ ok: boolean; error?: string } | void> | void;
  onDiscardPendingBusiness?: (
    businessId: string,
  ) => Promise<{ ok: boolean; error?: string } | void> | void;
  onAdminUpdateBusiness: (
    updated: BusinessRecord,
  ) => Promise<{ ok: boolean; error?: string; merchant?: BusinessRecord } | void> | void;
  onAdminUpdateOwner?: (
    updatedOwner: OwnerRecord,
    businessId?: string,
  ) => Promise<{
    ok: boolean;
    error?: string;
    owner?: OwnerRecord;
    merchant?: BusinessRecord;
  } | void> | void;
  onAdminAssignIndividualOwner?: (
    businessId: string,
    newOwner: OwnerRecord,
  ) => Promise<{
    ok: boolean;
    error?: string;
    owner?: OwnerRecord;
    merchant?: BusinessRecord;
  } | void> | void;
  onAdminGenerateLaunchOwners?: (
    businessIds?: string[],
  ) =>
    | Promise<
        | {
            ok: boolean;
            count: number;
            createdOwners: OwnerRecord[];
            error?: string;
          }
        | number
      >
    | number;
  onAdminUpdateCourierCredentials?: (
    courierId: string,
    patch: { email: string; telefono: string; password: string },
  ) => Promise<{ ok: boolean; error?: string; tempPassword?: string } | void> | void;
  onAdminUpdateBuyerCredentials?: (
    buyerId: string,
    patch: { email?: string; whatsapp: string; password: string },
  ) => Promise<{ ok: boolean; error?: string; tempPassword?: string } | void> | void;
  onAdminCreateCourier?: (
    courier: CourierRecord,
  ) => Promise<{ ok: boolean; error?: string }>;
  onApproveCourier: (
    courierId: string,
    note?: string,
  ) => Promise<{ ok: boolean; error?: string } | void> | void;
  onRejectCourier?: (
    courierId: string,
    note?: string,
  ) => Promise<{ ok: boolean; error?: string } | void> | void;
  onSuspendCourier?: (
    courierId: string,
    note?: string,
  ) => Promise<{ ok: boolean; error?: string } | void> | void;
  onSetCourierTrustLevel?: (
    courierId: string,
    level: CourierTrustLevel,
  ) => Promise<{ ok: boolean; error?: string } | void> | void;
  onBulkApproveCouriers?: (
    courierIds: string[],
  ) => Promise<{ ok: boolean; error?: string } | void> | void;
  onVerifyCourierDocsAndBank: (
    courierId: string,
  ) => Promise<{ ok: boolean; error?: string } | void> | void;
  onBulkVerifyCourierDocsAndBank?: (
    courierIds: string[],
  ) => Promise<{ ok: boolean; error?: string } | void> | void;
  onToggleCourierNetworkStatus: (
    courierId: string,
    active: boolean,
  ) => Promise<{ ok: boolean; error?: string } | void> | void;
  onBulkToggleCourierNetworkStatus?: (
    courierIds: string[],
    active: boolean,
  ) => Promise<{ ok: boolean; error?: string } | void> | void;
  onUpdateCourierTransport?: (
    courierId: string,
    transportMode: TransportModeId,
  ) => Promise<{ ok: boolean; error?: string } | void> | void;
  onUpdateCourierGps?: (
    courierId: string,
    coords: { lat: number; lng: number; accuracy?: number },
  ) => void;
  onAdminCancelAndRefundOrder: (orderId: string) => void;
  onAdminForceReleaseEscrow: (orderId: string) => void;
  onToggleRatingAudit: (ratingId: string) => void;
  onInspectOrderTracker: (orderId: string) => void;
  dailyTags: DailyTagRecord[];
  onCreateDailyTag: (payload: CreateDailyTagPayload) => {
    ok: boolean;
    error?: string;
  };
  onToggleDailyTagActive: (tagId: string) => void;
  onRenewDailyTagForToday: (tagId: string) => void;
  onDeleteDailyTag: (tagId: string) => void;
  onAssignTagToBusinesses: (tag: DirectoryTag, businessIds: string[]) => void;
  onLogCredentialsExport?: (
    format: 'PDF' | 'CSV',
    totalAccounts: number,
    filename: string,
  ) => void;
  onPreviewBusiness: (businessId: string) => void;
  onResetOperationalHistory?: () => void;
  onExportMasterBackup?: () => void | Promise<void>;
  onImportMasterBackup?: (
    rawJson: string,
  ) =>
    | Promise<{ ok: boolean; message: string }>
    | { ok: boolean; message: string };
  onMigrateLocalMerchantsToServer?: () => Promise<{
    ok: boolean;
    message: string;
  }>;
  onImportBusinessesFromExcel?: (payload: {
    nextBusinesses: BusinessRecord[];
    mode: ExcelImportMode;
    confirmReplace?: boolean;
    fileName: string;
    nuevos: number;
    actualizados: number;
    sinCambios: number;
  }) =>
    | Promise<{ ok: boolean; message: string }>
    | { ok: boolean; message: string };
  wompiConfig?: WompiGatewayConfig;
  wompiTransactions?: WompiTransactionRecord[];
  onSaveWompiConfig?: (
    next: WompiGatewayConfig,
  ) => Promise<{ ok: boolean; error?: string } | void> | void;
  adminAuth?: AdminAuthState;
  onUpdateCurrentAdminPassword?: (payload: {
    currentPassword: string;
    newPassword: string;
    confirmPassword: string;
  }) => Promise<{ ok: boolean; error?: string; message?: string }>;
  onCreateAdminProfile?: (payload: {
    nombre: string;
    email: string;
    telefono?: string;
    cargo: AdminProfileRole;
    permissions?: AdminPermissionsMap;
    password: string;
  }) => Promise<{
    ok: boolean;
    error?: string;
    profile?: AdminProfileRecord;
  }>;
  onUpdateAdminProfilePermissions?: (
    profileId: string,
    permissions: AdminPermissionsMap,
  ) => Promise<{ ok: boolean; error?: string } | void> | void;
  onToggleAdminProfileActive?: (
    profileId: string,
    active: boolean,
  ) => Promise<{ ok: boolean; error?: string } | void> | void;
  onResetAdminProfilePassword?: (
    profileId: string,
    newPassword: string,
  ) => Promise<{ ok: boolean; error?: string }>;
  onDeleteAdminProfile?: (
    profileId: string,
  ) => Promise<{ ok: boolean; error?: string } | void> | void;
  pushRegistry?: Record<string, UserPushSubscriptionRecord>;
  notificationPermission?: NotificationPermissionState;
  globalBroadcasts?: GlobalBroadcastRecord[];
  onSendGlobalBroadcast?: (payload: {
    category: GlobalBroadcastCategory;
    audience: GlobalBroadcastAudience;
    title: string;
    message: string;
    pinnedBanner: boolean;
  }) => { ok: boolean; error?: string; record?: GlobalBroadcastRecord };
  onUnpinGlobalBroadcast?: (broadcastId: string) => void;
  siteSettings?: SiteMediaSettings;
  onSaveSiteSettings?: (
    next: SiteMediaSettings,
  ) => Promise<{ ok: boolean; error?: string; savedLocallyOnly?: boolean }>;
  onBackToPublic: () => void;
  onLogout: () => void;
}

const PLAN_LABELS: Record<BusinessPlan, string> = {
  vecino: 'Vecino',
  parcero: 'Parcero',
  socio: 'Socio',
  padrino: 'Padrino',
};

const PUBLIC_STATUS_BADGE: Record<
  BusinessPublicStatus,
  { label: string; classes: string }
> = {
  activo: {
    label: 'Activo en directorio',
    classes: 'bg-emerald-50 text-[#1B4332] border-[#1B4332]/25',
  },
  pendiente_aprobacion: {
    label: 'Pendiente de aprobación',
    classes: 'bg-amber-100 text-amber-950 border-amber-400',
  },
  suspendido: {
    label: 'Suspendido',
    classes: 'bg-amber-50 text-amber-800 border-amber-300',
  },
  oculto: {
    label: 'Oculto del directorio',
    classes: 'bg-rose-50 text-[#6B1724] border-[#6B1724]/30',
  },
};

function readFileAsDataUrl(
  file: File,
  onSuccess: (dataUrl: string) => void,
): void {
  const fallbackRead = () => {
    if (file.size > 1024 * 1024) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onSuccess(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  if (file.type.startsWith('image/') && file.type !== 'image/svg+xml') {
    compressImageUnder500Kb(file)
      .then((compressed) => {
        if (compressed?.dataUrl) {
          onSuccess(compressed.dataUrl);
        } else {
          fallbackRead();
        }
      })
      .catch(() => {
        fallbackRead();
      });
    return;
  }

  fallbackRead();
}

function generateReadablePassword(prefix = 'Cisneros'): string {
  const num = Math.floor(1000 + Math.random() * 9000);
  return `${prefix}#${num}`;
}

function buildUniqueBusinessEmail(
  nombre: string,
  existingOwners: OwnerRecord[],
): string {
  const slug =
    nombre
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '.')
      .replace(/^\.|\.$/g, '')
      .slice(0, 26) || 'comercio';
  const used = new Set(existingOwners.map((o) => o.email.toLowerCase()));
  let candidate = `${slug}@atennto.co`;
  let idx = 2;
  while (used.has(candidate)) {
    candidate = `${slug}.${idx}@atennto.co`;
    idx += 1;
  }
  return candidate;
}

function buildWhatsAppRecoveryHref(
  rawPhone: string,
  message: string,
): string | null {
  const digits = rawPhone.replace(/\D/g, '').replace(/^0+/, '');
  if (digits.length < 7) return null;
  const intl = digits.startsWith('57')
    ? digits.slice(0, 12)
    : `57${digits.slice(-10)}`;
  return `https://wa.me/${intl}?text=${encodeURIComponent(message)}`;
}

export function SuperadminDashboard({
  adminName,
  adminEmail,
  businesses,
  owners,
  couriers,
  buyers,
  orders,
  carrielItemsCount,
  businessMetrics,
  sectorSearches,
  ratings,
  auditLogs,
  auditSettings,
  onSaveAuditSettings,
  onForceBusinessPlan,
  onBulkForceBusinessPlan,
  onSetBusinessPublicStatus,
  onBulkSetBusinessPublicStatus,
  onApproveBusinessFormal,
  onApproveBusinessTraditional,
  onRejectBusinessKyb,
  onSuspendBusinessKyb,
  onValidateAndPublishPendingBusiness,
  onDiscardPendingBusiness,
  onAdminUpdateBusiness,
  onAdminUpdateOwner,
  onAdminAssignIndividualOwner,
  onAdminGenerateLaunchOwners,
  onAdminUpdateCourierCredentials,
  onAdminUpdateBuyerCredentials,
  onAdminCreateCourier,
  onApproveCourier,
  onRejectCourier,
  onSuspendCourier,
  onSetCourierTrustLevel,
  onBulkApproveCouriers,
  onVerifyCourierDocsAndBank,
  onBulkVerifyCourierDocsAndBank,
  onToggleCourierNetworkStatus,
  onBulkToggleCourierNetworkStatus,
  onUpdateCourierTransport,
  onUpdateCourierGps,
  onAdminCancelAndRefundOrder,
  onAdminForceReleaseEscrow,
  onToggleRatingAudit,
  onInspectOrderTracker,
  dailyTags,
  onCreateDailyTag,
  onToggleDailyTagActive,
  onRenewDailyTagForToday,
  onDeleteDailyTag,
  onAssignTagToBusinesses,
  onLogCredentialsExport,
  onPreviewBusiness,
  onResetOperationalHistory,
  onExportMasterBackup,
  onImportMasterBackup,
  onMigrateLocalMerchantsToServer,
  onImportBusinessesFromExcel,
  wompiConfig,
  wompiTransactions,
  onSaveWompiConfig,
  adminAuth,
  onUpdateCurrentAdminPassword,
  onCreateAdminProfile,
  onUpdateAdminProfilePermissions,
  onToggleAdminProfileActive,
  onResetAdminProfilePassword,
  onDeleteAdminProfile,
  pushRegistry = {},
  notificationPermission = 'default',
  globalBroadcasts = [],
  onSendGlobalBroadcast,
  onUnpinGlobalBroadcast,
  siteSettings = DEFAULT_SITE_MEDIA_SETTINGS,
  onSaveSiteSettings,
  onBackToPublic,
  onLogout,
}: SuperadminDashboardProps) {
  const [activeTab, setActiveTab] = useState<SuperadminTab>('metricas');
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [confirmClearHistory, setConfirmClearHistory] = useState(false);
  const [excelModalOpen, setExcelModalOpen] = useState(false);
  const [migratingToServer, setMigratingToServer] = useState(false);
  const jsonBackupInputRef = useRef<HTMLInputElement | null>(null);
  const [calibratingBusinessId, setCalibratingBusinessId] = useState<
    string | null
  >(null);
  const [historyCourierId, setHistoryCourierId] = useState<string | null>(null);
  const [actionNotice, setActionNotice] = useState<string | null>(null);
  const [overviewAuditCategory, setOverviewAuditCategory] = useState<
    'todos' | AdminAuditCategory
  >('todos');

  // A. Ranking sort
  const [rankingSort, setRankingSort] = useState<
    'visits' | 'whatsapp' | 'conversion'
  >('visits');

  // B. Filtros y selección en lote de Comercios
  const [bizSearch, setBizSearch] = useState('');
  const [bizPlanFilter, setBizPlanFilter] = useState<'todos' | BusinessPlan>(
    'todos',
  );
  const [bizStatusFilter, setBizStatusFilter] = useState<
    'todos' | BusinessPublicStatus
  >('todos');
  const [bizLimit, setBizLimit] = useState(25);
  const [selectedBusinessIds, setSelectedBusinessIds] = useState<string[]>([]);
  const [bulkBizPlan, setBulkBizPlan] = useState<BusinessPlan>('parcero');
  const selectAllBizRef = useRef<HTMLInputElement | null>(null);

  // C. Selección en lote de Mandaderos, buscador de Compradores y gestión de contraseñas
  const [selectedCourierIds, setSelectedCourierIds] = useState<string[]>([]);
  const selectAllCouriersRef = useRef<HTMLInputElement | null>(null);
  const [buyerSearch, setBuyerSearch] = useState('');
  const [expandedBuyerId, setExpandedBuyerId] = useState<string | null>(null);
  const [ownerSearch, setOwnerSearch] = useState('');
  const [ownerLimit, setOwnerLimit] = useState(20);
  const [revealedPasswords, setRevealedPasswords] = useState<
    Record<string, boolean>
  >({});
  const [openCredentialPanels, setOpenCredentialPanels] = useState<
    Record<string, boolean>
  >({});
  const [courierDrafts, setCourierDrafts] = useState<
    Record<string, { email: string; telefono: string; password: string }>
  >({});
  const [buyerDrafts, setBuyerDrafts] = useState<
    Record<string, { email: string; whatsapp: string; password: string }>
  >({});
  const [ownerDrafts, setOwnerDrafts] = useState<
    Record<
      string,
      { nombre: string; email: string; telefono: string; password: string }
    >
  >({});

  // Modal "Editar Todo como Superadmin" + Credenciales del Comercio
  const [editingBiz, setEditingBiz] = useState<BusinessRecord | null>(null);
  const [editOwnerNombre, setEditOwnerNombre] = useState('');
  const [editOwnerEmail, setEditOwnerEmail] = useState('');
  const [editOwnerTelefono, setEditOwnerTelefono] = useState('');
  const [editOwnerPassword, setEditOwnerPassword] = useState('');
  const [showModalOwnerPassword, setShowModalOwnerPassword] = useState(true);
  const [modalCredNotice, setModalCredNotice] = useState<string | null>(null);
  const [modalSaveError, setModalSaveError] = useState<string | null>(null);
  const [savingAdminModal, setSavingAdminModal] = useState(false);
  const [launchBatchSummary, setLaunchBatchSummary] = useState<OwnerRecord[]>(
    [],
  );
  const [editNombre, setEditNombre] = useState('');
  const [editSector, setEditSector] = useState<MacroSector>('Gastronomía');
  const [editCategoria, setEditCategoria] = useState('');
  const [editPlan, setEditPlan] = useState<BusinessPlan>('vecino');
  const [editTelefono, setEditTelefono] = useState('');
  const [editDireccion, setEditDireccion] = useState('');
  const [editHorario, setEditHorario] = useState('');
  const [editFoto, setEditFoto] = useState('');
  const [editLogo, setEditLogo] = useState('');
  const [editCatalog, setEditCatalog] = useState<CatalogItem[]>([]);
  const [editDescripcion, setEditDescripcion] = useState('');
  const [editAdHeadline, setEditAdHeadline] = useState('');
  const [editMapsUrl, setEditMapsUrl] = useState('');
  const [editMapsQuery, setEditMapsQuery] = useState('');
  const [editLat, setEditLat] = useState('');
  const [editLng, setEditLng] = useState('');
  const [editInstagram, setEditInstagram] = useState('');
  const [editFacebook, setEditFacebook] = useState('');
  const [editTiktok, setEditTiktok] = useState('');
  const [editWeb, setEditWeb] = useState('');
  const [newProdName, setNewProdName] = useState('');
  const [newProdPrice, setNewProdPrice] = useState('');
  const [newProdDesc, setNewProdDesc] = useState('');
  const [newProdPhoto, setNewProdPhoto] = useState('');

  // D. Filtro Finanzas / Escrow y Analítica Avanzada con rango de fechas
  const [orderFilter, setOrderFilter] = useState<
    'todos' | 'retenido' | 'liberado' | 'reembolsado'
  >('todos');
  const todayDateIso = useMemo(() => toLocalDateIso(Date.now()), []);
  const defaultFinStartIso = useMemo(() => {
    const d = new Date();
    d.setDate(d.getDate() - 13);
    return toLocalDateIso(d.getTime());
  }, []);
  const [finRangePreset, setFinRangePreset] = useState<
    '7d' | '14d' | '30d' | 'custom'
  >('14d');
  const [finStartDate, setFinStartDate] = useState<string>(defaultFinStartIso);
  const [finEndDate, setFinEndDate] = useState<string>(todayDateIso);
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const exportMenuRef = useRef<HTMLDivElement | null>(null);

  // E. Filtro Reputación COCO
  const [ratingFilter, setRatingFilter] = useState<
    'todos' | 'activos' | 'anulados'
  >('todos');
  const [ratingSearch, setRatingSearch] = useState('');

  const notify = (msg: string) => {
    setActionNotice(msg);
  };

  const copyToClipboard = async (text: string, successMessage: string) => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
      }
      notify(successMessage);
    } catch {
      notify(successMessage);
    }
  };

  const toggleRevealPassword = (key: string) => {
    setRevealedPasswords((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const [radarEntries, setRadarEntries] = useState<ServerCourierRadarEntry[]>(
    [],
  );
  const [radarGeneratedAtColombia, setRadarGeneratedAtColombia] = useState<
    string | null
  >(null);
  const [isRefreshingRadar, setIsRefreshingRadar] = useState(false);

  const refreshAdminCourierRadar = useCallback(async () => {
    setIsRefreshingRadar(true);
    try {
      const res = await apiFetchAdminCourierRadar();
      if (res.ok) {
        setRadarEntries(res.couriers);
        setRadarGeneratedAtColombia(res.generatedAtColombia ?? null);
      }
    } finally {
      setIsRefreshingRadar(false);
    }
  }, []);

  useEffect(() => {
    if (activeTab !== 'mapa_gps') return;
    void refreshAdminCourierRadar();
    const timer = window.setInterval(() => {
      void refreshAdminCourierRadar();
    }, 30_000);
    return () => {
      window.clearInterval(timer);
    };
  }, [activeTab, refreshAdminCourierRadar]);

  const { radarMergedCouriers, radarMetaByCourierId } = useMemo(() => {
    if (radarEntries.length === 0) {
      return {
        radarMergedCouriers: couriers,
        radarMetaByCourierId: {} as Record<string, RadarCourierMeta>,
      };
    }
    const entryMap = new Map<string, ServerCourierRadarEntry>();
    radarEntries.forEach((entry) => entryMap.set(entry.id, entry));

    const meta: Record<string, RadarCourierMeta> = {};
    const merged = couriers.map((c) => {
      const entry = entryMap.get(c.id);
      if (!entry) return c;
      meta[c.id] = {
        radarStatus: entry.radarStatus,
        minutesSinceReport: entry.minutesSinceReport,
        lastReportedColombia: entry.lastReportedColombia,
      };
      return {
        ...c,
        inService: entry.inService,
        lat: typeof entry.lat === 'number' ? entry.lat : c.lat,
        lng: typeof entry.lng === 'number' ? entry.lng : c.lng,
        gpsAccuracy:
          typeof entry.gpsAccuracy === 'number'
            ? entry.gpsAccuracy
            : c.gpsAccuracy,
        gpsUpdatedAt:
          typeof entry.lastReportedAtMs === 'number'
            ? entry.lastReportedAtMs
            : c.gpsUpdatedAt,
        gpsHistory:
          Array.isArray(entry.gpsHistory) && entry.gpsHistory.length > 0
            ? entry.gpsHistory
            : c.gpsHistory,
      };
    });
    return { radarMergedCouriers: merged, radarMetaByCourierId: meta };
  }, [couriers, radarEntries]);

  const ownerMap = useMemo(() => {
    const map = new Map<string, OwnerRecord>();
    owners.forEach((o) => map.set(o.id, o));
    return map;
  }, [owners]);

  const ownerBusinessesMap = useMemo(() => {
    const map = new Map<string, BusinessRecord[]>();
    businesses.forEach((b) => {
      const list = map.get(b.ownerId) ?? [];
      list.push(b);
      map.set(b.ownerId, list);
    });
    return map;
  }, [businesses]);

  const sharedBusinessesCount = useMemo(() => {
    return businesses.filter((b) => {
      const count = ownerBusinessesMap.get(b.ownerId)?.length ?? 0;
      return (
        b.ownerId === 'owner-julian' ||
        b.ownerId === 'owner-andres' ||
        count > 1
      );
    }).length;
  }, [businesses, ownerBusinessesMap]);

  // Estadísticas globales en tiempo real
  const activeBusinessesCount = useMemo(
    () =>
      businesses.filter((b) => (b.publicStatus ?? 'activo') === 'activo')
        .length,
    [businesses],
  );

  const pendingApprovalBusinesses = useMemo(
    () =>
      businesses.filter(
        (b) =>
          b.publicStatus === 'pendiente_aprobacion' || isBusinessPendingKyb(b),
      ),
    [businesses],
  );

  const financialSummary = useMemo(() => {
    let totalCommercialVolume = 0;
    let totalProductsVolume = 0;
    let totalFreightVolume = 0;
    let totalConnectionFees = 0;
    let settledVolume = 0;
    let settledCount = 0;
    let inProgressVolume = 0;
    let activeOrdersCount = 0;
    let cancelledVolume = 0;

    orders.forEach((o) => {
      const b = getOrderBreakdown(o);
      if (o.cancelledByAdmin || o.escrowState === 'reembolsado') {
        cancelledVolume += b.totalDoorAmount;
        return;
      }
      totalCommercialVolume += b.productsSubtotal + b.deliveryFee;
      totalProductsVolume += b.productsSubtotal;
      totalFreightVolume += b.deliveryFee;
      totalConnectionFees += b.connectionFee;

      if (o.status === 'Entregado' || o.paidOnDelivery || o.escrowState === 'liberado') {
        settledVolume += b.totalDoorAmount;
        settledCount += 1;
      } else {
        inProgressVolume += b.totalDoorAmount;
        activeOrdersCount += 1;
      }
    });

    return {
      totalCommercialVolume,
      totalProductsVolume,
      totalFreightVolume,
      totalConnectionFees,
      totalHeldOrders: inProgressVolume,
      totalAvailable: settledVolume,
      settledCount,
      totalRefunded: cancelledVolume,
      activeOrdersCount,
    };
  }, [orders]);

  const attractionSummary = useMemo(() => {
    let totalVisits = 0;
    let totalWhatsappClicks = 0;
    const ordersByBiz = new Map<string, number>();

    for (const o of orders) {
      ordersByBiz.set(o.businessId, (ordersByBiz.get(o.businessId) ?? 0) + 1);
    }

    const rows = businesses.map((biz) => {
      const m = businessMetrics[biz.id] ?? { visits: 0, whatsappClicks: 0 };
      const bizOrders = ordersByBiz.get(biz.id) ?? 0;
      totalVisits += m.visits;
      totalWhatsappClicks += m.whatsappClicks;
      const interactions = m.whatsappClicks + bizOrders;
      const conversionPct =
        m.visits > 0 ? Math.min(100, (interactions / m.visits) * 100) : 0;

      return {
        biz,
        visits: m.visits,
        whatsappClicks: m.whatsappClicks,
        ordersCount: bizOrders,
        conversionPct,
      };
    });

    rows.sort((a, b) => {
      if (rankingSort === 'whatsapp') {
        return b.whatsappClicks - a.whatsappClicks;
      }
      if (rankingSort === 'conversion') {
        return b.conversionPct - a.conversionPct;
      }
      return b.visits - a.visits;
    });

    const totalInteractions = totalWhatsappClicks + orders.length;
    const overallConversionPct =
      totalVisits > 0
        ? Math.min(100, (totalInteractions / totalVisits) * 100)
        : 0;
    const whatsappRatePct =
      totalVisits > 0
        ? Math.min(100, (totalWhatsappClicks / totalVisits) * 100)
        : 0;
    const purchaseRatePct =
      totalVisits > 0 ? Math.min(100, (orders.length / totalVisits) * 100) : 0;

    // Mapa de calor por sector
    const sectorsList: MacroSector[] = [
      'Gastronomía',
      'Comercio',
      'Hospedaje',
      'Turismo y Rieles',
      'Servicios y Envíos',
    ];
    const sectorHeat = sectorsList.map((sector) => {
      const searches = sectorSearches[sector] ?? 0;
      const sectorBusinesses = businesses.filter((b) => b.sector === sector);
      const sectorVisits = sectorBusinesses.reduce(
        (acc, b) => acc + (businessMetrics[b.id]?.visits ?? 0),
        0,
      );
      const sectorWa = sectorBusinesses.reduce(
        (acc, b) => acc + (businessMetrics[b.id]?.whatsappClicks ?? 0),
        0,
      );
      return {
        sector,
        searches,
        visits: sectorVisits,
        whatsappClicks: sectorWa,
        businessCount: sectorBusinesses.length,
        heatScore: searches + sectorVisits,
      };
    });
    sectorHeat.sort((a, b) => b.heatScore - a.heatScore);
    const maxHeat = Math.max(1, sectorHeat[0]?.heatScore ?? 1);

    return {
      totalVisits,
      totalWhatsappClicks,
      overallConversionPct,
      whatsappRatePct,
      purchaseRatePct,
      topBusinesses: rows.slice(0, 12),
      sectorHeat,
      maxHeat,
    };
  }, [businesses, businessMetrics, orders, rankingSort, sectorSearches]);

  // Comercios filtrados y visibles
  const filteredBusinesses = useMemo(() => {
    const q = bizSearch.trim().toLowerCase();
    return businesses.filter((b) => {
      const publicStatus: BusinessPublicStatus = b.publicStatus ?? 'activo';
      if (bizPlanFilter !== 'todos' && b.plan !== bizPlanFilter) return false;
      if (bizStatusFilter !== 'todos' && publicStatus !== bizStatusFilter)
        return false;
      if (!q) return true;
      return `${b.nombre} ${b.sector} ${b.categoria || ''} ${b.direccion} ${b.telefono}`
        .toLowerCase()
        .includes(q);
    });
  }, [businesses, bizSearch, bizPlanFilter, bizStatusFilter]);

  const visibleBusinesses = filteredBusinesses.slice(0, bizLimit);

  const selectedBizSet = useMemo(
    () => new Set(selectedBusinessIds),
    [selectedBusinessIds],
  );
  const allVisibleBizSelected =
    visibleBusinesses.length > 0 &&
    visibleBusinesses.every((b) => selectedBizSet.has(b.id));
  const someVisibleBizSelected =
    visibleBusinesses.some((b) => selectedBizSet.has(b.id)) &&
    !allVisibleBizSelected;

  useEffect(() => {
    if (selectAllBizRef.current) {
      selectAllBizRef.current.indeterminate = someVisibleBizSelected;
    }
  }, [someVisibleBizSelected]);

  const toggleSelectBusiness = (id: string) => {
    setSelectedBusinessIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const toggleSelectAllVisibleBusinesses = () => {
    const visibleIds = visibleBusinesses.map((b) => b.id);
    if (allVisibleBizSelected) {
      setSelectedBusinessIds((prev) =>
        prev.filter((id) => !visibleIds.includes(id)),
      );
    } else {
      setSelectedBusinessIds((prev) => {
        const next = new Set(prev);
        visibleIds.forEach((id) => next.add(id));
        return Array.from(next);
      });
    }
  };

  const applyBulkBusinessPlan = async () => {
    if (selectedBusinessIds.length === 0) return;
    if (onBulkForceBusinessPlan) {
      const ok = await onBulkForceBusinessPlan(selectedBusinessIds, bulkBizPlan);
      if (ok === false) {
        notify('Error: no se pudo guardar el cambio de plan en lote en el servidor.');
        return;
      }
    } else {
      const results = await Promise.all(
        selectedBusinessIds.map((id) => onForceBusinessPlan(id, bulkBizPlan)),
      );
      if (results.some((r) => r && r.ok === false)) {
        notify('Error: uno o más comercios no pudieron actualizar su plan en el servidor.');
        return;
      }
    }
    notify(
      `Plan ${PLAN_LABELS[bulkBizPlan]} asignado en lote a ${selectedBusinessIds.length} comercio(s).`,
    );
    setSelectedBusinessIds([]);
  };

  const applyBulkBusinessStatus = async (status: BusinessPublicStatus) => {
    if (selectedBusinessIds.length === 0) return;
    if (onBulkSetBusinessPublicStatus) {
      const ok = await onBulkSetBusinessPublicStatus(selectedBusinessIds, status);
      if (ok === false) {
        notify('Error: no se pudo actualizar el estado en lote en el servidor.');
        return;
      }
    } else {
      const results = await Promise.all(
        selectedBusinessIds.map((id) => onSetBusinessPublicStatus(id, status)),
      );
      if (results.some((r) => r && r.ok === false)) {
        notify('Error: uno o más comercios no pudieron actualizar su estado en el servidor.');
        return;
      }
    }
    const label =
      status === 'activo'
        ? 'activados en el directorio'
        : status === 'suspendido'
          ? 'suspendidos temporalmente'
          : 'ocultados del directorio';
    notify(`${selectedBusinessIds.length} comercio(s) ${label}.`);
    setSelectedBusinessIds([]);
  };

  // Selección en lote Mandaderos
  const selectedCourierSet = useMemo(
    () => new Set(selectedCourierIds),
    [selectedCourierIds],
  );
  const allCouriersSelected =
    couriers.length > 0 && couriers.every((c) => selectedCourierSet.has(c.id));
  const someCouriersSelected =
    couriers.some((c) => selectedCourierSet.has(c.id)) && !allCouriersSelected;

  useEffect(() => {
    if (selectAllCouriersRef.current) {
      selectAllCouriersRef.current.indeterminate = someCouriersSelected;
    }
  }, [someCouriersSelected]);

  const toggleSelectCourier = (id: string) => {
    setSelectedCourierIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const toggleSelectAllCouriers = () => {
    if (allCouriersSelected) {
      setSelectedCourierIds([]);
    } else {
      setSelectedCourierIds(couriers.map((c) => c.id));
    }
  };

  const applyBulkApproveCouriers = async () => {
    if (selectedCourierIds.length === 0) return;
    if (onBulkApproveCouriers) {
      const res = await onBulkApproveCouriers(selectedCourierIds);
      if (res && res.ok === false) {
        notify(
          res.error || 'No se pudieron aprobar los mandaderos seleccionados en SQLite.',
        );
        return;
      }
    } else {
      const results = await Promise.all(
        selectedCourierIds.map((id) => onApproveCourier(id)),
      );
      if (results.some((r) => r && r.ok === false)) {
        notify('Uno o más mandaderos no pudieron ser aprobados en SQLite.');
        return;
      }
    }
    notify(
      `${selectedCourierIds.length} mandadero(s) aprobados en Aquí Fue Logística.`,
    );
    setSelectedCourierIds([]);
  };

  const applyBulkVerifyCouriers = async () => {
    if (selectedCourierIds.length === 0) return;
    if (onBulkVerifyCourierDocsAndBank) {
      const res = await onBulkVerifyCourierDocsAndBank(selectedCourierIds);
      if (res && res.ok === false) {
        notify(
          res.error ||
            'No se pudieron verificar documentos y cuentas en el servidor SQLite.',
        );
        return;
      }
    } else {
      const results = await Promise.all(
        selectedCourierIds.map((id) => onVerifyCourierDocsAndBank(id)),
      );
      if (results.some((r) => r && r.ok === false)) {
        notify('Uno o más mandaderos no pudieron verificarse en SQLite.');
        return;
      }
    }
    notify(
      `Documentos y cuentas bancarias verificados para ${selectedCourierIds.length} mandadero(s).`,
    );
    setSelectedCourierIds([]);
  };

  const applyBulkToggleCourierStatus = async (active: boolean) => {
    if (selectedCourierIds.length === 0) return;
    if (onBulkToggleCourierNetworkStatus) {
      const res = await onBulkToggleCourierNetworkStatus(
        selectedCourierIds,
        active,
      );
      if (res && res.ok === false) {
        notify(
          res.error ||
            'No se pudo actualizar el estado operativo en lote en SQLite.',
        );
        return;
      }
    } else {
      const results = await Promise.all(
        selectedCourierIds.map((id) =>
          onToggleCourierNetworkStatus(id, active),
        ),
      );
      if (results.some((r) => r && r.ok === false)) {
        notify('Uno o más mandaderos no pudieron actualizarse en SQLite.');
        return;
      }
    }
    notify(
      `${selectedCourierIds.length} mandadero(s) ${
        active ? 'activados en la red' : 'desactivados de la red'
      }.`,
    );
    setSelectedCourierIds([]);
  };

  // Compradores filtrados con historial de pedidos
  const filteredBuyers = useMemo(() => {
    const q = buyerSearch.trim().toLowerCase();
    return buyers.filter((buyer) => {
      if (!q) return true;
      return `${buyer.nombre} ${buyer.whatsapp} ${buyer.email || ''} ${buyer.vereda} ${buyer.direccion}`
        .toLowerCase()
        .includes(q);
    });
  }, [buyers, buyerSearch]);

  // Cuentas de comerciantes filtradas por titular, correo, teléfono o local asociado
  const filteredOwners = useMemo(() => {
    const q = ownerSearch.trim().toLowerCase();
    return owners.filter((owner) => {
      if (!q) return true;
      const linkedNames = (ownerBusinessesMap.get(owner.id) ?? [])
        .map((b) => b.nombre)
        .join(' ');
      return `${owner.nombre} ${owner.email} ${owner.telefono} ${linkedNames}`
        .toLowerCase()
        .includes(q);
    });
  }, [owners, ownerSearch, ownerBusinessesMap]);

  const visibleOwners = filteredOwners.slice(0, ownerLimit);

  const applyFinancialPreset = (preset: '7d' | '14d' | '30d') => {
    const days = preset === '7d' ? 7 : preset === '14d' ? 14 : 30;
    const end = new Date();
    const start = new Date();
    start.setDate(end.getDate() - (days - 1));
    setFinRangePreset(preset);
    setFinStartDate(toLocalDateIso(start.getTime()));
    setFinEndDate(toLocalDateIso(end.getTime()));
  };

  const financialAnalytics = useMemo(() => {
    const baseline = buildEscrowDailyBaseline(30);
    const map = new Map<string, EscrowDailyEntry & { totalVolume: number }>();

    baseline.forEach((entry) => {
      map.set(entry.dateIso, {
        ...entry,
        totalVolume: entry.liberado + entry.enDisputa + entry.enCustodia,
      });
    });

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

    const connectionByDate = new Map<string, number>();

    orders.forEach((order) => {
      const orderTs = order.createdAtTs ?? Date.now();
      const dateIso = toLocalDateIso(orderTs);
      const b = getOrderBreakdown(order);
      let bucket = map.get(dateIso);
      if (!bucket) {
        const d = new Date(orderTs);
        bucket = {
          dateIso,
          label: `${String(d.getDate()).padStart(2, '0')} ${months[d.getMonth()]}`,
          liberado: 0,
          enDisputa: 0,
          enCustodia: 0,
          transactions: 0,
          totalVolume: 0,
        };
        map.set(dateIso, bucket);
      }

      if (order.cancelledByAdmin || order.escrowState === 'reembolsado') {
        bucket.enDisputa += b.totalDoorAmount;
      } else if (
        order.status === 'Entregado' ||
        order.paidOnDelivery ||
        order.escrowState === 'liberado'
      ) {
        bucket.liberado += b.totalDoorAmount;
        connectionByDate.set(
          dateIso,
          (connectionByDate.get(dateIso) ?? 0) + b.connectionFee,
        );
      } else {
        bucket.enCustodia += b.totalDoorAmount;
        connectionByDate.set(
          dateIso,
          (connectionByDate.get(dateIso) ?? 0) + b.connectionFee,
        );
      }
      bucket.transactions += 1;
      bucket.totalVolume =
        bucket.liberado + bucket.enDisputa + bucket.enCustodia;
    });

    const hasBothDates = Boolean(finStartDate && finEndDate);
    const startBound =
      hasBothDates && finStartDate > finEndDate ? finEndDate : finStartDate;
    const endBound =
      hasBothDates && finStartDate > finEndDate ? finStartDate : finEndDate;

    const series = Array.from(map.values())
      .sort((a, b) => a.dateIso.localeCompare(b.dateIso))
      .filter((entry) => {
        if (startBound && entry.dateIso < startBound) return false;
        if (endBound && entry.dateIso > endBound) return false;
        return true;
      })
      .map((entry) => ({
        ...entry,
        connectionFees: connectionByDate.get(entry.dateIso) ?? 0,
      }));

    const periodReleased = series.reduce((sum, d) => sum + d.liberado, 0);
    const periodDisputed = series.reduce((sum, d) => sum + d.enDisputa, 0);
    const periodHeld = series.reduce((sum, d) => sum + d.enCustodia, 0);
    const periodConnectionFees = series.reduce(
      (sum, d) => sum + d.connectionFees,
      0,
    );
    const periodTotalVolume = periodReleased + periodHeld;
    const periodTxCount = series.reduce((sum, d) => sum + d.transactions, 0);

    const resolvedTotal = periodReleased + periodDisputed;
    const releasedPct =
      resolvedTotal > 0 ? (periodReleased / resolvedTotal) * 100 : 0;
    const disputedPct =
      resolvedTotal > 0 ? (periodDisputed / resolvedTotal) * 100 : 0;

    const pieData = [
      {
        name: 'Entregados y Pagados',
        value: periodReleased,
        color: '#1B4332',
      },
      {
        name: 'Cancelados',
        value: periodDisputed,
        color: '#6B1724',
      },
    ];

    return {
      series,
      periodReleased,
      periodDisputed,
      periodHeld,
      periodConnectionFees,
      periodTotalVolume,
      periodTxCount,
      releasedPct,
      disputedPct,
      pieData,
      resolvedTotal,
      startBound,
      endBound,
    };
  }, [orders, finStartDate, finEndDate]);

  useEffect(() => {
    if (!exportMenuOpen) return;
    const handleMouseDown = (event: MouseEvent) => {
      if (
        exportMenuRef.current &&
        !exportMenuRef.current.contains(event.target as Node)
      ) {
        setExportMenuOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setExportMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleMouseDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleMouseDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [exportMenuOpen]);

  const handleExportEscrowCsv = () => {
    if (financialAnalytics.series.length === 0) return;

    const escapeCsv = (value: string | number) => {
      const raw = String(value ?? '');
      const neutralized = /^[=+\-@\t\r]|^\s+[=+\-@]/.test(raw) ? `'${raw}` : raw;
      const str = neutralized.replace(/\r?\n/g, ' ');
      if (/[",;\t\r\n]/.test(str)) {
        return `"${str.replace(/"/g, '""')}"`;
      }
      return str;
    };

    const startSlug = financialAnalytics.startBound || 'inicio';
    const endSlug = financialAnalytics.endBound || 'fin';

    const rows: Array<Array<string | number>> = [
      ['ATENNTO - Reporte de Despachos, Volumen Comercial y Conexión Tecnológica'],
      ['Rango de fechas', `${startSlug} a ${endSlug}`],
      ['Generado por', `${adminName} (${adminEmail})`],
      [
        'Fecha de emisión',
        new Date().toLocaleString('es-CO', {
          dateStyle: 'medium',
          timeStyle: 'short',
        }),
      ],
      [],
      [
        'Fecha ISO',
        'Día',
        'Órdenes',
        'Entregados y Pagados (COP)',
        'En Curso (COP)',
        'Cancelados (COP)',
        'Tarifa Conexión ATENNTO (COP)',
        'Volumen Diario (COP)',
      ],
      ...financialAnalytics.series.map((d) => [
        d.dateIso,
        d.label,
        d.transactions,
        d.liberado,
        d.enCustodia,
        d.enDisputa,
        d.connectionFees,
        d.totalVolume,
      ]),
      [],
      [
        'TOTAL PERÍODO',
        `${financialAnalytics.series.length} día(s)`,
        financialAnalytics.periodTxCount,
        financialAnalytics.periodReleased,
        financialAnalytics.periodHeld,
        financialAnalytics.periodDisputed,
        financialAnalytics.periodConnectionFees,
        financialAnalytics.periodTotalVolume,
      ],
    ];

    const csvContent =
      '\uFEFF' + rows.map((row) => row.map(escapeCsv).join(',')).join('\r\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `atennto-reporte-despachos-${startSlug}_a_${endSlug}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    setExportMenuOpen(false);
    notify(
      `Reporte CSV de despachos exportado (${financialAnalytics.series.length} días · ${startSlug} a ${endSlug}).`,
    );
  };

  const handleExportEscrowPdf = () => {
    if (financialAnalytics.series.length === 0) return;

    const startSlug = financialAnalytics.startBound || 'inicio';
    const endSlug = financialAnalytics.endBound || 'fin';
    const doc = new jsPDF({
      orientation: 'portrait',
      unit: 'mm',
      format: 'a4',
    });

    const pageWidth = doc.internal.pageSize.getWidth();
    const pageHeight = doc.internal.pageSize.getHeight();
    const margin = 14;
    const contentWidth = pageWidth - margin * 2;

    // Encabezado institucional ATENNTO
    doc.setFillColor(29, 53, 87); // #1D3557
    doc.rect(0, 0, pageWidth, 28, 'F');
    doc.setFillColor(107, 23, 36); // #6B1724
    doc.rect(0, 28, pageWidth, 2, 'F');

    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(14);
    doc.text('ATENNTO · Reporte de Despachos y Volumen Comercial', margin, 12);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.text(
      'Cisneros y Red Veredal del Nordeste · Despacho Inteligente y Conexión Tecnológica',
      margin,
      18,
    );
    doc.text(
      `Período: ${startSlug} a ${endSlug}  |  Emitido: ${new Date().toLocaleString('es-CO', { dateStyle: 'medium', timeStyle: 'short' })}`,
      margin,
      24,
    );

    // Subtítulo responsable
    let y = 37;
    doc.setTextColor(71, 85, 105);
    doc.setFontSize(8.5);
    doc.text(`Generado por: ${adminName} (${adminEmail})`, margin, y);
    y += 5;

    // 4 tarjetas KPI del período
    const cardGap = 3;
    const cardWidth = (contentWidth - cardGap * 3) / 4;
    const cards = [
      {
        title: `Volumen (${financialAnalytics.series.length}d)`,
        value: formatCop(financialAnalytics.periodTotalVolume),
        sub: `${financialAnalytics.periodTxCount} despachos`,
        border: [203, 213, 225] as const,
        titleColor: [71, 85, 105] as const,
        valueColor: [29, 53, 87] as const,
      },
      {
        title: 'Entregados y Pag.',
        value: formatCop(financialAnalytics.periodReleased),
        sub: `${financialAnalytics.releasedPct.toFixed(1)}% cerrados`,
        border: [167, 243, 208] as const,
        titleColor: [27, 67, 50] as const,
        valueColor: [27, 67, 50] as const,
      },
      {
        title: 'Conexión ATENNTO',
        value: formatCop(financialAnalytics.periodConnectionFees),
        sub: 'Tarifa tecnológica',
        border: [254, 205, 211] as const,
        titleColor: [107, 23, 36] as const,
        valueColor: [107, 23, 36] as const,
      },
      {
        title: 'En Curso',
        value: formatCop(financialAnalytics.periodHeld),
        sub: 'Pago en puerta',
        border: [253, 230, 138] as const,
        titleColor: [146, 64, 14] as const,
        valueColor: [146, 64, 14] as const,
      },
    ];

    cards.forEach((card, idx) => {
      const cx = margin + idx * (cardWidth + cardGap);
      doc.setFillColor(248, 249, 250);
      doc.setDrawColor(card.border[0], card.border[1], card.border[2]);
      doc.roundedRect(cx, y, cardWidth, 19, 2, 2, 'FD');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.5);
      doc.setTextColor(
        card.titleColor[0],
        card.titleColor[1],
        card.titleColor[2],
      );
      doc.text(card.title, cx + 2.5, y + 5.5);

      doc.setFontSize(9.5);
      doc.setTextColor(
        card.valueColor[0],
        card.valueColor[1],
        card.valueColor[2],
      );
      doc.text(card.value, cx + 2.5, y + 11.5);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7);
      doc.setTextColor(100, 116, 139);
      doc.text(card.sub, cx + 2.5, y + 16.5);
    });

    y += 25;

    // Barra visual de distribución Liberados vs En Disputa
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(29, 53, 87);
    doc.text(
      'Distribución de Fondos Resueltos (Liberados vs. En Disputa)',
      margin,
      y,
    );
    y += 3.5;

    const barHeight = 5;
    const relRatio =
      financialAnalytics.resolvedTotal > 0
        ? financialAnalytics.periodReleased / financialAnalytics.resolvedTotal
        : 1;
    const relWidth = Math.max(0, Math.min(contentWidth, contentWidth * relRatio));

    if (financialAnalytics.resolvedTotal > 0) {
      if (relWidth > 0) {
        doc.setFillColor(27, 67, 50); // #1B4332
        doc.rect(margin, y, relWidth, barHeight, 'F');
      }
      if (contentWidth - relWidth > 0) {
        doc.setFillColor(107, 23, 36); // #6B1724
        doc.rect(margin + relWidth, y, contentWidth - relWidth, barHeight, 'F');
      }
    } else {
      doc.setFillColor(226, 232, 240);
      doc.rect(margin, y, contentWidth, barHeight, 'F');
    }
    y += 9;

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(27, 67, 50);
    doc.text(
      `Liberados: ${formatCop(financialAnalytics.periodReleased)} (${financialAnalytics.releasedPct.toFixed(1)}%)`,
      margin,
      y,
    );
    doc.setTextColor(107, 23, 36);
    doc.text(
      `En Disputa / Reembolso: ${formatCop(financialAnalytics.periodDisputed)} (${financialAnalytics.disputedPct.toFixed(1)}%)`,
      margin + 88,
      y,
    );
    y += 8;

    // Tabla de detalle diario
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(29, 53, 87);
    doc.text('Detalle Diario de Transacciones en Escrow', margin, y);
    y += 4;

    const colWidths = [24, 18, 14, 32, 30, 30, 34]; // suma = 182mm (contentWidth = 182mm)
    const headers = [
      'Fecha',
      'Día',
      'Tx',
      'Liberados',
      'En Custodia',
      'En Disputa',
      'Total Día',
    ];

    const drawTableHeader = (topY: number) => {
      doc.setFillColor(29, 53, 87);
      doc.rect(margin, topY, contentWidth, 7, 'F');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.5);
      doc.setTextColor(255, 255, 255);

      let colX = margin;
      headers.forEach((h, i) => {
        if (i >= 2) {
          doc.text(h, colX + colWidths[i] - 2, topY + 4.8, { align: 'right' });
        } else {
          doc.text(h, colX + 2, topY + 4.8);
        }
        colX += colWidths[i];
      });
      return topY + 7;
    };

    y = drawTableHeader(y);

    financialAnalytics.series.forEach((row, index) => {
      if (y > pageHeight - 24) {
        doc.addPage();
        y = 16;
        y = drawTableHeader(y);
      }

      if (index % 2 === 1) {
        doc.setFillColor(248, 249, 250);
        doc.rect(margin, y, contentWidth, 6.2, 'F');
      }
      doc.setDrawColor(226, 232, 240);
      doc.line(margin, y + 6.2, margin + contentWidth, y + 6.2);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.5);
      doc.setTextColor(30, 41, 59);

      const cells = [
        row.dateIso,
        row.label,
        String(row.transactions),
        formatCop(row.liberado),
        formatCop(row.enCustodia),
        formatCop(row.enDisputa),
        formatCop(row.totalVolume),
      ];

      let colX = margin;
      cells.forEach((cell, i) => {
        if (i === 3) doc.setTextColor(27, 67, 50);
        else if (i === 5 && row.enDisputa > 0) doc.setTextColor(107, 23, 36);
        else if (i === 6) {
          doc.setFont('helvetica', 'bold');
          doc.setTextColor(29, 53, 87);
        } else {
          doc.setFont('helvetica', 'normal');
          doc.setTextColor(30, 41, 59);
        }

        if (i >= 2) {
          doc.text(cell, colX + colWidths[i] - 2, y + 4.3, { align: 'right' });
        } else {
          doc.text(cell, colX + 2, y + 4.3);
        }
        colX += colWidths[i];
      });

      y += 6.2;
    });

    // Fila de totales
    if (y > pageHeight - 20) {
      doc.addPage();
      y = 16;
    }
    doc.setFillColor(241, 245, 249);
    doc.rect(margin, y, contentWidth, 7.2, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(29, 53, 87);

    const totalCells = [
      'TOTAL',
      `${financialAnalytics.series.length}d`,
      String(financialAnalytics.periodTxCount),
      formatCop(financialAnalytics.periodReleased),
      formatCop(financialAnalytics.periodHeld),
      formatCop(financialAnalytics.periodDisputed),
      formatCop(financialAnalytics.periodTotalVolume),
    ];

    let totalX = margin;
    totalCells.forEach((cell, i) => {
      if (i >= 2) {
        doc.text(cell, totalX + colWidths[i] - 2, y + 4.9, { align: 'right' });
      } else {
        doc.text(cell, totalX + 2, y + 4.9);
      }
      totalX += colWidths[i];
    });

    // Pie de página en todas las páginas
    const totalPages = doc.getNumberOfPages();
    for (let p = 1; p <= totalPages; p++) {
      doc.setPage(p);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.5);
      doc.setTextColor(100, 116, 139);
      doc.text(
        `ATENNTO · Torre de Control Interna · Página ${p} de ${totalPages}`,
        pageWidth / 2,
        pageHeight - 8,
        { align: 'center' },
      );
    }

    doc.save(`atennto-reporte-despachos-${startSlug}_a_${endSlug}.pdf`);
    setExportMenuOpen(false);
    notify(
      `Reporte PDF de despachos exportado (${financialAnalytics.series.length} días · ${startSlug} a ${endSlug}).`,
    );
  };

  const filteredOrders = useMemo(() => {
    return [...orders]
      .sort((a, b) => (b.createdAtTs ?? 0) - (a.createdAtTs ?? 0))
      .filter((o) =>
        orderFilter === 'todos' ? true : o.escrowState === orderFilter,
      );
  }, [orders, orderFilter]);

  const filteredRatings = useMemo(() => {
    const q = ratingSearch.trim().toLowerCase();
    return ratings.filter((r) => {
      if (ratingFilter === 'activos' && r.hiddenByAdmin) return false;
      if (ratingFilter === 'anulados' && !r.hiddenByAdmin) return false;
      if (!q) return true;
      const biz = businesses.find((b) => b.id === r.businessId);
      return `${biz?.nombre || ''} ${r.customerName} ${r.comment || ''}`
        .toLowerCase()
        .includes(q);
    });
  }, [ratings, ratingFilter, ratingSearch, businesses]);

  const openAdminEditor = (biz: BusinessRecord) => {
    const linkedOwner = ownerMap.get(biz.ownerId);
    const baseCoords = getBusinessCoordinates(biz);
    setEditingBiz(biz);
    setEditOwnerNombre(linkedOwner?.nombre ?? `Admin ${biz.nombre}`);
    setEditOwnerEmail(
      linkedOwner?.email ?? buildUniqueBusinessEmail(biz.nombre, owners),
    );
    setEditOwnerTelefono(
      linkedOwner?.telefono ??
        (biz.telefono.replace(/\D/g, '') || 'Sin WhatsApp'),
    );
    setEditOwnerPassword(linkedOwner?.password ?? generateReadablePassword());
    setShowModalOwnerPassword(true);
    setModalCredNotice(null);
    setEditNombre(biz.nombre);
    setEditSector(biz.sector);
    setEditCategoria(biz.categoria ?? '');
    setEditPlan(biz.plan);
    setEditTelefono(biz.telefono);
    setEditDireccion(biz.direccion);
    setEditHorario(biz.horario ?? '');
    setEditFoto(biz.foto ?? '');
    setEditLogo(biz.logo ?? '');
    setEditCatalog(
      biz.catalog
        ? biz.catalog.map((item) => ({ ...item, fotos: [...item.fotos] }))
        : [],
    );
    setEditDescripcion(biz.descripcion);
    setEditAdHeadline(biz.adHeadline ?? '');
    setEditMapsUrl(biz.mapsUrl ?? '');
    setEditMapsQuery(biz.mapsQuery ?? '');
    setEditLat(String(baseCoords.lat));
    setEditLng(String(baseCoords.lng));
    setEditInstagram(biz.redes?.instagram ?? '');
    setEditFacebook(biz.redes?.facebook ?? '');
    setEditTiktok(biz.redes?.tiktok ?? '');
    setEditWeb(biz.redes?.web ?? '');
    setNewProdName('');
    setNewProdPrice('');
    setNewProdDesc('');
    setNewProdPhoto('');
  };

  const handleAssignDedicatedOwnerInModal = async () => {
    if (!editingBiz || !onAdminAssignIndividualOwner) return;
    setModalSaveError(null);
    setModalCredNotice(null);
    const rawDigits = editTelefono.replace(/\D/g, '');
    const cleanPhone =
      rawDigits.length >= 10
        ? rawDigits.startsWith('57')
          ? rawDigits.slice(2, 12)
          : rawDigits.slice(0, 10)
        : '3140000000';
    const nextEmail = buildUniqueBusinessEmail(editingBiz.nombre, owners);
    const nextPassword = generateReadablePassword();
    const newOwner: OwnerRecord = {
      id: `owner-biz-${editingBiz.id}-${Date.now().toString().slice(-4)}`,
      nombre: `Admin ${editNombre.trim() || editingBiz.nombre}`,
      telefono: cleanPhone,
      email: nextEmail,
      password: nextPassword,
    };
    const res = await onAdminAssignIndividualOwner(editingBiz.id, newOwner);
    if (res && res.ok === false) {
      const errMsg =
        res.error ||
        'No se pudo crear el acceso propio en el servidor SQLite.';
      setModalSaveError(errMsg);
      notify(errMsg);
      return;
    }
    const savedOwner = res?.owner ?? newOwner;
    const savedPassword = savedOwner.password || nextPassword;
    setEditingBiz((prev) =>
      prev
        ? res?.merchant
          ? { ...prev, ...res.merchant }
          : { ...prev, ownerId: savedOwner.id }
        : null,
    );
    setEditOwnerNombre(savedOwner.nombre);
    setEditOwnerEmail(savedOwner.email);
    setEditOwnerTelefono(savedOwner.telefono);
    setEditOwnerPassword(savedPassword);
    setShowModalOwnerPassword(true);
    setModalCredNotice(
      `Acceso guardado en SQLite para "${editingBiz.nombre}": ${savedOwner.email} / ${savedPassword}`,
    );
    notify(
      `Acceso propio guardado en SQLite para "${editingBiz.nombre}" (${savedOwner.email}).`,
    );
  };

  const handleSaveModalOwnerCredentials = async () => {
    if (!editingBiz) return;
    setModalSaveError(null);
    setModalCredNotice(null);
    const linkedOwner = ownerMap.get(editingBiz.ownerId);
    const trimmedEmail = editOwnerEmail.trim().toLowerCase();
    const trimmedPassword = editOwnerPassword.trim();
    if (!trimmedEmail || !trimmedPassword) {
      setModalSaveError(
        'Ingresa un correo/usuario y una contraseña válida (mínimo 6 caracteres) antes de guardar.',
      );
      return;
    }

    if (linkedOwner && onAdminUpdateOwner) {
      const res = await onAdminUpdateOwner(
        {
          ...linkedOwner,
          nombre: editOwnerNombre.trim() || linkedOwner.nombre,
          email: trimmedEmail,
          telefono: editOwnerTelefono.trim() || linkedOwner.telefono,
          password: trimmedPassword,
        },
        editingBiz.id,
      );
      if (res && res.ok === false) {
        const errMsg =
          res.error ||
          'No se pudieron guardar las credenciales del comerciante en SQLite.';
        setModalSaveError(errMsg);
        notify(errMsg);
        return;
      }
      const savedOwner = res?.owner;
      const shownEmail = savedOwner?.email || trimmedEmail;
      const shownPass = savedOwner?.password || trimmedPassword;
      if (res?.merchant) {
        setEditingBiz((prev) => (prev ? { ...prev, ...res.merchant! } : null));
      }
      setEditOwnerEmail(shownEmail);
      setEditOwnerPassword(shownPass);
      setShowModalOwnerPassword(true);
      setModalCredNotice(
        `Credenciales guardadas en SQLite: ${shownEmail} / ${shownPass}. Ya puedes copiar o enviar la clave.`,
      );
      notify(`Credenciales de "${shownEmail}" guardadas en SQLite.`);
    } else if (onAdminAssignIndividualOwner) {
      const created: OwnerRecord = {
        id: `owner-biz-${editingBiz.id}-${Date.now().toString().slice(-4)}`,
        nombre: editOwnerNombre.trim() || `Admin ${editingBiz.nombre}`,
        telefono: editOwnerTelefono.trim() || '3140000000',
        email: trimmedEmail,
        password: trimmedPassword,
      };
      const res = await onAdminAssignIndividualOwner(editingBiz.id, created);
      if (res && res.ok === false) {
        const errMsg =
          res.error ||
          'No se pudo crear y asignar el acceso en SQLite.';
        setModalSaveError(errMsg);
        notify(errMsg);
        return;
      }
      const savedOwner = res?.owner ?? created;
      const shownPass = savedOwner.password || trimmedPassword;
      setEditingBiz((prev) =>
        prev
          ? res?.merchant
            ? { ...prev, ...res.merchant }
            : { ...prev, ownerId: savedOwner.id }
          : null,
      );
      setEditOwnerEmail(savedOwner.email);
      setEditOwnerPassword(shownPass);
      setShowModalOwnerPassword(true);
      setModalCredNotice(
        `Acceso creado en SQLite para "${editingBiz.nombre}": ${savedOwner.email} / ${shownPass}.`,
      );
      notify(`Acceso propio guardado en SQLite para "${editingBiz.nombre}".`);
    }
  };

  const handleCoverFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    readFileAsDataUrl(file, (url) => setEditFoto(url));
  };

  const handleLogoFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    readFileAsDataUrl(file, (url) => setEditLogo(url));
  };

  const handleProductPhotoUpload = (
    productId: string,
    e: ChangeEvent<HTMLInputElement>,
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    readFileAsDataUrl(file, (url) => {
      setEditCatalog((prev) =>
        prev.map((item) => {
          if (item.id !== productId) return item;
          const nextPhotos = [...item.fotos, url].slice(0, 3);
          return { ...item, fotos: nextPhotos };
        }),
      );
    });
  };

  const handleReplaceProductPhotoUrl = (
    productId: string,
    photoIndex: number,
    nextUrl: string,
  ) => {
    setEditCatalog((prev) =>
      prev.map((item) => {
        if (item.id !== productId) return item;
        const copy = [...item.fotos];
        copy[photoIndex] = nextUrl;
        return { ...item, fotos: copy };
      }),
    );
  };

  const handleDeleteProductPhoto = (productId: string, photoIndex: number) => {
    setEditCatalog((prev) =>
      prev.map((item) => {
        if (item.id !== productId) return item;
        return {
          ...item,
          fotos: item.fotos.filter((_, idx) => idx !== photoIndex),
        };
      }),
    );
  };

  const handleAddProductPhotoSlot = (productId: string) => {
    setEditCatalog((prev) =>
      prev.map((item) => {
        if (item.id !== productId || item.fotos.length >= 3) return item;
        return {
          ...item,
          fotos: [...item.fotos, editFoto || ''],
        };
      }),
    );
  };

  const handleAddAdminProduct = () => {
    if (newProdName.trim().length < 2) return;
    const item: CatalogItem = {
      id: `cat-adm-${Date.now()}`,
      nombre: newProdName.trim(),
      precio: newProdPrice.trim() || '$20.000 COP',
      descripcion:
        newProdDesc.trim() || 'Producto o servicio verificado por ATENNTO.',
      fotos: newProdPhoto.trim() ? [newProdPhoto.trim()] : [],
    };
    setEditCatalog((prev) => [...prev, item]);
    setNewProdName('');
    setNewProdPrice('');
    setNewProdDesc('');
    setNewProdPhoto('');
  };

  const handleSaveAdminEdit = async (e: FormEvent) => {
    e.preventDefault();
    if (!editingBiz || savingAdminModal) return;
    setModalSaveError(null);
    const parsedLat = Number(editLat);
    const parsedLng = Number(editLng);
    const baseCoords = getBusinessCoordinates(editingBiz);
    const finalLat =
      Number.isFinite(parsedLat) && parsedLat >= -90 && parsedLat <= 90
        ? Number(parsedLat.toFixed(6))
        : baseCoords.lat;
    const finalLng =
      Number.isFinite(parsedLng) && parsedLng >= -180 && parsedLng <= 180
        ? Number(parsedLng.toFixed(6))
        : baseCoords.lng;

    const updated: BusinessRecord = {
      ...editingBiz,
      nombre: editNombre.trim() || editingBiz.nombre,
      sector: editSector,
      categoria: editCategoria.trim() || undefined,
      plan: editPlan,
      planSinAsignar: false,
      telefono: editTelefono.trim() || 'Sin WhatsApp',
      direccion: editDireccion.trim() || 'Cisneros',
      horario: editHorario.trim() || undefined,
      foto: editFoto.trim(),
      logo: editLogo.trim() || undefined,
      catalog: editCatalog.map((item) => ({
        ...item,
        fotos: item.fotos.map((f) => f.trim()).filter(Boolean),
      })),
      descripcion: editDescripcion.trim() || editingBiz.descripcion,
      adHeadline: editAdHeadline.trim() || undefined,
      mapsUrl: editMapsUrl.trim() || undefined,
      mapsQuery: editMapsQuery.trim() || undefined,
      lat: finalLat,
      lng: finalLng,
      redes: {
        ...editingBiz.redes,
        instagram: editInstagram.trim() || undefined,
        facebook: editFacebook.trim() || undefined,
        tiktok: editTiktok.trim() || undefined,
        web: editWeb.trim() || undefined,
      },
    };

    setSavingAdminModal(true);
    try {
      const bizRes = await onAdminUpdateBusiness(updated);
      if (bizRes && bizRes.ok === false) {
        if (bizRes.merchant) {
          setEditingBiz((prev) =>
            prev ? { ...prev, version: bizRes.merchant!.version } : null,
          );
        }
        const errMsg =
          bizRes.error ||
          'No se pudieron guardar los cambios del comercio en SQLite.';
        setModalSaveError(errMsg);
        notify(errMsg);
        return;
      }

      const linkedOwner = ownerMap.get(editingBiz.ownerId);
      const trimmedEmail = editOwnerEmail.trim().toLowerCase();
      const trimmedPass = editOwnerPassword.trim();
      if (linkedOwner && onAdminUpdateOwner && trimmedEmail && trimmedPass) {
        const nextOwner: OwnerRecord = {
          ...linkedOwner,
          nombre: editOwnerNombre.trim() || linkedOwner.nombre,
          email: trimmedEmail,
          telefono: editOwnerTelefono.trim() || linkedOwner.telefono,
          password: trimmedPass,
        };
        if (
          nextOwner.nombre !== linkedOwner.nombre ||
          nextOwner.email !== linkedOwner.email ||
          nextOwner.telefono !== linkedOwner.telefono ||
          nextOwner.password !== linkedOwner.password
        ) {
          const credRes = await onAdminUpdateOwner(nextOwner, updated.id);
          if (credRes && credRes.ok === false) {
            const errMsg =
              credRes.error ||
              'El comercio se guardó, pero falló la actualización de credenciales en SQLite.';
            setModalSaveError(errMsg);
            notify(errMsg);
            return;
          }
        }
      }

      notify(
        `Comercio "${updated.nombre}" y sus credenciales guardados en SQLite.`,
      );
      setEditingBiz(null);
    } finally {
      setSavingAdminModal(false);
    }
  };

  const rbac = useMemo(
    () => getEffectiveAdminPermissions(adminAuth, adminEmail),
    [adminAuth, adminEmail],
  );

  const pendingKybCount = useMemo(
    () => businesses.filter((b) => isBusinessPendingKyb(b)).length,
    [businesses],
  );

  const pendingCouriersCount = useMemo(
    () => couriers.filter((c) => isCourierPendingStatus(c.status)).length,
    [couriers],
  );

  const todayOrdersCount = useMemo(() => {
    const todayIso = toLocalDateIso(Date.now());
    return orders.filter((o) => {
      const ts =
        typeof o.createdAt === 'number'
          ? o.createdAt
          : Date.parse(String(o.createdAt ?? ''));
      return Number.isFinite(ts) && toLocalDateIso(ts) === todayIso;
    }).length;
  }, [orders]);

  const wompiSplit = useMemo(() => {
    let realVolume = 0;
    let realCount = 0;
    let sandboxVolume = 0;
    let sandboxCount = 0;
    (wompiTransactions ?? []).forEach((tx) => {
      if (tx.estado !== 'APPROVED') return;
      if (isSandboxWompiTransaction(tx)) {
        sandboxVolume += tx.montoCop;
        sandboxCount += 1;
      } else {
        realVolume += tx.montoCop;
        realCount += 1;
      }
    });
    return { realVolume, realCount, sandboxVolume, sandboxCount };
  }, [wompiTransactions]);

  const adminSections = useMemo(() => {
    const raw: {
      id: AdminSectionId;
      label: string;
      shortLabel: string;
      icon: typeof LayoutDashboard;
      badge?: number;
      alwaysVisible?: boolean;
      subTabs: {
        id: SuperadminTab;
        label: string;
        module: AdminModule;
        alwaysVisible?: boolean;
      }[];
    }[] = [
      {
        id: 'resumen',
        label: 'Resumen',
        shortLabel: 'Resumen',
        icon: LayoutDashboard,
        subTabs: [{ id: 'metricas', label: 'Tablero Ejecutivo', module: 'resumen' }],
      },
      {
        id: 'comercios',
        label: 'Comercios (360°)',
        shortLabel: 'Comercios',
        icon: Store,
        badge: pendingApprovalBusinesses.length + pendingKybCount,
        subTabs: [
          {
            id: 'comercios',
            label: `Directorio y Planes (${businesses.length})`,
            module: 'comercios_datos',
          },
          {
            id: 'auditoria_comercios',
            label: `Auditoría KYB (${pendingKybCount} pend.)`,
            module: 'comercios_kyb',
          },
          {
            id: 'calibracion_gps',
            label: 'Calibración GPS',
            module: 'comercios_gps',
          },
        ],
      },
      {
        id: 'logistica',
        label: 'Logística Aquí Fue',
        shortLabel: 'Logística',
        icon: Truck,
        badge: pendingCouriersCount,
        subTabs: [
          {
            id: 'mapa_gps',
            label: 'Despachos y Mapa Vivo',
            module: 'logistica_despachos',
          },
          {
            id: 'seguridad_mandaderos',
            label: `Mandaderos y Seguridad (${pendingCouriersCount} pend.)`,
            module: 'logistica_mandaderos',
          },
        ],
      },
      {
        id: 'finanzas',
        label: 'Finanzas y Wompi',
        shortLabel: 'Finanzas',
        icon: Wallet,
        subTabs: [
          {
            id: 'finanzas',
            label: `Despachos y Volumen (${orders.length})`,
            module: 'finanzas_volumen',
          },
          {
            id: 'pasarela_wompi',
            label: `Pasarela Wompi (${wompiTransactions?.length ?? 0})`,
            module: 'finanzas_wompi',
          },
        ],
      },
      {
        id: 'marketing',
        label: 'Marketing y Comunidad',
        shortLabel: 'Marketing',
        icon: Megaphone,
        subTabs: [
          {
            id: 'etiquetas',
            label: `Etiquetas Diarias (${dailyTags.length})`,
            module: 'marketing_etiquetas',
          },
          {
            id: 'notificaciones_push',
            label: `Notificaciones Push (${globalBroadcasts.length})`,
            module: 'marketing_push',
          },
          {
            id: 'reputacion',
            label: `Reputación COCO (${ratings.length})`,
            module: 'marketing_reputacion',
          },
        ],
      },
      {
        id: 'galeria',
        label: 'Galería Portada',
        shortLabel: 'Galería Portada',
        icon: ImageIcon,
        alwaysVisible: true,
        subTabs: [
          {
            id: 'galeria_portada',
            label: 'Galería Portada',
            module: 'marketing_etiquetas',
            alwaysVisible: true,
          },
          {
            id: 'banners_multimedia',
            label: 'Banners y Multimedia',
            module: 'marketing_etiquetas',
            alwaysVisible: true,
          },
        ],
      },
      {
        id: 'sistema',
        label: 'Sistema y Equipo',
        shortLabel: 'Sistema',
        icon: Settings,
        subTabs: [
          {
            id: 'seguridad_torre',
            label: `Equipo y Permisos RBAC (${adminAuth?.perfilesAdmin.length ?? 0})`,
            module: 'sistema_equipo_auditoria',
          },
          {
            id: 'mandaderos',
            label: `Cuentas de Usuarios (${couriers.length + buyers.length + owners.length})`,
            module: 'sistema_equipo_auditoria',
          },
          {
            id: 'contexto_coco',
            label: 'Contexto COCO IA',
            module: 'sistema_equipo_auditoria',
          },
          {
            id: 'auditoria',
            label: `Logs y Respaldos (${auditLogs.length})`,
            module: 'sistema_equipo_auditoria',
          },
          {
            id: 'cumplimiento_legal',
            label: 'PQRS y Habeas Data (SQLite)',
            module: 'sistema_equipo_auditoria',
          },
        ],
      },
    ];

    return raw
      .map((sec) => ({
        ...sec,
        subTabs: sec.subTabs.filter(
          (sub) =>
            sub.alwaysVisible || canReadAdminModule(rbac.permissions, sub.module),
        ),
      }))
      .filter((sec) => sec.alwaysVisible || sec.subTabs.length > 0);
  }, [
    rbac.permissions,
    pendingApprovalBusinesses.length,
    pendingKybCount,
    pendingCouriersCount,
    businesses.length,
    orders.length,
    wompiTransactions?.length,
    dailyTags.length,
    globalBroadcasts.length,
    ratings.length,
    adminAuth?.perfilesAdmin.length,
    couriers.length,
    buyers.length,
    owners.length,
    auditLogs.length,
  ]);

  const activeSection = useMemo(() => {
    return (
      adminSections.find((sec) =>
        sec.subTabs.some((sub) => sub.id === activeTab),
      ) ?? adminSections[0]
    );
  }, [adminSections, activeTab]);

  const activeSubTab = useMemo(() => {
    return (
      activeSection?.subTabs.find((sub) => sub.id === activeTab) ??
      activeSection?.subTabs[0]
    );
  }, [activeSection, activeTab]);

  const isCurrentViewReadOnly = activeSubTab
    ? !rbac.isMaster &&
      !activeSubTab.alwaysVisible &&
      !canWriteAdminModule(rbac.permissions, activeSubTab.module)
    : false;

  useEffect(() => {
    if (activeSubTab && activeSubTab.id !== activeTab) {
      setActiveTab(activeSubTab.id);
    }
  }, [activeSubTab, activeTab]);

  const selectSection = (sectionId: AdminSectionId) => {
    const found = adminSections.find((s) => s.id === sectionId);
    if (found && found.subTabs[0]) {
      setActiveTab(found.subTabs[0].id);
      setMobileSidebarOpen(false);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  return (
    <div className="min-h-[100dvh] bg-[#F8FAFC] flex flex-col lg:flex-row">
      {/* Sidebar Administrativa Fija (PC >= 1024px) */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 bg-[#162944] text-white border-r border-slate-800 z-30">
        <div className="h-1.5 bg-gradient-to-r from-[#6B1724] via-[#457B9D] to-[#1B4332]" />
        <div className="px-5 py-4 border-b border-white/10 space-y-2.5">
          <AtenntoLogo variant="light" className="h-12 w-auto" />
          <div className="space-y-0.5">
            <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-white/10 text-[11px] font-bold text-emerald-300">
              <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Torre de Control · {rbac.roleLabel}</span>
            </span>
            <p className="text-xs font-semibold text-white truncate">
              {adminName}
            </p>
            <p className="text-[11px] font-mono text-slate-300 truncate">
              {adminEmail}
            </p>
          </div>
        </div>

        <nav
          aria-label="Módulos de la Torre de Control"
          className="flex-1 overflow-y-auto px-3 py-4 space-y-1"
        >
          {adminSections.map((sec) => {
            const Icon = sec.icon;
            const isCurrent = activeSection?.id === sec.id;
            return (
              <button
                key={sec.id}
                type="button"
                onClick={() => selectSection(sec.id)}
                className={`w-full flex items-center justify-between gap-2.5 px-3 py-2.5 rounded-xl text-sm font-semibold transition-colors min-h-[44px] ${
                  isCurrent
                    ? 'bg-[#6B1724] text-white shadow-xs'
                    : 'text-slate-200 hover:bg-white/10 hover:text-white'
                }`}
              >
                <span className="inline-flex items-center gap-2.5 truncate">
                  <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span className="truncate">{sec.label}</span>
                </span>
                {typeof sec.badge === 'number' && sec.badge > 0 && (
                  <span
                    className={`px-2 py-0.5 rounded-full text-[11px] font-bold tabular-nums ${
                      isCurrent
                        ? 'bg-white/20 text-white'
                        : 'bg-amber-400 text-slate-900'
                    }`}
                  >
                    {sec.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="p-3 border-t border-white/10 space-y-2">
          <button
            type="button"
            onClick={onBackToPublic}
            className="w-full inline-flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-semibold text-white transition-colors min-h-[42px]"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            <span>Ir al Directorio Público</span>
          </button>
          <button
            type="button"
            onClick={onLogout}
            title="Cerrar sesión gerencial (cierre automático tras 15 min de inactividad)"
            className="w-full inline-flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl bg-[#6B1724] hover:bg-[#58121D] text-xs font-bold text-white transition-colors min-h-[42px]"
          >
            <LogOut className="w-4 h-4" aria-hidden="true" />
            <span>Cerrar Sesión</span>
          </button>
        </div>
      </aside>

      {/* Cabecera móvil dedicada (< 1024px) */}
      <header className="lg:hidden sticky top-0 z-30 bg-[#162944] text-white border-b border-slate-800">
        <div className="h-1 bg-gradient-to-r from-[#6B1724] via-[#457B9D] to-[#1B4332]" />
        <div className="px-3.5 py-2.5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setMobileSidebarOpen(true)}
              aria-label="Abrir menú de la Torre de Control"
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white/10 hover:bg-white/20 text-white"
            >
              <Menu className="w-5 h-5" aria-hidden="true" />
            </button>
            <div className="min-w-0">
              <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-300 truncate">
                Torre de Control · {rbac.roleLabel}
              </p>
              <p className="text-sm font-bold text-white truncate">
                {activeSection?.label ?? 'Resumen'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onLogout}
            aria-label="Cerrar sesión administrativa"
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#6B1724] hover:bg-[#58121D] text-xs font-bold text-white min-h-[44px] shrink-0"
          >
            <LogOut className="w-4 h-4" aria-hidden="true" />
            <span className="hidden sm:inline">Salir</span>
          </button>
        </div>

        {/* Barra rápida horizontal de los 6 módulos en móvil */}
        <div className="px-3 pb-2.5 flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          {adminSections.map((sec) => {
            const Icon = sec.icon;
            const isCurrent = activeSection?.id === sec.id;
            return (
              <button
                key={sec.id}
                type="button"
                onClick={() => selectSection(sec.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 min-h-[38px] transition-colors ${
                  isCurrent
                    ? 'bg-[#6B1724] text-white'
                    : 'bg-white/10 text-slate-200 hover:bg-white/15'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>{sec.shortLabel}</span>
                {typeof sec.badge === 'number' && sec.badge > 0 && (
                  <span className="px-1.5 py-0.2 rounded-full bg-amber-400 text-slate-900 text-[10px] font-bold tabular-nums">
                    {sec.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </header>

      {/* Drawer deslizable móvil (< 1024px) */}
      {mobileSidebarOpen && (
        <div
          className="lg:hidden fixed inset-0 z-50 flex bg-slate-900/60 backdrop-blur-xs"
          onClick={() => setMobileSidebarOpen(false)}
        >
          <aside
            className="w-72 max-w-[84vw] bg-[#162944] text-white flex flex-col h-full shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-4 border-b border-white/10 flex items-center justify-between gap-2">
              <AtenntoLogo variant="light" className="h-10 w-auto" />
              <button
                type="button"
                onClick={() => setMobileSidebarOpen(false)}
                aria-label="Cerrar menú lateral"
                className="flex h-11 w-11 items-center justify-center rounded-xl text-slate-300 hover:bg-white/10"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>
            <div className="px-4 py-3 border-b border-white/10 text-xs">
              <p className="font-bold text-white truncate">{adminName}</p>
              <p className="font-mono text-[11px] text-slate-300 truncate">
                {adminEmail} · {rbac.roleLabel}
              </p>
            </div>
            <nav className="flex-1 overflow-y-auto p-3 space-y-1">
              {adminSections.map((sec) => {
                const Icon = sec.icon;
                const isCurrent = activeSection?.id === sec.id;
                return (
                  <button
                    key={sec.id}
                    type="button"
                    onClick={() => selectSection(sec.id)}
                    className={`w-full flex items-center justify-between gap-2.5 px-3 py-2.5 rounded-xl text-sm font-semibold min-h-[44px] ${
                      isCurrent
                        ? 'bg-[#6B1724] text-white'
                        : 'text-slate-200 hover:bg-white/10'
                    }`}
                  >
                    <span className="inline-flex items-center gap-2.5">
                      <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span>{sec.label}</span>
                    </span>
                    {typeof sec.badge === 'number' && sec.badge > 0 && (
                      <span className="px-2 py-0.5 rounded-full bg-amber-400 text-slate-900 text-[11px] font-bold">
                        {sec.badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>
            <div className="p-3 border-t border-white/10 space-y-2 pb-safe">
              <button
                type="button"
                onClick={() => {
                  setMobileSidebarOpen(false);
                  onBackToPublic();
                }}
                className="w-full inline-flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl bg-white/10 text-xs font-semibold text-white min-h-[44px]"
              >
                <ArrowLeft className="w-4 h-4" aria-hidden="true" />
                <span>Vista Directorio Público</span>
              </button>
              <button
                type="button"
                onClick={onLogout}
                className="w-full inline-flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl bg-[#6B1724] text-xs font-bold text-white min-h-[44px]"
              >
                <LogOut className="w-4 h-4" aria-hidden="true" />
                <span>Cerrar Sesión</span>
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Workspace Principal Administrativo */}
      <div className="flex-1 lg:pl-64 min-w-0 flex flex-col">
        {/* Cabecera contextual del módulo activo */}
        <div className="bg-white border-b border-slate-200 px-4 sm:px-6 lg:px-8 py-4 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <p className="text-xs font-semibold text-[#6B1724]">
                Torre de Control ATENNTO · /admin/{activeSection?.id ?? 'resumen'}
              </p>
              <h1 className="font-display text-xl sm:text-2xl font-bold text-[#0F172A]">
                {activeSection?.label ?? 'Resumen'}
              </h1>
            </div>

            {activeSection && activeSection.subTabs.length > 1 && (
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                {activeSection.subTabs.map((sub) => {
                  const isActive = activeTab === sub.id;
                  return (
                    <button
                      key={sub.id}
                      type="button"
                      onClick={() => setActiveTab(sub.id)}
                      className={`px-3.5 py-2 rounded-lg text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 min-h-[40px] transition-colors ${
                        isActive
                          ? 'bg-[#1D3557] text-white'
                          : 'bg-[#F8FAFC] text-slate-700 border border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      {sub.label}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {isCurrentViewReadOnly && (
            <div className="rounded-lg bg-slate-100 border border-slate-300 px-3.5 py-2 text-xs font-semibold text-slate-700 flex items-center gap-2">
              <Shield className="w-4 h-4 text-[#1D3557] shrink-0" aria-hidden="true" />
              <span>
                Permiso RBAC: tienes acceso de <strong>Solo Lectura</strong> en este submódulo.
              </span>
            </div>
          )}
        </div>

        <div className="max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6 pb-16">
          {actionNotice && (
            <div className="bg-emerald-50 border border-[#1B4332]/30 text-[#1B4332] rounded-xl px-4 py-3 text-xs sm:text-sm font-semibold flex items-center justify-between gap-3">
              <span className="inline-flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{actionNotice}</span>
              </span>
              <button
                type="button"
                onClick={() => setActionNotice(null)}
                aria-label="Ocultar aviso"
                className="text-xs underline shrink-0"
              >
                Cerrar
              </button>
            </div>
          )}

          {/* MÓDULO 1: RESUMEN EJECUTIVO */}
          {activeTab === 'metricas' && (
            <section className="space-y-6">
              {/* 4 KPIs Clave: Comercios Activos, Despachos Hoy, Volumen Real vs Sandbox, Alertas Pendientes */}
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-1">
                  <div className="flex items-center justify-between text-xs font-semibold text-[#1B4332]">
                    <span>Comercios activos</span>
                    <Store className="w-4 h-4 text-[#1B4332]" aria-hidden="true" />
                  </div>
                  <p className="font-mono text-2xl font-bold text-[#0F172A] tabular-nums">
                    {activeBusinessesCount}
                    <span className="text-sm font-medium text-slate-500">
                      {' '}/ {businesses.length}
                    </span>
                  </p>
                  <p className="text-xs text-slate-500 tabular-nums">
                    {attractionSummary.totalVisits.toLocaleString('es-CO')} visitas ·{' '}
                    {attractionSummary.totalWhatsappClicks.toLocaleString('es-CO')} WhatsApp
                  </p>
                </div>

                <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-1">
                  <div className="flex items-center justify-between text-xs font-semibold text-[#1D3557]">
                    <span>Despachos hoy</span>
                    <Truck className="w-4 h-4 text-[#1D3557]" aria-hidden="true" />
                  </div>
                  <p className="font-mono text-2xl font-bold text-[#0F172A] tabular-nums">
                    {todayOrdersCount}
                    <span className="text-xs font-medium text-slate-500">
                      {' '}hoy · {orders.length} total
                    </span>
                  </p>
                  <p className="text-xs text-slate-500 tabular-nums">
                    {financialSummary.activeOrdersCount} en curso · {carrielItemsCount} en Carriel
                  </p>
                </div>

                <div className="bg-white border border-emerald-200 rounded-xl p-4 space-y-1">
                  <div className="flex items-center justify-between text-xs font-semibold text-[#1B4332]">
                    <span>Volumen Real vs. Sandbox</span>
                    <Wallet className="w-4 h-4 text-[#1B4332]" aria-hidden="true" />
                  </div>
                  <p className="font-mono text-2xl font-bold text-[#1B4332] tabular-nums">
                    {formatCop(
                      financialSummary.totalCommercialVolume + wompiSplit.realVolume,
                    )}
                  </p>
                  <p className="text-xs text-slate-500 tabular-nums">
                    Real · Sandbox separado:{' '}
                    <span className="font-semibold text-slate-700">
                      {formatCop(wompiSplit.sandboxVolume)}
                    </span>
                  </p>
                </div>

                <div className="bg-white border border-amber-200 rounded-xl p-4 space-y-2">
                  <div className="flex items-center justify-between text-xs font-semibold text-amber-900">
                    <span>Alertas pendientes</span>
                    <ShieldAlert className="w-4 h-4 text-amber-700" aria-hidden="true" />
                  </div>
                  <p className="font-mono text-2xl font-bold text-[#6B1724] tabular-nums">
                    {pendingApprovalBusinesses.length + pendingCouriersCount}
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {pendingApprovalBusinesses.length > 0 &&
                      canReadAdminModule(rbac.permissions, 'comercios_datos') && (
                        <button
                          type="button"
                          onClick={() => setActiveTab('comercios')}
                          className="px-2 py-1 rounded-md bg-amber-100 hover:bg-amber-200 text-[11px] font-bold text-amber-950 transition-colors"
                        >
                          {pendingApprovalBusinesses.length} comercio(s)
                        </button>
                      )}
                    {pendingCouriersCount > 0 &&
                      canReadAdminModule(rbac.permissions, 'logistica_mandaderos') && (
                        <button
                          type="button"
                          onClick={() => setActiveTab('seguridad_mandaderos')}
                          className="px-2 py-1 rounded-md bg-rose-100 hover:bg-rose-200 text-[11px] font-bold text-[#6B1724] transition-colors"
                        >
                          {pendingCouriersCount} mandadero(s)
                        </button>
                      )}
                    {pendingApprovalBusinesses.length === 0 &&
                      pendingCouriersCount === 0 && (
                        <span className="text-xs text-emerald-700 font-semibold">
                          Sin pendientes por revisar
                        </span>
                      )}
                  </div>
                </div>
              </div>

              <PlatformGrowthSummary
                orders={orders}
                businesses={businesses}
                businessMetrics={businessMetrics}
                sectorSearches={sectorSearches}
              />

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              {/* Tasa de Conversión */}
              <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
                <div className="space-y-1">
                  <p className="text-xs font-bold text-[#6B1724]">
                    Embudo de Atracción en Cisneros
                  </p>
                  <h2 className="font-display text-lg font-bold text-[#1D3557]">
                    Tasa de Conversión Global
                  </h2>
                  <p className="text-xs text-slate-600">
                    Porcentaje de visitas a Locales Virtuales que terminan en
                    contacto por WhatsApp o compra con el Carriel.
                  </p>
                </div>

                <div className="bg-[#F8F9FA] border border-slate-200 rounded-xl p-4 flex items-baseline justify-between gap-3">
                  <div>
                    <p className="text-xs font-semibold text-slate-500">
                      Conversión efectiva total
                    </p>
                    <p className="font-mono text-3xl font-extrabold text-[#1B4332] tabular-nums">
                      {attractionSummary.overallConversionPct.toFixed(1)}%
                    </p>
                  </div>
                  <div className="text-right text-xs text-slate-600 font-mono tabular-nums space-y-0.5">
                    <p>
                      WhatsApp:{' '}
                      <strong>
                        {attractionSummary.whatsappRatePct.toFixed(1)}%
                      </strong>
                    </p>
                    <p>
                      Compras:{' '}
                      <strong>
                        {attractionSummary.purchaseRatePct.toFixed(2)}%
                      </strong>
                    </p>
                  </div>
                </div>

                <div className="space-y-2.5 text-xs">
                  <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                    <span className="text-slate-600">
                      1. Visitas a Locales Virtuales
                    </span>
                    <span className="font-mono font-bold text-[#1D3557] tabular-nums">
                      {attractionSummary.totalVisits.toLocaleString('es-CO')}
                    </span>
                  </div>
                  <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                    <span className="text-slate-600">
                      2. Clics al botón de WhatsApp
                    </span>
                    <span className="font-mono font-bold text-[#1B4332] tabular-nums">
                      {attractionSummary.totalWhatsappClicks.toLocaleString(
                        'es-CO',
                      )}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-600">
                      3. Órdenes cerradas en Carriel
                    </span>
                    <span className="font-mono font-bold text-[#6B1724] tabular-nums">
                      {orders.length}
                    </span>
                  </div>
                </div>
              </div>

              {/* Mapa de Calor Comercial: Sectores más buscados */}
              <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="text-xs font-bold text-[#1B4332]">
                      Mapa de Calor Comercial
                    </p>
                    <h2 className="font-display text-lg font-bold text-[#1D3557]">
                      Sectores Más Buscados y Visitados
                    </h2>
                  </div>
                  <Flame className="w-5 h-5 text-[#6B1724]" aria-hidden="true" />
                </div>

                <div className="space-y-3.5">
                  {attractionSummary.sectorHeat.map((row, index) => {
                    const widthPct = Math.max(
                      12,
                      Math.round((row.heatScore / attractionSummary.maxHeat) * 100),
                    );
                    const barColor =
                      index === 0
                        ? 'bg-[#6B1724]'
                        : index === 1
                          ? 'bg-[#1D3557]'
                          : index === 2
                            ? 'bg-[#1B4332]'
                            : 'bg-[#457B9D]';

                    return (
                      <div key={row.sector} className="space-y-1.5">
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                          <span className="font-bold text-[#1D3557]">
                            {index + 1}. {row.sector}{' '}
                            <span className="font-normal text-slate-500">
                              ({row.businessCount} locales)
                            </span>
                          </span>
                          <span className="font-mono text-slate-600 tabular-nums">
                            {row.searches.toLocaleString('es-CO')} búsquedas ·{' '}
                            {row.visits.toLocaleString('es-CO')} visitas ·{' '}
                            {row.whatsappClicks.toLocaleString('es-CO')} WA
                          </span>
                        </div>
                        <div className="w-full h-3 bg-slate-100 rounded-full overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all duration-300 ${barColor}`}
                            style={{ width: `${widthPct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Tabla: Comercios más visitados y ranking de clics WhatsApp */}
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="p-5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-lg font-bold text-[#1D3557]">
                    Ranking de Atracción: Visitas y Clics a WhatsApp
                  </h2>
                  <p className="text-xs text-slate-600">
                    Top 12 comercios con mayor tráfico y conversión en tiempo
                    real.
                  </p>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {(
                    [
                      { id: 'visits', label: 'Más visitados' },
                      { id: 'whatsapp', label: 'Más clics WhatsApp' },
                      { id: 'conversion', label: 'Mayor conversión %' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setRankingSort(opt.id)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                        rankingSort === opt.id
                          ? 'bg-[#1D3557] text-white border-[#1D3557]'
                          : 'bg-[#F8F9FA] text-slate-600 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Tarjetas de ranking en móvil (< 768px) */}
              <div className="md:hidden divide-y divide-slate-200">
                {attractionSummary.topBusinesses.map((row, idx) => (
                  <article key={`mobile-top-${row.biz.id}`} className="p-4 space-y-3 bg-white">
                    <div className="flex items-center justify-between gap-2.5">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="font-mono text-xs font-bold text-slate-500 tabular-nums shrink-0">
                          #{idx + 1}
                        </span>
                        <div className="w-9 h-9 rounded-lg overflow-hidden bg-slate-100 border border-slate-200 shrink-0">
                          <ResilientImage
                            src={row.biz.logo || row.biz.foto}
                            alt={row.biz.nombre}
                            className="w-full h-full object-cover"
                            fallbackLabel={row.biz.nombre}
                          />
                        </div>
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-[#0F172A] truncate">
                            {row.biz.nombre}
                          </p>
                          <p className="text-[11px] text-slate-500 truncate">
                            {row.biz.sector} ·{' '}
                            <span className="font-semibold text-[#6B1724]">
                              {PLAN_LABELS[row.biz.plan]}
                            </span>
                          </p>
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2 text-xs bg-[#F8FAFC] border border-slate-200/80 rounded-lg p-2.5">
                      <div>
                        <p className="text-[11px] text-slate-500">Visitas</p>
                        <p className="font-mono font-bold text-[#1D3557] tabular-nums">
                          {row.visits.toLocaleString('es-CO')}
                        </p>
                      </div>
                      <div>
                        <p className="text-[11px] text-slate-500">WhatsApp</p>
                        <p className="font-mono font-bold text-[#1B4332] tabular-nums">
                          {row.whatsappClicks.toLocaleString('es-CO')}
                        </p>
                      </div>
                      <div>
                        <p className="text-[11px] text-slate-500">Órdenes</p>
                        <p className="font-mono font-semibold text-slate-700 tabular-nums">
                          {row.ordersCount}
                        </p>
                      </div>
                      <div>
                        <p className="text-[11px] text-slate-500">Conversión</p>
                        <p className="font-mono font-bold text-[#6B1724] tabular-nums">
                          {row.conversionPct.toFixed(1)}%
                        </p>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => openAdminEditor(row.biz)}
                        className="px-3 py-2 rounded-lg bg-[#1D3557] hover:bg-[#162944] text-white text-xs font-semibold min-h-[44px]"
                      >
                        Editar
                      </button>
                      <button
                        type="button"
                        onClick={() => onPreviewBusiness(row.biz.id)}
                        className="px-3 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-[#1D3557] hover:bg-slate-100 min-h-[44px]"
                      >
                        Ver local
                      </button>
                    </div>
                  </article>
                ))}
              </div>

              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs sm:text-sm">
                  <thead>
                    <tr className="bg-[#F8FAFC] border-b border-slate-200 text-xs font-bold text-[#1D3557]">
                      <th className="py-3 px-4 w-12">#</th>
                      <th className="py-3 px-4">Comercio</th>
                      <th className="py-3 px-4">Sector</th>
                      <th className="py-3 px-4">Plan</th>
                      <th className="py-3 px-4 text-right">Visitas</th>
                      <th className="py-3 px-4 text-right">Clics WhatsApp</th>
                      <th className="py-3 px-4 text-right">Órdenes</th>
                      <th className="py-3 px-4 text-right">Conversión</th>
                      <th className="py-3 px-4 text-right">Acciones</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {attractionSummary.topBusinesses.map((row, idx) => (
                      <tr
                        key={row.biz.id}
                        className="hover:bg-slate-50/80 transition-colors"
                      >
                        <td className="py-3 px-4 font-mono font-bold text-slate-500 tabular-nums">
                          {idx + 1}
                        </td>
                        <td className="py-3 px-4 font-semibold text-[#1D3557]">
                          <div className="flex items-center gap-2.5">
                            <div className="w-8 h-8 rounded overflow-hidden bg-slate-100 border border-slate-200 shrink-0">
                              <ResilientImage
                                src={row.biz.logo || row.biz.foto}
                                alt={row.biz.nombre}
                                className="w-full h-full object-cover"
                                fallbackLabel={row.biz.nombre}
                              />
                            </div>
                            <span className="truncate max-w-[180px]">
                              {row.biz.nombre}
                            </span>
                          </div>
                        </td>
                        <td className="py-3 px-4 text-slate-600 whitespace-nowrap">
                          {row.biz.sector}
                        </td>
                        <td className="py-3 px-4 font-semibold text-[#6B1724] whitespace-nowrap">
                          {PLAN_LABELS[row.biz.plan]}
                        </td>
                        <td className="py-3 px-4 text-right font-mono font-bold text-[#1D3557] tabular-nums">
                          {row.visits.toLocaleString('es-CO')}
                        </td>
                        <td className="py-3 px-4 text-right font-mono font-bold text-[#1B4332] tabular-nums">
                          {row.whatsappClicks.toLocaleString('es-CO')}
                        </td>
                        <td className="py-3 px-4 text-right font-mono text-slate-700 tabular-nums">
                          {row.ordersCount}
                        </td>
                        <td className="py-3 px-4 text-right font-mono font-bold text-[#6B1724] tabular-nums">
                          {row.conversionPct.toFixed(1)}%
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => openAdminEditor(row.biz)}
                              className="px-2.5 py-1 rounded bg-[#1D3557] hover:bg-[#162944] text-white text-xs font-semibold"
                            >
                              Editar
                            </button>
                            <button
                              type="button"
                              onClick={() => onPreviewBusiness(row.biz.id)}
                              className="px-2.5 py-1 rounded border border-slate-300 text-xs font-semibold text-[#1D3557] hover:bg-slate-100"
                            >
                              Ver
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Vista rápida de Logs de Auditoría en tiempo real */}
            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <h2 className="font-display text-base font-bold text-[#1D3557] flex items-center gap-2">
                    <ClipboardList
                      className="w-4 h-4 text-[#6B1724]"
                      aria-hidden="true"
                    />
                    <span>
                      Actividad Reciente de Administradores (Logs de Auditoría)
                    </span>
                  </h2>
                  <p className="text-xs text-slate-600">
                    Últimos cambios de planes, liberaciones Escrow y
                    suspensiones registradas en la Torre de Control.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2 self-start sm:self-center">
                  <button
                    type="button"
                    onClick={() => {
                      const targetLogs =
                        overviewAuditCategory === 'todos'
                          ? auditLogs
                          : auditLogs.filter(
                              (l) => l.category === overviewAuditCategory,
                            );
                      const { filename, count } = exportAuditLogsToCsv(
                        targetLogs,
                        { categorySlug: overviewAuditCategory },
                      );
                      notify(
                        `Auditoría exportada: ${filename} (${count} registro${count === 1 ? '' : 's'}).`,
                      );
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#6B1724] hover:bg-[#58121D] text-white text-xs font-semibold transition-colors whitespace-nowrap"
                  >
                    <Download className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Exportar Auditoría</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('auditoria')}
                    className="px-3 py-1.5 rounded-lg bg-[#1D3557] hover:bg-[#162944] text-white text-xs font-semibold whitespace-nowrap"
                  >
                    Abrir historial completo ({auditLogs.length})
                  </button>
                </div>
              </div>

              <div
                className="flex flex-wrap items-center gap-1.5"
                role="group"
                aria-label="Filtrar actividad reciente por categoría"
              >
                {AUDIT_FILTER_CATEGORIES.map((cat) => {
                  const active = overviewAuditCategory === cat.id;
                  const count =
                    cat.id === 'todos'
                      ? auditLogs.length
                      : auditLogs.filter((l) => l.category === cat.id).length;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setOverviewAuditCategory(cat.id)}
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors whitespace-nowrap ${
                        active
                          ? 'bg-[#1D3557] text-white border-[#1D3557]'
                          : 'bg-[#F8F9FA] text-slate-700 border-slate-200 hover:border-[#1D3557]/40'
                      }`}
                    >
                      <span>{cat.label}</span>
                      <span
                        className={`font-mono tabular-nums ${
                          active ? 'text-white/85' : 'text-slate-500'
                        }`}
                      >
                        ({count})
                      </span>
                    </button>
                  );
                })}
              </div>

              {(() => {
                const recentFiltered = [...auditLogs]
                  .filter(
                    (l) =>
                      overviewAuditCategory === 'todos' ||
                      l.category === overviewAuditCategory,
                  )
                  .sort((a, b) => b.createdAtTs - a.createdAtTs)
                  .slice(0, 5);

                if (recentFiltered.length === 0) {
                  return (
                    <p className="text-xs text-slate-500 py-5 text-center border border-dashed border-slate-200 rounded-lg bg-[#F8F9FA]">
                      No hay eventos registrados para la categoría seleccionada.
                    </p>
                  );
                }

                return (
                  <div className="divide-y divide-slate-200 border border-slate-200 rounded-lg overflow-hidden">
                    {recentFiltered.map((log) => {
                      const meta = AUDIT_CATEGORY_META[log.category];
                      return (
                        <div
                          key={log.id}
                          className="p-3 bg-[#F8F9FA] flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                        >
                          <div className="space-y-0.5 min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span
                                className={`px-2 py-0.5 rounded border text-[11px] font-bold ${meta.classes}`}
                              >
                                {meta.label}
                              </span>
                              <strong className="text-[#1D3557]">
                                {log.actorName}
                              </strong>
                              <span className="text-slate-600">
                                → {log.action}:{' '}
                                <strong>{log.targetLabel}</strong>
                              </span>
                            </div>
                            <p className="text-[11px] text-slate-500 truncate">
                              {log.detail}
                            </p>
                          </div>
                          <span className="font-mono text-[11px] text-slate-500 shrink-0 tabular-nums">
                            {log.createdAt}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                );
              })()}
            </div>
          </section>
        )}

        {/* MÓDULO B: GESTIÓN MAESTRA DE COMERCIOS Y DIRECTORIO */}
        {activeTab === 'comercios' && (
          <section className="space-y-4">
            {/* Control Antifraude: Cola de Comercios por Aprobar */}
            <div className="bg-white border border-amber-300 rounded-xl p-4 sm:p-5 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="font-display text-base sm:text-lg font-bold text-[#1D3557] inline-flex items-center gap-2">
                      <ShieldAlert
                        className="w-5 h-5 text-amber-700 shrink-0"
                        aria-hidden="true"
                      />
                      <span>Comercios por Aprobar</span>
                    </h2>
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-xs font-mono font-bold border tabular-nums ${
                        pendingApprovalBusinesses.length > 0
                          ? 'bg-amber-100 text-amber-950 border-amber-400'
                          : 'bg-emerald-50 text-[#1B4332] border-[#1B4332]/25'
                      }`}
                    >
                      {pendingApprovalBusinesses.length} pendiente
                      {pendingApprovalBusinesses.length === 1 ? '' : 's'}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600">
                    Todo comercio registrado desde la web entra como{' '}
                    <strong>pendiente de aprobación</strong> y permanece oculto
                    del directorio público hasta que Gerencia valide su WhatsApp
                    e identidad.
                  </p>
                </div>
              </div>

              {pendingApprovalBusinesses.length === 0 ? (
                <div className="rounded-lg bg-emerald-50/60 border border-[#1B4332]/20 px-4 py-3 text-xs font-semibold text-[#1B4332] flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>
                    Sin registros web pendientes. Todos los comercios publicados
                    en el directorio han sido validados.
                  </span>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {pendingApprovalBusinesses.map((pendingBiz) => {
                    const pendingOwner = ownerMap.get(pendingBiz.ownerId);
                    return (
                      <article
                        key={pendingBiz.id}
                        className="rounded-xl border border-amber-200 bg-amber-50/50 p-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-3"
                      >
                        <div className="space-y-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="text-sm font-bold text-[#1D3557]">
                              {pendingBiz.nombre}
                            </h3>
                            <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-950 border border-amber-300">
                              pendiente_aprobacion
                            </span>
                            <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-white text-slate-700 border border-slate-200">
                              {pendingBiz.sector}
                            </span>
                          </div>
                          <p className="text-xs text-slate-700">
                            <strong>Dirección:</strong> {pendingBiz.direccion} ·{' '}
                            <strong>WhatsApp:</strong>{' '}
                            <span className="font-mono">
                              {formatContactDisplay(pendingBiz.telefono)}
                            </span>
                            {pendingOwner && (
                              <>
                                {' '}
                                · <strong>Titular:</strong>{' '}
                                {pendingOwner.nombre} ({pendingOwner.email})
                              </>
                            )}
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={async () => {
                              if (onValidateAndPublishPendingBusiness) {
                                const res =
                                  await onValidateAndPublishPendingBusiness(
                                    pendingBiz.id,
                                  );
                                if (res && !res.ok) {
                                  notify(
                                    res.error ||
                                      `No se pudo publicar "${pendingBiz.nombre}" en SQLite.`,
                                  );
                                  return;
                                }
                              } else {
                                onSetBusinessPublicStatus(
                                  pendingBiz.id,
                                  'activo',
                                );
                              }
                              notify(
                                `Comercio "${pendingBiz.nombre}" validado y publicado en el directorio público.`,
                              );
                            }}
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#1B4332] hover:bg-[#143325] text-white text-xs font-bold transition-colors"
                          >
                            <CheckCircle2
                              className="w-3.5 h-3.5"
                              aria-hidden="true"
                            />
                            <span>Validar y Publicar</span>
                          </button>

                          <button
                            type="button"
                            onClick={async () => {
                              if (onDiscardPendingBusiness) {
                                const res = await onDiscardPendingBusiness(
                                  pendingBiz.id,
                                );
                                if (res && !res.ok) {
                                  notify(
                                    res.error ||
                                      `No se pudo descartar "${pendingBiz.nombre}" en SQLite.`,
                                  );
                                  return;
                                }
                              } else {
                                const res = await onRejectBusinessKyb?.(
                                  pendingBiz.id,
                                  'Descartado desde Comercios por Aprobar (Torre de Control).',
                                );
                                if (res && !res.ok) {
                                  notify(
                                    res.error ||
                                      `No se pudo descartar "${pendingBiz.nombre}" en SQLite.`,
                                  );
                                  return;
                                }
                              }
                              notify(
                                `Solicitud de "${pendingBiz.nombre}" descartada y bloqueada del directorio.`,
                              );
                            }}
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white hover:bg-rose-50 text-[#6B1724] border border-[#6B1724]/35 text-xs font-bold transition-colors"
                          >
                            <Trash2
                              className="w-3.5 h-3.5"
                              aria-hidden="true"
                            />
                            <span>Descartar</span>
                          </button>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-4">
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-lg font-bold text-[#1D3557]">
                    Gestión Maestra de Comercios (Control Total de Fotos y
                    Planes)
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-600">
                    Cambia membresías en 1 clic sin pasarela, edita portadas,
                    logos, productos y GPS o suspende locales al instante.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2 self-start">
                  {onImportBusinessesFromExcel && (
                    <button
                      type="button"
                      onClick={() => setExcelModalOpen(true)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#1B4332] hover:bg-[#143325] text-white text-xs font-semibold whitespace-nowrap"
                    >
                      <FileSpreadsheet className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Actualizar desde Excel (.xlsx)</span>
                    </button>
                  )}
                  <span className="text-xs font-mono font-bold text-[#1B4332] bg-emerald-50 px-3 py-1.5 rounded-lg border border-[#1B4332]/20 tabular-nums">
                    Mostrando {visibleBusinesses.length} de{' '}
                    {filteredBusinesses.length} locales
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
                <div className="md:col-span-6 relative">
                  <Search
                    className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2"
                    aria-hidden="true"
                  />
                  <input
                    type="search"
                    value={bizSearch}
                    onChange={(e) => {
                      setBizSearch(e.target.value);
                      setBizLimit(25);
                    }}
                    placeholder="Buscar por nombre, categoría, sector, dirección o teléfono..."
                    className="w-full pl-10 pr-4 py-2.5 rounded-lg border border-slate-300 text-sm bg-[#F8F9FA]"
                  />
                </div>

                <div className="md:col-span-3">
                  <select
                    aria-label="Filtrar por plan"
                    value={bizPlanFilter}
                    onChange={(e) =>
                      setBizPlanFilter(
                        e.target.value as 'todos' | BusinessPlan,
                      )
                    }
                    className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm bg-white"
                  >
                    <option value="todos">Todos los planes</option>
                    <option value="padrino">Plan Padrino</option>
                    <option value="socio">Plan Socio</option>
                    <option value="parcero">Plan Parcero</option>
                    <option value="vecino">Plan Vecino</option>
                  </select>
                </div>

                <div className="md:col-span-3">
                  <select
                    aria-label="Filtrar por estado público"
                    value={bizStatusFilter}
                    onChange={(e) =>
                      setBizStatusFilter(
                        e.target.value as 'todos' | BusinessPublicStatus,
                      )
                    }
                    className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm bg-white"
                  >
                    <option value="todos">Todos los estados</option>
                    <option value="activo">Activos</option>
                    <option value="pendiente_aprobacion">
                      Pendientes de aprobación
                    </option>
                    <option value="suspendido">Suspendidos</option>
                    <option value="oculto">Ocultos</option>
                  </select>
                </div>
              </div>
            </div>

            {/* Barra de selección y Acciones en lote */}
            <div className="bg-white border border-slate-200 rounded-xl px-4 py-3 flex flex-col xl:flex-row xl:items-center justify-between gap-3">
              <label className="inline-flex items-center gap-2.5 cursor-pointer select-none text-xs sm:text-sm font-semibold text-[#1D3557]">
                <input
                  ref={selectAllBizRef}
                  type="checkbox"
                  checked={allVisibleBizSelected}
                  onChange={toggleSelectAllVisibleBusinesses}
                  aria-label="Seleccionar todos los comercios visibles"
                  className="w-4 h-4 rounded border-slate-300 text-[#6B1724] focus:ring-[#6B1724]"
                />
                <span>
                  Seleccionar todos los visibles ({visibleBusinesses.length})
                </span>
                {selectedBusinessIds.length > 0 && (
                  <span className="font-mono text-xs font-bold text-[#6B1724] tabular-nums">
                    · {selectedBusinessIds.length} seleccionado(s)
                  </span>
                )}
              </label>

              {selectedBusinessIds.length > 0 && (
                <div
                  role="region"
                  aria-label="Acciones en lote para comercios"
                  className="flex flex-wrap items-center gap-2 bg-[#F8F9FA] border border-slate-200 rounded-lg px-3 py-2"
                >
                  <span className="text-xs font-bold text-[#1D3557] mr-1">
                    Acciones en lote:
                  </span>

                  <div className="inline-flex items-center gap-1.5 bg-white border border-slate-300 rounded-lg px-2 py-1">
                    <select
                      aria-label="Plan para asignar en lote"
                      value={bulkBizPlan}
                      onChange={(e) =>
                        setBulkBizPlan(e.target.value as BusinessPlan)
                      }
                      className="text-xs font-bold text-[#6B1724] bg-transparent focus:outline-none"
                    >
                      <option value="vecino">Plan Vecino</option>
                      <option value="parcero">Plan Parcero</option>
                      <option value="socio">Plan Socio</option>
                      <option value="padrino">Plan Padrino</option>
                    </select>
                    <button
                      type="button"
                      onClick={applyBulkBusinessPlan}
                      className="px-2.5 py-1 rounded bg-[#6B1724] hover:bg-[#58121D] text-white text-xs font-semibold whitespace-nowrap"
                    >
                      Aplicar plan
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => applyBulkBusinessStatus('activo')}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#1B4332] hover:bg-[#2D6A4F] text-white text-xs font-semibold whitespace-nowrap"
                  >
                    <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Activar</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => applyBulkBusinessStatus('suspendido')}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold whitespace-nowrap"
                  >
                    <PauseCircle className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Suspender</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => applyBulkBusinessStatus('oculto')}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#6B1724] hover:bg-[#58121D] text-white text-xs font-semibold whitespace-nowrap"
                  >
                    <EyeOff className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Ocultar</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setSelectedBusinessIds([])}
                    className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-600 hover:bg-slate-100"
                  >
                    Deseleccionar
                  </button>
                </div>
              )}
            </div>

            <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-200 overflow-hidden">
              {visibleBusinesses.map((biz) => {
                const publicStatus: BusinessPublicStatus =
                  biz.publicStatus ?? 'activo';
                const statusBadge = PUBLIC_STATUS_BADGE[publicStatus];
                const stats = getBusinessAttentionStats(biz.id, ratings);
                const isSelected = selectedBizSet.has(biz.id);
                const metrics = businessMetrics[biz.id] ?? {
                  visits: 0,
                  whatsappClicks: 0,
                };
                const linkedOwner = ownerMap.get(biz.ownerId);
                const sharedCount =
                  ownerBusinessesMap.get(biz.ownerId)?.length ?? 0;
                const bizCredKey = `biz:${biz.id}`;
                const isBizCredOpen = !!openCredentialPanels[bizCredKey];
                const bizWaHref = linkedOwner
                  ? buildWhatsAppRecoveryHref(
                      linkedOwner.telefono || biz.telefono,
                      `Hola ${linkedOwner.nombre}, desde Soporte ATENNTO te compartimos las credenciales de "${biz.nombre}":\nUsuario: ${linkedOwner.email} / ${linkedOwner.telefono}\nContraseña: ${linkedOwner.password}`,
                    )
                  : null;

                return (
                  <div
                    key={biz.id}
                    className={`p-4 sm:p-5 space-y-3 transition-colors ${
                      isSelected ? 'bg-rose-50/40' : 'hover:bg-slate-50/70'
                    }`}
                  >
                    <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
                      <div className="flex items-start gap-3.5 min-w-0 flex-1">
                        <label className="pt-1 shrink-0 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={() => toggleSelectBusiness(biz.id)}
                            aria-label={`Seleccionar ${biz.nombre}`}
                            className="w-4 h-4 rounded border-slate-300 text-[#6B1724] focus:ring-[#6B1724]"
                          />
                        </label>

                        <div className="w-16 h-16 rounded-lg overflow-hidden border border-slate-200 bg-slate-100 shrink-0">
                          <ResilientImage
                            src={biz.logo || biz.foto}
                            alt={biz.nombre}
                            className="w-full h-full object-cover"
                            fallbackLabel={biz.nombre}
                          />
                        </div>

                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="font-display text-base font-bold text-[#1D3557] truncate">
                              {biz.nombre}
                            </h3>
                            <span
                              className={`text-[11px] font-bold px-2 py-0.5 rounded border ${statusBadge.classes}`}
                            >
                              {statusBadge.label}
                            </span>
                            {stats.averagePct !== null && (
                              <span className="text-[11px] font-mono font-bold text-[#1D3557] bg-slate-100 px-2 py-0.5 rounded">
                                {stats.averagePct}% COCO ({stats.count})
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-slate-600">
                            <strong>{biz.sector}</strong>
                            {biz.categoria ? ` · ${biz.categoria}` : ''} ·{' '}
                            {biz.direccion}
                          </p>
                          <p className="text-xs font-mono text-slate-500 tabular-nums">
                            Tel: {formatContactDisplay(biz.telefono)} · Visitas:{' '}
                            {metrics.visits} · WA: {metrics.whatsappClicks} ·
                            Productos: {biz.catalog?.length ?? 0}
                          </p>
                          <p className="text-[11px] text-slate-600 flex flex-wrap items-center gap-1.5">
                            <KeyRound
                              className="w-3 h-3 text-[#6B1724]"
                              aria-hidden="true"
                            />
                            <span>
                              Dueño:{' '}
                              <strong className="font-mono text-[#1D3557]">
                                {linkedOwner?.email ?? 'Sin cuenta asignada'}
                              </strong>
                            </span>
                            {linkedOwner && (
                              <span
                                className={
                                  sharedCount > 1
                                    ? 'text-amber-700 font-semibold'
                                    : 'text-[#1B4332] font-semibold'
                                }
                              >
                                ·{' '}
                                {sharedCount > 1
                                  ? `compartido (${sharedCount} locales)`
                                  : 'clave propia'}
                              </span>
                            )}
                          </p>
                        </div>
                      </div>

                      {/* Controles en 1 clic */}
                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <div className="flex items-center gap-1.5 bg-[#F8F9FA] border border-slate-200 rounded-lg px-2.5 py-1.5">
                          <span className="text-[11px] font-semibold text-slate-500">
                            Plan:
                          </span>
                          <select
                            aria-label={`Cambiar plan de ${biz.nombre}`}
                            value={biz.plan}
                            onChange={async (e) => {
                              const nextPlan = e.target.value as BusinessPlan;
                              const res = await onForceBusinessPlan(biz.id, nextPlan);
                              if (res && res.ok === false) {
                                notify(
                                  res.error ||
                                    `No se pudo cambiar el plan de "${biz.nombre}" en el servidor.`,
                                );
                                return;
                              }
                              notify(
                                `Membresía de "${biz.nombre}" cambiada a ${PLAN_LABELS[nextPlan]} sin cobro de pasarela.`,
                              );
                            }}
                            className="text-xs font-bold text-[#6B1724] bg-transparent focus:outline-none cursor-pointer"
                          >
                            <option value="vecino">Vecino</option>
                            <option value="parcero">Parcero</option>
                            <option value="socio">Socio</option>
                            <option value="padrino">Padrino</option>
                          </select>
                        </div>

                        <div
                          className="inline-flex rounded-lg border border-slate-200 overflow-hidden bg-white"
                          role="group"
                          aria-label={`Estado público de ${biz.nombre}`}
                        >
                          <button
                            type="button"
                            onClick={async () => {
                              const res = await onSetBusinessPublicStatus(biz.id, 'activo');
                              if (res && res.ok === false) {
                                notify(
                                  res.error ||
                                    `No se pudo activar "${biz.nombre}" en el servidor.`,
                                );
                                return;
                              }
                              notify(`"${biz.nombre}" activado en el directorio.`);
                            }}
                            className={`px-2.5 py-1.5 text-xs font-semibold inline-flex items-center gap-1 transition-colors ${
                              publicStatus === 'activo'
                                ? 'bg-[#1B4332] text-white'
                                : 'text-slate-600 hover:bg-slate-100'
                            }`}
                          >
                            <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Activar</span>
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              const res = await onSetBusinessPublicStatus(biz.id, 'suspendido');
                              if (res && res.ok === false) {
                                notify(
                                  res.error ||
                                    `No se pudo suspender "${biz.nombre}" en el servidor.`,
                                );
                                return;
                              }
                              notify(
                                `"${biz.nombre}" suspendido temporalmente.`,
                              );
                            }}
                            className={`px-2.5 py-1.5 text-xs font-semibold inline-flex items-center gap-1 border-l border-slate-200 transition-colors ${
                              publicStatus === 'suspendido'
                                ? 'bg-amber-600 text-white'
                                : 'text-slate-600 hover:bg-slate-100'
                            }`}
                          >
                            <PauseCircle
                              className="w-3.5 h-3.5"
                              aria-hidden="true"
                            />
                            <span>Suspender</span>
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              const res = await onSetBusinessPublicStatus(biz.id, 'oculto');
                              if (res && res.ok === false) {
                                notify(
                                  res.error ||
                                    `No se pudo ocultar "${biz.nombre}" en el servidor.`,
                                );
                                return;
                              }
                              notify(
                                `"${biz.nombre}" ocultado del directorio público.`,
                              );
                            }}
                            className={`px-2.5 py-1.5 text-xs font-semibold inline-flex items-center gap-1 border-l border-slate-200 transition-colors ${
                              publicStatus === 'oculto'
                                ? 'bg-[#6B1724] text-white'
                                : 'text-slate-600 hover:bg-slate-100'
                            }`}
                          >
                            <EyeOff className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Ocultar</span>
                          </button>
                        </div>

                        <button
                          type="button"
                          onClick={() =>
                            setOpenCredentialPanels((prev) => ({
                              ...prev,
                              [bizCredKey]: !prev[bizCredKey],
                            }))
                          }
                          aria-expanded={isBizCredOpen}
                          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold min-h-[34px] transition-colors ${
                            isBizCredOpen
                              ? 'bg-[#6B1724] text-white border-[#6B1724]'
                              : 'bg-white text-[#6B1724] border-[#6B1724]/30 hover:bg-rose-50'
                          }`}
                        >
                          <KeyRound className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>
                            {isBizCredOpen
                              ? 'Ocultar Credenciales'
                              : 'Ver Credenciales'}
                          </span>
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setCalibratingBusinessId(biz.id);
                            setActiveTab('calibracion_gps');
                            window.scrollTo({ top: 0, behavior: 'smooth' });
                          }}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#1B4332]/35 bg-emerald-50 hover:bg-emerald-100 text-[#1B4332] text-xs font-semibold min-h-[34px]"
                        >
                          <MapPin className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Ubicar en mapa</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => openAdminEditor(biz)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#1D3557] hover:bg-[#162944] text-white text-xs font-semibold min-h-[34px]"
                        >
                          <Edit3 className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Editar Todo como Superadmin</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => onPreviewBusiness(biz.id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold text-[#1D3557] hover:bg-slate-100 min-h-[34px]"
                        >
                          <span>Ver local</span>
                        </button>
                      </div>
                    </div>

                    {isBizCredOpen && (
                      <div className="bg-[#F8F9FA] border border-[#1D3557]/20 rounded-xl p-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-3 text-xs">
                        {linkedOwner ? (
                          <>
                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 flex-1">
                              <div>
                                <p className="text-[11px] font-semibold text-slate-500">
                                  Titular / Dueño
                                </p>
                                <p className="font-bold text-[#1D3557]">
                                  {linkedOwner.nombre}
                                </p>
                              </div>
                              <div>
                                <p className="text-[11px] font-semibold text-slate-500">
                                  Usuario / Correo
                                </p>
                                <p className="font-mono font-semibold text-[#1D3557] break-all">
                                  {linkedOwner.email}
                                </p>
                              </div>
                              <div>
                                <p className="text-[11px] font-semibold text-slate-500">
                                  Teléfono de ingreso
                                </p>
                                <p className="font-mono font-semibold text-[#1D3557]">
                                  {linkedOwner.telefono}
                                </p>
                              </div>
                              <div>
                                <p className="text-[11px] font-semibold text-slate-500">
                                  Contraseña almacenada
                                </p>
                                <p className="font-mono font-bold text-[#6B1724] bg-white border border-slate-200 rounded px-2 py-0.5 inline-block mt-0.5">
                                  {linkedOwner.password}
                                </p>
                              </div>
                            </div>

                            <div className="flex flex-wrap items-center gap-2 shrink-0">
                              <button
                                type="button"
                                onClick={() =>
                                  copyToClipboard(
                                    `Comercio: ${biz.nombre}\nDueño: ${linkedOwner.nombre}\nUsuario: ${linkedOwner.email} / ${linkedOwner.telefono}\nContraseña: ${linkedOwner.password}`,
                                    `Credenciales de "${biz.nombre}" copiadas al portapapeles.`,
                                  )
                                }
                                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 font-semibold text-[#1D3557]"
                              >
                                <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                                <span>Copiar</span>
                              </button>
                              {bizWaHref && (
                                <a
                                  href={bizWaHref}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[#1B4332]/30 bg-emerald-50 hover:bg-emerald-100 font-semibold text-[#1B4332]"
                                >
                                  <MessageCircle
                                    className="w-3.5 h-3.5"
                                    aria-hidden="true"
                                  />
                                  <span>Enviar por WhatsApp</span>
                                </a>
                              )}
                              <button
                                type="button"
                                onClick={() => openAdminEditor(biz)}
                                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#1D3557] hover:bg-[#162944] text-white font-semibold"
                              >
                                <Edit3 className="w-3.5 h-3.5" aria-hidden="true" />
                                <span>Cambiar o crear clave propia</span>
                              </button>
                            </div>
                          </>
                        ) : (
                          <div className="flex flex-wrap items-center justify-between gap-2 w-full">
                            <span className="text-slate-600">
                              Este comercio aún no tiene cuenta de dueño asignada.
                            </span>
                            <button
                              type="button"
                              onClick={() => openAdminEditor(biz)}
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#6B1724] text-white font-semibold"
                            >
                              <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>Asignar credenciales ahora</span>
                            </button>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}

              {visibleBusinesses.length < filteredBusinesses.length && (
                <div className="p-4 text-center bg-[#F8F9FA]">
                  <button
                    type="button"
                    onClick={() => setBizLimit((prev) => prev + 25)}
                    className="px-5 py-2.5 rounded-lg bg-white hover:bg-slate-100 border border-slate-300 text-xs sm:text-sm font-semibold text-[#1D3557]"
                  >
                    Cargar 25 comercios más (
                    {filteredBusinesses.length - visibleBusinesses.length}{' '}
                    restantes)
                  </button>
                </div>
              )}
            </div>
          </section>
        )}

        {/* MÓDULO SISTEMA -> CUENTAS DE USUARIOS (SIN EXPORTACIÓN DE CLAVES EN TEXTO PLANO) */}
        {activeTab === 'mandaderos' && (
          <section className="space-y-6">
            <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <ShieldCheck
                    className="w-4 h-4 text-[#1B4332]"
                    aria-hidden="true"
                  />
                  <h2 className="font-display text-base sm:text-lg font-bold text-[#1D3557]">
                    Directorio Seguro de Cuentas ({owners.length + couriers.length + buyers.length} perfiles)
                  </h2>
                </div>
                <p className="text-xs sm:text-sm text-slate-600">
                  Política de seguridad activa: las contraseñas nunca se exportan ni se muestran en texto plano. Gestiona accesos del equipo o restablece credenciales de forma individual.
                </p>
              </div>

              {adminAuth && (
                <button
                  type="button"
                  onClick={() => setActiveTab('seguridad_torre')}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-[#1D3557] hover:bg-[#162944] text-white text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap min-h-[44px] shrink-0"
                >
                  <KeyRound className="w-4 h-4" aria-hidden="true" />
                  <span>
                    Equipo y Permisos RBAC ({adminAuth.perfilesAdmin.length})
                  </span>
                </button>
              )}
            </div>

            {/* Submódulo Mandaderos */}
            <div className="space-y-4">
              <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-1">
                <h2 className="font-display text-lg font-bold text-[#1D3557]">
                  1. Gestión y Validación de Mandaderos Rurales ({couriers.length})
                </h2>
                <p className="text-xs sm:text-sm text-slate-600">
                  Verifica cuentas, valida el medio de transporte autorizado (a
                  pie, cicla, moto, motocarro, bestia, etc.) o desactiva
                  transportadores con mal desempeño.
                </p>
              </div>

              {/* Barra de selección y Acciones en lote para Mandaderos */}
              <div className="bg-white border border-slate-200 rounded-xl px-4 py-3 flex flex-col xl:flex-row xl:items-center justify-between gap-3">
                <label className="inline-flex items-center gap-2.5 cursor-pointer select-none text-xs sm:text-sm font-semibold text-[#1D3557]">
                  <input
                    ref={selectAllCouriersRef}
                    type="checkbox"
                    checked={allCouriersSelected}
                    onChange={toggleSelectAllCouriers}
                    aria-label="Seleccionar todos los mandaderos"
                    className="w-4 h-4 rounded border-slate-300 text-[#1B4332] focus:ring-[#1B4332]"
                  />
                  <span>Seleccionar todos ({couriers.length})</span>
                  {selectedCourierIds.length > 0 && (
                    <span className="font-mono text-xs font-bold text-[#1B4332] tabular-nums">
                      · {selectedCourierIds.length} seleccionado(s)
                    </span>
                  )}
                </label>

                {selectedCourierIds.length > 0 && (
                  <div
                    role="region"
                    aria-label="Acciones en lote para mandaderos"
                    className="flex flex-wrap items-center gap-2 bg-[#F8F9FA] border border-slate-200 rounded-lg px-3 py-2"
                  >
                    <span className="text-xs font-bold text-[#1D3557] mr-1">
                      Acciones en lote:
                    </span>
                    <button
                      type="button"
                      onClick={applyBulkApproveCouriers}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#1B4332] hover:bg-[#2D6A4F] text-white text-xs font-semibold whitespace-nowrap"
                    >
                      <UserCheck className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Aprobar</span>
                    </button>
                    <button
                      type="button"
                      onClick={applyBulkVerifyCouriers}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#1D3557] hover:bg-[#162944] text-white text-xs font-semibold whitespace-nowrap"
                    >
                      <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Verificar docs y banco</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => applyBulkToggleCourierStatus(true)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#1B4332]/30 bg-white text-[#1B4332] hover:bg-emerald-50 text-xs font-semibold whitespace-nowrap"
                    >
                      <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Activar en red</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => applyBulkToggleCourierStatus(false)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#6B1724] hover:bg-[#58121D] text-white text-xs font-semibold whitespace-nowrap"
                    >
                      <UserX className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Desactivar</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelectedCourierIds([])}
                      className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-600 hover:bg-slate-100"
                    >
                      Deseleccionar
                    </button>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {couriers.map((courier) => {
                  const modStatus = courier.status ?? 'aprobado';
                  const transport =
                    TRANSPORT_MODES.find(
                      (t) => t.id === courier.transportMode,
                    ) ?? TRANSPORT_MODES[3];
                  const isSelected = selectedCourierSet.has(courier.id);

                  return (
                    <article
                      key={courier.id}
                      className={`bg-white border rounded-xl p-5 space-y-4 transition-colors ${
                        isSelected
                          ? 'border-[#1B4332] ring-1 ring-[#1B4332]/30'
                          : 'border-slate-200'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3">
                        <div className="flex items-start gap-3 min-w-0">
                          <label className="pt-1 shrink-0 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={isSelected}
                              onChange={() => toggleSelectCourier(courier.id)}
                              aria-label={`Seleccionar mandadero ${courier.nombre}`}
                              className="w-4 h-4 rounded border-slate-300 text-[#1B4332] focus:ring-[#1B4332]"
                            />
                          </label>

                          <div className="space-y-1 min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <h3 className="font-display text-base font-bold text-[#1D3557]">
                                {courier.nombre}
                              </h3>
                              <span
                                className={`text-[11px] font-bold px-2 py-0.5 rounded border ${
                                  modStatus === 'aprobado'
                                    ? 'bg-emerald-50 text-[#1B4332] border-[#1B4332]/25'
                                    : modStatus === 'pendiente'
                                      ? 'bg-amber-50 text-amber-800 border-amber-300'
                                      : 'bg-rose-50 text-[#6B1724] border-[#6B1724]/30'
                                }`}
                              >
                                {modStatus === 'aprobado'
                                  ? 'Aprobado'
                                  : modStatus === 'pendiente'
                                    ? 'Pendiente de aprobación'
                                    : 'Desactivado de la red'}
                              </span>
                              <span className="text-xs font-semibold text-slate-600">
                                {courier.inService
                                  ? 'En servicio'
                                  : 'Fuera de servicio'}
                              </span>
                            </div>
                            <p className="text-xs text-slate-600">
                              {courier.email} · WhatsApp: {courier.telefono}
                            </p>
                          </div>
                        </div>

                        <div className="text-right shrink-0">
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#F8F9FA] border border-slate-200 text-xs font-bold text-[#1D3557]">
                            <span aria-hidden="true">{transport.emoji}</span>
                            <span>{transport.label}</span>
                          </span>
                        </div>
                      </div>

                      {/* Validador de medio de transporte */}
                      <div className="flex flex-wrap items-center justify-between gap-2 bg-[#F8F9FA] rounded-lg px-3.5 py-2.5 border border-slate-200 text-xs">
                        <span className="font-bold text-[#1D3557]">
                          Medio de transporte validado:
                        </span>
                        <select
                          aria-label={`Validar transporte de ${courier.nombre}`}
                          value={courier.transportMode}
                          onChange={(e) => {
                            const nextMode = e.target.value as TransportModeId;
                            onUpdateCourierTransport?.(courier.id, nextMode);
                            const modeObj = TRANSPORT_MODES.find(
                              (m) => m.id === nextMode,
                            );
                            notify(
                              `Transporte de "${courier.nombre}" validado como ${modeObj?.label ?? nextMode}.`,
                            );
                          }}
                          className="px-2.5 py-1 rounded border border-slate-300 bg-white font-semibold text-[#1D3557]"
                        >
                          {TRANSPORT_MODES.map((tm) => (
                            <option key={tm.id} value={tm.id}>
                              {tm.emoji} {tm.label}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs bg-[#F8F9FA] rounded-lg p-3.5 border border-slate-200">
                        <div>
                          <p className="font-bold text-[#1D3557] mb-1">
                            Zonas de cobertura:
                          </p>
                          <p className="text-slate-600">
                            {(courier.coverageZones ?? []).join(' · ') || 'Sin zonas'}
                          </p>
                        </div>
                        <div>
                          <p className="font-bold text-[#1D3557] mb-1">
                            Cuenta bancaria / Billetera:
                          </p>
                          {courier.payoutAccount ? (
                            <p className="text-slate-600">
                              {courier.payoutAccount.bank} ·{' '}
                              {courier.payoutAccount.accountNumber} (C.C.{' '}
                              {courier.payoutAccount.documentId || 'N/D'})
                            </p>
                          ) : (
                            <p className="text-amber-700 font-medium">
                              Sin cuenta registrada aún
                            </p>
                          )}
                        </div>
                      </div>

                      {/* Credenciales y recuperación de contraseña del mandadero */}
                      {(() => {
                        const keyId = `courier:${courier.id}`;
                        const isPanelOpen = !!openCredentialPanels[keyId];
                        const isRevealed =
                          revealedPasswords[keyId] ?? isPanelOpen;
                        const draft = courierDrafts[courier.id] ?? {
                          email: courier.email,
                          telefono: courier.telefono,
                          password: courier.password,
                        };
                        const waHref = buildWhatsAppRecoveryHref(
                          draft.telefono,
                          `Hola ${courier.nombre}, desde Torre de Control ATENNTO te compartimos tus credenciales de ingreso como Mandadero Rural:\nUsuario: ${draft.email} (o WhatsApp ${draft.telefono})\nContraseña: ${draft.password}`,
                        );

                        return (
                          <div className="bg-[#F8F9FA] border border-slate-200 rounded-lg p-3.5 space-y-2.5 text-xs">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="font-bold text-[#1D3557] inline-flex items-center gap-1.5">
                                <KeyRound
                                  className="w-3.5 h-3.5 text-[#6B1724]"
                                  aria-hidden="true"
                                />
                                <span>
                                  Credenciales de Mandadero ({draft.email})
                                </span>
                              </span>

                              <div className="flex flex-wrap items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => {
                                    const nextOpen = !isPanelOpen;
                                    setOpenCredentialPanels((prev) => ({
                                      ...prev,
                                      [keyId]: nextOpen,
                                    }));
                                    if (nextOpen) {
                                      setRevealedPasswords((prev) => ({
                                        ...prev,
                                        [keyId]: true,
                                      }));
                                    }
                                  }}
                                  aria-expanded={isPanelOpen}
                                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md border text-[11px] font-semibold transition-colors ${
                                    isPanelOpen
                                      ? 'bg-[#6B1724] text-white border-[#6B1724]'
                                      : 'bg-white text-[#6B1724] border-[#6B1724]/30 hover:bg-rose-50'
                                  }`}
                                >
                                  <KeyRound
                                    className="w-3 h-3"
                                    aria-hidden="true"
                                  />
                                  <span>
                                    {isPanelOpen
                                      ? 'Ocultar Credenciales'
                                      : 'Ver Credenciales'}
                                  </span>
                                </button>

                                <button
                                  type="button"
                                  onClick={() =>
                                    copyToClipboard(
                                      `Mandadero: ${courier.nombre}\nUsuario: ${draft.email} / ${draft.telefono}\nContraseña: ${draft.password}`,
                                      `Credenciales de "${courier.nombre}" copiadas.`,
                                    )
                                  }
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-300 bg-white hover:bg-slate-100 text-[11px] font-semibold text-[#1D3557]"
                                >
                                  <Copy
                                    className="w-3 h-3"
                                    aria-hidden="true"
                                  />
                                  <span>Copiar</span>
                                </button>
                              </div>
                            </div>

                            {isPanelOpen && (
                              <div className="space-y-2.5 pt-2 border-t border-slate-200">
                                <div className="flex items-center justify-between gap-2">
                                  <span className="text-[11px] text-slate-600">
                                    Contraseña almacenada:{' '}
                                    <strong className="font-mono text-[#6B1724]">
                                      {draft.password}
                                    </strong>
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => toggleRevealPassword(keyId)}
                                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#1D3557] hover:underline"
                                  >
                                    {isRevealed ? (
                                      <EyeOff
                                        className="w-3.5 h-3.5"
                                        aria-hidden="true"
                                      />
                                    ) : (
                                      <Eye
                                        className="w-3.5 h-3.5"
                                        aria-hidden="true"
                                      />
                                    )}
                                    <span>
                                      {isRevealed ? 'Ocultar' : 'Mostrar'}
                                    </span>
                                  </button>
                                </div>

                                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                                  <input
                                    type="text"
                                    aria-label={`Correo de ${courier.nombre}`}
                                    value={draft.email}
                                    onChange={(e) =>
                                      setCourierDrafts((prev) => ({
                                        ...prev,
                                        [courier.id]: {
                                          ...draft,
                                          email: e.target.value,
                                        },
                                      }))
                                    }
                                    placeholder="Correo"
                                    className="px-2.5 py-1.5 rounded border border-slate-300 bg-white font-mono text-xs"
                                  />
                                  <input
                                    type="text"
                                    aria-label={`Teléfono de ${courier.nombre}`}
                                    value={draft.telefono}
                                    onChange={(e) =>
                                      setCourierDrafts((prev) => ({
                                        ...prev,
                                        [courier.id]: {
                                          ...draft,
                                          telefono: e.target.value,
                                        },
                                      }))
                                    }
                                    placeholder="WhatsApp"
                                    className="px-2.5 py-1.5 rounded border border-slate-300 bg-white font-mono text-xs"
                                  />
                                  <input
                                    type={isRevealed ? 'text' : 'password'}
                                    aria-label={`Contraseña de ${courier.nombre}`}
                                    value={draft.password}
                                    onChange={(e) =>
                                      setCourierDrafts((prev) => ({
                                        ...prev,
                                        [courier.id]: {
                                          ...draft,
                                          password: e.target.value,
                                        },
                                      }))
                                    }
                                    placeholder="Contraseña"
                                    className="px-2.5 py-1.5 rounded border border-slate-300 bg-white font-mono text-xs font-bold text-[#6B1724]"
                                  />
                                </div>

                                <div className="flex flex-wrap items-center gap-2">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const nextPass =
                                        generateReadablePassword('Ruta');
                                      setRevealedPasswords((prev) => ({
                                        ...prev,
                                        [keyId]: true,
                                      }));
                                      setCourierDrafts((prev) => ({
                                        ...prev,
                                        [courier.id]: {
                                          ...draft,
                                          password: nextPass,
                                        },
                                      }));
                                    }}
                                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-300 bg-white hover:bg-slate-100 font-semibold text-[#1D3557]"
                                  >
                                    <Sparkles
                                      className="w-3 h-3 text-[#6B1724]"
                                      aria-hidden="true"
                                    />
                                    <span>Generar</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      const nextPass = draft.password.trim();
                                      if (!nextPass) {
                                        notify(
                                          'Ingresa o genera una contraseña antes de guardar.',
                                        );
                                        return;
                                      }
                                      const nextEmail = (
                                        draft.email.trim() || courier.email
                                      ).toLowerCase();
                                      const nextPhone =
                                        draft.telefono.trim() || courier.telefono;
                                      const res =
                                        await onAdminUpdateCourierCredentials?.(
                                          courier.id,
                                          {
                                            email: nextEmail,
                                            telefono: nextPhone,
                                            password: nextPass,
                                          },
                                        );
                                      if (res && res.ok === false) {
                                        notify(
                                          res.error ||
                                            'No se pudieron guardar las credenciales del mandadero en SQLite.',
                                        );
                                        return;
                                      }
                                      const finalPass =
                                        res?.tempPassword || nextPass;
                                      setCourierDrafts((prev) => ({
                                        ...prev,
                                        [courier.id]: {
                                          email: nextEmail,
                                          telefono: nextPhone,
                                          password: finalPass,
                                        },
                                      }));
                                      setRevealedPasswords((prev) => ({
                                        ...prev,
                                        [keyId]: true,
                                      }));
                                      notify(
                                        `Credenciales de mandadero "${courier.nombre}" guardadas en SQLite (${nextEmail} / ${finalPass}).`,
                                      );
                                    }}
                                    className="px-2.5 py-1 rounded bg-[#1D3557] hover:bg-[#162944] text-white font-semibold"
                                  >
                                    Guardar clave
                                  </button>
                                  {waHref && (
                                    <a
                                      href={waHref}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-[#1B4332]/30 bg-emerald-50 hover:bg-emerald-100 font-semibold text-[#1B4332]"
                                    >
                                      <MessageCircle
                                        className="w-3 h-3"
                                        aria-hidden="true"
                                      />
                                      <span>Enviar por WhatsApp</span>
                                    </a>
                                  )}
                                </div>
                              </div>
                            )}
                          </div>
                        );
                      })()}

                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span
                          className={`px-2.5 py-1 rounded-md font-semibold border ${
                            courier.docsVerified
                              ? 'bg-emerald-50 text-[#1B4332] border-[#1B4332]/25'
                              : 'bg-slate-100 text-slate-500 border-slate-200'
                          }`}
                        >
                          {courier.docsVerified
                            ? '✓ Documentos verificados'
                            : 'Documentos sin verificar'}
                        </span>
                        <span
                          className={`px-2.5 py-1 rounded-md font-semibold border ${
                            courier.bankVerified
                              ? 'bg-emerald-50 text-[#1B4332] border-[#1B4332]/25'
                              : 'bg-slate-100 text-slate-500 border-slate-200'
                          }`}
                        >
                          {courier.bankVerified
                            ? '✓ Cuenta bancaria verificada'
                            : 'Cuenta sin verificar'}
                        </span>
                      </div>

                      <div className="flex flex-wrap gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => {
                            const privateUrl =
                              typeof window !== 'undefined'
                                ? `${window.location.origin}/?acceso=mandadero`
                                : 'https://atennto.co/?acceso=mandadero';
                            if (
                              typeof navigator !== 'undefined' &&
                              navigator.clipboard
                            ) {
                              void navigator.clipboard
                                .writeText(privateUrl)
                                .catch(() => {});
                            }
                            notify(
                              `Enlace privado de acceso copiado para ${courier.nombre}: ${privateUrl}`,
                            );
                          }}
                          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#1D3557]/30 bg-white hover:bg-slate-50 text-[#1D3557] text-xs font-semibold min-h-[38px]"
                        >
                          <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Copiar enlace privado de acceso</span>
                        </button>

                        {modStatus !== 'aprobado' && (
                          <button
                            type="button"
                            onClick={async () => {
                              const res = await onApproveCourier(courier.id);
                              if (res && res.ok === false) {
                                notify(
                                  res.error ||
                                    `No se pudo aprobar a "${courier.nombre}" en SQLite.`,
                                );
                                return;
                              }
                              const privateUrl =
                                typeof window !== 'undefined'
                                  ? `${window.location.origin}/?acceso=mandadero`
                                  : 'https://atennto.co/?acceso=mandadero';
                              notify(
                                `Mandadero "${courier.nombre}" aprobado en SQLite. Usa "Copiar enlace privado de acceso" (${privateUrl}) para enviárselo por WhatsApp.`,
                              );
                            }}
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#1B4332] hover:bg-[#2D6A4F] text-white text-xs font-semibold min-h-[38px]"
                          >
                            <UserCheck className="w-4 h-4" aria-hidden="true" />
                            <span>Aprobar mandadero</span>
                          </button>
                        )}

                        {(!courier.docsVerified || !courier.bankVerified) && (
                          <button
                            type="button"
                            onClick={async () => {
                              const res = await onVerifyCourierDocsAndBank(courier.id);
                              if (res && res.ok === false) {
                                notify(
                                  res.error ||
                                    `No se pudo verificar documentación de "${courier.nombre}" en SQLite.`,
                                );
                                return;
                              }
                              notify(
                                `Documentos y cuenta bancaria de "${courier.nombre}" verificados en SQLite.`,
                              );
                            }}
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#1D3557] hover:bg-[#162944] text-white text-xs font-semibold min-h-[38px]"
                          >
                            <ShieldCheck
                              className="w-4 h-4"
                              aria-hidden="true"
                            />
                            <span>Verificar documentos y banco</span>
                          </button>
                        )}

                        {modStatus !== 'desactivado' ? (
                          <button
                            type="button"
                            onClick={async () => {
                              const res = await onToggleCourierNetworkStatus(
                                courier.id,
                                false,
                              );
                              if (res && res.ok === false) {
                                notify(
                                  res.error ||
                                    `No se pudo desactivar a "${courier.nombre}" en SQLite.`,
                                );
                                return;
                              }
                              notify(
                                `Mandadero "${courier.nombre}" desactivado de la red.`,
                              );
                            }}
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#6B1724]/30 text-[#6B1724] hover:bg-rose-50 text-xs font-semibold min-h-[38px]"
                          >
                            <UserX className="w-4 h-4" aria-hidden="true" />
                            <span>Desactivar de la red</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={async () => {
                              const res = await onToggleCourierNetworkStatus(
                                courier.id,
                                true,
                              );
                              if (res && res.ok === false) {
                                notify(
                                  res.error ||
                                    `No se pudo reactivar a "${courier.nombre}" en SQLite.`,
                                );
                                return;
                              }
                              notify(
                                `Mandadero "${courier.nombre}" reactivado en la red.`,
                              );
                            }}
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#1B4332]/30 text-[#1B4332] hover:bg-emerald-50 text-xs font-semibold min-h-[38px]"
                          >
                            <RefreshCw className="w-4 h-4" aria-hidden="true" />
                            <span>Reactivar mandadero</span>
                          </button>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            </div>

            {/* Submódulo Compradores con Historial de Pedidos */}
            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-lg font-bold text-[#1D3557]">
                    2. Usuarios Compradores e Historial de Pedidos (
                    {buyers.length})
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-600">
                    Consulta vecinos registrados en el Carriel, su vereda de
                    entrega y las compras realizadas.
                  </p>
                </div>

                <div className="relative w-full sm:w-72">
                  <Search
                    className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2"
                    aria-hidden="true"
                  />
                  <input
                    type="search"
                    value={buyerSearch}
                    onChange={(e) => setBuyerSearch(e.target.value)}
                    placeholder="Buscar comprador o vereda..."
                    className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-300 text-xs sm:text-sm bg-[#F8F9FA]"
                  />
                </div>
              </div>

              {filteredBuyers.length === 0 ? (
                <p className="text-xs sm:text-sm text-slate-500 py-6 text-center">
                  No se encontraron compradores con ese criterio.
                </p>
              ) : (
                <div className="divide-y divide-slate-200 border border-slate-200 rounded-xl overflow-hidden">
                  {filteredBuyers.map((buyer) => {
                    const buyerPhoneDigits = buyer.whatsapp.replace(/\D/g, '');
                    const buyerOrders = orders.filter(
                      (o) =>
                        o.buyerId === buyer.id ||
                        o.customerPhone.replace(/\D/g, '') === buyerPhoneDigits,
                    );
                    const totalSpent = buyerOrders.reduce(
                      (acc, o) => acc + o.totalAmount,
                      0,
                    );
                    const isExpanded = expandedBuyerId === buyer.id;

                    return (
                      <div key={buyer.id} className="p-4 space-y-3">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                          <div className="space-y-1">
                            <h3 className="font-display text-sm sm:text-base font-bold text-[#1D3557]">
                              {buyer.nombre}
                            </h3>
                            <p className="text-xs text-slate-600">
                              WhatsApp: {formatContactDisplay(buyer.whatsapp)}
                              {buyer.email ? ` · ${buyer.email}` : ''} ·{' '}
                              <strong>{buyer.vereda}</strong>
                            </p>
                            <p className="text-xs text-slate-500">
                              Dirección: {buyer.direccion}
                            </p>
                          </div>

                          <div className="flex flex-wrap items-center gap-3 shrink-0">
                            <div className="text-left sm:text-right text-xs font-mono tabular-nums">
                              <p className="font-bold text-[#1D3557]">
                                {buyerOrders.length} pedido(s)
                              </p>
                              <p className="text-[#1B4332] font-semibold">
                                {formatCop(totalSpent)}
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() =>
                                setExpandedBuyerId(isExpanded ? null : buyer.id)
                              }
                              className="px-3 py-1.5 rounded-lg border border-slate-300 bg-[#F8F9FA] hover:bg-slate-100 text-xs font-semibold text-[#1D3557]"
                            >
                              {isExpanded
                                ? 'Ocultar historial'
                                : 'Ver historial'}
                            </button>
                          </div>
                        </div>

                        {(() => {
                          const keyId = `buyer:${buyer.id}`;
                          const isPanelOpen = !!openCredentialPanels[keyId];
                          const isRevealed =
                            revealedPasswords[keyId] ?? isPanelOpen;
                          const draft = buyerDrafts[buyer.id] ?? {
                            email: buyer.email ?? '',
                            whatsapp: buyer.whatsapp,
                            password: buyer.password,
                          };
                          const waHref = buildWhatsAppRecoveryHref(
                            draft.whatsapp,
                            `Hola ${buyer.nombre}, desde Soporte ATENNTO te compartimos tus datos de acceso como Comprador:\nUsuario: ${draft.email || draft.whatsapp}\nContraseña: ${draft.password}`,
                          );

                          return (
                            <div className="bg-[#F8F9FA] border border-slate-200 rounded-lg p-3 space-y-2.5 text-xs">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <span className="font-bold text-[#1D3557] inline-flex items-center gap-1.5">
                                  <KeyRound
                                    className="w-3.5 h-3.5 text-[#6B1724]"
                                    aria-hidden="true"
                                  />
                                  <span>
                                    Credenciales de acceso (
                                    {draft.email || draft.whatsapp})
                                  </span>
                                </span>

                                <div className="flex flex-wrap items-center gap-2">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const nextOpen = !isPanelOpen;
                                      setOpenCredentialPanels((prev) => ({
                                        ...prev,
                                        [keyId]: nextOpen,
                                      }));
                                      if (nextOpen) {
                                        setRevealedPasswords((prev) => ({
                                          ...prev,
                                          [keyId]: true,
                                        }));
                                      }
                                    }}
                                    aria-expanded={isPanelOpen}
                                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md border text-[11px] font-semibold transition-colors ${
                                      isPanelOpen
                                        ? 'bg-[#6B1724] text-white border-[#6B1724]'
                                        : 'bg-white text-[#6B1724] border-[#6B1724]/30 hover:bg-rose-50'
                                    }`}
                                  >
                                    <KeyRound
                                      className="w-3 h-3"
                                      aria-hidden="true"
                                    />
                                    <span>
                                      {isPanelOpen
                                        ? 'Ocultar Credenciales'
                                        : 'Ver Credenciales'}
                                    </span>
                                  </button>

                                  <button
                                    type="button"
                                    onClick={() =>
                                      copyToClipboard(
                                        `Comprador: ${buyer.nombre}\nUsuario: ${draft.email || draft.whatsapp}\nContraseña: ${draft.password}`,
                                        `Credenciales de "${buyer.nombre}" copiadas.`,
                                      )
                                    }
                                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-300 bg-white hover:bg-slate-100 text-[11px] font-semibold text-[#1D3557]"
                                  >
                                    <Copy
                                      className="w-3 h-3"
                                      aria-hidden="true"
                                    />
                                    <span>Copiar</span>
                                  </button>
                                </div>
                              </div>

                              {isPanelOpen && (
                                <div className="space-y-2.5 pt-2 border-t border-slate-200">
                                  <div className="flex items-center justify-between gap-2">
                                    <span className="text-[11px] text-slate-600">
                                      Contraseña almacenada:{' '}
                                      <strong className="font-mono text-[#6B1724]">
                                        {draft.password}
                                      </strong>
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        toggleRevealPassword(keyId)
                                      }
                                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#1D3557] hover:underline"
                                    >
                                      {isRevealed ? (
                                        <EyeOff
                                          className="w-3.5 h-3.5"
                                          aria-hidden="true"
                                        />
                                      ) : (
                                        <Eye
                                          className="w-3.5 h-3.5"
                                          aria-hidden="true"
                                        />
                                      )}
                                      <span>
                                        {isRevealed ? 'Ocultar' : 'Mostrar'}
                                      </span>
                                    </button>
                                  </div>

                                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                                    <input
                                      type="text"
                                      aria-label={`Correo de ${buyer.nombre}`}
                                      value={draft.email}
                                      onChange={(e) =>
                                        setBuyerDrafts((prev) => ({
                                          ...prev,
                                          [buyer.id]: {
                                            ...draft,
                                            email: e.target.value,
                                          },
                                        }))
                                      }
                                      placeholder="Correo (opcional)"
                                      className="px-2.5 py-1.5 rounded border border-slate-300 bg-white font-mono text-xs"
                                    />
                                    <input
                                      type="text"
                                      aria-label={`WhatsApp de ${buyer.nombre}`}
                                      value={draft.whatsapp}
                                      onChange={(e) =>
                                        setBuyerDrafts((prev) => ({
                                          ...prev,
                                          [buyer.id]: {
                                            ...draft,
                                            whatsapp: e.target.value,
                                          },
                                        }))
                                      }
                                      placeholder="WhatsApp"
                                      className="px-2.5 py-1.5 rounded border border-slate-300 bg-white font-mono text-xs"
                                    />
                                    <input
                                      type={isRevealed ? 'text' : 'password'}
                                      aria-label={`Contraseña de ${buyer.nombre}`}
                                      value={draft.password}
                                      onChange={(e) =>
                                        setBuyerDrafts((prev) => ({
                                          ...prev,
                                          [buyer.id]: {
                                            ...draft,
                                            password: e.target.value,
                                          },
                                        }))
                                      }
                                      placeholder="Contraseña"
                                      className="px-2.5 py-1.5 rounded border border-slate-300 bg-white font-mono text-xs font-bold text-[#6B1724]"
                                    />
                                  </div>

                                  <div className="flex flex-wrap items-center gap-2">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        const nextPass =
                                          generateReadablePassword('Vecino');
                                        setRevealedPasswords((prev) => ({
                                          ...prev,
                                          [keyId]: true,
                                        }));
                                        setBuyerDrafts((prev) => ({
                                          ...prev,
                                          [buyer.id]: {
                                            ...draft,
                                            password: nextPass,
                                          },
                                        }));
                                      }}
                                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-300 bg-white hover:bg-slate-100 font-semibold text-[#1D3557]"
                                    >
                                      <Sparkles
                                        className="w-3 h-3 text-[#6B1724]"
                                        aria-hidden="true"
                                      />
                                      <span>Generar</span>
                                    </button>
                                    <button
                                      type="button"
                                      onClick={async () => {
                                        const nextPass = draft.password.trim();
                                        if (!nextPass) {
                                          notify(
                                            'Ingresa o genera una contraseña antes de guardar.',
                                          );
                                          return;
                                        }
                                        const nextEmail = draft.email
                                          .trim()
                                          .toLowerCase();
                                        const nextWa =
                                          draft.whatsapp.trim() ||
                                          buyer.whatsapp;
                                        const res =
                                          await onAdminUpdateBuyerCredentials?.(
                                            buyer.id,
                                            {
                                              email: nextEmail || undefined,
                                              whatsapp: nextWa,
                                              password: nextPass,
                                            },
                                          );
                                        if (res && res.ok === false) {
                                          notify(
                                            res.error ||
                                              'No se pudieron guardar las credenciales del comprador en SQLite.',
                                          );
                                          return;
                                        }
                                        const finalPass =
                                          res?.tempPassword || nextPass;
                                        setBuyerDrafts((prev) => ({
                                          ...prev,
                                          [buyer.id]: {
                                            email: nextEmail,
                                            whatsapp: nextWa,
                                            password: finalPass,
                                          },
                                        }));
                                        setRevealedPasswords((prev) => ({
                                          ...prev,
                                          [keyId]: true,
                                        }));
                                        notify(
                                          `Contraseña del comprador "${buyer.nombre}" guardada en SQLite (${nextEmail || nextWa} / ${finalPass}).`,
                                        );
                                      }}
                                      className="px-2.5 py-1 rounded bg-[#1D3557] hover:bg-[#162944] text-white font-semibold"
                                    >
                                      Guardar clave
                                    </button>
                                    {waHref && (
                                      <a
                                        href={waHref}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-[#1B4332]/30 bg-emerald-50 hover:bg-emerald-100 font-semibold text-[#1B4332]"
                                      >
                                        <MessageCircle
                                          className="w-3 h-3"
                                          aria-hidden="true"
                                        />
                                        <span>Enviar por WhatsApp</span>
                                      </a>
                                    )}
                                  </div>
                                </div>
                              )}
                            </div>
                          );
                        })()}

                        {isExpanded && (
                          <div className="bg-[#F8F9FA] border border-slate-200 rounded-lg p-3 space-y-2">
                            {buyerOrders.length === 0 ? (
                              <p className="text-xs text-slate-500">
                                Este comprador aún no registra órdenes en el
                                sistema.
                              </p>
                            ) : (
                              buyerOrders.map((ord) => {
                                const biz = businesses.find(
                                  (b) => b.id === ord.businessId,
                                );
                                return (
                                  <div
                                    key={ord.id}
                                    className="bg-white border border-slate-200 rounded-lg px-3 py-2 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                                  >
                                    <div>
                                      <span className="font-mono font-bold text-[#1D3557]">
                                        {ord.code}
                                      </span>{' '}
                                      · <strong>{biz?.nombre ?? 'Local'}</strong>{' '}
                                      · {ord.itemName} (x{ord.quantity})
                                      <p className="text-[11px] text-slate-500">
                                        {ord.createdAt} · Estado: {ord.status} ·{' '}
                                        {ord.paidOnDelivery ||
                                        ord.status === 'Entregado'
                                          ? 'Entregado y Pagado'
                                          : 'Pago en puerta'}
                                      </p>
                                    </div>
                                    <div className="flex items-center gap-2 shrink-0">
                                      <span className="font-mono font-bold text-[#1B4332] tabular-nums">
                                        {formatCop(ord.totalAmount)}
                                      </span>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          onInspectOrderTracker(ord.id)
                                        }
                                        className="px-2.5 py-1 rounded border border-slate-300 text-[11px] font-semibold text-[#1D3557] hover:bg-slate-100"
                                      >
                                        Rastrear
                                      </button>
                                    </div>
                                  </div>
                                );
                              })
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Submódulo 3: Cuentas de Comerciantes, Recuperación y Despliegue de Lanzamiento */}
            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-lg font-bold text-[#1D3557]">
                    3. Cuentas de Comerciantes, Recuperación y Lanzamiento (
                    {owners.length})
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-600">
                    Consulta, restablece o entrega contraseñas a comerciantes
                    para soporte o despliegue inicial de los comercios
                    precargados en Cisneros.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {sharedBusinessesCount > 0 && onAdminGenerateLaunchOwners && (
                    <button
                      type="button"
                      onClick={async () => {
                        const rawResult = await Promise.resolve(
                          onAdminGenerateLaunchOwners(),
                        );
                        if (typeof rawResult === 'number') {
                          if (rawResult > 0) {
                            setOwnerLimit((prev) => Math.max(prev, 50));
                            notify(
                              `Se generaron y sincronizaron en SQLite ${rawResult} accesos individuales para los comercios precargados.`,
                            );
                          }
                          return;
                        }
                        if (!rawResult.ok) {
                          notify(
                            rawResult.error ||
                              'No se pudieron generar los accesos de lanzamiento en SQLite.',
                          );
                          return;
                        }
                        if (rawResult.count > 0) {
                          setOwnerLimit((prev) => Math.max(prev, 50));
                          setLaunchBatchSummary(rawResult.createdOwners);
                          setOwnerDrafts((prev) => {
                            const next = { ...prev };
                            rawResult.createdOwners.forEach((o) => {
                              next[o.id] = {
                                nombre: o.nombre,
                                email: o.email,
                                telefono: o.telefono,
                                password: o.password,
                              };
                            });
                            return next;
                          });
                          setRevealedPasswords((prev) => {
                            const next = { ...prev };
                            rawResult.createdOwners.forEach((o) => {
                              next[`owner:${o.id}`] = true;
                            });
                            return next;
                          });
                          setOpenCredentialPanels((prev) => {
                            const next = { ...prev };
                            rawResult.createdOwners.forEach((o) => {
                              next[`owner:${o.id}`] = true;
                            });
                            return next;
                          });
                          notify(
                            `Se generaron y guardaron en SQLite ${rawResult.count} accesos individuales con contraseña visible listos para copiar y entregar.`,
                          );
                        }
                      }}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#6B1724] hover:bg-[#58121D] text-white text-xs font-semibold min-h-[38px]"
                    >
                      <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>
                        Generar accesos individuales de lanzamiento (
                        {sharedBusinessesCount} locales)
                      </span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      const header =
                        'Local(es);Titular;Correo_Acceso;Telefono;Contrasena';
                      const lines = filteredOwners.map((owner) => {
                        const linked = (
                          ownerBusinessesMap.get(owner.id) ?? []
                        )
                          .map((b) => b.nombre)
                          .join(' | ');
                        const draftPass =
                          ownerDrafts[owner.id]?.password || owner.password;
                        return `${linked || 'Sin local'};${owner.nombre};${owner.email};${owner.telefono};${draftPass}`;
                      });
                      copyToClipboard(
                        [header, ...lines].join('\n'),
                        `Listado CSV con ${filteredOwners.length} cuenta(s) de comerciantes copiado al portapapeles.`,
                      );
                    }}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 bg-[#F8F9FA] hover:bg-slate-100 text-xs font-semibold text-[#1D3557] min-h-[38px]"
                  >
                    <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Copiar listado CSV de claves</span>
                  </button>
                </div>
              </div>

              {launchBatchSummary.length > 0 && (
                <div className="bg-emerald-50 border border-[#1B4332]/30 rounded-xl p-4 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs sm:text-sm font-bold text-[#1B4332]">
                      Claves recién generadas en SQLite ({launchBatchSummary.length}) — cópialas ahora para entregarlas:
                    </p>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          const text = launchBatchSummary
                            .map(
                              (o) =>
                                `${o.nombre} | Correo: ${o.email} | Clave: ${o.password}`,
                            )
                            .join('\n');
                          copyToClipboard(
                            text,
                            `${launchBatchSummary.length} credencial(es) recién generadas copiadas al portapapeles.`,
                          );
                        }}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#1B4332] hover:bg-[#2D6A4F] text-white text-xs font-semibold"
                      >
                        <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Copiar todas</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setLaunchBatchSummary([])}
                        className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-600 hover:bg-slate-50"
                      >
                        Ocultar resumen
                      </button>
                    </div>
                  </div>
                  <div className="max-h-48 overflow-y-auto divide-y divide-emerald-200/70 bg-white border border-emerald-200 rounded-lg">
                    {launchBatchSummary.map((o) => (
                      <div
                        key={o.id}
                        className="px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs"
                      >
                        <span className="font-semibold text-[#1D3557]">
                          {o.nombre}
                        </span>
                        <span className="font-mono text-slate-700">
                          {o.email} ·{' '}
                          <strong className="text-[#6B1724]">{o.password}</strong>
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            copyToClipboard(
                              `Titular: ${o.nombre}\nCorreo: ${o.email}\nContraseña: ${o.password}`,
                              `Credenciales de "${o.nombre}" copiadas.`,
                            )
                          }
                          className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-300 hover:bg-slate-100 text-[11px] font-semibold text-[#1D3557]"
                        >
                          <Copy className="w-3 h-3" aria-hidden="true" />
                          <span>Copiar</span>
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="relative flex-1">
                  <Search
                    className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2"
                    aria-hidden="true"
                  />
                  <input
                    type="search"
                    value={ownerSearch}
                    onChange={(e) => {
                      setOwnerSearch(e.target.value);
                      setOwnerLimit(20);
                    }}
                    placeholder="Buscar por nombre del local, titular, correo o teléfono..."
                    className="w-full pl-10 pr-4 py-2 rounded-lg border border-slate-300 text-xs sm:text-sm bg-[#F8F9FA]"
                  />
                </div>
                <span className="text-xs font-mono text-slate-500 tabular-nums shrink-0">
                  Mostrando {visibleOwners.length} de {filteredOwners.length}{' '}
                  cuenta(s)
                </span>
              </div>

              <div className="divide-y divide-slate-200 border border-slate-200 rounded-xl overflow-hidden">
                {visibleOwners.map((owner) => {
                  const linkedBusinesses =
                    ownerBusinessesMap.get(owner.id) ?? [];
                  const keyId = `owner:${owner.id}`;
                  const isPanelOpen = !!openCredentialPanels[keyId];
                  const isRevealed = revealedPasswords[keyId] ?? isPanelOpen;
                  const draft = ownerDrafts[owner.id] ?? {
                    nombre: owner.nombre,
                    email: owner.email,
                    telefono: owner.telefono,
                    password: owner.password,
                  };
                  const previewBizNames = linkedBusinesses
                    .slice(0, 3)
                    .map((b) => b.nombre)
                    .join(', ');
                  const extraBizCount = Math.max(0, linkedBusinesses.length - 3);
                  const waHref = buildWhatsAppRecoveryHref(
                    draft.telefono,
                    `Hola ${draft.nombre}, bienvenido a ATENNTO Cisneros. Tus credenciales para administrar ${linkedBusinesses[0]?.nombre || 'tu negocio'} son:\nCorreo o teléfono: ${draft.email}\nContraseña: ${draft.password}`,
                  );

                  return (
                    <div key={owner.id} className="p-4 space-y-3">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div className="space-y-0.5 min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="font-display text-sm sm:text-base font-bold text-[#1D3557]">
                              {owner.nombre}
                            </h3>
                            <span className="text-[11px] font-mono font-semibold px-2 py-0.5 rounded bg-slate-100 text-[#1D3557] border border-slate-200 tabular-nums">
                              {linkedBusinesses.length} local(es)
                            </span>
                            <span className="text-[11px] font-mono text-slate-600">
                              {draft.email} · {draft.telefono}
                            </span>
                          </div>
                          <p className="text-xs text-slate-600 truncate">
                            {linkedBusinesses.length > 0
                              ? `${previewBizNames}${extraBizCount > 0 ? ` y ${extraBizCount} más` : ''}`
                              : 'Sin locales asignados'}
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 self-start sm:self-center shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              const nextOpen = !isPanelOpen;
                              setOpenCredentialPanels((prev) => ({
                                ...prev,
                                [keyId]: nextOpen,
                              }));
                              if (nextOpen) {
                                setRevealedPasswords((prev) => ({
                                  ...prev,
                                  [keyId]: true,
                                }));
                              }
                            }}
                            aria-expanded={isPanelOpen}
                            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold transition-colors ${
                              isPanelOpen
                                ? 'bg-[#6B1724] text-white border-[#6B1724]'
                                : 'bg-white text-[#6B1724] border-[#6B1724]/30 hover:bg-rose-50'
                            }`}
                          >
                            <KeyRound
                              className="w-3.5 h-3.5"
                              aria-hidden="true"
                            />
                            <span>
                              {isPanelOpen
                                ? 'Ocultar Credenciales'
                                : 'Ver Credenciales'}
                            </span>
                          </button>

                          <button
                            type="button"
                            onClick={() =>
                              copyToClipboard(
                                `Comercio(s): ${previewBizNames || owner.nombre}\nUsuario: ${draft.email} / ${draft.telefono}\nContraseña: ${draft.password}`,
                                `Credenciales de "${owner.nombre}" copiadas.`,
                              )
                            }
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-xs font-semibold text-[#1D3557]"
                          >
                            <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Copiar</span>
                          </button>
                        </div>
                      </div>

                      {isPanelOpen && (
                        <div className="bg-[#F8F9FA] border border-slate-200 rounded-lg p-3.5 space-y-2.5">
                          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                            <span className="text-slate-600">
                              Contraseña almacenada:{' '}
                              <strong className="font-mono text-[#6B1724] bg-white border border-slate-200 rounded px-2 py-0.5">
                                {draft.password}
                              </strong>
                            </span>
                            <button
                              type="button"
                              onClick={() => toggleRevealPassword(keyId)}
                              className="inline-flex items-center gap-1 font-semibold text-[#1D3557] hover:underline"
                            >
                              {isRevealed ? (
                                <EyeOff
                                  className="w-3.5 h-3.5"
                                  aria-hidden="true"
                                />
                              ) : (
                                <Eye
                                  className="w-3.5 h-3.5"
                                  aria-hidden="true"
                                />
                              )}
                              <span>
                                {isRevealed ? 'Ocultar clave' : 'Ver clave'}
                              </span>
                            </button>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-4 gap-2 text-xs">
                            <input
                              type="text"
                              aria-label={`Nombre del titular ${owner.nombre}`}
                              value={draft.nombre}
                              onChange={(e) =>
                                setOwnerDrafts((prev) => ({
                                  ...prev,
                                  [owner.id]: {
                                    ...draft,
                                    nombre: e.target.value,
                                  },
                                }))
                              }
                              placeholder="Titular"
                              className="px-2.5 py-1.5 rounded border border-slate-300 bg-white"
                            />
                            <input
                              type="text"
                              aria-label={`Correo de ${owner.nombre}`}
                              value={draft.email}
                              onChange={(e) =>
                                setOwnerDrafts((prev) => ({
                                  ...prev,
                                  [owner.id]: {
                                    ...draft,
                                    email: e.target.value,
                                  },
                                }))
                              }
                              placeholder="Correo de ingreso"
                              className="px-2.5 py-1.5 rounded border border-slate-300 bg-white font-mono"
                            />
                            <input
                              type="text"
                              aria-label={`Teléfono de ${owner.nombre}`}
                              value={draft.telefono}
                              onChange={(e) =>
                                setOwnerDrafts((prev) => ({
                                  ...prev,
                                  [owner.id]: {
                                    ...draft,
                                    telefono: e.target.value,
                                  },
                                }))
                              }
                              placeholder="Teléfono"
                              className="px-2.5 py-1.5 rounded border border-slate-300 bg-white font-mono"
                            />
                            <input
                              type={isRevealed ? 'text' : 'password'}
                              aria-label={`Contraseña de ${owner.nombre}`}
                              value={draft.password}
                              onChange={(e) =>
                                setOwnerDrafts((prev) => ({
                                  ...prev,
                                  [owner.id]: {
                                    ...draft,
                                    password: e.target.value,
                                  },
                                }))
                              }
                              placeholder="Contraseña"
                              className="px-2.5 py-1.5 rounded border border-slate-300 bg-white font-mono font-bold text-[#6B1724]"
                            />
                          </div>

                          <div className="flex flex-wrap items-center gap-2 text-xs">
                            <button
                              type="button"
                              onClick={() => {
                                const nextPass =
                                  generateReadablePassword('Cisneros');
                                setRevealedPasswords((prev) => ({
                                  ...prev,
                                  [keyId]: true,
                                }));
                                setOwnerDrafts((prev) => ({
                                  ...prev,
                                  [owner.id]: { ...draft, password: nextPass },
                                }));
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-300 bg-white hover:bg-slate-100 font-semibold text-[#1D3557]"
                            >
                              <Sparkles
                                className="w-3 h-3 text-[#6B1724]"
                                aria-hidden="true"
                              />
                              <span>Generar clave</span>
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                const nextEmail = draft.email.trim().toLowerCase();
                                const nextPass = draft.password.trim();
                                if (!nextEmail || !nextPass) {
                                  notify(
                                    'Ingresa correo y contraseña (mínimo 6 caracteres) antes de guardar.',
                                  );
                                  return;
                                }
                                const res = await onAdminUpdateOwner?.(
                                  {
                                    ...owner,
                                    nombre: draft.nombre.trim() || owner.nombre,
                                    email: nextEmail,
                                    telefono:
                                      draft.telefono.trim() || owner.telefono,
                                    password: nextPass,
                                  },
                                  linkedBusinesses[0]?.id,
                                );
                                if (res && res.ok === false) {
                                  notify(
                                    res.error ||
                                      'No se pudieron guardar las credenciales en SQLite.',
                                  );
                                  return;
                                }
                                const finalPass =
                                  res?.owner?.password || nextPass;
                                const finalEmail =
                                  res?.owner?.email || nextEmail;
                                setOwnerDrafts((prev) => ({
                                  ...prev,
                                  [owner.id]: {
                                    nombre: draft.nombre.trim() || owner.nombre,
                                    email: finalEmail,
                                    telefono:
                                      draft.telefono.trim() || owner.telefono,
                                    password: finalPass,
                                  },
                                }));
                                setRevealedPasswords((prev) => ({
                                  ...prev,
                                  [keyId]: true,
                                }));
                                notify(
                                  `Credenciales de "${finalEmail}" guardadas en SQLite (clave: ${finalPass}).`,
                                );
                              }}
                              className="px-2.5 py-1 rounded bg-[#1D3557] hover:bg-[#162944] text-white font-semibold"
                            >
                              Guardar cambios
                            </button>
                            {waHref && (
                              <a
                                href={waHref}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-[#1B4332]/30 bg-emerald-50 hover:bg-emerald-100 font-semibold text-[#1B4332]"
                              >
                                <MessageCircle
                                  className="w-3 h-3"
                                  aria-hidden="true"
                                />
                                <span>Enviar por WhatsApp</span>
                              </a>
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {visibleOwners.length < filteredOwners.length && (
                <div className="text-center pt-1">
                  <button
                    type="button"
                    onClick={() => setOwnerLimit((prev) => prev + 25)}
                    className="px-4 py-2 rounded-lg border border-slate-300 bg-[#F8F9FA] hover:bg-slate-100 text-xs font-semibold text-[#1D3557]"
                  >
                    Cargar 25 cuentas más (
                    {filteredOwners.length - visibleOwners.length} restantes)
                  </button>
                </div>
              )}
            </div>
          </section>
        )}

        {/* MÓDULO D: DESPACHOS INTELIGENTES, VOLUMEN COMERCIAL Y CONEXIÓN TECNOLÓGICA */}
        {activeTab === 'finanzas' && (
          <section className="space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-1">
                <p className="text-xs font-semibold text-[#1D3557]">
                  Volumen Comercial en Cisneros
                </p>
                <p className="font-mono text-2xl font-bold text-[#1D3557] tabular-nums">
                  {formatCop(financialSummary.totalCommercialVolume)}
                </p>
                <p className="text-xs text-slate-500 tabular-nums">
                  Locales: {formatCop(financialSummary.totalProductsVolume)} ·
                  Fletes: {formatCop(financialSummary.totalFreightVolume)}
                </p>
              </div>

              <div className="bg-rose-50/50 border border-[#6B1724]/25 rounded-xl p-5 space-y-1">
                <p className="text-xs font-semibold text-[#6B1724]">
                  Tarifas Conexión Tecnológica ATENNTO
                </p>
                <p className="font-mono text-2xl font-bold text-[#6B1724] tabular-nums">
                  {formatCop(financialSummary.totalConnectionFees)}
                </p>
                <p className="text-xs text-slate-600">
                  Acumulado generado por enrutamiento
                </p>
              </div>

              <div className="bg-emerald-50/50 border border-[#1B4332]/25 rounded-xl p-5 space-y-1">
                <p className="text-xs font-semibold text-[#1B4332]">
                  Despachos Entregados y Pagados
                </p>
                <p className="font-mono text-2xl font-bold text-[#1B4332] tabular-nums">
                  {formatCop(financialSummary.totalAvailable)}
                </p>
                <p className="text-xs text-slate-600 tabular-nums">
                  {financialSummary.settledCount} orden(es) liquidadas en puerta
                </p>
              </div>

              <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-1">
                <p className="text-xs font-semibold text-amber-800">
                  Despachos Activos en Curso
                </p>
                <p className="font-mono text-2xl font-bold text-amber-800 tabular-nums">
                  {financialSummary.activeOrdersCount}
                </p>
                <p className="text-xs text-slate-500 tabular-nums">
                  En ruta / alistamiento ({formatCop(financialSummary.totalHeldOrders)})
                </p>
              </div>
            </div>

            {/* ANALÍTICA DE DESPACHOS Y VOLUMEN COMERCIAL (RECHARTS + FILTRO POR FECHAS) */}
            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-5">
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-slate-200 pb-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <BarChart3 className="w-5 h-5 text-[#1D3557]" />
                    <h2 className="font-display text-lg font-bold text-[#1D3557]">
                      Analítica de Despachos y Volumen Comercial
                    </h2>
                  </div>
                  <p className="text-xs sm:text-sm text-slate-600">
                    Seguimiento diario del volumen comercial movilizado en
                    Cisneros, despachos liquidados contra entrega y tarifas de
                    conexión tecnológica ATENNTO.
                  </p>
                </div>

                {/* Controles de Rango de Fechas */}
                <div className="flex flex-wrap items-center gap-2">
                  <div className="inline-flex rounded-lg border border-slate-200 bg-[#F8F9FA] p-0.5">
                    {(
                      [
                        { id: '7d', label: '7 días' },
                        { id: '14d', label: '14 días' },
                        { id: '30d', label: '30 días' },
                      ] as const
                    ).map((preset) => (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => applyFinancialPreset(preset.id)}
                        className={`px-2.5 py-1.5 rounded-md text-xs font-semibold transition-colors ${
                          finRangePreset === preset.id
                            ? 'bg-[#1D3557] text-white'
                            : 'text-slate-600 hover:text-[#1D3557]'
                        }`}
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 bg-[#F8F9FA] border border-slate-200 rounded-lg px-2.5 py-1">
                    <Calendar className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                    <label className="flex items-center gap-1.5 text-xs text-slate-600">
                      <span className="font-semibold">Desde</span>
                      <input
                        type="date"
                        aria-label="Fecha inicial despachos"
                        value={finStartDate}
                        max={todayDateIso}
                        onChange={(e) => {
                          setFinRangePreset('custom');
                          setFinStartDate(e.target.value);
                        }}
                        className="bg-white border border-slate-200 rounded px-2 py-1 text-xs font-mono text-[#1D3557] focus:outline-none focus:border-[#1D3557]"
                      />
                    </label>
                    <label className="flex items-center gap-1.5 text-xs text-slate-600">
                      <span className="font-semibold">Hasta</span>
                      <input
                        type="date"
                        aria-label="Fecha final despachos"
                        value={finEndDate}
                        max={todayDateIso}
                        onChange={(e) => {
                          setFinRangePreset('custom');
                          setFinEndDate(e.target.value);
                        }}
                        className="bg-white border border-slate-200 rounded px-2 py-1 text-xs font-mono text-[#1D3557] focus:outline-none focus:border-[#1D3557]"
                      />
                    </label>
                  </div>

                  {/* Botón Exportar CSV / PDF */}
                  <div className="relative" ref={exportMenuRef}>
                    <button
                      type="button"
                      disabled={financialAnalytics.series.length === 0}
                      onClick={() => setExportMenuOpen((prev) => !prev)}
                      aria-expanded={exportMenuOpen}
                      aria-haspopup="menu"
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#1B4332] hover:bg-[#143325] disabled:bg-slate-300 disabled:cursor-not-allowed text-white text-xs font-semibold transition-colors"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Exportar Reporte</span>
                      <ChevronDown
                        className={`w-3.5 h-3.5 transition-transform ${
                          exportMenuOpen ? 'rotate-180' : ''
                        }`}
                      />
                    </button>

                    {exportMenuOpen && (
                      <div
                        role="menu"
                        className="absolute right-0 mt-1.5 w-64 bg-white border border-slate-200 rounded-xl shadow-lg z-30 py-1.5"
                      >
                        <div className="px-3 py-1.5 border-b border-slate-100">
                          <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500">
                            Reporte de despachos ATENNTO
                          </p>
                          <p className="text-[11px] font-mono text-[#1D3557] tabular-nums">
                            {financialAnalytics.startBound} →{' '}
                            {financialAnalytics.endBound}
                          </p>
                        </div>

                        <button
                          type="button"
                          role="menuitem"
                          onClick={handleExportEscrowCsv}
                          className="w-full px-3 py-2.5 text-left hover:bg-[#F8F9FA] flex items-start gap-2.5 transition-colors"
                        >
                          <FileSpreadsheet className="w-4 h-4 text-[#1B4332] shrink-0 mt-0.5" />
                          <div>
                            <p className="text-xs font-bold text-[#1D3557]">
                              Exportar a CSV (Excel)
                            </p>
                            <p className="text-[11px] text-slate-500">
                              Volumen diario y tarifas de conexión
                            </p>
                          </div>
                        </button>

                        <button
                          type="button"
                          role="menuitem"
                          onClick={handleExportEscrowPdf}
                          className="w-full px-3 py-2.5 text-left hover:bg-[#F8F9FA] flex items-start gap-2.5 transition-colors"
                        >
                          <FileText className="w-4 h-4 text-[#6B1724] shrink-0 mt-0.5" />
                          <div>
                            <p className="text-xs font-bold text-[#1D3557]">
                              Exportar a PDF (Ejecutivo)
                            </p>
                            <p className="text-[11px] text-slate-500">
                              Resumen KPI, volumen y detalle diario
                            </p>
                          </div>
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Resumen del periodo filtrado */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="bg-[#F8F9FA] border border-slate-200 rounded-lg p-3.5">
                  <p className="text-[11px] font-semibold text-slate-500">
                    Volumen del periodo ({financialAnalytics.series.length}d)
                  </p>
                  <p className="font-mono text-lg font-bold text-[#1D3557] tabular-nums mt-0.5">
                    {formatCop(financialAnalytics.periodTotalVolume)}
                  </p>
                  <p className="text-[11px] text-slate-500 tabular-nums">
                    {financialAnalytics.periodTxCount} orden(es) despachadas
                  </p>
                </div>

                <div className="bg-emerald-50/50 border border-emerald-200 rounded-lg p-3.5">
                  <p className="text-[11px] font-semibold text-[#1B4332]">
                    Entregados y Pagados
                  </p>
                  <p className="font-mono text-lg font-bold text-[#1B4332] tabular-nums mt-0.5">
                    {formatCop(financialAnalytics.periodReleased)}
                  </p>
                  <p className="text-[11px] text-emerald-800 tabular-nums">
                    {financialAnalytics.releasedPct.toFixed(1)}% tasa de cierre
                  </p>
                </div>

                <div className="bg-rose-50/60 border border-rose-200 rounded-lg p-3.5">
                  <p className="text-[11px] font-semibold text-[#6B1724]">
                    Conexión ATENNTO (Periodo)
                  </p>
                  <p className="font-mono text-lg font-bold text-[#6B1724] tabular-nums mt-0.5">
                    {formatCop(financialAnalytics.periodConnectionFees)}
                  </p>
                  <p className="text-[11px] text-[#6B1724] tabular-nums">
                    Tarifas técnicas acumuladas
                  </p>
                </div>

                <div className="bg-amber-50/60 border border-amber-200 rounded-lg p-3.5">
                  <p className="text-[11px] font-semibold text-amber-900">
                    Despachos en Curso
                  </p>
                  <p className="font-mono text-lg font-bold text-amber-800 tabular-nums mt-0.5">
                    {formatCop(financialAnalytics.periodHeld)}
                  </p>
                  <p className="text-[11px] text-amber-800">
                    Por cobrar al entregar
                  </p>
                </div>
              </div>

              {financialAnalytics.series.length === 0 ? (
                <div className="border border-dashed border-slate-300 rounded-xl p-8 text-center space-y-3 bg-[#F8F9FA]">
                  <p className="text-sm font-semibold text-[#1D3557]">
                    No hay registros de despachos en el rango de fechas
                    seleccionado.
                  </p>
                  <button
                    type="button"
                    onClick={() => applyFinancialPreset('14d')}
                    className="px-3.5 py-2 rounded-lg bg-[#1D3557] text-white text-xs font-semibold hover:bg-[#162944] transition-colors"
                  >
                    Restablecer a últimos 14 días
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
                  {/* Gráfico 1: Volumen Comercial Diario */}
                  <div className="lg:col-span-7 border border-slate-200 rounded-xl p-4 bg-[#F8F9FA]/50 flex flex-col justify-between">
                    <div className="mb-3 flex items-center justify-between gap-2">
                      <div>
                        <h3 className="text-sm font-bold text-[#1D3557]">
                          Volumen Comercial Diario en Cisneros
                        </h3>
                        <p className="text-xs text-slate-500">
                          Desglose diario en COP (Entregados y Pagados, En Curso
                          y Cancelados)
                        </p>
                      </div>
                      <span className="text-[11px] font-mono font-semibold text-slate-600 bg-white border border-slate-200 rounded px-2 py-1 tabular-nums">
                        {financialAnalytics.startBound} →{' '}
                        {financialAnalytics.endBound}
                      </span>
                    </div>

                    <div className="h-[300px] w-full min-w-0">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart
                          data={financialAnalytics.series}
                          margin={{ top: 8, right: 12, left: 4, bottom: 0 }}
                        >
                          <CartesianGrid
                            strokeDasharray="3 3"
                            stroke="#E2E8F0"
                            vertical={false}
                          />
                          <XAxis
                            dataKey="label"
                            tick={{ fontSize: 11, fill: '#475569' }}
                            tickLine={false}
                            axisLine={{ stroke: '#CBD5E1' }}
                          />
                          <YAxis
                            tickFormatter={(val: number) =>
                              val >= 1000
                                ? `$${Math.round(val / 1000)}k`
                                : `$${val}`
                            }
                            tick={{ fontSize: 11, fill: '#475569' }}
                            tickLine={false}
                            axisLine={false}
                            width={58}
                          />
                          <Tooltip
                            formatter={(value, name) => [
                              formatCop(Number(value ?? 0)),
                              String(name ?? ''),
                            ]}
                            labelFormatter={(label) =>
                              `Fecha: ${String(label ?? '')}`
                            }
                            contentStyle={{
                              backgroundColor: '#FFFFFF',
                              borderColor: '#E2E8F0',
                              borderRadius: '0.75rem',
                              fontSize: '12px',
                            }}
                          />
                          <Legend
                            wrapperStyle={{
                              fontSize: '12px',
                              paddingTop: '8px',
                            }}
                          />
                          <Bar
                            dataKey="liberado"
                            name="Entregados y Pagados"
                            stackId="escrow"
                            fill="#1B4332"
                          />
                          <Bar
                            dataKey="enCustodia"
                            name="En Curso"
                            stackId="escrow"
                            fill="#D97706"
                          />
                          <Bar
                            dataKey="enDisputa"
                            name="Cancelados"
                            stackId="escrow"
                            fill="#6B1724"
                            radius={[4, 4, 0, 0]}
                          />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  </div>

                  {/* Gráfico 2: Distribución de Cierre de Despachos */}
                  <div className="lg:col-span-5 border border-slate-200 rounded-xl p-4 bg-[#F8F9FA]/50 flex flex-col justify-between">
                    <div className="mb-2">
                      <h3 className="text-sm font-bold text-[#1D3557]">
                        Cierre de Despachos: Entregados vs. Cancelados
                      </h3>
                      <p className="text-xs text-slate-500">
                        Proporción sobre órdenes cerradas en el periodo filtrado
                      </p>
                    </div>

                    {financialAnalytics.resolvedTotal === 0 ? (
                      <div className="h-[230px] flex items-center justify-center text-xs text-slate-500 text-center px-4">
                        Aún no hay despachos cerrados en este rango de fechas.
                      </div>
                    ) : (
                      <div className="h-[230px] w-full min-w-0">
                        <ResponsiveContainer width="100%" height="100%">
                          <PieChart>
                            <Pie
                              data={financialAnalytics.pieData}
                              dataKey="value"
                              nameKey="name"
                              cx="50%"
                              cy="50%"
                              innerRadius={56}
                              outerRadius={86}
                              paddingAngle={3}
                              stroke="#FFFFFF"
                              strokeWidth={2}
                            >
                              {financialAnalytics.pieData.map((entry) => (
                                <Cell key={entry.name} fill={entry.color} />
                              ))}
                            </Pie>
                            <Tooltip
                              formatter={(value, name) => [
                                formatCop(Number(value ?? 0)),
                                String(name ?? ''),
                              ]}
                              contentStyle={{
                                backgroundColor: '#FFFFFF',
                                borderColor: '#E2E8F0',
                                borderRadius: '0.75rem',
                                fontSize: '12px',
                              }}
                            />
                          </PieChart>
                        </ResponsiveContainer>
                      </div>
                    )}

                    <div className="space-y-2 pt-2 border-t border-slate-200">
                      <div className="flex items-center justify-between text-xs">
                        <span className="flex items-center gap-2 font-semibold text-[#1B4332]">
                          <span className="w-2.5 h-2.5 rounded-sm bg-[#1B4332] inline-block" />
                          Entregados y Pagados
                        </span>
                        <span className="font-mono font-bold text-[#1D3557] tabular-nums">
                          {formatCop(financialAnalytics.periodReleased)} (
                          {financialAnalytics.releasedPct.toFixed(1)}%)
                        </span>
                      </div>
                      <div className="flex items-center justify-between text-xs">
                        <span className="flex items-center gap-2 font-semibold text-[#6B1724]">
                          <span className="w-2.5 h-2.5 rounded-sm bg-[#6B1724] inline-block" />
                          Cancelados
                        </span>
                        <span className="font-mono font-bold text-[#6B1724] tabular-nums">
                          {formatCop(financialAnalytics.periodDisputed)} (
                          {financialAnalytics.disputedPct.toFixed(1)}%)
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-lg font-bold text-[#1D3557]">
                    Monitor en Tiempo Real de Despachos Inteligentes
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-600">
                    Supervisa cada orden despachada en Cisneros y sus veredas,
                    el desglose contra entrega y la tarifa de conexión técnica
                    generada por ATENNTO.
                  </p>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {(
                    [
                      { id: 'todos', label: 'Todos' },
                      { id: 'retenido', label: 'En Curso' },
                      { id: 'liberado', label: 'Entregados y Pagados' },
                      { id: 'reembolsado', label: 'Cancelados' },
                    ] as const
                  ).map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setOrderFilter(f.id)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                        orderFilter === f.id
                          ? 'bg-[#1D3557] text-white border-[#1D3557]'
                          : 'bg-[#F8F9FA] text-slate-600 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-3">
                {filteredOrders.length === 0 ? (
                  <p className="text-sm text-slate-500 py-4 text-center">
                    No hay órdenes registradas para el filtro actual.
                  </p>
                ) : (
                  filteredOrders.map((order) => {
                    const store = businesses.find(
                      (b) => b.id === order.businessId,
                    );
                    const b = getOrderBreakdown(order);

                    return (
                      <article
                        key={order.id}
                        className="bg-[#F8F9FA] border border-slate-200 rounded-xl p-4 space-y-3"
                      >
                        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                          <div className="space-y-1">
                            <div className="flex flex-wrap items-center gap-2 text-xs">
                              <span className="font-mono font-bold px-2 py-0.5 rounded bg-[#1D3557] text-white">
                                {order.code}
                              </span>
                              <span
                                className={`font-bold px-2 py-0.5 rounded border ${
                                  order.cancelledByAdmin ||
                                  order.escrowState === 'reembolsado'
                                    ? 'bg-rose-50 text-[#6B1724] border-[#6B1724]/30'
                                    : order.status === 'Entregado' ||
                                        order.paidOnDelivery ||
                                        order.escrowState === 'liberado'
                                      ? 'bg-emerald-50 text-[#1B4332] border-[#1B4332]/25'
                                      : 'bg-amber-50 text-amber-800 border-amber-300'
                                }`}
                              >
                                {order.cancelledByAdmin ||
                                order.escrowState === 'reembolsado'
                                  ? 'Despacho Cancelado'
                                  : order.status === 'Entregado' ||
                                      order.paidOnDelivery ||
                                      order.escrowState === 'liberado'
                                    ? 'Entregado y Pagado'
                                    : 'En Curso · Pago en Puerta'}
                              </span>
                              <span className="font-semibold text-slate-600">
                                Etapa:{' '}
                                {order.cancelledByAdmin
                                  ? 'Cancelado'
                                  : order.status}
                              </span>
                            </div>
                            <h3 className="font-display text-sm sm:text-base font-bold text-[#1A1D20]">
                              {order.itemName} (x{order.quantity}) —{' '}
                              {store?.nombre ?? 'Comercio'}
                            </h3>
                            <p className="text-xs text-slate-600">
                              Cliente: <strong>{order.customerName}</strong> (
                              {order.customerPhone}) ·{' '}
                              {order.deliveryZone || 'Cisneros'} —{' '}
                              {order.customerAddress}
                            </p>
                            <p className="text-[11px] text-slate-500">
                              Pago en destino:{' '}
                              {PAYMENT_METHOD_LABELS[order.paymentMethod]}
                              {order.paymentMethod === 'contra_entrega' &&
                              order.cashGivenAmount
                                ? ` (billete ${formatCop(order.cashGivenAmount)})`
                                : ''}{' '}
                              · Mandadero:{' '}
                              {order.courierName
                                ? `${order.courierName} (${order.courierRouteStage ?? 'Pendiente'})`
                                : 'Publicado en tablero Aquí Fue'}
                            </p>
                          </div>

                          <div className="text-left md:text-right shrink-0 space-y-0.5">
                            <p className="font-mono text-lg font-bold text-[#1D3557] tabular-nums">
                              {formatCop(b.totalDoorAmount)}
                            </p>
                            <p className="text-[11px] font-mono text-slate-500 tabular-nums">
                              Local: {formatCop(b.productsSubtotal)} · Flete:{' '}
                              {formatCop(b.deliveryFee)}
                            </p>
                            <p className="text-[11px] font-mono font-bold text-[#6B1724] tabular-nums">
                              Conexión ATENNTO: {formatCop(b.connectionFee)}
                            </p>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-200">
                          {order.escrowState === 'retenido' &&
                            !order.cancelledByAdmin && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => {
                                    onAdminForceReleaseEscrow(order.id);
                                    notify(
                                      `Despacho ${order.code} marcado como Entregado y Pagado.`,
                                    );
                                  }}
                                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#1B4332] hover:bg-[#2D6A4F] text-white text-xs font-semibold min-h-[38px]"
                                >
                                  <ShieldCheck
                                    className="w-4 h-4"
                                    aria-hidden="true"
                                  />
                                  <span>Marcar Entregado y Pagado</span>
                                </button>

                                <button
                                  type="button"
                                  onClick={() => {
                                    onAdminCancelAndRefundOrder(order.id);
                                    notify(
                                      `Despacho ${order.code} cancelado desde Torre de Control.`,
                                    );
                                  }}
                                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#6B1724] hover:bg-[#58121D] text-white text-xs font-semibold min-h-[38px]"
                                >
                                  <ShieldAlert
                                    className="w-4 h-4"
                                    aria-hidden="true"
                                  />
                                  <span>Cancelar despacho</span>
                                </button>
                              </>
                            )}

                        <button
                          type="button"
                          onClick={() => onInspectOrderTracker(order.id)}
                          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white hover:bg-slate-100 border border-slate-300 text-xs font-semibold text-[#1D3557] min-h-[38px]"
                        >
                          <span>Ver rastreador</span>
                        </button>
                      </div>
                    </article>
                  );
                }))}
              </div>
            </div>
          </section>
        )}

        {/* MÓDULO E: GESTIÓN DE REPUTACIÓN Y SELLOS DE COCO */}
        {activeTab === 'reputacion' && (
          <section className="space-y-4">
            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-lg font-bold text-[#1D3557]">
                    Auditoría de Reputación y Sellos de Tinta de COCO
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-600">
                    Revisa calificaciones reportadas y anula votos injustos o
                    malintencionados recalculando el promedio al instante.
                  </p>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {(
                    [
                      { id: 'todos', label: 'Todos' },
                      { id: 'activos', label: 'Válidos' },
                      { id: 'anulados', label: 'Anulados por auditoría' },
                    ] as const
                  ).map((rf) => (
                    <button
                      key={rf.id}
                      type="button"
                      onClick={() => setRatingFilter(rf.id)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                        ratingFilter === rf.id
                          ? 'bg-[#6B1724] text-white border-[#6B1724]'
                          : 'bg-[#F8F9FA] text-slate-600 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      {rf.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="relative">
                <Search
                  className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={ratingSearch}
                  onChange={(e) => setRatingSearch(e.target.value)}
                  placeholder="Buscar por comercio, cliente o comentario..."
                  className="w-full pl-10 pr-4 py-2.5 rounded-lg border border-slate-300 text-sm bg-[#F8F9FA]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filteredRatings.map((rat) => {
                const biz = businesses.find((b) => b.id === rat.businessId);
                const stats = getBusinessAttentionStats(
                  rat.businessId,
                  ratings,
                );

                return (
                  <article
                    key={rat.id}
                    className={`border rounded-xl p-4 sm:p-5 flex items-start gap-4 transition-colors ${
                      rat.hiddenByAdmin
                        ? 'bg-rose-50/40 border-[#6B1724]/30 opacity-85'
                        : 'bg-white border-slate-200'
                    }`}
                  >
                    <CocoRubberStamp score={rat.score} size="sm" />

                    <div className="flex-1 min-w-0 space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h3 className="font-display text-sm sm:text-base font-bold text-[#1D3557] truncate">
                          {biz?.nombre ?? 'Comercio'}
                        </h3>
                        <span
                          className={`text-[11px] font-bold px-2 py-0.5 rounded border ${
                            rat.hiddenByAdmin
                              ? 'bg-rose-100 text-[#6B1724] border-[#6B1724]/30'
                              : 'bg-emerald-50 text-[#1B4332] border-[#1B4332]/25'
                          }`}
                        >
                          {rat.hiddenByAdmin
                            ? 'Anulado en auditoría'
                            : 'Válido en promedio'}
                        </span>
                      </div>

                      <p className="text-xs text-slate-600">
                        Cliente: <strong>{rat.customerName}</strong> ·{' '}
                        {rat.createdAt}
                      </p>

                      {rat.comment && (
                        <p className="text-xs text-slate-700 italic">
                          “{rat.comment}”
                        </p>
                      )}

                      <p className="text-xs font-mono font-bold text-[#1B4332] tabular-nums">
                        Promedio recalculado actual del local:{' '}
                        {stats.averagePct !== null
                          ? `${stats.averagePct}% ATENNTO (${stats.count} sellos)`
                          : 'Sin sellos activos'}
                      </p>

                      <div className="pt-1 flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            onToggleRatingAudit(rat.id);
                            notify(
                              rat.hiddenByAdmin
                                ? `Sello restaurado y promedio de "${biz?.nombre ?? 'Comercio'}" recalculado.`
                                : `Sello injusto anulado y promedio de "${biz?.nombre ?? 'Comercio'}" recalculado.`,
                            );
                          }}
                          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                            rat.hiddenByAdmin
                              ? 'bg-[#1B4332] hover:bg-[#2D6A4F] text-white'
                              : 'bg-white hover:bg-rose-50 text-[#6B1724] border border-[#6B1724]/30'
                          }`}
                        >
                          <Shield className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>
                            {rat.hiddenByAdmin
                              ? 'Restaurar y recalcular'
                              : 'Anular calificación y recalcular'}
                          </span>
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          </section>
        )}

        {/* MÓDULO SISTEMA -> LOGS DE AUDITORÍA Y RESPALDOS MAESTROS */}
        {activeTab === 'auditoria' && (
          <div className="space-y-6">
            {/* Barra de Respaldos, Excel, Migración y Mantenimiento */}
            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
              <div>
                <h2 className="font-display text-base sm:text-lg font-bold text-[#1D3557]">
                  Respaldos Maestros, Sincronización SQLite y Excel
                </h2>
                <p className="text-xs text-slate-600">
                  Herramientas administrativas para respaldar la base de datos de Cisneros, importar hojas Excel o sincronizar registros con el servidor.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2.5">
                {onMigrateLocalMerchantsToServer && (
                  <button
                    type="button"
                    disabled={migratingToServer || isCurrentViewReadOnly}
                    onClick={async () => {
                      setMigratingToServer(true);
                      try {
                        const res = await onMigrateLocalMerchantsToServer();
                        notify(res.message);
                      } finally {
                        setMigratingToServer(false);
                      }
                    }}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#1D3557] hover:bg-[#162944] disabled:opacity-50 text-white text-xs font-semibold min-h-[42px]"
                  >
                    <Upload className="w-4 h-4" aria-hidden="true" />
                    <span>
                      {migratingToServer
                        ? 'Migrando a Servidor...'
                        : 'Migrar datos locales a Servidor'}
                    </span>
                  </button>
                )}

                {onExportMasterBackup && (
                  <button
                    type="button"
                    onClick={() => {
                      void Promise.resolve(onExportMasterBackup()).then(() =>
                        notify('Respaldo maestro JSON descargado correctamente.'),
                      );
                    }}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#1B4332] hover:bg-[#143325] text-white text-xs font-semibold min-h-[42px]"
                  >
                    <Download className="w-4 h-4" aria-hidden="true" />
                    <span>Exportar Respaldo JSON</span>
                  </button>
                )}

                {onImportMasterBackup && !isCurrentViewReadOnly && (
                  <>
                    <input
                      ref={jsonBackupInputRef}
                      type="file"
                      accept="application/json,.json"
                      className="hidden"
                      onChange={(ev: ChangeEvent<HTMLInputElement>) => {
                        const file = ev.target.files?.[0];
                        ev.target.value = '';
                        if (!file) return;
                        const reader = new FileReader();
                        reader.onload = () => {
                          const rawText =
                            typeof reader.result === 'string'
                              ? reader.result
                              : '';
                          void Promise.resolve(onImportMasterBackup(rawText)).then(
                            (res) => {
                              notify(res.message);
                            },
                          );
                        };
                        reader.onerror = () => {
                          notify('No fue posible leer el archivo JSON seleccionado.');
                        };
                        reader.readAsText(file);
                      }}
                    />
                    <button
                      type="button"
                      onClick={() => jsonBackupInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white hover:bg-slate-100 border border-slate-300 text-xs font-semibold text-[#1D3557] min-h-[42px]"
                    >
                      <Upload className="w-4 h-4" aria-hidden="true" />
                      <span>Importar JSON</span>
                    </button>
                  </>
                )}

                {onImportBusinessesFromExcel && !isCurrentViewReadOnly && (
                  <button
                    type="button"
                    onClick={() => setExcelModalOpen(true)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-50 hover:bg-emerald-100 border border-[#1B4332]/30 text-xs font-semibold text-[#1B4332] min-h-[42px]"
                  >
                    <FileSpreadsheet className="w-4 h-4" aria-hidden="true" />
                    <span>Actualizar BD (Excel)</span>
                  </button>
                )}

                {onResetOperationalHistory && !isCurrentViewReadOnly && (
                  confirmClearHistory ? (
                    <div className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-amber-50 border border-amber-300">
                      <span className="text-[11px] font-bold text-amber-900">
                        ¿Borrar historial?
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          onResetOperationalHistory();
                          setConfirmClearHistory(false);
                          notify(
                            'Historial operativo limpio: pedidos, métricas, logs, billetera y rutas GPS reiniciados a cero.',
                          );
                        }}
                        className="px-2.5 py-1 rounded-md bg-[#6B1724] text-white text-[11px] font-bold"
                      >
                        Sí, limpiar
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmClearHistory(false)}
                        className="px-2 py-1 rounded-md bg-white border border-slate-300 text-slate-700 text-[11px] font-semibold"
                      >
                        No
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmClearHistory(true)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white hover:bg-amber-50 border border-slate-300 text-xs font-semibold text-slate-700 hover:text-[#6B1724] min-h-[42px]"
                    >
                      <Trash2 className="w-4 h-4" aria-hidden="true" />
                      <span>Limpiar historial</span>
                    </button>
                  )
                )}
              </div>
            </div>

            {onSaveAuditSettings && (
              <AuditConfigSection
                auditSettings={auditSettings ?? DEFAULT_AUDIT_SETTINGS_CONFIG}
                orders={orders}
                wompiTransactions={wompiTransactions ?? []}
                onSaveAuditSettings={onSaveAuditSettings}
                onInspectOrderTracker={onInspectOrderTracker}
                onNotify={notify}
              />
            )}
            <AuditLogsPanel
              auditLogs={auditLogs}
              adminEmail={adminEmail}
              onCopyCsv={copyToClipboard}
              onNotify={notify}
            />
          </div>
        )}

        {/* MÓDULO COMERCIOS -> CALIBRACIÓN GPS */}
        {activeTab === 'calibracion_gps' && (
          <BusinessLocationCalibrator
            businesses={businesses}
            couriers={couriers}
            orders={orders}
            initialBusinessId={calibratingBusinessId}
            onSaveBusinessLocation={onAdminUpdateBusiness}
            onNotify={notify}
          />
        )}

        {/* MÓDULO LOGÍSTICA -> ÚNICO MAPA EN VIVO + HISTORIAL GPS DE MANDADEROS */}
        {activeTab === 'mapa_gps' && (
          <div className="space-y-6">
            <ControlTowerLiveMap
              businesses={businesses}
              couriers={radarMergedCouriers}
              orders={orders}
              radarMetaByCourierId={radarMetaByCourierId}
              radarGeneratedAtColombia={radarGeneratedAtColombia}
              isRefreshingRadar={isRefreshingRadar}
              onRefreshRadar={() => {
                void refreshAdminCourierRadar();
              }}
              onUpdateCourierGps={onUpdateCourierGps}
              onInspectOrderTracker={onInspectOrderTracker}
              onInspectCourierHistory={(courierId) => {
                setHistoryCourierId(courierId);
                window.setTimeout(() => {
                  document
                    .getElementById('torre-historial-gps-mandadero')
                    ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                }, 60);
              }}
            />

            <LazyCourierGpsHistoryPanel
              couriers={radarMergedCouriers}
              initialCourierId={historyCourierId}
              onNotify={notify}
            />
          </div>
        )}

        {/* MÓDULO COMERCIOS -> AUDITORÍA KYB */}
        {activeTab === 'auditoria_comercios' && (
          <MerchantKybAuditPanel
            businesses={businesses}
            owners={owners}
            onApproveFormal={async (bizId, note) => {
              const res = await onApproveBusinessFormal?.(bizId, note);
              if (res && res.ok === false) {
                notify(
                  res.error ||
                    'No se pudo aprobar el comercio formal en el servidor SQLite.',
                );
                return;
              }
              notify(
                'Comercio aprobado como Negocio Formal · Sello "Empresa Registrada" activado en SQLite.',
              );
            }}
            onApproveTraditional={async (bizId, note) => {
              const res = await onApproveBusinessTraditional?.(bizId, note);
              if (res && res.ok === false) {
                notify(
                  res.error ||
                    'No se pudo aprobar el comercio tradicional en el servidor SQLite.',
                );
                return;
              }
              notify(
                'Comercio aprobado como Comercio Tradicional · Sello "Tradición de Cisneros" activado en SQLite.',
              );
            }}
            onRejectBusiness={async (bizId, reason) => {
              const res = await onRejectBusinessKyb?.(bizId, reason);
              if (res && res.ok === false) {
                notify(
                  res.error ||
                    'No se pudo rechazar la solicitud comercial en SQLite.',
                );
                return;
              }
              notify('Solicitud comercial rechazada y registrada en auditoría SQLite.');
            }}
            onSuspendBusiness={async (bizId, reason) => {
              const res = await onSuspendBusinessKyb?.(bizId, reason);
              if (res && res.ok === false) {
                notify(
                  res.error ||
                    'No se pudo suspender el comercio en SQLite.',
                );
                return;
              }
              notify('Comercio suspendido preventivamente en la red ATENNTO (SQLite).');
            }}
            onPreviewBusiness={onPreviewBusiness}
            onNotify={notify}
          />
        )}

        {/* MÓDULO LOGÍSTICA -> MANDADEROS Y SEGURIDAD */}
        {activeTab === 'seguridad_mandaderos' && (
          <CourierSecurityAuditPanel
            couriers={couriers}
            orders={orders}
            businesses={businesses}
            onCreateCourier={onAdminCreateCourier}
            onApproveAndActivateCourier={(courierId, note) =>
              onApproveCourier(courierId, note)
            }
            onRejectCourier={(courierId, note) => {
              if (onRejectCourier) {
                onRejectCourier(courierId, note);
              } else {
                onToggleCourierNetworkStatus(courierId, false);
              }
            }}
            onSuspendCourier={(courierId, note) => {
              if (onSuspendCourier) {
                onSuspendCourier(courierId, note);
              } else {
                onToggleCourierNetworkStatus(courierId, false);
              }
            }}
            onSetCourierTrustLevel={(courierId, level) =>
              onSetCourierTrustLevel?.(courierId, level)
            }
            onNotify={notify}
          />
        )}

        {/* MÓDULO FINANZAS -> PASARELA WOMPI */}
        {activeTab === 'pasarela_wompi' && wompiConfig && onSaveWompiConfig && (
          <WompiGatewayAdminTab
            config={wompiConfig}
            transactions={wompiTransactions ?? []}
            onSaveConfig={onSaveWompiConfig}
            onNotify={notify}
            readOnly={!canWriteAdminModule(rbac.permissions, 'finanzas_wompi')}
          />
        )}

        {/* MÓDULO GALERÍA PORTADA (CARRUSELES INICIO) */}
        {activeTab === 'galeria_portada' && (
          <HomeGalleryAdminTab
            settings={siteSettings}
            onSave={
              onSaveSiteSettings ??
              (async () => ({
                ok: false,
                error: 'Función de guardado multimedia no disponible.',
              }))
            }
            readOnly={false}
          />
        )}

        {/* MÓDULO BANNERS Y MULTIMEDIA (CMS) */}
        {activeTab === 'banners_multimedia' && (
          <SiteMediaAdminTab
            settings={siteSettings}
            onSave={
              onSaveSiteSettings ??
              (async () => ({
                ok: false,
                error: 'Función de guardado multimedia no disponible.',
              }))
            }
            readOnly={false}
          />
        )}

        {/* MÓDULO MARKETING -> ETIQUETAS DIARIAS */}
        {activeTab === 'etiquetas' && (
          <DailyTagsPanel
            dailyTags={dailyTags}
            businesses={businesses}
            onCreateDailyTag={onCreateDailyTag}
            onToggleDailyTagActive={onToggleDailyTagActive}
            onRenewDailyTagForToday={onRenewDailyTagForToday}
            onDeleteDailyTag={onDeleteDailyTag}
            onAssignTagToBusinesses={onAssignTagToBusinesses}
            onNotify={notify}
          />
        )}

        {/* MÓDULO MARKETING -> NOTIFICACIONES PUSH */}
        {activeTab === 'notificaciones_push' && onSendGlobalBroadcast && (
          <PushNotificationsControlPanel
            owners={owners}
            businesses={businesses}
            couriers={couriers}
            pushRegistry={pushRegistry}
            currentBrowserPermission={notificationPermission}
            globalBroadcasts={globalBroadcasts}
            onSendGlobalBroadcast={onSendGlobalBroadcast}
            onUnpinGlobalBroadcast={onUnpinGlobalBroadcast}
            onNotify={notify}
          />
        )}

        {/* MÓDULO SISTEMA -> EQUIPO Y PERMISOS RBAC */}
        {activeTab === 'seguridad_torre' &&
          adminAuth &&
          onUpdateCurrentAdminPassword &&
          onCreateAdminProfile &&
          onToggleAdminProfileActive &&
          onResetAdminProfilePassword &&
          onDeleteAdminProfile && (
            <ControlTowerSecurityTab
              adminName={adminName}
              adminEmail={adminEmail}
              adminAuth={adminAuth}
              onUpdateCurrentAdminPassword={onUpdateCurrentAdminPassword}
              onCreateAdminProfile={onCreateAdminProfile}
              onUpdateAdminProfilePermissions={onUpdateAdminProfilePermissions}
              onToggleAdminProfileActive={onToggleAdminProfileActive}
              onResetAdminProfilePassword={onResetAdminProfilePassword}
              onDeleteAdminProfile={onDeleteAdminProfile}
              onNotify={notify}
            />
          )}

        {/* MÓDULO SISTEMA -> CUMPLIMIENTO LEGAL (SOLO LECTURA SQLITE: PQRS Y HABEAS DATA) */}
        {activeTab === 'contexto_coco' && (
          <CocoContextAdminTab onNotify={notify} />
        )}

        {activeTab === 'cumplimiento_legal' && <ComplianceReadOnlyTab />}
        </div>
      </div>

      {/* Modal: "Editar Todo como Superadmin" (Control Total de Portada, Logo, Productos, Textos, GPS y Enlaces) */}
      {editingBiz && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="admin-edit-biz-title"
          className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/55 backdrop-blur-[2px]"
          onClick={() => setEditingBiz(null)}
        >
          <form
            onSubmit={handleSaveAdminEdit}
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-2xl border border-slate-200 max-w-3xl w-full max-h-[90dvh] overflow-y-auto p-6 sm:p-7 space-y-5 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-3">
              <div>
                <p className="text-xs font-bold text-[#6B1724]">
                  🛡️ Edición Total Torre de Control ATENNTO
                </p>
                <h2
                  id="admin-edit-biz-title"
                  className="font-display text-xl font-bold text-[#1D3557]"
                >
                  Editar Todo como Superadmin: {editingBiz.nombre}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setEditingBiz(null)}
                aria-label="Cerrar editor"
                className="p-2 rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-100"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            {/* 0. Acceso, Usuario y Contraseña del Comerciante (Recuperación y Lanzamiento) */}
            {(() => {
              const linkedOwner = ownerMap.get(editingBiz.ownerId);
              const sharedCount =
                ownerBusinessesMap.get(editingBiz.ownerId)?.length ?? 0;
              const isSharedAccount =
                !linkedOwner ||
                sharedCount > 1 ||
                editingBiz.ownerId === 'owner-julian' ||
                editingBiz.ownerId === 'owner-andres';
              const waRecoveryHref = buildWhatsAppRecoveryHref(
                editOwnerTelefono || editTelefono,
                `Hola ${editOwnerNombre || editingBiz.nombre}, desde Torre de Control ATENNTO te entregamos las credenciales para administrar "${editNombre || editingBiz.nombre}":\nCorreo o teléfono: ${editOwnerEmail}\nContraseña: ${editOwnerPassword}`,
              );

              return (
                <div className="bg-[#F8F9FA] border border-[#1D3557]/20 rounded-xl p-4 space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <p className="text-xs font-bold text-[#1D3557] flex items-center gap-1.5">
                        <KeyRound
                          className="w-4 h-4 text-[#6B1724]"
                          aria-hidden="true"
                        />
                        <span>
                          Acceso, Usuario y Contraseña del Comerciante
                        </span>
                      </p>
                      <p className="text-[11px] text-slate-600 mt-0.5">
                        {linkedOwner
                          ? isSharedAccount
                            ? `Cuenta compartida con ${sharedCount} locales (${linkedOwner.email}). Si vas a entregar este perfil al dueño, crea su acceso propio en 1 clic.`
                            : `Acceso individual exclusivo asignado a este negocio (${linkedOwner.email}).`
                          : 'Este comercio no tiene cuenta asignada todavía. Crea sus credenciales aquí.'}
                      </p>
                    </div>

                    {isSharedAccount && onAdminAssignIndividualOwner && (
                      <button
                        type="button"
                        onClick={handleAssignDedicatedOwnerInModal}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#6B1724] hover:bg-[#58121D] text-white text-xs font-semibold shrink-0"
                      >
                        <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Crear acceso propio para este local</span>
                      </button>
                    )}
                  </div>

                  {modalSaveError && (
                    <div
                      role="alert"
                      className="bg-rose-50 border border-[#6B1724]/30 text-[#6B1724] rounded-lg px-3 py-2 text-xs font-semibold"
                    >
                      {modalSaveError}
                    </div>
                  )}

                  {modalSaveError && (
                    <div
                      role="alert"
                      className="bg-rose-50 border border-[#6B1724]/30 text-[#6B1724] rounded-lg px-3 py-2 text-xs font-semibold"
                    >
                      {modalSaveError}
                    </div>
                  )}

                  {modalCredNotice && (
                    <div className="bg-emerald-50 border border-[#1B4332]/25 text-[#1B4332] rounded-lg px-3 py-2 text-xs font-semibold">
                      {modalCredNotice}
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label className="block text-[11px] font-semibold text-[#1D3557]">
                        Titular / Administrador de la cuenta
                      </label>
                      <input
                        type="text"
                        value={editOwnerNombre}
                        onChange={(e) => setEditOwnerNombre(e.target.value)}
                        className="w-full px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs"
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="block text-[11px] font-semibold text-[#1D3557]">
                        Correo / Usuario de acceso
                      </label>
                      <input
                        type="text"
                        value={editOwnerEmail}
                        onChange={(e) => setEditOwnerEmail(e.target.value)}
                        className="w-full px-3 py-1.5 rounded-lg border border-slate-300 bg-white font-mono text-xs"
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="block text-[11px] font-semibold text-[#1D3557]">
                        Teléfono / WhatsApp de ingreso
                      </label>
                      <input
                        type="text"
                        value={editOwnerTelefono}
                        onChange={(e) => setEditOwnerTelefono(e.target.value)}
                        className="w-full px-3 py-1.5 rounded-lg border border-slate-300 bg-white font-mono text-xs"
                      />
                    </div>

                    <div className="space-y-1">
                      <div className="flex items-center justify-between">
                        <label className="block text-[11px] font-semibold text-[#1D3557]">
                          Contraseña actual / nueva
                        </label>
                        <button
                          type="button"
                          onClick={() =>
                            setShowModalOwnerPassword((prev) => !prev)
                          }
                          className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#1D3557] hover:underline"
                        >
                          {showModalOwnerPassword ? (
                            <EyeOff className="w-3 h-3" aria-hidden="true" />
                          ) : (
                            <Eye className="w-3 h-3" aria-hidden="true" />
                          )}
                          <span>
                            {showModalOwnerPassword ? 'Ocultar' : 'Mostrar'}
                          </span>
                        </button>
                      </div>
                      <input
                        type={showModalOwnerPassword ? 'text' : 'password'}
                        value={editOwnerPassword}
                        onChange={(e) => setEditOwnerPassword(e.target.value)}
                        className="w-full px-3 py-1.5 rounded-lg border border-slate-300 bg-white font-mono text-xs font-bold text-[#6B1724]"
                      />
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 pt-1 text-xs">
                    <button
                      type="button"
                      onClick={() => {
                        setEditOwnerPassword(
                          generateReadablePassword('Cisneros'),
                        );
                        setShowModalOwnerPassword(true);
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 font-semibold text-[#1D3557]"
                    >
                      <Sparkles
                        className="w-3.5 h-3.5 text-[#6B1724]"
                        aria-hidden="true"
                      />
                      <span>Generar nueva clave</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleSaveModalOwnerCredentials}
                      className="px-3 py-1.5 rounded-lg bg-[#1D3557] hover:bg-[#162944] text-white font-semibold"
                    >
                      Guardar credenciales
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        copyToClipboard(
                          `Comercio: ${editNombre || editingBiz.nombre}\nUsuario: ${editOwnerEmail} / ${editOwnerTelefono}\nContraseña: ${editOwnerPassword}`,
                          `Credenciales de "${editNombre || editingBiz.nombre}" copiadas al portapapeles.`,
                        )
                      }
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 font-semibold text-slate-700"
                    >
                      <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Copiar acceso</span>
                    </button>
                    {waRecoveryHref && (
                      <a
                        href={waRecoveryHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#1B4332]/30 bg-emerald-50 hover:bg-emerald-100 font-semibold text-[#1B4332]"
                      >
                        <MessageCircle
                          className="w-3.5 h-3.5"
                          aria-hidden="true"
                        />
                        <span>Enviar clave por WhatsApp</span>
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        void copyBusinessDirectUrl(editingBiz).then((res) => {
                          notify(
                            res.ok
                              ? `Enlace directo (?comercio=${editingBiz.id}) copiado al portapapeles.`
                              : `Enlace directo: ${res.url}`,
                          );
                        });
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 font-semibold text-[#1D3557]"
                    >
                      <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Copiar enlace ficha</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        void downloadBusinessQrPng({
                          id: editingBiz.id,
                          nombre: editNombre || editingBiz.nombre,
                          sector: editSector || editingBiz.sector,
                        }).then(() => {
                          notify(
                            `QR PNG descargado para "${editNombre || editingBiz.nombre}".`,
                          );
                        });
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#1B4332] hover:bg-[#143326] text-white font-semibold"
                    >
                      <QrCode className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Descargar QR PNG</span>
                    </button>
                  </div>
                </div>
              );
            })()}

            {/* 1. Control total de Portada y Logo */}
            <div className="bg-[#F8F9FA] border border-slate-200 rounded-xl p-4 space-y-4">
              <p className="text-xs font-bold text-[#1D3557] flex items-center gap-1.5">
                <ImageIcon className="w-4 h-4 text-[#6B1724]" aria-hidden="true" />
                <span>Portada Principal y Logo del Negocio</span>
              </p>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* Portada */}
                <div className="bg-white border border-slate-200 rounded-lg p-3 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-[#1D3557]">
                      Foto de Portada
                    </span>
                    {editFoto && (
                      <button
                        type="button"
                        onClick={() => setEditFoto('')}
                        className="text-[11px] font-semibold text-[#6B1724] hover:underline inline-flex items-center gap-1"
                      >
                        <Trash2 className="w-3 h-3" aria-hidden="true" />
                        <span>Borrar portada</span>
                      </button>
                    )}
                  </div>
                  <div className="h-28 rounded-lg overflow-hidden bg-slate-100 border border-slate-200">
                    <ResilientImage
                      src={editFoto}
                      alt="Portada"
                      className="w-full h-full object-cover"
                      fallbackLabel="Sin portada"
                    />
                  </div>
                  <input
                    type="text"
                    value={editFoto}
                    onChange={(e) => setEditFoto(e.target.value)}
                    placeholder="URL o ruta de portada..."
                    className="w-full px-2.5 py-1.5 rounded border border-slate-300 text-xs"
                  />
                  <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-[#1D3557] hover:bg-[#162944] text-white text-xs font-semibold cursor-pointer">
                    <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Cargar / reemplazar portada</span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleCoverFileChange}
                      className="sr-only"
                    />
                  </label>
                </div>

                {/* Logo */}
                <div className="bg-white border border-slate-200 rounded-lg p-3 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-[#1D3557]">
                      Logo del Negocio
                    </span>
                    {editLogo && (
                      <button
                        type="button"
                        onClick={() => setEditLogo('')}
                        className="text-[11px] font-semibold text-[#6B1724] hover:underline inline-flex items-center gap-1"
                      >
                        <Trash2 className="w-3 h-3" aria-hidden="true" />
                        <span>Borrar logo</span>
                      </button>
                    )}
                  </div>
                  <div className="h-28 rounded-lg overflow-hidden bg-slate-100 border border-slate-200 flex items-center justify-center">
                    <ResilientImage
                      src={editLogo || editFoto}
                      alt="Logo"
                      className="h-full w-28 object-cover"
                      fallbackLabel="Sin logo"
                    />
                  </div>
                  <input
                    type="text"
                    value={editLogo}
                    onChange={(e) => setEditLogo(e.target.value)}
                    placeholder="URL o ruta de logo (opcional)..."
                    className="w-full px-2.5 py-1.5 rounded border border-slate-300 text-xs"
                  />
                  <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-[#1B4332] hover:bg-[#2D6A4F] text-white text-xs font-semibold cursor-pointer">
                    <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Cargar / reemplazar logo</span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleLogoFileChange}
                      className="sr-only"
                    />
                  </label>
                </div>
              </div>
            </div>

            {/* 2. Datos Generales, Plan, GPS y Redes */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div className="space-y-1">
                <label className="block text-xs font-semibold text-[#1D3557]">
                  Nombre del local
                </label>
                <input
                  type="text"
                  value={editNombre}
                  onChange={(e) => setEditNombre(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                />
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-semibold text-[#1D3557]">
                  Plan asignado (1 clic)
                </label>
                <select
                  value={editPlan}
                  onChange={(e) => setEditPlan(e.target.value as BusinessPlan)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
                >
                  <option value="vecino">Vecino</option>
                  <option value="parcero">Parcero</option>
                  <option value="socio">Socio</option>
                  <option value="padrino">Padrino</option>
                </select>
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-semibold text-[#1D3557]">
                  Sector
                </label>
                <select
                  value={editSector}
                  onChange={(e) => setEditSector(e.target.value as MacroSector)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
                >
                  {MACRO_SECTORS.filter((s) => s.id !== 'Todos').map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-semibold text-[#1D3557]">
                  Categoría específica
                </label>
                <input
                  type="text"
                  value={editCategoria}
                  onChange={(e) => setEditCategoria(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                />
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-semibold text-[#1D3557]">
                  Teléfono / WhatsApp
                </label>
                <input
                  type="text"
                  value={editTelefono}
                  onChange={(e) => setEditTelefono(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                />
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-semibold text-[#1D3557]">
                  Horario
                </label>
                <input
                  type="text"
                  value={editHorario}
                  onChange={(e) => setEditHorario(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                />
              </div>

              <div className="sm:col-span-2 space-y-1">
                <label className="block text-xs font-semibold text-[#1D3557]">
                  Dirección física
                </label>
                <input
                  type="text"
                  value={editDireccion}
                  onChange={(e) => setEditDireccion(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                />
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-semibold text-[#1D3557] inline-flex items-center gap-1">
                  <MapPin
                    className="w-3.5 h-3.5 text-[#6B1724]"
                    aria-hidden="true"
                  />
                  <span>Enlace GPS / Google Maps</span>
                </label>
                <input
                  type="url"
                  value={editMapsUrl}
                  onChange={(e) => setEditMapsUrl(e.target.value)}
                  placeholder="https://maps.app.goo.gl/..."
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                />
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-semibold text-[#1D3557]">
                  Coordenadas GPS / Búsqueda Maps
                </label>
                <input
                  type="text"
                  value={editMapsQuery}
                  onChange={(e) => setEditMapsQuery(e.target.value)}
                  placeholder="6.5389,-75.0879"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                />
              </div>

              <div className="sm:col-span-2 bg-[#F8F9FA] border border-slate-200 rounded-xl p-3.5 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold text-[#1D3557] inline-flex items-center gap-1.5">
                    <LocateFixed className="w-3.5 h-3.5 text-[#1B4332]" aria-hidden="true" />
                    <span>Coordenadas GPS exactas (Mapa Leaflet y Rutas)</span>
                  </span>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setEditLat(String(CISNEROS_CENTER_COORDS.lat));
                        setEditLng(String(CISNEROS_CENTER_COORDS.lng));
                      }}
                      className="px-2.5 py-1 rounded border border-slate-300 bg-white hover:bg-slate-100 text-[11px] font-semibold text-[#1D3557]"
                    >
                      Base Cisneros
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (
                          typeof navigator === 'undefined' ||
                          !navigator.geolocation
                        ) {
                          return;
                        }
                        navigator.geolocation.getCurrentPosition(
                          (pos) => {
                            setEditLat(pos.coords.latitude.toFixed(6));
                            setEditLng(pos.coords.longitude.toFixed(6));
                          },
                          () => {
                            notify(
                              'No se pudo obtener GPS (señal débil o permiso denegado). Puedes mover el pin manualmente.',
                            );
                          },
                          {
                            enableHighAccuracy: true,
                            timeout: 6500,
                            maximumAge: 45000,
                          },
                        );
                      }}
                      className="px-2.5 py-1 rounded bg-[#1B4332] hover:bg-[#143325] text-white text-[11px] font-semibold"
                    >
                      Capturar GPS actual
                    </button>
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="block text-[11px] font-semibold text-[#1D3557]">
                      Latitud GPS
                    </label>
                    <input
                      type="number"
                      step="0.000001"
                      value={editLat}
                      onChange={(e) => setEditLat(e.target.value)}
                      className="w-full px-3 py-1.5 rounded-lg border border-slate-300 bg-white font-mono text-xs tabular-nums"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="block text-[11px] font-semibold text-[#1D3557]">
                      Longitud GPS
                    </label>
                    <input
                      type="number"
                      step="0.000001"
                      value={editLng}
                      onChange={(e) => setEditLng(e.target.value)}
                      className="w-full px-3 py-1.5 rounded-lg border border-slate-300 bg-white font-mono text-xs tabular-nums"
                    />
                  </div>
                </div>
                <LazyCheckoutLocationMap
                  lat={parseCoordinateDraftInput(
                    editLat,
                    CISNEROS_CENTER_COORDS.lat,
                    'lat',
                  )}
                  lng={parseCoordinateDraftInput(
                    editLng,
                    CISNEROS_CENTER_COORDS.lng,
                    'lng',
                  )}
                  allowSatellite
                  popupTitle={editingBiz.nombre}
                  zoneLabel="Cisneros"
                  onChangeCoords={(nextLat, nextLng) => {
                    setEditLat(nextLat.toFixed(6));
                    setEditLng(nextLng.toFixed(6));
                  }}
                />
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-semibold text-[#1D3557]">
                  Instagram
                </label>
                <input
                  type="text"
                  value={editInstagram}
                  onChange={(e) => setEditInstagram(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                />
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-semibold text-[#1D3557]">
                  Facebook
                </label>
                <input
                  type="text"
                  value={editFacebook}
                  onChange={(e) => setEditFacebook(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                />
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-semibold text-[#1D3557]">
                  TikTok
                </label>
                <input
                  type="text"
                  value={editTiktok}
                  onChange={(e) => setEditTiktok(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                />
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-semibold text-[#1D3557]">
                  Sitio Web / Enlace externo
                </label>
                <input
                  type="text"
                  value={editWeb}
                  onChange={(e) => setEditWeb(e.target.value)}
                  placeholder="https://..."
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                />
              </div>

              <div className="sm:col-span-2 space-y-1">
                <label className="block text-xs font-semibold text-[#1D3557]">
                  Titular promocional destacado (Padrino / Socio)
                </label>
                <input
                  type="text"
                  value={editAdHeadline}
                  onChange={(e) => setEditAdHeadline(e.target.value)}
                  placeholder="Ej. Café especial frente a la Locomotora 45"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                />
              </div>

              <div className="sm:col-span-2 space-y-1">
                <label className="block text-xs font-semibold text-[#1D3557]">
                  Descripción del local
                </label>
                <textarea
                  rows={3}
                  value={editDescripcion}
                  onChange={(e) => setEditDescripcion(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                />
              </div>
            </div>

            {/* 3. Control Total de Productos y Fotos de Catálogo */}
            <div className="bg-[#F8F9FA] border border-slate-200 rounded-xl p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-bold text-[#1D3557]">
                  Catálogo y Fotos de Productos ({editCatalog.length})
                </p>
                <span className="text-[11px] text-slate-500">
                  Carga, reemplaza o borra fotos por producto
                </span>
              </div>

              {editCatalog.length > 0 && (
                <div className="space-y-3">
                  {editCatalog.map((prod) => (
                    <div
                      key={prod.id}
                      className="bg-white border border-slate-200 rounded-lg p-3 space-y-2.5"
                    >
                      <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                        <input
                          type="text"
                          value={prod.nombre}
                          aria-label="Nombre del producto"
                          onChange={(e) =>
                            setEditCatalog((prev) =>
                              prev.map((p) =>
                                p.id === prod.id
                                  ? { ...p, nombre: e.target.value }
                                  : p,
                              ),
                            )
                          }
                          className="sm:col-span-5 px-2.5 py-1.5 rounded border border-slate-300 text-xs font-semibold"
                        />
                        <input
                          type="text"
                          value={prod.precio}
                          aria-label="Precio del producto"
                          onChange={(e) =>
                            setEditCatalog((prev) =>
                              prev.map((p) =>
                                p.id === prod.id
                                  ? { ...p, precio: e.target.value }
                                  : p,
                              ),
                            )
                          }
                          className="sm:col-span-3 px-2.5 py-1.5 rounded border border-slate-300 text-xs font-mono"
                        />
                        <div className="sm:col-span-4 flex items-center justify-end gap-2">
                          {prod.fotos.length < 3 && (
                            <label className="inline-flex items-center gap-1 px-2 py-1 rounded bg-[#1D3557] text-white text-[11px] font-semibold cursor-pointer">
                              <Upload className="w-3 h-3" aria-hidden="true" />
                              <span>Subir foto</span>
                              <input
                                type="file"
                                accept="image/*"
                                onChange={(e) =>
                                  handleProductPhotoUpload(prod.id, e)
                                }
                                className="sr-only"
                              />
                            </label>
                          )}
                          {prod.fotos.length < 3 && (
                            <button
                              type="button"
                              onClick={() => handleAddProductPhotoSlot(prod.id)}
                              className="px-2 py-1 rounded border border-slate-300 text-[11px] font-semibold text-[#1D3557]"
                            >
                              + URL
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() =>
                              setEditCatalog((prev) =>
                                prev.filter((p) => p.id !== prod.id),
                              )
                            }
                            aria-label={`Eliminar producto ${prod.nombre}`}
                            className="p-1.5 rounded text-[#6B1724] hover:bg-rose-50"
                          >
                            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      </div>

                      {prod.fotos.length > 0 && (
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                          {prod.fotos.map((photoUrl, pIdx) => (
                            <div
                              key={`${prod.id}-photo-${pIdx}`}
                              className="border border-slate-200 rounded p-2 space-y-1.5 bg-[#F8F9FA]"
                            >
                              <div className="h-20 rounded overflow-hidden bg-slate-200">
                                <ResilientImage
                                  src={photoUrl}
                                  alt={`${prod.nombre} foto ${pIdx + 1}`}
                                  className="w-full h-full object-cover"
                                  fallbackLabel={prod.nombre}
                                />
                              </div>
                              <input
                                type="text"
                                value={photoUrl}
                                onChange={(e) =>
                                  handleReplaceProductPhotoUrl(
                                    prod.id,
                                    pIdx,
                                    e.target.value,
                                  )
                                }
                                placeholder="URL de la foto"
                                className="w-full px-2 py-1 rounded border border-slate-300 text-[11px] bg-white"
                              />
                              <button
                                type="button"
                                onClick={() =>
                                  handleDeleteProductPhoto(prod.id, pIdx)
                                }
                                className="text-[11px] font-semibold text-[#6B1724] hover:underline"
                              >
                                Borrar foto
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}

              {/* Añadir nuevo producto desde Superadmin */}
              <div className="bg-white border border-dashed border-slate-300 rounded-lg p-3 space-y-2">
                <p className="text-[11px] font-bold text-[#1B4332]">
                  + Agregar producto al catálogo de este negocio
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                  <input
                    type="text"
                    value={newProdName}
                    onChange={(e) => setNewProdName(e.target.value)}
                    placeholder="Nombre producto"
                    className="px-2.5 py-1.5 rounded border border-slate-300 text-xs"
                  />
                  <input
                    type="text"
                    value={newProdPrice}
                    onChange={(e) => setNewProdPrice(e.target.value)}
                    placeholder="Precio (ej. $18.000)"
                    className="px-2.5 py-1.5 rounded border border-slate-300 text-xs"
                  />
                  <input
                    type="text"
                    value={newProdPhoto}
                    onChange={(e) => setNewProdPhoto(e.target.value)}
                    placeholder="URL foto (opcional)"
                    className="px-2.5 py-1.5 rounded border border-slate-300 text-xs"
                  />
                  <button
                    type="button"
                    onClick={handleAddAdminProduct}
                    className="inline-flex items-center justify-center gap-1 px-3 py-1.5 rounded bg-[#1B4332] hover:bg-[#2D6A4F] text-white text-xs font-semibold"
                  >
                    <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Agregar</span>
                  </button>
                </div>
              </div>
            </div>

            {modalSaveError && (
              <div
                role="alert"
                className="bg-rose-50 border border-[#6B1724]/30 text-[#6B1724] rounded-lg px-3.5 py-2.5 text-xs font-semibold"
              >
                {modalSaveError}
              </div>
            )}

            <div className="flex flex-wrap justify-end gap-2.5 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => {
                  setModalSaveError(null);
                  setEditingBiz(null);
                }}
                className="px-4 py-2 rounded-lg border border-slate-300 text-xs sm:text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={savingAdminModal}
                className="px-5 py-2 rounded-lg bg-[#6B1724] hover:bg-[#58121D] disabled:opacity-60 disabled:cursor-not-allowed text-white text-xs sm:text-sm font-semibold"
              >
                {savingAdminModal
                  ? 'Guardando en SQLite...'
                  : 'Guardar todos los cambios globales'}
              </button>
            </div>
          </form>
        </div>
      )}

      {onImportBusinessesFromExcel && (
        <ExcelDatabaseModal
          isOpen={excelModalOpen}
          businesses={businesses}
          onClose={() => setExcelModalOpen(false)}
          onApplyExcelUpdate={onImportBusinessesFromExcel}
          onNotify={notify}
        />
      )}
    </div>
  );
}
