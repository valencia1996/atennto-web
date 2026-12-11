import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { getOrderBreakdown } from './utils/dispatchRouting';
import { OfflineIndicator } from './components/OfflineIndicator';
import {
  ATENNTO_CONNECTION_FEE_COP,
  ATENNTO_SESSION_STORAGE_KEY,
  COURIER_TRUST_LEVELS,
  DIRECTORY_BUSINESSES,
  DIRECTORY_TAGS,
  INITIAL_ADMIN_AUDIT_LOGS,
  INITIAL_BUYERS,
  INITIAL_CARRIEL_STATE,
  INITIAL_COURIERS,
  INITIAL_OMNICHANNEL_MESSAGES,
  INITIAL_ORDERS,
  INITIAL_OWNERS,
  INITIAL_RATINGS,
  INITIAL_SECTOR_SEARCHES,
  INITIAL_WALLET_TRANSACTIONS,
  KYB_PENDING_MAX_ITEM_PRICE_COP,
  OFFLINE_ROUTE_CACHE_KEY,
  SECTOR_DEFAULT_PHOTO,
  SUPERADMIN_ACCOUNT,
  SPA_VIEW_TO_HASH,
  appendCourierGpsPoint,
  buildEmptyUserSession,
  buildInitialBusinessMetrics,
  canRoleAccessView,
  classifyPocketCargo,
  computeEffectiveCourierTrustLevel,
  ensureRealMerchantProfiles,
  evaluateCourierTrustForOrder,
  formatCop,
  getBusinessCoordinates,
  getDefaultViewForRole,
  getOrderDeliveryCoordinates,
  getPackageTierConfig,
  getZoneForPocket,
  hasValidUserSession,
  isBusinessPendingKyb,
  isBusinessPubliclyActive,
  isCourierOperational,
  isOrderVeredal,
  isTransportEligibleForPackage,
  mapLegacyRoleToCanonical,
  normalizeAuditSettingsConfig,
  normalizeCarrielState,
  normalizeUserSession,
  parseCopPrice,
  parseHashToSpaView,
  saveOfflineRouteCacheEntry,
  toLocalDateIso,
  type AdminAuditCategory,
  type AdminAuditLog,
  type AppointmentRecord,
  type AuditSettingsConfig,
  type AtenntoBillingConfig,
  type BusinessAttractionMetric,
  type BusinessPlan,
  type BusinessPublicStatus,
  type BusinessRating,
  type BusinessRecord,
  type BuyerRecord,
  type CanonicalUserRole,
  type CarrielBolsillo,
  type CarrielBolsilloItem,
  type CarrielDestinoTipo,
  type CarrielState,
  type CatalogItem,
  type CourierRecord,
  type CourierRouteStage,
  type CourierTransaction,
  type CourierTrustLevel,
  type DailyTagRecord,
  type DirectoryTag,
  type MacroSector,
  type OmnichannelMessage,
  type OrderPocketSummary,
  type OrderRecord,
  type OrderStatus,
  type OwnerRecord,
  type ReceiverBankAccount,
  type TransportModeId,
  type UserSession,
  type WalletTransaction,
} from './data/directory';
import type { CocoStampScore } from './data/cocoStamps';
import { Navbar } from './components/Navbar';
import { HeroSection } from './components/HeroSection';
import { DirectorySection } from './components/DirectorySection';
import { AquiFueSection } from './components/AquiFueSection';
import { AdvisorySection } from './components/AdvisorySection';
import { SoftwareAgencySection } from './components/SoftwareAgencySection';
import { PlansSection } from './components/PlansSection';
import { Footer } from './components/Footer';
import {
  LeadModal,
  type LeadModalState,
  type RegisterBuyerPayload,
  type RegisterOwnerPayload,
  type UniversalLoginPayload,
} from './components/LeadModal';
import {
  MerchantDashboard,
  type AddBusinessPayload,
  type DashboardPushControls,
  type DashboardTab,
} from './components/MerchantDashboard';
import { LocalVirtualView } from './components/LocalVirtualView';
import { LazyPublicCisnerosMapView } from './components/LazyLeafletMaps';
import { OrderTrackerView } from './components/OrderTrackerView';
import { CocoAssistant } from './components/CocoAssistant';
import {
  CarrielDrawer,
  type CarrielCheckoutPayload,
} from './components/CarrielDrawer';
import { CourierLoginView } from './components/CourierLoginView';
import { CourierDashboard } from './components/CourierDashboard';
import { SuperadminDashboard } from './components/SuperadminDashboard';
import { BuyerAccountView } from './components/BuyerAccountView';
import {
  LegalTermsModal,
  type LegalModalTab,
} from './components/LegalTermsModal';
import type { CreateDailyTagPayload } from './components/DailyTagsPanel';
import { PushAlertToast } from './components/PushAlertToast';
import {
  MobileBottomTabBar,
  type MobileTabId,
} from './components/MobileBottomTabBar';
import { AdminLoginView } from './components/AdminLoginView';
import {
  MERCHANT_WOMPI_OFFERS,
  buildWompiTransactionRecord,
  normalizeWompiConfig,
  openOfficialWompiWidget,
  type MerchantWompiOffer,
  type WompiGatewayConfig,
  type WompiPaymentRequest,
  type WompiTransactionRecord,
} from './utils/wompiGateway';
import {
  ADMIN_AUTH_STORAGE_KEY,
  ADMIN_INACTIVITY_TIMEOUT_MS,
  ADMIN_LOCKOUT_STORAGE_KEY,
  ADMIN_MAX_FAILED_ATTEMPTS,
  ADMIN_MIN_PASSWORD_LENGTH,
  ADMIN_PROFILE_ROLE_META,
  AUTHORIZED_ADMIN_EMAIL,
  SYSTEM_INITIALIZED_STORAGE_KEY,
  formatLockoutRemaining,
  getAdminAuthMode,
  getAdminLockoutState,
  matchesMasterAdminIdentifier,
  normalizePhoneDigits,
  recordAdminFailedAttempt,
  resetAdminLockoutState,
  validateMasterBackupJson,
  type AdminAuthState,
  type AdminProfileRecord,
  type AdminProfileRole,
} from './utils/adminSecurity';
import type { ExcelImportMode } from './utils/excelDatabaseSync';
import {
  broadcastOrderEvent,
  formatQuietTime12h,
  getNotificationPermissionState,
  hasNotifiedEvent,
  isWithinQuietHours,
  markEventNotified,
  playNotificationChime,
  readPushPrefs,
  requestWebNotificationPermission,
  savePushPrefs,
  sendWebNotification,
  subscribeToOrderEvents,
  type GlobalBroadcastAudience,
  type GlobalBroadcastCategory,
  type GlobalBroadcastRecord,
  type LivePushAlertItem,
  type NotificationPermissionState,
  type PushNotificationPrefs,
  type QuietHoursConfig,
  type UserPushSubscriptionRecord,
} from './utils/webNotifications';
import {
  apiAdminAssignOwner,
  apiAdminGenerateLaunchOwners,
  apiAdminRegisterCourier,
  apiAdminUpdateUserCredentials,
  apiAssignOrderCourier,
  apiBatchUpdateMerchants,
  apiBootstrapAdmin,
  apiBootstrapStatus,
  apiChangeOwnPassword,
  apiConfirmOrderDelivery,
  apiCreateAdminStaffProfile,
  apiCreateCourier,
  apiCreateMerchant,
  apiCreateMerchantWalletTransaction,
  apiCreatePaymentIntent,
  apiCreateWalletTransaction,
  apiDeleteAdminStaffProfile,
  apiDeleteMerchant,
  apiExportMerchants,
  apiFetchAdminAuditSettings,
  apiFetchAdminOwners,
  apiFetchAdminStaffProfiles,
  apiFetchAdminWompiConfig,
  apiFetchAppointments,
  apiFetchCouriers,
  apiFetchDailyTags,
  apiFetchMerchantWalletTransactions,
  apiFetchMerchants,
  apiFetchOrders,
  apiFetchSiteSettings,
  apiFetchWallet,
  apiGetCurrentUser,
  apiImportMerchants,
  apiLoginUser,
  apiLogoutUser,
  apiPostCourierLocation,
  apiReconcileWompiPayment,
  apiRegisterUser,
  apiSaveAdminAuditSettings,
  apiSaveAdminWompiConfig,
  apiSaveDailyTags,
  apiSaveSiteSettings,
  apiUpdateAdminStaffProfile,
  apiUpdateAppointment,
  apiUpdateCourier,
  apiUpdateMerchant,
  apiUpdateOrderStatus,
  type ServerOrderRecord,
} from './utils/apiClient';
import {
  maskCourierPayoutAccount,
  maskReceiverBankAccount,
  maskSensitiveValue,
  maskSessionBankAccount,
} from './utils/piiMask';
import { matchBusinessByQueryParam } from './utils/businessShareQr';
import {
  SiteSettingsContext,
  loadCachedSiteMediaSettings,
  normalizeSiteMediaSettings,
  saveCachedSiteMediaSettings,
  type SiteMediaSettings,
} from './utils/siteSettings';

export type SpaView =
  | 'gateway_bienvenida'
  | 'directorio'
  | 'mapa_publico'
  | 'local'
  | 'panel'
  | 'seguimiento'
  | 'mi_cuenta'
  | 'mandadero'
  | 'superadmin_dashboard';

const STORAGE_KEYS = {
  owners: 'atennto_owners_live_v1',
  businesses: 'atennto_businesses_live_v1',
  orders: 'atennto_orders_live_v1',
  wallet: 'atennto_wallet_live_v1',
  ratings: 'atennto_ratings_live_v1',
  messages: 'atennto_omni_live_v1',
  sessionOwnerId: 'atennto_session_owner_live_v1',
  userSession: 'atennto_user_session_live_v1',
  buyers: 'atennto_buyers_live_v1',
  sessionBuyerId: 'atennto_session_buyer_live_v1',
  couriers: 'atennto_couriers_live_v1',
  sessionCourierId: 'atennto_session_courier_live_v1',
  courierTx: 'atennto_courier_tx_live_v1',
  carriel: 'atennto_carriel_live_v1',
  metrics: 'atennto_metrics_live_v1',
  sectorSearches: 'atennto_sector_searches_live_v1',
  auditLogs: 'atennto_audit_logs_live_v1',
  auditSettings: 'atennto_audit_settings_live_v1',
  dailyTags: 'atennto_daily_tags_live_v1',
  activeView: 'atennto_active_view_live_v1',
  sessionOrderIds: 'atennto_session_orders_live_v1',
  wompiConfig: 'atennto_wompi_config_live_v1',
  wompiTransactions: 'atennto_wompi_tx_live_v1',
  pushRegistry: 'atennto_push_registry_live_v1',
  globalBroadcasts: 'atennto_global_broadcasts_live_v1',
  appointments: 'atennto_appointments_live_v1',
};

function normalizeText(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

function readStored<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function readPersistedAtenntoSession(): UserSession {
  try {
    const raw = window.localStorage.getItem(ATENNTO_SESSION_STORAGE_KEY);
    if (!raw) return buildEmptyUserSession();
    const normalized = normalizeUserSession(JSON.parse(raw));
    return hasValidUserSession(normalized) ? normalized : buildEmptyUserSession();
  } catch {
    return buildEmptyUserSession();
  }
}

function sectorDefaultTags(sector: MacroSector): DirectoryTag[] {
  switch (sector) {
    case 'Gastronomía':
      return ['#ComidaTípica'];
    case 'Hospedaje':
      return ['#Hospedaje'];
    case 'Turismo y Rieles':
      return ['#HistoriaFerrocarril'];
    case 'Comercio':
      return ['#Corresponsal'];
    case 'Servicios y Envíos':
      return ['#Mecánica'];
  }
}

function rotateArray<T>(arr: T[], offset: number): T[] {
  if (arr.length <= 1) return arr;
  const shift = ((offset % arr.length) + arr.length) % arr.length;
  return [...arr.slice(shift), ...arr.slice(0, shift)];
}

const CLEAN_WORKSPACE_MIGRATION_KEY = 'atennto_prod_clean_slate_v1';

function isAdminEntryPathname(pathname: string): boolean {
  const cleanPath = pathname.replace(/\/+$/, '').toLowerCase();
  return (
    cleanPath === '/admin' ||
    cleanPath === '/admin/login' ||
    cleanPath.startsWith('/admin/') ||
    cleanPath === '/torre-de-control'
  );
}

function isCourierEntryLocation(pathname: string, search: string): boolean {
  const cleanPath = pathname.replace(/\/+$/, '').toLowerCase();
  const params = new URLSearchParams(search);
  const acceso = (params.get('acceso') || '').trim().toLowerCase();
  return (
    cleanPath === '/mandadero' ||
    cleanPath === '/mandadero/login' ||
    acceso === 'mandadero'
  );
}

function runOneTimeCleanWorkspaceReset() {
  if (typeof window === 'undefined') return;
  try {
    if (window.localStorage.getItem(CLEAN_WORKSPACE_MIGRATION_KEY) === 'done') {
      return;
    }
    const keysToWipe = [
      STORAGE_KEYS.owners,
      STORAGE_KEYS.businesses,
      STORAGE_KEYS.orders,
      STORAGE_KEYS.appointments,
      STORAGE_KEYS.wallet,
      STORAGE_KEYS.ratings,
      STORAGE_KEYS.messages,
      STORAGE_KEYS.courierTx,
      STORAGE_KEYS.carriel,
      STORAGE_KEYS.metrics,
      STORAGE_KEYS.sectorSearches,
      STORAGE_KEYS.auditLogs,
      STORAGE_KEYS.dailyTags,
      STORAGE_KEYS.sessionOrderIds,
      STORAGE_KEYS.couriers,
      STORAGE_KEYS.buyers,
      STORAGE_KEYS.wompiTransactions,
      STORAGE_KEYS.pushRegistry,
      STORAGE_KEYS.globalBroadcasts,
      STORAGE_KEYS.sessionOwnerId,
      STORAGE_KEYS.sessionBuyerId,
      STORAGE_KEYS.sessionCourierId,
      STORAGE_KEYS.userSession,
      STORAGE_KEYS.activeView,
      ATENNTO_SESSION_STORAGE_KEY,
      OFFLINE_ROUTE_CACHE_KEY,
      ADMIN_AUTH_STORAGE_KEY,
      ADMIN_LOCKOUT_STORAGE_KEY,
      SYSTEM_INITIALIZED_STORAGE_KEY,
    ];
    keysToWipe.forEach((k) => window.localStorage.removeItem(k));
    window.localStorage.setItem(CLEAN_WORKSPACE_MIGRATION_KEY, 'done');
  } catch {
    // Ignore storage errors in restricted environments
  }
}

function purgeResidualBusinessStorageKeys(): void {
  if (typeof window === 'undefined') return;
  try {
    const businessKeysToPurge = [
      STORAGE_KEYS.owners,
      STORAGE_KEYS.orders,
      STORAGE_KEYS.appointments,
      STORAGE_KEYS.wallet,
      STORAGE_KEYS.ratings,
      STORAGE_KEYS.messages,
      STORAGE_KEYS.courierTx,
      STORAGE_KEYS.metrics,
      STORAGE_KEYS.sectorSearches,
      STORAGE_KEYS.auditLogs,
      STORAGE_KEYS.auditSettings,
      STORAGE_KEYS.dailyTags,
      STORAGE_KEYS.sessionOrderIds,
      STORAGE_KEYS.couriers,
      STORAGE_KEYS.buyers,
      STORAGE_KEYS.wompiConfig,
      STORAGE_KEYS.wompiTransactions,
      STORAGE_KEYS.pushRegistry,
      STORAGE_KEYS.globalBroadcasts,
      ADMIN_AUTH_STORAGE_KEY,
      SYSTEM_INITIALIZED_STORAGE_KEY,
    ];
    businessKeysToPurge.forEach((key) => window.localStorage.removeItem(key));
  } catch {
    // Ignore storage cleanup errors
  }
}

runOneTimeCleanWorkspaceReset();
purgeResidualBusinessStorageKeys();

export default function App() {
  // Fuente única de verdad para datos maestros y operativos: servidor SQLite (/api/*)
  const [owners, setOwners] = useState<OwnerRecord[]>(() => INITIAL_OWNERS);
  const [businesses, setBusinesses] = useState<BusinessRecord[]>([]);
  const [orders, setOrders] = useState<OrderRecord[]>(() => INITIAL_ORDERS);
  const [walletTransactions, setWalletTransactions] = useState<
    WalletTransaction[]
  >(() => INITIAL_WALLET_TRANSACTIONS);
  const [ratings, setRatings] = useState<BusinessRating[]>(
    () => INITIAL_RATINGS,
  );
  const [omnichannelMessages, setOmnichannelMessages] = useState<
    OmnichannelMessage[]
  >(() => INITIAL_OMNICHANNEL_MESSAGES);
  const [adminAuth, setAdminAuth] = useState<AdminAuthState>(() => ({
    system_initialized: true,
    inicializado: true,
    emailGerenteAutorizado: AUTHORIZED_ADMIN_EMAIL,
    masterAdmin: undefined,
    passwordHash: 'server_managed',
    perfilesAdmin: [],
  }));
  const [sessionOwnerId, setSessionOwnerId] = useState<string | null>(() => {
    const restored = readPersistedAtenntoSession();
    if (!hasValidUserSession(restored) || restored.rol !== 'comerciante') {
      return null;
    }
    return restored.id;
  });
  const [buyers, setBuyers] = useState<BuyerRecord[]>(() => INITIAL_BUYERS);
  const [sessionBuyerId, setSessionBuyerId] = useState<string | null>(() => {
    const restored = readPersistedAtenntoSession();
    if (!hasValidUserSession(restored) || restored.rol !== 'comprador') {
      return null;
    }
    try {
      const storedBuyerId = window.localStorage.getItem(
        STORAGE_KEYS.sessionBuyerId,
      );
      return storedBuyerId && storedBuyerId === restored.id
        ? storedBuyerId
        : null;
    } catch {
      return null;
    }
  });
  const [couriers, setCouriers] = useState<CourierRecord[]>(
    () => INITIAL_COURIERS,
  );
  const [sessionCourierId, setSessionCourierId] = useState<string | null>(() => {
    const restored = readPersistedAtenntoSession();
    if (!hasValidUserSession(restored) || restored.rol !== 'mandadero') {
      return null;
    }
    return restored.id;
  });
  const [courierTransactions, setCourierTransactions] = useState<
    CourierTransaction[]
  >([]);
  const [carriel, setCarriel] = useState<CarrielState>(() =>
    normalizeCarrielState(readStored<unknown>(STORAGE_KEYS.carriel, INITIAL_CARRIEL_STATE)),
  );
  const [businessMetrics, setBusinessMetrics] = useState<
    Record<string, BusinessAttractionMetric>
  >(() => buildInitialBusinessMetrics(DIRECTORY_BUSINESSES));
  const [sectorSearches, setSectorSearches] = useState<
    Record<MacroSector, number>
  >(() => INITIAL_SECTOR_SEARCHES);
  const [userSession, setUserSession] = useState<UserSession>(() =>
    readPersistedAtenntoSession(),
  );
  const [auditLogs, setAuditLogs] = useState<AdminAuditLog[]>(
    () => INITIAL_ADMIN_AUDIT_LOGS,
  );
  const [auditSettings, setAuditSettings] = useState<AuditSettingsConfig>(() =>
    normalizeAuditSettingsConfig(null),
  );
  const auditSettingsRef = useRef<AuditSettingsConfig>(auditSettings);
  useEffect(() => {
    auditSettingsRef.current = auditSettings;
  }, [auditSettings]);
  const [sessionOrderIds, setSessionOrderIds] = useState<string[]>([]);
  const [wompiConfig, setWompiConfig] = useState<WompiGatewayConfig>(() =>
    normalizeWompiConfig(null),
  );
  const [wompiTransactions, setWompiTransactions] = useState<
    WompiTransactionRecord[]
  >([]);
  const [wompiFeedbackBanner, setWompiFeedbackBanner] = useState<{
    tone: 'success' | 'error';
    text: string;
  } | null>(null);
  const [securityNotice, setSecurityNotice] = useState<string | null>(null);
  const [authHydrating, setAuthHydrating] = useState<boolean>(true);
  const initialRouteCheckedRef = useRef<boolean>(false);
  const [legalModalOpen, setLegalModalOpen] = useState(false);
  const [legalModalTab, setLegalModalTab] = useState<LegalModalTab>('general');

  // Funciones globales solicitadas para abrir/cerrar el Modal Legal con pestaña seleccionable
  useEffect(() => {
    window.abrirModalTerminos = (pestana: LegalModalTab = 'general') => {
      const normalizedTab: LegalModalTab =
        pestana === 'afiliacion' || pestana === 'pqrs' ? pestana : 'general';
      setLegalModalTab(normalizedTab);
      setLegalModalOpen(true);
    };
    window.cerrarModalTerminos = () => setLegalModalOpen(false);
    return () => {
      delete window.abrirModalTerminos;
      delete window.cerrarModalTerminos;
    };
  }, []);

  // Semilla estable de rotación equitativa (solo cambia por clic manual del usuario, sin setInterval)
  const [planRotationOffset, setPlanRotationOffset] = useState<number>(() =>
    Math.floor(Date.now() / 60000),
  );

  // Flujo Real en Vivo: visitantes entran directamente al Directorio; usuarios autenticados restauran su panel
  const [currentView, setCurrentView] = useState<SpaView>(() => {
    const restoredSession = readPersistedAtenntoSession();
    const rol = hasValidUserSession(restoredSession)
      ? restoredSession.rol
      : null;
    const hashView =
      typeof window !== 'undefined'
        ? parseHashToSpaView(window.location.hash)
        : null;
    if (hashView && hashView !== 'gateway_bienvenida') {
      if (canRoleAccessView(hashView, rol)) {
        return hashView;
      }
      return getDefaultViewForRole(rol);
    }
    try {
      const saved = window.localStorage.getItem(
        STORAGE_KEYS.activeView,
      ) as SpaView | null;
      if (
        saved &&
        (saved === 'directorio' ||
          saved === 'panel' ||
          saved === 'mandadero' ||
          saved === 'superadmin_dashboard' ||
          saved === 'seguimiento') &&
        canRoleAccessView(saved, rol)
      ) {
        return saved;
      }
    } catch {
      // Ignore storage errors
    }
    return getDefaultViewForRole(rol);
  });
  const [activeLocalId, setActiveLocalId] = useState<string | null>(null);
  const [activeOrderId, setActiveOrderId] = useState<string | null>(
    () => orders[0]?.id ?? null,
  );
  const [dashboardTab, setDashboardTab] = useState<DashboardTab>('ficha');
  const [selectedBusinessId, setSelectedBusinessId] = useState<string | null>(
    null,
  );

  // Public filter state
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedSector, setSelectedSector] = useState<'Todos' | MacroSector>(
    'Todos',
  );
  const [selectedCategoria, setSelectedCategoria] = useState<string>('Todas');
  const [selectedTag, setSelectedTag] = useState<'Todos' | DirectoryTag>(
    'Todos',
  );
  const [highlightedBusinessId, setHighlightedBusinessId] = useState<
    string | null
  >(null);

  // Onboarding & Quote modals + COCO + Carriel + Nav drawer + Rutas privadas /admin/login y /mandadero
  const [adminLoginScreenOpen, setAdminLoginScreenOpen] = useState<boolean>(() =>
    typeof window !== 'undefined'
      ? isAdminEntryPathname(window.location.pathname)
      : false,
  );
  const [courierLoginScreenOpen, setCourierLoginScreenOpen] = useState<boolean>(
    () =>
      typeof window !== 'undefined'
        ? isCourierEntryLocation(window.location.pathname, window.location.search)
        : false,
  );
  const [modalState, setModalState] = useState<LeadModalState>({
    type: 'closed',
  });
  const [navMenuOpen, setNavMenuOpen] = useState(false);
  const [carrielOpen, setCarrielOpen] = useState(false);
  const [carrielBounceTick, setCarrielBounceTick] = useState(0);
  const [cocoOpen, setCocoOpen] = useState(false);
  const [cocoInitialPrompt, setCocoInitialPrompt] = useState('');
  const [notificationPermission, setNotificationPermission] =
    useState<NotificationPermissionState>(() => getNotificationPermissionState());
  const [pushPrefs, setPushPrefs] = useState<PushNotificationPrefs>(() =>
    readPushPrefs(),
  );
  const [livePushAlerts, setLivePushAlerts] = useState<LivePushAlertItem[]>([]);
  const [pushFeedback, setPushFeedback] = useState<string | null>(null);
  const [pushRegistry, setPushRegistry] = useState<
    Record<string, UserPushSubscriptionRecord>
  >({});
  const [globalBroadcasts, setGlobalBroadcasts] = useState<
    GlobalBroadcastRecord[]
  >([]);
  const [dismissedBroadcastIds, setDismissedBroadcastIds] = useState<string[]>(
    [],
  );
  // Fuente única de verdad para etiquetas diarias y citas: SQLite (/api/daily-tags y /api/appointments)
  const [dailyTags, setDailyTags] = useState<DailyTagRecord[]>([]);
  // Estado estrictamente aislado de citas (En local / A domicilio) — nunca se mezcla con orders ni con Aquí Fue
  const [appointments, setAppointments] = useState<AppointmentRecord[]>([]);

  const { activeDirectoryTags, todayActiveTagList } = useMemo(() => {
    const todayIso = toLocalDateIso(Date.now());
    const todayLive = dailyTags
      .filter(
        (t) =>
          t.active &&
          t.expiresMode === 'solo_hoy' &&
          t.activeDateIso === todayIso,
      )
      .map((t) => t.tag);
    const permanentLive = dailyTags
      .filter((t) => t.active && t.expiresMode === 'permanente')
      .map((t) => t.tag);
    const orderedUnique: DirectoryTag[] = [];
    const seen = new Set<string>();
    [...todayLive, ...permanentLive, ...DIRECTORY_TAGS].forEach((tag) => {
      const key = tag.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        orderedUnique.push(tag);
      }
    });
    return {
      activeDirectoryTags: orderedUnique,
      todayActiveTagList: todayLive,
    };
  }, [dailyTags]);

  const [siteSettings, setSiteSettings] = useState<SiteMediaSettings>(() =>
    loadCachedSiteMediaSettings(),
  );

  const handleSaveSiteSettings = async (
    next: SiteMediaSettings,
  ): Promise<{ ok: boolean; error?: string; savedLocallyOnly?: boolean }> => {
    const normalized = normalizeSiteMediaSettings(next);
    const res = await apiSaveSiteSettings(normalized);
    const totalGalleryPhotos =
      normalized.homeGalleries.hero.images.length +
      normalized.homeGalleries.aquifue.images.length +
      normalized.homeGalleries.ruraltech.images.length;

    if (!res.ok) {
      // Respaldo inmediato en localStorage cuando el servidor no responde o en sesión demo local
      setSiteSettings(normalized);
      saveCachedSiteMediaSettings(normalized);
      appendAuditLog(
        'edicion',
        'Actualización Multimedia (Respaldo Local)',
        'Portal público ATENNTO',
        `${totalGalleryPhotos} foto(s) en Galería Portada y configuración visual guardadas en respaldo local.`,
      );
      return {
        ok: true,
        savedLocallyOnly: true,
        error:
          res.error ||
          'Guardado en respaldo local del navegador. Inicia sesión con tu cuenta de Super Administrador para sincronizar con el servidor SQLite.',
      };
    }

    const saved = normalizeSiteMediaSettings(res.settings ?? normalized);
    setSiteSettings(saved);
    saveCachedSiteMediaSettings(saved);
    appendAuditLog(
      'edicion',
      'Actualización de Banners y Galería Portada',
      'Portal público ATENNTO',
      `${totalGalleryPhotos} foto(s) en Galería Portada, ${saved.promoBanners.length} banner(s) y ${Object.keys(saved.sectorThumbnails).length} miniatura(s) sincronizados en SQLite.`,
    );
    return { ok: true, savedLocallyOnly: false };
  };

  const mapServerOrdersToRecords = useCallback(
    (serverOrders: ServerOrderRecord[]): OrderRecord[] => {
      const mapped: OrderRecord[] = [];
      serverOrders.forEach((srv) => {
        const paymentMethod: OrderRecord['paymentMethod'] =
          srv.payment_method === 'wompi'
            ? 'pasarela_wompi'
            : srv.payment_method === 'transferencia'
              ? 'transferencia_directa'
              : 'contra_entrega';

        const mapStatus = (rawStatus?: string | null): OrderStatus => {
          if (rawStatus === 'entregado') return 'Entregado';
          if (rawStatus === 'en_camino') return 'Listo / En Camino';
          if (rawStatus === 'cancelado') return 'Despacho Solicitado';
          return srv.courier_id ? 'Aceptado' : 'Despacho Solicitado';
        };

        const resolveRouteStage = (
          rawStage?: string | null,
          rawStatus?: string | null,
        ): CourierRouteStage => {
          if (rawStatus === 'entregado') return 'Entregado';
          if (
            rawStage === 'Recogido en local' ||
            rawStage === 'En camino' ||
            rawStage === 'En tienda' ||
            rawStage === 'Asignado' ||
            rawStage === 'Disponible' ||
            rawStage === 'Entregado'
          ) {
            return rawStage;
          }
          return rawStatus === 'en_camino' ? 'En camino' : 'Pendiente';
        };

        const isPaidOnline =
          srv.payment_method === 'wompi' &&
          (srv.payment_status === 'aprobado' ||
            srv.payment_status === 'pagado' ||
            Boolean(srv.wompi_transaction_id));
        const isCancelled = srv.status === 'cancelado';
        const isDelivered = srv.status === 'entregado';
        const createdTs = Date.parse(srv.created_at) || Date.now();
        const createdAtLabel = Number.isFinite(createdTs)
          ? new Date(createdTs).toLocaleString('es-CO', {
              dateStyle: 'short',
              timeStyle: 'short',
            })
          : srv.created_at;

        const splits =
          Array.isArray(srv.merchant_splits) && srv.merchant_splits.length > 0
            ? srv.merchant_splits
            : [
                {
                  id: srv.id,
                  order_id: srv.id,
                  order_reference: srv.reference,
                  business_id:
                    srv.business_id || srv.items[0]?.merchantId || '',
                  merchant_name: srv.items[0]?.merchantName || 'Comercio ATENNTO',
                  items: srv.items,
                  subtotal: srv.subtotal,
                  status: srv.status,
                  payment_status: srv.payment_status,
                  created_at: srv.created_at,
                  updated_at: srv.created_at,
                },
              ];

        const firstActiveSplitIdx = splits.findIndex(
          (s) => String(s.status || srv.status) !== 'cancelado',
        );

        splits.forEach((split, idx) => {
          const splitItems = Array.isArray(split.items) ? split.items : [];
          const totalQty = Math.max(
            1,
            splitItems.reduce((acc, it) => acc + Math.max(1, Number(it.quantity || 1)), 0),
          );
          const itemSummary =
            splitItems
              .map((it) =>
                it.quantity > 1
                  ? `${it.productName} ×${it.quantity}`
                  : it.productName,
              )
              .join(' + ') || 'Pedido ATENNTO';
          const splitStatus = split.status || srv.status;
          const splitIsCancelled = splitStatus === 'cancelado' || isCancelled;
          const splitIsDelivered = splitStatus === 'entregado' || isDelivered;
          const receivesSharedFees =
            firstActiveSplitIdx >= 0 ? idx === firstActiveSplitIdx : idx === 0;
          const splitFreight =
            !splitIsCancelled && receivesSharedFees
              ? Number(srv.delivery_fee || 0)
              : 0;
          const splitConn =
            !splitIsCancelled && receivesSharedFees
              ? Number(srv.service_fee || 0)
              : 0;
          const splitSubtotal = splitIsCancelled
            ? 0
            : Number(split.subtotal || 0);
          const splitTotal = splitIsCancelled
            ? 0
            : splits.length === 1
              ? Number(srv.total || splitSubtotal + splitFreight + splitConn)
              : splitSubtotal + splitFreight + splitConn;

          mapped.push({
            id:
              splits.length > 1
                ? `srv-ord-${srv.id}-split-${split.id}`
                : `srv-ord-${srv.id}`,
            code: srv.reference,
            businessId:
              split.business_id || srv.business_id || splitItems[0]?.merchantId || '',
            buyerId: srv.buyer_id || undefined,
            customerName: srv.customer_name,
            customerPhone: srv.customer_phone,
            customerAddress: srv.customer_address,
            deliveryZone: srv.zone,
            lat:
              typeof srv.delivery_lat === 'number' && Number.isFinite(srv.delivery_lat)
                ? srv.delivery_lat
                : undefined,
            lng:
              typeof srv.delivery_lng === 'number' && Number.isFinite(srv.delivery_lng)
                ? srv.delivery_lng
                : undefined,
            itemName: itemSummary,
            quantity: totalQty,
            unitAmount:
              splitItems[0]?.unitPrice ??
              Math.round(Number(split.subtotal || 0) / Math.max(1, totalQty)),
            productsSubtotal: splitSubtotal,
            deliveryFee: splitFreight,
            connectionFee: splitConn,
            totalAmount: splitTotal,
            paymentMethod,
            paidOnline: isPaidOnline,
            wompiPaid: isPaidOnline,
            wompiReference: srv.reference,
            wompiTransactionId: srv.wompi_transaction_id || undefined,
            carrielBatchCode: splits.length > 1 ? srv.reference : undefined,
            status: mapStatus(splitStatus),
            cancelledByAdmin: splitIsCancelled,
            escrowState: splitIsCancelled
              ? 'reembolsado'
              : splitIsDelivered || isPaidOnline
                ? 'liberado'
                : 'retenido',
            escrowFeeReleased: !splitIsCancelled && (splitIsDelivered || isPaidOnline),
            paidOnDelivery: !splitIsCancelled && (splitIsDelivered || isPaidOnline),
            customerConfirmed: !splitIsCancelled && splitIsDelivered,
            courierId: srv.courier_id || undefined,
            courierName: srv.courier_name || undefined,
            courierRouteStage: resolveRouteStage(srv.route_stage, splitStatus),
            deliveryPin: srv.otp_pin || undefined,
            dispatchModel: 'despacho_directo',
            priority: splitTotal >= 50000 ? 'Alta' : 'Normal',
            createdAt: createdAtLabel,
            createdAtTs: createdTs + idx,
          });
        });
      });
      return mapped;
    },
    [],
  );

  const refreshAdminBootstrapStatus = useCallback(async () => {
    const bootstrapRes = await apiBootstrapStatus();
    if (!bootstrapRes.ok) return;
    if (bootstrapRes.initialized) {
      setAdminAuth((prev) => ({
        ...prev,
        system_initialized: true,
        inicializado: true,
        passwordHash: 'server_managed',
      }));
    } else {
      setAdminAuth((prev) => ({
        ...prev,
        system_initialized: false,
        inicializado: false,
        passwordHash: '',
        perfilesAdmin: [],
      }));
    }
  }, []);

  const syncServerOperationalState = useCallback(
    async (options?: { authenticated?: boolean }) => {
      const [merchantsRes, siteSettingsRes, dailyTagsRes] = await Promise.all([
        apiFetchMerchants(),
        apiFetchSiteSettings(),
        apiFetchDailyTags<DailyTagRecord>(),
      ]);

      if (siteSettingsRes.ok && siteSettingsRes.settings) {
        const normalizedMedia = normalizeSiteMediaSettings(
          siteSettingsRes.settings,
        );
        setSiteSettings(normalizedMedia);
        saveCachedSiteMediaSettings(normalizedMedia);
      }

      if (dailyTagsRes.ok && Array.isArray(dailyTagsRes.tags)) {
        setDailyTags(dailyTagsRes.tags);
      }

      if (merchantsRes.ok) {
        const serverMerchants = merchantsRes.merchants;
        setBusinesses(serverMerchants);
        setOwners((prevOwners) => {
          const ensured = ensureRealMerchantProfiles(
            serverMerchants,
            prevOwners,
          );
          return ensured.owners;
        });
      }

      if (options?.authenticated) {
        const [
          ordersRes,
          couriersRes,
          walletRes,
          appointmentsRes,
          adminOwnersRes,
          wompiConfigRes,
          auditSettingsRes,
          merchantWalletRes,
          staffProfilesRes,
        ] = await Promise.all([
          apiFetchOrders(),
          apiFetchCouriers(),
          apiFetchWallet(),
          apiFetchAppointments(),
          apiFetchAdminOwners(),
          apiFetchAdminWompiConfig(),
          apiFetchAdminAuditSettings(),
          apiFetchMerchantWalletTransactions(),
          apiFetchAdminStaffProfiles<AdminProfileRecord>(),
        ]);

        if (wompiConfigRes.ok && wompiConfigRes.config) {
          setWompiConfig(normalizeWompiConfig(wompiConfigRes.config));
        }

        if (auditSettingsRes.ok && auditSettingsRes.settings) {
          const normalizedAudit = normalizeAuditSettingsConfig(
            auditSettingsRes.settings,
          );
          auditSettingsRef.current = normalizedAudit;
          setAuditSettings(normalizedAudit);
        }

        if (adminOwnersRes.ok) {
          setOwners((prevOwners) => {
            const byId = new Map<string, OwnerRecord>();
            prevOwners.forEach((o) => byId.set(o.id, o));
            adminOwnersRes.owners.forEach((srvOwner) => {
              const existing = byId.get(srvOwner.id);
              byId.set(srvOwner.id, {
                ...(existing ?? {}),
                id: srvOwner.id,
                nombre: srvOwner.nombre,
                email: srvOwner.email,
                telefono: srvOwner.telefono,
                password: existing?.password || '',
              });
            });
            return Array.from(byId.values());
          });
        }

        if (ordersRes.ok) {
          const mappedOrders = mapServerOrdersToRecords(ordersRes.orders);
          mappedOrders.forEach((o) => knownOrderIdsRef.current.add(o.id));
          setOrders(mappedOrders);
        }

        if (couriersRes.ok) {
          const balancesByCourier = new Map<string, number>();
          if (walletRes.ok) {
            walletRes.wallets.forEach((w) => {
              balancesByCourier.set(w.courierId, Number(w.balanceCop || 0));
            });
          }
          if (couriersRes.couriers.length > 0) {
            setCouriers((prevCouriers) => {
              const prevById = new Map(prevCouriers.map((item) => [item.id, item]));
              return couriersRes.couriers.map((c) => {
                const serverBal = balancesByCourier.get(c.id);
                const prevItem = prevById.get(c.id);
                return {
                  ...c,
                  password: prevItem?.password || '',
                  cedula: c.cedula ? maskSensitiveValue(c.cedula) : c.cedula,
                  payoutAccount:
                    maskCourierPayoutAccount(c.payoutAccount) ?? undefined,
                  ...(serverBal !== undefined
                    ? {
                        walletBalance: serverBal,
                        cupoOperativo: serverBal,
                        operationalCreditCop: serverBal,
                        operationalCreditBalance: serverBal,
                      }
                    : {}),
                };
              });
            });
          }
        } else if (walletRes.ok && walletRes.wallets.length > 0) {
          const balancesByCourier = new Map(
            walletRes.wallets.map((w) => [w.courierId, Number(w.balanceCop || 0)]),
          );
          setCouriers((prev) =>
            prev.map((c) => {
              const serverBal = balancesByCourier.get(c.id);
              if (serverBal === undefined) return c;
              return {
                ...c,
                walletBalance: serverBal,
                cupoOperativo: serverBal,
                operationalCreditCop: serverBal,
                operationalCreditBalance: serverBal,
              };
            }),
          );
        }

        if (walletRes.ok && Array.isArray(walletRes.transactions)) {
          setCourierTransactions(
            walletRes.transactions.map((tx) => ({
              id: tx.id,
              courierId: tx.courierId,
              orderCode: tx.reference,
              type: tx.type,
              amount: Math.abs(Number(tx.amountCop || 0)),
              concept:
                tx.type === 'recarga_cupo'
                  ? `Recarga verificada Wompi · ${tx.reference}`
                  : tx.type === 'retiro'
                    ? `Retiro de saldo · ${tx.reference}`
                    : `${tx.type} · ${tx.reference}`,
              status: tx.type === 'retiro' ? 'Cobrado' : 'Disponible',
              createdAt: tx.createdAt
                ? new Date(tx.createdAt).toLocaleString('es-CO', {
                    dateStyle: 'short',
                    timeStyle: 'short',
                  })
                : 'Hoy',
            })),
          );
        }

        if (appointmentsRes.ok) {
          appointmentsRes.appointments.forEach((apt) =>
            knownAppointmentIdsRef.current.add(apt.id),
          );
          appointmentsSeededRef.current = true;
          setAppointments(appointmentsRes.appointments);
        }

        if (merchantWalletRes.ok) {
          const serverLedger: WalletTransaction[] =
            merchantWalletRes.transactions.map((tx) => ({
              id: tx.id,
              businessId: tx.businessId,
              type: tx.type,
              concept: tx.concept,
              amount: Number(tx.amount || 0),
              status: tx.status,
              createdAt: tx.createdAt,
            }));
          setWalletTransactions((prev) => {
            const nonLedger = prev.filter(
              (tx) =>
                tx.type !== 'bank_payout' && tx.type !== 'membership_offset',
            );
            return [...serverLedger, ...nonLedger];
          });
        }

        if (staffProfilesRes.ok) {
          setAdminAuth((prev) => ({
            ...prev,
            perfilesAdmin: staffProfilesRes.profiles,
          }));
        }
      }
    },
    [mapServerOrdersToRecords],
  );

  const persistMerchantUpdate = useCallback(
    async (
      nextMerchant: BusinessRecord,
      onConfirmed?: (saved: BusinessRecord) => void,
    ): Promise<{ ok: boolean; error?: string; merchant?: BusinessRecord }> => {
      const res = await apiUpdateMerchant(nextMerchant);
      if (res.ok && res.merchant) {
        const saved = res.merchant;
        setBusinesses((prev) =>
          prev.map((item) => (item.id === saved.id ? saved : item)),
        );
        onConfirmed?.(saved);
        return { ok: true, merchant: saved };
      }
      if (res.conflict) {
        const conflictMsg =
          res.error ||
          'Conflicto de versión (HTTP 409): este comercio fue actualizado desde otro dispositivo. Se recargaron los datos actuales desde SQLite.';
        setSecurityNotice(conflictMsg);
        if (res.currentMerchant) {
          const fresh = res.currentMerchant;
          setBusinesses((prev) =>
            prev.map((item) => (item.id === fresh.id ? fresh : item)),
          );
          return { ok: false, error: conflictMsg, merchant: fresh };
        }
        void syncServerOperationalState({ authenticated: true });
        return { ok: false, error: conflictMsg };
      }
      const errMsg =
        res.error ||
        'No se pudo guardar el cambio del comercio en la base de datos del servidor SQLite.';
      setSecurityNotice(errMsg);
      return { ok: false, error: errMsg };
    },
    [syncServerOperationalState],
  );

  const persistBatchMerchantUpdates = useCallback(
    async (
      updates: Array<{
        id: string;
        version?: number;
        patch: Partial<BusinessRecord>;
      }>,
      actionLabel: string,
      onConfirmed?: (saved: BusinessRecord[]) => void,
    ): Promise<boolean> => {
      if (updates.length === 0) return true;
      const res = await apiBatchUpdateMerchants(updates, actionLabel);
      if (res.ok && Array.isArray(res.merchants)) {
        const byId = new Map(res.merchants.map((m) => [m.id, m]));
        setBusinesses((prev) =>
          prev.map((item) => byId.get(item.id) ?? item),
        );
        onConfirmed?.(res.merchants);
        return true;
      }
      if (res.conflict) {
        setSecurityNotice(
          res.error ||
            'Conflicto de versión en operación por lote (HTTP 409). Se recargó el catálogo desde SQLite.',
        );
        void syncServerOperationalState({ authenticated: true });
        return false;
      }
      setSecurityNotice(
        res.error ||
          'No se pudo persistir el cambio masivo en el servidor SQLite.',
      );
      return false;
    },
    [syncServerOperationalState],
  );

  // Sincronización inicial con el servidor SQLite (comercios, sesión JWT para todos los roles, estado de activación, etiquetas y CMS visual)
  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const [merchantsRes, meRes, bootstrapRes, siteSettingsRes, dailyTagsRes] =
          await Promise.all([
            apiFetchMerchants(),
            apiGetCurrentUser(),
            apiBootstrapStatus(),
            apiFetchSiteSettings(),
            apiFetchDailyTags<DailyTagRecord>(),
          ]);
        if (!active) return;

        if (siteSettingsRes.ok && siteSettingsRes.settings) {
          const normalizedMedia = normalizeSiteMediaSettings(
            siteSettingsRes.settings,
          );
          setSiteSettings(normalizedMedia);
          saveCachedSiteMediaSettings(normalizedMedia);
        }

        if (dailyTagsRes.ok && Array.isArray(dailyTagsRes.tags)) {
          setDailyTags(dailyTagsRes.tags);
        }

        const loadedMerchants: BusinessRecord[] = merchantsRes.ok
          ? merchantsRes.merchants
          : businessesRef.current;

        if (merchantsRes.ok) {
          setBusinesses(loadedMerchants);
          setOwners((prevOwners) => {
            const ensured = ensureRealMerchantProfiles(
              loadedMerchants,
              prevOwners,
            );
            return ensured.owners;
          });
        }

        if (bootstrapRes.ok) {
          if (bootstrapRes.initialized) {
            setAdminAuth((prev) => ({
              ...prev,
              system_initialized: true,
              inicializado: true,
              passwordHash: 'server_managed',
            }));
          } else {
            try {
              window.localStorage.removeItem(SYSTEM_INITIALIZED_STORAGE_KEY);
              window.localStorage.removeItem(ADMIN_AUTH_STORAGE_KEY);
              window.localStorage.removeItem(ADMIN_LOCKOUT_STORAGE_KEY);
            } catch {
              // Ignore storage errors
            }
            setAdminAuth((prev) => ({
              ...prev,
              system_initialized: false,
              inicializado: false,
              passwordHash: '',
              perfilesAdmin: [],
            }));
          }
        }

        // Limpiar cualquier rol viejo o correo de prueba degradado en localStorage
        try {
          ['atennto_admin_role', 'admin_role', 'rbac_role', 'atennto_rbac_role'].forEach(
            (legacyKey) => window.localStorage.removeItem(legacyKey),
          );
          const rawStoredSession = window.localStorage.getItem(
            ATENNTO_SESSION_STORAGE_KEY,
          );
          if (rawStoredSession) {
            const parsedSession = JSON.parse(rawStoredSession) as {
              rol?: string | null;
              email?: string | null;
              displayName?: string | null;
            };
            if (
              parsedSession?.rol === 'superadmin' &&
              (parsedSession.email === 'demo@atennto.co' ||
                (typeof parsedSession.displayName === 'string' &&
                  parsedSession.displayName.toUpperCase().includes('SOPORTE')))
            ) {
              const upgraded = normalizeUserSession({
                ...parsedSession,
                email: AUTHORIZED_ADMIN_EMAIL,
                displayName: 'Super Administrador ATENNTO · SUPER_ADMIN',
              });
              window.localStorage.setItem(
                ATENNTO_SESSION_STORAGE_KEY,
                JSON.stringify(upgraded),
              );
              setUserSession(upgraded);
            }
          }
        } catch {
          // Ignore storage errors
        }

        if (meRes.ok && meRes.authenticated && meRes.user) {
          const srv = meRes.user;
          if (srv.role === 'superadmin') {
            if (srv.email) {
              setAdminAuth((prev) => ({
                ...prev,
                system_initialized: true,
                inicializado: true,
                passwordHash: 'server_managed',
                emailGerenteAutorizado: srv.email || prev.emailGerenteAutorizado,
                masterAdmin: prev.masterAdmin
                  ? { ...prev.masterAdmin, email: srv.email, rol: 'SUPER_ADMIN' }
                  : {
                      id: srv.id || 'superadmin-atennto',
                      nombre: srv.name || 'Super Administrador ATENNTO',
                      email: srv.email,
                      telefono: srv.phone || '',
                      rol: 'SUPER_ADMIN',
                      createdAt: Date.now(),
                    },
              }));
            }
            setUserSession(
              normalizeUserSession({
                id: srv.id,
                nombre: srv.name || 'Super Administrador ATENNTO',
                telefono: srv.phone || '',
                rol: 'superadmin',
                comercios: [],
                transporte: null,
                datosBancarios: null,
                role: 'superadmin',
                userId: srv.id,
                email: srv.email || AUTHORIZED_ADMIN_EMAIL,
                displayName: `${srv.name || 'Super Administrador'} · SUPER_ADMIN`,
              }),
            );
            setAdminLoginScreenOpen(false);
          } else if (srv.role === 'owner') {
            const hydratedOwner: OwnerRecord = {
              id: srv.id,
              nombre: srv.name || 'Comerciante ATENNTO',
              email: srv.email || '',
              telefono: srv.phone || '',
              password: '',
            };
            setOwners((prev) => {
              const exists = prev.some((o) => o.id === hydratedOwner.id);
              return exists
                ? prev.map((o) =>
                    o.id === hydratedOwner.id
                      ? { ...o, ...hydratedOwner, password: o.password || '' }
                      : o,
                  )
                : [hydratedOwner, ...prev];
            });
            const linkedBiz = loadedMerchants.filter(
              (b) => b.ownerId === srv.id || (srv.merchant_id && b.id === srv.merchant_id),
            );
            const linkedIds =
              linkedBiz.length > 0
                ? linkedBiz.map((b) => b.id)
                : srv.merchant_id
                  ? [srv.merchant_id]
                  : [];
            setSessionCourierId(null);
            setSessionBuyerId(null);
            setSessionOwnerId(srv.id);
            setSelectedBusinessId(linkedIds[0] ?? null);
            setUserSession(
              normalizeUserSession({
                id: srv.id,
                nombre: hydratedOwner.nombre,
                telefono: hydratedOwner.telefono,
                rol: 'comerciante',
                comercios: linkedIds,
                transporte: null,
                datosBancarios: maskReceiverBankAccount(
                  linkedBiz[0]?.receiverAccount ?? null,
                ),
                role: 'owner',
                userId: srv.id,
                email: hydratedOwner.email,
                displayName: hydratedOwner.nombre,
              }),
            );
            const hashView =
              typeof window !== 'undefined'
                ? parseHashToSpaView(window.location.hash)
                : null;
            if (hashView === 'panel' || currentViewRef.current === 'panel') {
              setCurrentView('panel');
            }
          } else if (srv.role === 'courier') {
            const hydratedCourier: CourierRecord = {
              id: srv.id,
              nombre: srv.name || 'Mandadero ATENNTO',
              email: srv.email || '',
              telefono: srv.phone || '',
              password: '',
              coverageZones: ['urbano_centro'],
              transportMode: 'moto',
              status: 'pendiente_aprobacion',
              inService: false,
              docsVerified: false,
            };
            setCouriers((prev) =>
              prev.some((c) => c.id === hydratedCourier.id)
                ? prev
                : [hydratedCourier, ...prev],
            );
            setSessionOwnerId(null);
            setSessionBuyerId(null);
            setSessionCourierId(srv.id);
            setUserSession(
              normalizeUserSession({
                id: srv.id,
                nombre: hydratedCourier.nombre,
                telefono: hydratedCourier.telefono,
                rol: 'mandadero',
                comercios: [],
                transporte: null,
                datosBancarios: null,
                role: 'courier',
                userId: srv.id,
                email: hydratedCourier.email,
                displayName: hydratedCourier.nombre,
              }),
            );
            setCourierLoginScreenOpen(false);
            const isCourierPath =
              typeof window !== 'undefined' &&
              (isCourierEntryLocation(
                window.location.pathname,
                window.location.search,
              ) ||
                parseHashToSpaView(window.location.hash) === 'mandadero');
            if (isCourierPath || currentViewRef.current === 'mandadero') {
              setCurrentView('mandadero');
            }
          } else if (srv.role === 'buyer') {
            const hydratedBuyer: BuyerRecord = {
              id: srv.id,
              nombre: srv.name || 'Cliente ATENNTO',
              whatsapp: srv.phone || '',
              email: srv.email || undefined,
              vereda: 'Casco Urbano',
              direccion: 'Cisneros, Antioquia',
              password: '',
            };
            setBuyers((prev) =>
              prev.some((b) => b.id === hydratedBuyer.id)
                ? prev
                : [hydratedBuyer, ...prev],
            );
            setSessionOwnerId(null);
            setSessionCourierId(null);
            setSessionBuyerId(srv.id);
            setUserSession(
              normalizeUserSession({
                id: srv.id,
                nombre: hydratedBuyer.nombre,
                telefono: hydratedBuyer.whatsapp,
                rol: 'comprador',
                comercios: [],
                transporte: null,
                datosBancarios: null,
                role: 'buyer',
                userId: srv.id,
                email: hydratedBuyer.email ?? hydratedBuyer.whatsapp,
                displayName: hydratedBuyer.nombre,
              }),
            );
          }

          await syncServerOperationalState({ authenticated: true });
        }
      } finally {
        if (active) {
          setAuthHydrating(false);
        }
      }
    })();
    return () => {
      active = false;
    };
  }, [syncServerOperationalState]);

  // Refrescar estado operativo real desde SQLite al abrir cualquier panel autenticado
  useEffect(() => {
    if (
      currentView === 'superadmin_dashboard' ||
      currentView === 'panel' ||
      currentView === 'mandadero' ||
      currentView === 'mi_cuenta'
    ) {
      void syncServerOperationalState({
        authenticated: hasValidUserSession(userSession),
      });
    }
  }, [currentView, userSession.rol, syncServerOperationalState]);

  // Refresco inmediato de pedidos y citas al desbloquear el celular o volver a la pestaña en paneles de comercio y mandadero
  useEffect(() => {
    const isOperationalPanel =
      currentView === 'panel' ||
      currentView === 'mandadero' ||
      currentView === 'superadmin_dashboard';
    if (!isOperationalPanel || !hasValidUserSession(userSession)) return;

    let lastWakeSyncTs = 0;
    const triggerWakeSync = () => {
      if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      const now = Date.now();
      if (now - lastWakeSyncTs < 4_000) return;
      lastWakeSyncTs = now;
      void syncServerOperationalState({ authenticated: true });
    };

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        triggerWakeSync();
      }
    };

    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('focus', triggerWakeSync);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('focus', triggerWakeSync);
    };
  }, [currentView, userSession, syncServerOperationalState]);

  // Persistencia local estrictamente limitada a sesión UI, vista activa y borrador temporal del Carriel.
  // Los datos maestros y operativos (órdenes, billeteras, dueños, mandaderos, citas y logs) residen en SQLite.
  useEffect(() => {
    try {
      if (sessionOwnerId) {
        window.localStorage.setItem(
          STORAGE_KEYS.sessionOwnerId,
          sessionOwnerId,
        );
      } else {
        window.localStorage.removeItem(STORAGE_KEYS.sessionOwnerId);
      }
    } catch {
      // Ignore storage errors
    }
  }, [sessionOwnerId]);

  useEffect(() => {
    try {
      if (sessionBuyerId) {
        window.localStorage.setItem(
          STORAGE_KEYS.sessionBuyerId,
          sessionBuyerId,
        );
      } else {
        window.localStorage.removeItem(STORAGE_KEYS.sessionBuyerId);
      }
    } catch {
      // Ignore storage errors
    }
  }, [sessionBuyerId]);

  useEffect(() => {
    try {
      if (sessionCourierId) {
        window.localStorage.setItem(
          STORAGE_KEYS.sessionCourierId,
          sessionCourierId,
        );
      } else {
        window.localStorage.removeItem(STORAGE_KEYS.sessionCourierId);
      }
    } catch {
      // Ignore storage errors
    }
  }, [sessionCourierId]);

  useEffect(() => {
    try {
      window.localStorage.setItem(
        STORAGE_KEYS.carriel,
        JSON.stringify(carriel),
      );
    } catch {
      // Ignore storage errors
    }
  }, [carriel]);

  useEffect(() => {
    try {
      if (hasValidUserSession(userSession)) {
        const maskedBank = maskSessionBankAccount(userSession.datosBancarios);
        const safeSession: UserSession = {
          ...userSession,
          datosBancarios: maskedBank,
        };
        const serialized = JSON.stringify(safeSession);
        window.localStorage.setItem(ATENNTO_SESSION_STORAGE_KEY, serialized);
        window.localStorage.setItem(STORAGE_KEYS.userSession, serialized);
      } else {
        window.localStorage.removeItem(ATENNTO_SESSION_STORAGE_KEY);
        window.localStorage.removeItem(STORAGE_KEYS.userSession);
      }
    } catch {
      // Ignore storage errors
    }
  }, [userSession]);

  // Sincronización integral del estado global reactivo (window.appState) para auditoría e inspección SPA
  useEffect(() => {
    try {
      (
        window as unknown as {
          appState?: {
            currentView: SpaView;
            selectedBusinessId: string | null;
            userSession: UserSession | null;
            carriel: CarrielState;
            orders: OrderRecord[];
            comercios: BusinessRecord[];
            mandaderos: CourierRecord[];
            configuracion: WompiGatewayConfig;
            transacciones: WompiTransactionRecord[];
          };
        }
      ).appState = {
        currentView,
        selectedBusinessId: activeLocalId ?? selectedBusinessId,
        userSession: hasValidUserSession(userSession) ? userSession : null,
        carriel,
        orders,
        comercios: businesses,
        mandaderos: couriers,
        configuracion: wompiConfig,
        transacciones: wompiTransactions,
      };
    } catch {
      // Ignore window assignment errors
    }
  }, [
    currentView,
    activeLocalId,
    selectedBusinessId,
    userSession,
    carriel,
    orders,
    businesses,
    couriers,
    wompiConfig,
    wompiTransactions,
  ]);

  // Garantizar scroll suave al inicio en cada transición SPA entre vistas
  useEffect(() => {
    if (typeof window === 'undefined') return;
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [currentView, activeLocalId]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEYS.activeView, currentView);
    } catch {
      // Ignore storage errors
    }
  }, [currentView]);

  // Sin temporizadores automáticos de re-render global: la vista solo cambia por interacción del usuario.

  const syncComercioUrlParam = useCallback((businessId: string | null) => {
    if (typeof window === 'undefined') return;
    try {
      const url = new URL(window.location.href);
      const currentParam = url.searchParams.get('comercio');
      if (businessId) {
        if (currentParam === businessId) return;
        url.searchParams.set('comercio', businessId);
      } else {
        if (!url.searchParams.has('comercio')) return;
        url.searchParams.delete('comercio');
      }
      const nextSearch = url.searchParams.toString();
      const nextUrl = `${url.pathname}${nextSearch ? `?${nextSearch}` : ''}${url.hash}`;
      window.history.replaceState(window.history.state, document.title, nextUrl);
    } catch {
      // Ignore history errors
    }
  }, []);

  const pendingSharedComercioRef = useRef<string | null>(
    typeof window !== 'undefined'
      ? new URLSearchParams(window.location.search).get('comercio')
      : null,
  );

  // Enlace directo (?comercio=id-o-slug) o retorno de pasarela (?transaccion=exitosa)
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('transaccion') === 'exitosa') {
      setWompiFeedbackBanner({
        tone: 'success',
        text: 'Transacción verificada vía Wompi Bancolombia. Gracias por usar los pagos seguros de ATENNTO.',
      });
      try {
        const url = new URL(window.location.href);
        url.searchParams.delete('transaccion');
        const nextSearch = url.searchParams.toString();
        const cleanUrl = `${url.pathname}${nextSearch ? `?${nextSearch}` : ''}${url.hash}`;
        window.history.replaceState({}, document.title, cleanUrl);
      } catch {
        // Ignore history errors
      }
    }

    const handlePopStateComercio = () => {
      const nextParam = new URLSearchParams(window.location.search).get(
        'comercio',
      );
      if (nextParam) {
        const found = matchBusinessByQueryParam(
          businessesRef.current,
          nextParam,
        );
        if (found) {
          pendingSharedComercioRef.current = null;
          setHighlightedBusinessId(found.id);
          setActiveLocalId(found.id);
          setCurrentView('local');
        } else {
          pendingSharedComercioRef.current = nextParam;
        }
      } else if (currentViewRef.current === 'local') {
        setCurrentView('directorio');
      }
    };

    window.addEventListener('popstate', handlePopStateComercio);
    return () => window.removeEventListener('popstate', handlePopStateComercio);
  }, []);

  // Resuelve ?comercio=<id-o-slug> incluso tras recarga (F5) y carga asíncrona de SQLite
  useEffect(() => {
    const sharedQuery = pendingSharedComercioRef.current;
    if (!sharedQuery || businesses.length === 0) return;
    const found = matchBusinessByQueryParam(businesses, sharedQuery);
    if (!found) return;
    pendingSharedComercioRef.current = null;
    setHighlightedBusinessId(found.id);
    setActiveLocalId(found.id);
    setCurrentView('local');
    syncComercioUrlParam(found.id);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [businesses, syncComercioUrlParam]);

  const isSuperadmin =
    userSession.rol === 'superadmin' || userSession.role === 'superadmin';

  const currentOwner = useMemo(
    () =>
      isSuperadmin
        ? null
        : owners.find((o) => o.id === sessionOwnerId) ?? null,
    [owners, sessionOwnerId, isSuperadmin],
  );

  const currentBuyer = useMemo(
    () => buyers.find((b) => b.id === sessionBuyerId) ?? null,
    [buyers, sessionBuyerId],
  );

  const currentCourier = useMemo(
    () => couriers.find((c) => c.id === sessionCourierId) ?? null,
    [couriers, sessionCourierId],
  );

  const effectiveRole: CanonicalUserRole | null = isSuperadmin
    ? 'superadmin'
    : currentOwner
      ? 'comerciante'
      : currentCourier
        ? 'mandadero'
        : currentBuyer
          ? 'comprador'
          : userSession.rol ?? mapLegacyRoleToCanonical(userSession.role);

  const activeServiceCouriersCount = useMemo(
    () => couriers.filter((c) => c.inService && isCourierOperational(c)).length,
    [couriers],
  );

  const ownerBusinesses = useMemo(
    () =>
      currentOwner
        ? businesses.filter(
            (b) =>
              b.ownerId === currentOwner.id ||
              userSession.comercios.includes(b.id),
          )
        : [],
    [businesses, currentOwner, userSession.comercios],
  );

  const selectedDashboardBusiness = useMemo(
    () => ownerBusinesses.find((b) => b.id === selectedBusinessId) ?? null,
    [ownerBusinesses, selectedBusinessId],
  );

  // Referencias estables para el motor de notificaciones push y sincronización entre pestañas/dispositivos
  const knownOrderIdsRef = useRef<Set<string>>(
    new Set(orders.map((o) => o.id)),
  );
  const knownAppointmentIdsRef = useRef<Set<string>>(
    new Set(appointments.map((a) => a.id)),
  );
  const appointmentsSeededRef = useRef(false);
  const businessesRef = useRef(businesses);
  businessesRef.current = businesses;
  const currentOwnerRef = useRef(currentOwner);
  currentOwnerRef.current = currentOwner;
  const ownerBusinessesRef = useRef(ownerBusinesses);
  ownerBusinessesRef.current = ownerBusinesses;
  const currentCourierRef = useRef(currentCourier);
  currentCourierRef.current = currentCourier;
  const pushPrefsRef = useRef(pushPrefs);
  pushPrefsRef.current = pushPrefs;

  useEffect(() => {
    savePushPrefs(pushPrefs);
  }, [pushPrefs]);

  // Sincroniza automáticamente el estado de permisos push del comerciante o mandadero en sesión
  useEffect(() => {
    const ownerId =
      currentOwner && currentOwner.role !== 'superadmin'
        ? currentOwner.id
        : null;
    const courierId = currentCourier ? currentCourier.id : null;
    if (!ownerId && !courierId) return;

    setPushRegistry((prev) => {
      let changed = false;
      const next = { ...prev };

      if (ownerId) {
        const key = `merchant:${ownerId}`;
        const existing = prev[key];
        const nextEnabled = pushPrefs.merchantEnabled;
        const nextSound = pushPrefs.soundEnabled;
        const nextQuiet = pushPrefs.merchantQuietHours.enabled;
        if (
          !existing ||
          existing.permission !== notificationPermission ||
          existing.enabled !== nextEnabled ||
          existing.soundEnabled !== nextSound ||
          existing.quietHoursEnabled !== nextQuiet
        ) {
          next[key] = {
            userId: ownerId,
            role: 'merchant',
            permission: notificationPermission,
            enabled: nextEnabled,
            soundEnabled: nextSound,
            quietHoursEnabled: nextQuiet,
            updatedAt: Date.now(),
          };
          changed = true;
        }
      }

      if (courierId) {
        const key = `courier:${courierId}`;
        const existing = prev[key];
        const nextEnabled = pushPrefs.courierEnabled;
        const nextSound = pushPrefs.soundEnabled;
        const nextQuiet = pushPrefs.courierQuietHours.enabled;
        if (
          !existing ||
          existing.permission !== notificationPermission ||
          existing.enabled !== nextEnabled ||
          existing.soundEnabled !== nextSound ||
          existing.quietHoursEnabled !== nextQuiet
        ) {
          next[key] = {
            userId: courierId,
            role: 'courier',
            permission: notificationPermission,
            enabled: nextEnabled,
            soundEnabled: nextSound,
            quietHoursEnabled: nextQuiet,
            updatedAt: Date.now(),
          };
          changed = true;
        }
      }

      return changed ? next : prev;
    });
  }, [
    currentOwner,
    currentCourier,
    notificationPermission,
    pushPrefs.merchantEnabled,
    pushPrefs.courierEnabled,
    pushPrefs.soundEnabled,
    pushPrefs.merchantQuietHours.enabled,
    pushPrefs.courierQuietHours.enabled,
  ]);

  const enqueueLivePushAlert = useCallback((item: LivePushAlertItem) => {
    setLivePushAlerts((prev) => [item, ...prev].slice(0, 4));
    window.setTimeout(() => {
      setLivePushAlerts((prev) => prev.filter((a) => a.id !== item.id));
    }, 9000);
  }, []);

  const dispatchPushAlertsForOrders = useCallback(
    (incomingOrders: OrderRecord[], mode: 'new' | 'ready_for_courier') => {
      if (incomingOrders.length === 0) return;

      const owner = currentOwnerRef.current;
      const ownedBizList = ownerBusinessesRef.current;
      const courier = currentCourierRef.current;
      const allBusinesses = businessesRef.current;
      const prefs = pushPrefsRef.current;

      incomingOrders.forEach((order) => {
        const storeName =
          allBusinesses.find((b) => b.id === order.businessId)?.nombre ??
          'Comercio Cisneros';

        // 1. Alerta para el comercio propietario cuando recibe un nuevo pedido
        if (
          mode === 'new' &&
          owner &&
          prefs.merchantEnabled &&
          (order.status === 'Recibido' ||
            order.status === 'Despacho Solicitado') &&
          ownedBizList.some((b) => b.id === order.businessId)
        ) {
          const eventKey = `merchant:${owner.id}:${order.id}`;
          if (!hasNotifiedEvent(eventKey)) {
            markEventNotified(eventKey);
            const merchantQuiet = prefs.merchantQuietHours;
            const merchantInQuiet = isWithinQuietHours(merchantQuiet);
            const shouldDeliverVisual =
              !merchantInQuiet || merchantQuiet.muteSoundOnly;

            if (shouldDeliverVisual) {
              const title = `Nuevo pedido recibido · ${order.code}`;
              const body = `${storeName} · ${order.quantity} ítem(s) (${order.itemName}) · ${formatCop(order.totalAmount)} · Cliente: ${order.customerName}`;
              const result = sendWebNotification({
                role: 'merchant',
                title,
                body,
                tag: eventKey,
                requireInteraction: !merchantInQuiet,
                silent: merchantInQuiet,
                onClick: () => {
                  setSelectedBusinessId(order.businessId);
                  setDashboardTab('ventas');
                  setCurrentView('panel');
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                },
              });
              if (prefs.soundEnabled && !merchantInQuiet) {
                playNotificationChime('merchant');
              }
              enqueueLivePushAlert({
                id: `${eventKey}-${Date.now()}`,
                role: 'merchant',
                title,
                body,
                orderId: order.id,
                businessId: order.businessId,
                createdAt: Date.now(),
                deliveredViaOs: result.delivered,
                silencedByQuietHours: merchantInQuiet,
              });
            }
          }
        }

        // 2. Alerta para el mandadero en servicio cuando hay un nuevo domicilio disponible
        if (
          courier &&
          prefs.courierEnabled &&
          isCourierOperational(courier) &&
          courier.inService &&
          !order.courierId &&
          order.status !== 'Entregado'
        ) {
          const eligibility = isTransportEligibleForPackage(
            courier.transportMode,
            order.packageTier ?? 'mochila',
            isOrderVeredal(order.deliveryZone),
          );
          const trustEligibility = evaluateCourierTrustForOrder({
            courier,
            order,
          });
          if (eligibility.eligible && trustEligibility.eligible) {
            const eventKey =
              mode === 'ready_for_courier'
                ? `courier-ready:${courier.id}:${order.id}`
                : `courier:${courier.id}:${order.id}`;
            if (!hasNotifiedEvent(eventKey)) {
              markEventNotified(eventKey);
              const courierQuiet = prefs.courierQuietHours;
              const courierInQuiet = isWithinQuietHours(courierQuiet);
              const shouldDeliverVisual =
                !courierInQuiet || courierQuiet.muteSoundOnly;

              if (shouldDeliverVisual) {
                const title =
                  mode === 'ready_for_courier'
                    ? `Domicilio listo para recoger · ${order.code}`
                    : `Nuevo domicilio disponible · ${order.code}`;
                const destination = order.deliveryZone || order.customerAddress;
                const body = `Recoger en ${storeName} → ${destination} · Flete ${formatCop(order.deliveryFee ?? 0)}`;
                const result = sendWebNotification({
                  role: 'courier',
                  title,
                  body,
                  tag: eventKey,
                  requireInteraction: !courierInQuiet,
                  silent: courierInQuiet,
                  onClick: () => {
                    setCurrentView('mandadero');
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  },
                });
                if (prefs.soundEnabled && !courierInQuiet) {
                  playNotificationChime('courier');
                }
                enqueueLivePushAlert({
                  id: `${eventKey}-${Date.now()}`,
                  role: 'courier',
                  title,
                  body,
                  orderId: order.id,
                  businessId: order.businessId,
                  createdAt: Date.now(),
                  deliveredViaOs: result.delivered,
                  silencedByQuietHours: courierInQuiet,
                });
              }
            }
          }
        }
      });
    },
    [enqueueLivePushAlert],
  );

  const deliverGlobalBroadcastLocally = useCallback(
    (broadcast: GlobalBroadcastRecord) => {
      const eventKey = `global_broadcast:${broadcast.id}`;
      if (hasNotifiedEvent(eventKey)) return;

      const hasOwner = Boolean(
        currentOwnerRef.current && currentOwnerRef.current.role !== 'superadmin',
      );
      const hasCourier = Boolean(currentCourierRef.current);

      const matchesAudience =
        broadcast.audience === 'todos' ||
        (broadcast.audience === 'comerciantes' && hasOwner) ||
        (broadcast.audience === 'mandaderos' && hasCourier);

      if (!matchesAudience && (hasOwner || hasCourier)) return;

      markEventNotified(eventKey);
      const categoryLabel =
        broadcast.category === 'mantenimiento'
          ? 'Mantenimiento ATENNTO'
          : broadcast.category === 'seguridad'
            ? 'Alerta de Seguridad'
            : broadcast.category === 'operativo'
              ? 'Aviso Operativo'
              : 'Torre de Control ATENNTO';

      const osTitle = `${categoryLabel} · ${broadcast.title}`;
      const result = sendWebNotification({
        role: 'system',
        title: osTitle,
        body: broadcast.message,
        tag: `atennto-global-${broadcast.id}`,
        requireInteraction:
          broadcast.category === 'mantenimiento' ||
          broadcast.category === 'seguridad',
      });

      if (pushPrefsRef.current.soundEnabled) {
        playNotificationChime('system');
      }

      enqueueLivePushAlert({
        id: `global-${broadcast.id}-${Date.now()}`,
        role: 'system',
        title: osTitle,
        body: broadcast.message,
        createdAt: Date.now(),
        deliveredViaOs: result.delivered,
      });
    },
    [enqueueLivePushAlert],
  );

  const notifyMerchantOfNewAppointment = useCallback(
    (incomingApt: AppointmentRecord) => {
      // Notificar EXCLUSIVAMENTE al comerciante dueño (nunca a mandaderos Aquí Fue)
      const owner = currentOwnerRef.current;
      if (!owner || owner.role === 'superadmin') return;
      const prefs = pushPrefsRef.current;
      const ownedBizList = ownerBusinessesRef.current;
      if (
        !prefs.merchantEnabled ||
        !ownedBizList.some((b) => b.id === incomingApt.businessId)
      ) {
        return;
      }
      if (
        incomingApt.status === 'cancelada' ||
        String(incomingApt.status) === 'no_show'
      ) {
        return;
      }
      const eventKey = `merchant:apt:${owner.id}:${incomingApt.id}`;
      if (hasNotifiedEvent(eventKey)) return;
      markEventNotified(eventKey);

      const merchantQuiet = prefs.merchantQuietHours;
      const merchantInQuiet = isWithinQuietHours(merchantQuiet);
      if (merchantInQuiet && !merchantQuiet.muteSoundOnly) return;

      const title = `Nueva cita agendada · ${incomingApt.code}`;
      const body = `${incomingApt.serviceName} (${
        incomingApt.modality === 'a_domicilio' ? 'A domicilio' : 'En local'
      }) · ${incomingApt.date} ${incomingApt.startTime} · Cliente: ${incomingApt.clientName}`;
      const result = sendWebNotification({
        role: 'merchant',
        title,
        body,
        tag: eventKey,
        requireInteraction: !merchantInQuiet,
        silent: merchantInQuiet,
        onClick: () => {
          setSelectedBusinessId(incomingApt.businessId);
          setDashboardTab('agenda');
          setCurrentView('panel');
          window.scrollTo({ top: 0, behavior: 'smooth' });
        },
      });
      if (prefs.soundEnabled && !merchantInQuiet) {
        playNotificationChime('merchant');
      }
      enqueueLivePushAlert({
        id: `${eventKey}-${Date.now()}`,
        role: 'merchant',
        title,
        body,
        businessId: incomingApt.businessId,
        createdAt: Date.now(),
        deliveredViaOs: result.delivered,
        silencedByQuietHours: merchantInQuiet,
      });
    },
    [enqueueLivePushAlert],
  );

  // Sincronización en tiempo real entre pestañas (BroadcastChannel + localStorage storage event)
  useEffect(() => {
    const unsubscribeBroadcast = subscribeToOrderEvents((message) => {
      if (message.type === 'NEW_ORDERS' && Array.isArray(message.orders)) {
        const unseen = message.orders.filter(
          (o) => !knownOrderIdsRef.current.has(o.id),
        );
        if (unseen.length > 0) {
          unseen.forEach((o) => knownOrderIdsRef.current.add(o.id));
          setOrders((prev) => {
            const existingIds = new Set(prev.map((p) => p.id));
            const toPrepend = unseen.filter((o) => !existingIds.has(o.id));
            return toPrepend.length > 0 ? [...toPrepend, ...prev] : prev;
          });
        }
        dispatchPushAlertsForOrders(message.orders, 'new');
      } else if (message.type === 'ORDER_READY_FOR_COURIER' && message.order) {
        const updatedOrder = message.order;
        setOrders((prev) =>
          prev.map((o) => (o.id === updatedOrder.id ? updatedOrder : o)),
        );
        dispatchPushAlertsForOrders([updatedOrder], 'ready_for_courier');
      } else if (
        message.type === 'GLOBAL_ADMIN_BROADCAST' &&
        message.broadcast
      ) {
        const incoming = message.broadcast;
        setGlobalBroadcasts((prev) =>
          prev.some((b) => b.id === incoming.id)
            ? prev
            : [incoming, ...prev].slice(0, 40),
        );
        deliverGlobalBroadcastLocally(incoming);
      } else if (message.type === 'NEW_APPOINTMENT' && message.appointment) {
        const incomingApt = message.appointment;
        knownAppointmentIdsRef.current.add(incomingApt.id);
        setAppointments((prev) =>
          prev.some((a) => a.id === incomingApt.id)
            ? prev
            : [incomingApt, ...prev],
        );
        // Notificar EXCLUSIVAMENTE al comerciante dueño (nunca a mandaderos Aquí Fue)
        notifyMerchantOfNewAppointment(incomingApt);
      }
    });

    const handleStorageSync = (event: StorageEvent) => {
      if (event.key === STORAGE_KEYS.orders && event.newValue) {
        try {
          const parsed = JSON.parse(event.newValue) as OrderRecord[];
          if (!Array.isArray(parsed)) return;
          const newlyArrived = parsed.filter(
            (o) => !knownOrderIdsRef.current.has(o.id),
          );
          parsed.forEach((o) => knownOrderIdsRef.current.add(o.id));
          setOrders(parsed);
          if (newlyArrived.length > 0) {
            dispatchPushAlertsForOrders(newlyArrived, 'new');
          }
        } catch {
          // Ignore malformed storage payload
        }
      } else if (event.key === STORAGE_KEYS.dailyTags && event.newValue) {
        try {
          const parsed = JSON.parse(event.newValue) as DailyTagRecord[];
          if (Array.isArray(parsed)) {
            setDailyTags(parsed);
          }
        } catch {
          // Ignore malformed storage payload
        }
      } else if (event.key === STORAGE_KEYS.pushRegistry && event.newValue) {
        try {
          const parsed = JSON.parse(event.newValue) as Record<
            string,
            UserPushSubscriptionRecord
          >;
          if (parsed && typeof parsed === 'object') {
            setPushRegistry(parsed);
          }
        } catch {
          // Ignore malformed storage payload
        }
      } else if (
        event.key === STORAGE_KEYS.globalBroadcasts &&
        event.newValue
      ) {
        try {
          const parsed = JSON.parse(event.newValue) as GlobalBroadcastRecord[];
          if (Array.isArray(parsed)) {
            setGlobalBroadcasts(parsed);
            if (parsed.length > 0) {
              deliverGlobalBroadcastLocally(parsed[0]);
            }
          }
        } catch {
          // Ignore malformed storage payload
        }
      } else if (event.key === STORAGE_KEYS.appointments && event.newValue) {
        try {
          const parsed = JSON.parse(event.newValue) as AppointmentRecord[];
          if (Array.isArray(parsed)) {
            const newlyArrived = parsed.filter(
              (a) => !knownAppointmentIdsRef.current.has(a.id),
            );
            parsed.forEach((a) => knownAppointmentIdsRef.current.add(a.id));
            setAppointments(parsed);
            if (appointmentsSeededRef.current && newlyArrived.length > 0) {
              newlyArrived.forEach((apt) =>
                notifyMerchantOfNewAppointment(apt),
              );
            }
          }
        } catch {
          // Ignore malformed storage payload
        }
      }
    };

    const handleWindowFocus = () => {
      const latest = getNotificationPermissionState();
      setNotificationPermission((prev) => (prev === latest ? prev : latest));
    };

    window.addEventListener('storage', handleStorageSync);
    window.addEventListener('focus', handleWindowFocus);
    return () => {
      unsubscribeBroadcast();
      window.removeEventListener('storage', handleStorageSync);
      window.removeEventListener('focus', handleWindowFocus);
    };
  }, [
    dispatchPushAlertsForOrders,
    deliverGlobalBroadcastLocally,
    notifyMerchantOfNewAppointment,
  ]);

  // Polling periódico multi-dispositivo de citas para comerciantes en sesión (detecta reservas de otros clientes/navegadores)
  useEffect(() => {
    const merchantOwnerId =
      currentOwner && currentOwner.role !== 'superadmin' && !isSuperadmin
        ? currentOwner.id
        : null;
    if (!merchantOwnerId) return;

    let cancelled = false;
    let inFlight = false;

    const pollMerchantAppointments = async () => {
      if (cancelled || inFlight) return;
      if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
      inFlight = true;
      try {
        const res = await apiFetchAppointments();
        if (cancelled || !res.ok || !Array.isArray(res.appointments)) return;
        const incoming = res.appointments;
        if (!appointmentsSeededRef.current) {
          incoming.forEach((apt) => knownAppointmentIdsRef.current.add(apt.id));
          appointmentsSeededRef.current = true;
          setAppointments(incoming);
          return;
        }

        const unseen = incoming.filter(
          (apt) => !knownAppointmentIdsRef.current.has(apt.id),
        );
        incoming.forEach((apt) => knownAppointmentIdsRef.current.add(apt.id));
        setAppointments(incoming);

        if (unseen.length > 0) {
          unseen.forEach((apt) => notifyMerchantOfNewAppointment(apt));
        }
      } catch {
        // Ignore transient network errors on weak mobile signal
      } finally {
        inFlight = false;
      }
    };

    void pollMerchantAppointments();
    const intervalId = window.setInterval(() => {
      if (
        typeof document === 'undefined' ||
        document.visibilityState === 'visible'
      ) {
        void pollMerchantAppointments();
      }
    }, 20_000);

    const handleVisibilityRefresh = () => {
      if (document.visibilityState === 'visible') {
        void pollMerchantAppointments();
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityRefresh);
    return () => {
      cancelled = true;
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', handleVisibilityRefresh);
    };
  }, [currentOwner, isSuperadmin, notifyMerchantOfNewAppointment]);

  useEffect(() => {
    setPushFeedback(null);
  }, [currentView]);

  const handleEnablePushForRole = async (role: 'merchant' | 'courier') => {
    setPushFeedback(null);
    const result = await requestWebNotificationPermission();
    setNotificationPermission(result);
    if (result === 'granted') {
      setPushPrefs((prev) => ({
        ...prev,
        merchantEnabled: role === 'merchant' ? true : prev.merchantEnabled,
        courierEnabled: role === 'courier' ? true : prev.courierEnabled,
      }));
      setPushFeedback(
        role === 'merchant'
          ? 'Notificaciones push activadas para nuevos pedidos.'
          : 'Notificaciones push activadas para nuevos domicilios.',
      );
    } else if (result === 'denied') {
      setPushFeedback(
        'Permiso denegado. Permite notificaciones en la configuración del navegador.',
      );
    }
  };

  const handleTogglePushForRole = (role: 'merchant' | 'courier') => {
    setPushFeedback(null);
    setPushPrefs((prev) => {
      const nextValue =
        role === 'merchant' ? !prev.merchantEnabled : !prev.courierEnabled;
      setPushFeedback(
        nextValue
          ? 'Alertas push reanudadas.'
          : 'Alertas push pausadas temporalmente.',
      );
      return role === 'merchant'
        ? { ...prev, merchantEnabled: nextValue }
        : { ...prev, courierEnabled: nextValue };
    });
  };

  const handleTogglePushSound = () => {
    setPushPrefs((prev) => ({ ...prev, soundEnabled: !prev.soundEnabled }));
  };

  const handleUpdateQuietHours = (
    role: 'merchant' | 'courier',
    next: QuietHoursConfig,
  ) => {
    setPushPrefs((prev) =>
      role === 'merchant'
        ? { ...prev, merchantQuietHours: next }
        : { ...prev, courierQuietHours: next },
    );
    if (!next.enabled) {
      setPushFeedback('Horario de silencio desactivado.');
    } else if (next.days.length === 0) {
      setPushFeedback(
        'Horario de silencio guardado, pero falta elegir al menos un día.',
      );
    } else {
      setPushFeedback(
        `Horario de silencio guardado: ${formatQuietTime12h(next.startTime)} a ${formatQuietTime12h(next.endTime)} (${next.muteSoundOnly ? 'sin alertas sonoras' : 'silencio total'}).`,
      );
    }
  };

  const handleSendTestPush = (role: 'merchant' | 'courier') => {
    const roleQuiet =
      role === 'merchant'
        ? pushPrefs.merchantQuietHours
        : pushPrefs.courierQuietHours;
    const inQuiet = isWithinQuietHours(roleQuiet);

    if (inQuiet && !roleQuiet.muteSoundOnly) {
      setPushFeedback(
        `Silencio total activo hasta las ${formatQuietTime12h(roleQuiet.endTime)}: no se envió timbre ni push emergente.`,
      );
      return;
    }

    const title =
      role === 'merchant'
        ? 'Alerta de prueba · Nuevo pedido ATENNTO'
        : 'Alerta de prueba · Nuevo domicilio Aquí Fue';
    const body =
      role === 'merchant'
        ? `${selectedDashboardBusiness?.nombre ?? 'Tu comercio'} recibirá avisos como este apenas llegue un pedido.`
        : 'Recibirás avisos como este cada vez que haya un nuevo domicilio disponible en Cisneros.';

    const res = sendWebNotification({
      role,
      title,
      body,
      tag: `atennto-test-${role}-${Date.now()}`,
      requireInteraction: false,
      silent: inQuiet,
    });

    if (pushPrefs.soundEnabled && !inQuiet) {
      playNotificationChime(role);
    }

    enqueueLivePushAlert({
      id: `test-${role}-${Date.now()}`,
      role,
      title,
      body,
      createdAt: Date.now(),
      deliveredViaOs: res.delivered,
      silencedByQuietHours: inQuiet,
    });

    if (inQuiet) {
      setPushFeedback(
        `Prueba enviada en silencio (Horario de silencio activo hasta las ${formatQuietTime12h(roleQuiet.endTime)}).`,
      );
    } else {
      setPushFeedback(
        res.delivered
          ? 'Notificación de prueba enviada al sistema y al panel.'
          : 'Alerta visual mostrada en el panel (el navegador o vista previa bloqueó el aviso nativo).',
      );
    }
  };

  const handlePushAlertAction = (alert: LivePushAlertItem) => {
    if (alert.role === 'merchant') {
      if (alert.businessId) setSelectedBusinessId(alert.businessId);
      setDashboardTab('ventas');
      setCurrentView('panel');
    } else {
      setCurrentView('mandadero');
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const merchantPushControls: DashboardPushControls = {
    permission: notificationPermission,
    enabled: pushPrefs.merchantEnabled,
    soundEnabled: pushPrefs.soundEnabled,
    quietHours: pushPrefs.merchantQuietHours,
    feedbackMessage: pushFeedback,
    onEnable: () => {
      void handleEnablePushForRole('merchant');
    },
    onToggleEnabled: () => handleTogglePushForRole('merchant'),
    onToggleSound: handleTogglePushSound,
    onUpdateQuietHours: (next) => handleUpdateQuietHours('merchant', next),
    onSendTest: () => handleSendTestPush('merchant'),
  };

  const courierPushControls: DashboardPushControls = {
    permission: notificationPermission,
    enabled: pushPrefs.courierEnabled,
    soundEnabled: pushPrefs.soundEnabled,
    quietHours: pushPrefs.courierQuietHours,
    feedbackMessage: pushFeedback,
    onEnable: () => {
      void handleEnablePushForRole('courier');
    },
    onToggleEnabled: () => handleTogglePushForRole('courier'),
    onToggleSound: handleTogglePushSound,
    onUpdateQuietHours: (next) => handleUpdateQuietHours('courier', next),
    onSendTest: () => handleSendTestPush('courier'),
  };

  // Sincronizar appState.userSession con los datos estrictos por perfil (comercios, transporte, datosBancarios)
  useEffect(() => {
    if (isSuperadmin) {
      const master = adminAuth.masterAdmin;
      setUserSession((prev) => {
        const resolvedId = prev.id || master?.id || SUPERADMIN_ACCOUNT.id;
        const resolvedEmail =
          prev.email ||
          master?.email ||
          adminAuth.emailGerenteAutorizado ||
          AUTHORIZED_ADMIN_EMAIL;
        const resolvedName =
          prev.nombre || master?.nombre || SUPERADMIN_ACCOUNT.nombre;
        const resolvedPhone =
          prev.telefono || master?.telefono || SUPERADMIN_ACCOUNT.telefono;
        if (
          prev.rol === 'superadmin' &&
          prev.id === resolvedId &&
          prev.email === resolvedEmail &&
          prev.comercios.length === 0 &&
          prev.transporte === null &&
          prev.datosBancarios === null
        ) {
          return prev;
        }
        return {
          id: resolvedId,
          nombre: resolvedName,
          telefono: resolvedPhone,
          rol: 'superadmin',
          comercios: [],
          transporte: null,
          datosBancarios: null,
          role: 'superadmin',
          userId: resolvedId,
          email: resolvedEmail,
          displayName: prev.displayName || resolvedName,
        };
      });
      return;
    }

    if (currentOwner) {
      const bizIds = ownerBusinesses.map((b) => b.id);
      const bank = maskReceiverBankAccount(
        selectedDashboardBusiness?.receiverAccount ??
          ownerBusinesses[0]?.receiverAccount ??
          null,
      );
      setUserSession((prev) => {
        const sameBiz =
          prev.comercios.length === bizIds.length &&
          prev.comercios.every((id, i) => id === bizIds[i]);
        const sameBank =
          JSON.stringify(prev.datosBancarios) === JSON.stringify(bank);
        if (
          prev.rol === 'comerciante' &&
          prev.id === currentOwner.id &&
          prev.nombre === currentOwner.nombre &&
          prev.telefono === currentOwner.telefono &&
          sameBiz &&
          sameBank &&
          prev.transporte === null
        ) {
          return prev;
        }
        return {
          id: currentOwner.id,
          nombre: currentOwner.nombre,
          telefono: currentOwner.telefono,
          rol: 'comerciante',
          comercios: bizIds,
          transporte: null,
          datosBancarios: bank,
          role: 'owner',
          userId: currentOwner.id,
          email: currentOwner.email,
          displayName: currentOwner.nombre,
        };
      });
      return;
    }

    if (currentCourier) {
      const nextTransport = {
        tipo: currentCourier.transportMode,
        placa: currentCourier.placa,
        estado: currentCourier.inService
          ? ('activo' as const)
          : ('inactivo' as const),
        lat: currentCourier.lat,
        lng: currentCourier.lng,
      };
      const nextBank = maskCourierPayoutAccount(currentCourier.payoutAccount);
      setUserSession((prev) => {
        if (
          prev.rol === 'mandadero' &&
          prev.id === currentCourier.id &&
          prev.nombre === currentCourier.nombre &&
          prev.telefono === currentCourier.telefono &&
          JSON.stringify(prev.transporte) === JSON.stringify(nextTransport) &&
          JSON.stringify(prev.datosBancarios) === JSON.stringify(nextBank)
        ) {
          return prev;
        }
        return {
          id: currentCourier.id,
          nombre: currentCourier.nombre,
          telefono: currentCourier.telefono,
          rol: 'mandadero',
          comercios: [],
          transporte: nextTransport,
          datosBancarios: nextBank,
          role: 'courier',
          userId: currentCourier.id,
          email: currentCourier.email,
          displayName: currentCourier.nombre,
        };
      });
      return;
    }

    if (currentBuyer) {
      setUserSession((prev) => {
        if (
          prev.rol === 'comprador' &&
          prev.id === currentBuyer.id &&
          prev.nombre === currentBuyer.nombre &&
          prev.telefono === currentBuyer.whatsapp &&
          prev.comercios.length === 0 &&
          prev.transporte === null &&
          prev.datosBancarios === null
        ) {
          return prev;
        }
        return {
          id: currentBuyer.id,
          nombre: currentBuyer.nombre,
          telefono: currentBuyer.whatsapp,
          rol: 'comprador',
          comercios: [],
          transporte: null,
          datosBancarios: null,
          role: 'buyer',
          userId: currentBuyer.id,
          email: currentBuyer.email ?? currentBuyer.whatsapp,
          displayName: currentBuyer.nombre,
        };
      });
    }
  }, [
    isSuperadmin,
    currentOwner,
    ownerBusinesses,
    selectedDashboardBusiness,
    currentCourier,
    currentBuyer,
  ]);

  const currentViewRef = useRef<SpaView>(currentView);
  currentViewRef.current = currentView;
  const activeLocalIdRef = useRef<string | null>(activeLocalId);
  activeLocalIdRef.current = activeLocalId;
  const effectiveRoleRef = useRef<CanonicalUserRole | null>(effectiveRole);
  effectiveRoleRef.current = effectiveRole;

  const triggerSecurityRedirect = useCallback((attemptedLabel?: string) => {
    setCurrentView('directorio');
    if (typeof window !== 'undefined') {
      try {
        window.history.replaceState(null, '', SPA_VIEW_TO_HASH.directorio);
      } catch {
        // Ignore history errors
      }
    }
    setSecurityNotice(
      attemptedLabel
        ? `Acceso restringido a ${attemptedLabel}: inicia sesión con una cuenta autorizada para ingresar.`
        : 'Acceso restringido: inicia sesión con una cuenta autorizada.',
    );
  }, []);

  const navigateToView = useCallback(
    (target: SpaView) => {
      if (!canRoleAccessView(target, effectiveRole)) {
        triggerSecurityRedirect(SPA_VIEW_TO_HASH[target]);
        return;
      }
      if (target !== 'local') {
        syncComercioUrlParam(null);
      }
      setCurrentView(target);
    },
    [effectiveRole, triggerSecurityRedirect, syncComercioUrlParam],
  );

  // Guard de navegación por URL hash, ruta /admin y ruta privada /mandadero (?acceso=mandadero)
  useEffect(() => {
    const enforceRouteGuard = () => {
      const isAdminPath = isAdminEntryPathname(window.location.pathname);
      const isCourierPath = isCourierEntryLocation(
        window.location.pathname,
        window.location.search,
      );
      const parsed = parseHashToSpaView(window.location.hash);

      if (isAdminPath || parsed === 'superadmin_dashboard') {
        setCourierLoginScreenOpen(false);
        if (effectiveRoleRef.current === 'superadmin') {
          setAdminLoginScreenOpen(false);
          if (currentViewRef.current !== 'superadmin_dashboard') {
            setCurrentView('superadmin_dashboard');
          }
          return;
        }
        void refreshAdminBootstrapStatus();
        setAdminLoginScreenOpen(true);
        try {
          if (window.location.pathname !== '/admin/login') {
            window.history.replaceState(null, '', '/admin/login');
          }
        } catch {
          // Ignore history errors
        }
        return;
      }

      setAdminLoginScreenOpen(false);

      if (isCourierPath || parsed === 'mandadero') {
        if (effectiveRoleRef.current === 'mandadero') {
          setCourierLoginScreenOpen(false);
          if (currentViewRef.current !== 'mandadero') {
            setCurrentView('mandadero');
          }
          return;
        }
        setCourierLoginScreenOpen(true);
        return;
      }

      setCourierLoginScreenOpen(false);
      if (!parsed) return;
      if (!canRoleAccessView(parsed, effectiveRoleRef.current)) {
        triggerSecurityRedirect(
          window.location.hash || SPA_VIEW_TO_HASH[parsed],
        );
        return;
      }
      if (parsed === 'local' && !activeLocalIdRef.current) return;
      if (parsed !== currentViewRef.current) {
        setCurrentView(parsed);
      }
    };

    window.addEventListener('hashchange', enforceRouteGuard);
    window.addEventListener('popstate', enforceRouteGuard);
    return () => {
      window.removeEventListener('hashchange', enforceRouteGuard);
      window.removeEventListener('popstate', enforceRouteGuard);
    };
  }, [triggerSecurityRedirect, refreshAdminBootstrapStatus]);

  // Verificación única tras hidratar la sesión desde SQLite: detecta /admin, /mandadero (?acceso=mandadero) o hash protegido sin expulsar usuarios autenticados
  useEffect(() => {
    if (typeof window === 'undefined' || authHydrating || initialRouteCheckedRef.current) {
      return;
    }
    initialRouteCheckedRef.current = true;
    const isAdminPath = isAdminEntryPathname(window.location.pathname);
    const isCourierPath = isCourierEntryLocation(
      window.location.pathname,
      window.location.search,
    );
    const initialParsed = parseHashToSpaView(window.location.hash);

    if (isAdminPath || initialParsed === 'superadmin_dashboard') {
      if (effectiveRoleRef.current === 'superadmin') {
        setAdminLoginScreenOpen(false);
        setCurrentView('superadmin_dashboard');
      } else {
        void refreshAdminBootstrapStatus();
        setAdminLoginScreenOpen(true);
        try {
          if (window.location.pathname !== '/admin/login') {
            window.history.replaceState(null, '', '/admin/login');
          }
        } catch {
          // Ignore history errors
        }
      }
      return;
    }

    if (isCourierPath || initialParsed === 'mandadero') {
      if (effectiveRoleRef.current === 'mandadero') {
        setCourierLoginScreenOpen(false);
        setCurrentView('mandadero');
      } else {
        setCourierLoginScreenOpen(true);
      }
      return;
    }

    if (
      initialParsed &&
      initialParsed !== 'gateway_bienvenida' &&
      !canRoleAccessView(initialParsed, effectiveRoleRef.current)
    ) {
      triggerSecurityRedirect(
        window.location.hash || SPA_VIEW_TO_HASH[initialParsed],
      );
    }
  }, [authHydrating, triggerSecurityRedirect, refreshAdminBootstrapStatus]);

  // Sincronizar URL con la vista autorizada actual (/admin/* y /mandadero/* sin hash)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (adminLoginScreenOpen || courierLoginScreenOpen) return;

    if (currentView === 'superadmin_dashboard') {
      try {
        if (
          !window.location.pathname.startsWith('/admin') ||
          window.location.pathname === '/admin/login' ||
          window.location.hash
        ) {
          window.history.replaceState(null, '', '/admin');
        }
      } catch {
        // Ignore history errors
      }
      return;
    }

    if (currentView === 'mandadero') {
      try {
        if (
          !window.location.pathname.startsWith('/mandadero') ||
          window.location.hash
        ) {
          window.history.replaceState(null, '', '/mandadero');
        }
      } catch {
        // Ignore history errors
      }
      return;
    }

    const expectedHash = SPA_VIEW_TO_HASH[currentView];
    const currentHash = window.location.hash;
    const isDirectoryAnchor =
      currentView === 'directorio' &&
      (currentHash === '#directorio-grid' ||
        currentHash === '#aqui-fue' ||
        currentHash === '#asesoria' ||
        currentHash === '#agencia-software' ||
        currentHash === '#planes');
    if (
      window.location.pathname.startsWith('/admin') ||
      window.location.pathname.startsWith('/mandadero')
    ) {
      try {
        window.history.replaceState(null, '', `/${expectedHash}`);
      } catch {
        // Ignore
      }
      return;
    }
    if (!isDirectoryAnchor && currentHash !== expectedHash) {
      try {
        window.history.replaceState(null, '', expectedHash);
      } catch {
        // Ignore history errors
      }
    }
  }, [currentView, adminLoginScreenOpen, courierLoginScreenOpen]);

  useEffect(() => {
    if (authHydrating) return;
    if (!currentOwner) {
      setSelectedBusinessId(null);
      if (currentView === 'panel') {
        triggerSecurityRedirect('#panel_comercio');
      }
      return;
    }

    if (
      ownerBusinesses.length > 0 &&
      !ownerBusinesses.some((b) => b.id === selectedBusinessId)
    ) {
      setSelectedBusinessId(ownerBusinesses[0].id);
    }
  }, [
    authHydrating,
    currentOwner,
    ownerBusinesses,
    selectedBusinessId,
    currentView,
    triggerSecurityRedirect,
  ]);

  useEffect(() => {
    if (authHydrating) return;
    if (!currentCourier && currentView === 'mandadero') {
      triggerSecurityRedirect('#panel_mandadero');
    }
  }, [authHydrating, currentCourier, currentView, triggerSecurityRedirect]);

  useEffect(() => {
    if (authHydrating) return;
    if (isSuperadmin) {
      setAdminLoginScreenOpen(false);
    }
    if (!isSuperadmin && currentView === 'superadmin_dashboard') {
      setCurrentView('directorio');
      void refreshAdminBootstrapStatus();
      setAdminLoginScreenOpen(true);
    }
  }, [authHydrating, isSuperadmin, currentView, refreshAdminBootstrapStatus]);

  // Cierre automático de sesión tras 15 minutos de inactividad en la Torre de Control
  useEffect(() => {
    if (!isSuperadmin || typeof window === 'undefined') return;

    let inactivityTimer: number | undefined;
    let lastActivityAt = Date.now();

    const triggerInactivityLogout = () => {
      try {
        window.localStorage.removeItem(ATENNTO_SESSION_STORAGE_KEY);
        window.localStorage.removeItem(STORAGE_KEYS.userSession);
        window.localStorage.removeItem(STORAGE_KEYS.activeView);
      } catch {
        // Ignore storage errors
      }
      setSessionOwnerId(null);
      setSessionBuyerId(null);
      setSessionCourierId(null);
      setSelectedBusinessId(null);
      setActiveLocalId(null);
      setCarrielOpen(false);
      setCocoOpen(false);
      setModalState({ type: 'closed' });
      setCourierLoginScreenOpen(false);
      setUserSession(buildEmptyUserSession());
      setCurrentView('directorio');
      setSecurityNotice(
        'Sesión de Torre de Control cerrada automáticamente tras 15 minutos de inactividad por seguridad.',
      );
      try {
        window.history.replaceState(null, '', SPA_VIEW_TO_HASH.directorio);
      } catch {
        // Ignore history errors
      }
      window.scrollTo({ top: 0, behavior: 'smooth' });
    };

    const scheduleTimer = () => {
      if (inactivityTimer !== undefined) {
        window.clearTimeout(inactivityTimer);
      }
      inactivityTimer = window.setTimeout(
        triggerInactivityLogout,
        ADMIN_INACTIVITY_TIMEOUT_MS,
      );
    };

    const handleUserActivity = () => {
      const now = Date.now();
      if (now - lastActivityAt < 1000) return;
      lastActivityAt = now;
      scheduleTimer();
    };

    const activityEvents: Array<keyof WindowEventMap> = [
      'mousemove',
      'mousedown',
      'keydown',
      'touchstart',
      'scroll',
      'click',
    ];

    scheduleTimer();
    activityEvents.forEach((evt) =>
      window.addEventListener(evt, handleUserActivity, { passive: true }),
    );

    return () => {
      if (inactivityTimer !== undefined) {
        window.clearTimeout(inactivityTimer);
      }
      activityEvents.forEach((evt) =>
        window.removeEventListener(evt, handleUserActivity),
      );
    };
  }, [isSuperadmin]);

  useEffect(() => {
    if (authHydrating) return;
    if (!currentBuyer && currentView === 'mi_cuenta') {
      triggerSecurityRedirect('#mi_cuenta');
    }
  }, [authHydrating, currentBuyer, currentView, triggerSecurityRedirect]);

  useEffect(() => {
    if (authHydrating) return;
    if (
      currentView === 'seguimiento' &&
      !canRoleAccessView('seguimiento', effectiveRole)
    ) {
      triggerSecurityRedirect('#seguimiento');
    }
  }, [authHydrating, currentView, effectiveRole, triggerSecurityRedirect]);

  const activeLocalBusiness = useMemo(
    () => businesses.find((b) => b.id === activeLocalId) ?? null,
    [businesses, activeLocalId],
  );

  // Regla de privacidad del comprador: solo puede rastrear sus propios pedidos (o los creados en su sesión); Superadmin puede auditar cualquiera
  const canInspectOrder = useCallback(
    (ord: OrderRecord | null): boolean => {
      if (!ord) return false;
      if (isSuperadmin) return true;
      if (effectiveRole === 'comerciante' || effectiveRole === 'mandadero') {
        return false;
      }
      if (sessionBuyerId && ord.buyerId === sessionBuyerId) return true;
      if (sessionOrderIds.includes(ord.id)) return true;
      if (currentBuyer) {
        const buyerDigits = currentBuyer.whatsapp.replace(/\D/g, '');
        const orderDigits = ord.customerPhone.replace(/\D/g, '');
        if (
          buyerDigits.length >= 7 &&
          (orderDigits.endsWith(buyerDigits.slice(-10)) ||
            buyerDigits.endsWith(orderDigits.slice(-10)))
        ) {
          return true;
        }
        if (
          normalizeText(ord.customerName) === normalizeText(currentBuyer.nombre)
        ) {
          return true;
        }
      }
      return false;
    },
    [isSuperadmin, effectiveRole, sessionBuyerId, sessionOrderIds, currentBuyer],
  );

  const activeOrder = useMemo(() => {
    const candidate = orders.find((o) => o.id === activeOrderId) ?? null;
    if (candidate && canInspectOrder(candidate)) return candidate;
    // Fallback al pedido más reciente que SÍ pertenezca al usuario actual
    return orders.find((o) => canInspectOrder(o)) ?? null;
  }, [orders, activeOrderId, canInspectOrder]);

  const activeOrderBusiness = useMemo(
    () =>
      activeOrder
        ? businesses.find((b) => b.id === activeOrder.businessId) ?? null
        : null,
    [businesses, activeOrder],
  );

  // Defensa en profundidad: aislar estrictamente los datos que recibe cada rol
  const merchantScopedOrders = useMemo(() => {
    if (!currentOwner) return [];
    const ownIds = new Set(ownerBusinesses.map((b) => b.id));
    return orders.filter((o) => ownIds.has(o.businessId));
  }, [currentOwner, ownerBusinesses, orders]);

  const merchantScopedWalletTx = useMemo(() => {
    if (!currentOwner) return [];
    const ownIds = new Set(ownerBusinesses.map((b) => b.id));
    return walletTransactions.filter((tx) => ownIds.has(tx.businessId));
  }, [currentOwner, ownerBusinesses, walletTransactions]);

  const courierScopedOrders = useMemo(() => {
    if (!currentCourier) return [];
    // El mandadero NUNCA ve pedidos ya tomados por otro repartidor
    return orders.filter(
      (o) =>
        o.courierId === currentCourier.id ||
        (!o.courierId && o.status !== 'Entregado' && !o.cancelledByAdmin),
    );
  }, [currentCourier, orders]);

  const courierScopedTransactions = useMemo(() => {
    if (!currentCourier) return [];
    return courierTransactions.filter((t) => t.courierId === currentCourier.id);
  }, [currentCourier, courierTransactions]);

  // Espacio destacado de publicidad general ATENNTO: Padrino y Socio rotados equitativamente en su nivel
  const featuredAds = useMemo(() => {
    const activeBusinesses = businesses.filter((b) =>
      isBusinessPubliclyActive(b),
    );
    const padrinos = rotateArray(
      activeBusinesses.filter((b) => b.plan === 'padrino'),
      planRotationOffset,
    );
    const socios = rotateArray(
      activeBusinesses.filter((b) => b.plan === 'socio'),
      planRotationOffset,
    );
    return [...padrinos, ...socios];
  }, [businesses, planRotationOffset]);

  const availableCategories = useMemo(() => {
    const set = new Set<string>();
    for (const item of businesses) {
      if (!isBusinessPubliclyActive(item)) continue;
      if (selectedSector !== 'Todos' && item.sector !== selectedSector) {
        continue;
      }
      if (item.categoria) {
        set.add(item.categoria);
      }
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'es'));
  }, [businesses, selectedSector]);

  // Vitrina Pública:
  // Orden estricto por nivel (Padrino -> Socio -> Parcero -> Vecino)
  // con rotación automática y equitativa entre comercios del mismo plan
  const filteredBusinesses = useMemo(() => {
    const normalizedQuery = normalizeText(searchQuery.trim());

    const matched = businesses.filter((item) => {
      if (!isBusinessPubliclyActive(item)) {
        return false;
      }
      if (selectedSector !== 'Todos' && item.sector !== selectedSector) {
        return false;
      }
      if (
        selectedCategoria !== 'Todas' &&
        (item.categoria || '') !== selectedCategoria
      ) {
        return false;
      }
      if (selectedTag !== 'Todos' && !item.tags.includes(selectedTag)) {
        return false;
      }
      if (normalizedQuery.length > 0) {
        const haystack = normalizeText(
          `${item.nombre} ${item.sector} ${item.sectorOriginal || ''} ${item.categoria || ''} ${item.tags.join(' ')} ${item.direccion} ${item.descripcion}`,
        );
        return haystack.includes(normalizedQuery);
      }
      return true;
    });

    const padrinos = rotateArray(
      matched.filter((b) => b.plan === 'padrino'),
      planRotationOffset,
    );
    const socios = rotateArray(
      matched.filter((b) => b.plan === 'socio'),
      planRotationOffset,
    );
    const parceros = rotateArray(
      matched.filter((b) => b.plan === 'parcero'),
      planRotationOffset,
    );
    const vecinosActivos = rotateArray(
      matched.filter((b) => b.plan === 'vecino' && !b.planSinAsignar),
      planRotationOffset,
    );
    const sinPlan = rotateArray(
      matched.filter((b) => b.plan === 'vecino' && Boolean(b.planSinAsignar)),
      planRotationOffset,
    );

    return [...padrinos, ...socios, ...parceros, ...vecinosActivos, ...sinPlan];
  }, [
    businesses,
    searchQuery,
    selectedSector,
    selectedCategoria,
    selectedTag,
    planRotationOffset,
  ]);

  const handleEnterLocal = (businessId: string) => {
    const biz = businesses.find((b) => b.id === businessId);
    setBusinessMetrics((prev) => {
      const current = prev[businessId] ?? { visits: 0, whatsappClicks: 0 };
      return {
        ...prev,
        [businessId]: {
          ...current,
          visits: current.visits + 1,
        },
      };
    });
    if (biz) {
      setSectorSearches((prev) => ({
        ...prev,
        [biz.sector]: (prev[biz.sector] ?? 0) + 1,
      }));
    }
    setActiveLocalId(businessId);
    setHighlightedBusinessId(businessId);
    setCurrentView('local');
    syncComercioUrlParam(businessId);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleTrackWhatsAppClick = (businessId: string) => {
    setBusinessMetrics((prev) => {
      const current = prev[businessId] ?? { visits: 1, whatsappClicks: 0 };
      return {
        ...prev,
        [businessId]: {
          ...current,
          whatsappClicks: current.whatsappClicks + 1,
        },
      };
    });
  };

  const handleBackToDirectory = () => {
    syncComercioUrlParam(null);
    setCurrentView('directorio');
    window.setTimeout(() => {
      const target =
        (activeLocalId && document.getElementById(`comercio-${activeLocalId}`)) ||
        document.getElementById('directorio');
      if (target) {
        target.scrollIntoView({ behavior: 'smooth', block: 'center' });
      } else {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    }, 40);
  };

  const handleNavigateAnchor = (href: string) => {
    syncComercioUrlParam(null);
    setCurrentView('directorio');
    const id = href.replace('#', '');
    window.setTimeout(() => {
      document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' });
    }, 40);
  };

  const handleOpenDashboard = (tab: DashboardTab = 'ficha') => {
    syncComercioUrlParam(null);
    setDashboardTab(tab);
    setCurrentView('panel');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleRegisterOwnerAndBusiness = async (
    payload: RegisterOwnerPayload,
  ): Promise<{ ok: boolean; error?: string }> => {
    const duplicate = owners.some(
      (o) => o.email.toLowerCase() === payload.ownerEmail.toLowerCase(),
    );
    if (duplicate) {
      return {
        ok: false,
        error:
          'Ya existe una cuenta registrada con ese correo. Ingresa desde la pestaña "Ya tengo cuenta".',
      };
    }

    const cleanPhone = payload.ownerPhone.replace(/\D/g, '');
    const waPhone = cleanPhone.startsWith('57')
      ? cleanPhone
      : `57${cleanPhone}`;

    if (!payload.legalConsentAccepted) {
      return {
        ok: false,
        error:
          'Debes aceptar la autorización de Habeas Data (Ley 1581 de 2012) y los Términos de Afiliación para continuar.',
      };
    }

    const reg = await apiRegisterUser({
      role: 'owner',
      name: payload.ownerName,
      email: payload.ownerEmail,
      phone: cleanPhone,
      password: payload.ownerPassword,
      accepted: true,
      legalConsentAccepted: true,
      consent_type: 'merchant_kyb',
    });
    if (!reg.ok || !reg.user) {
      return {
        ok: false,
        error:
          reg.error ||
          'No fue posible registrar tu cuenta en el servidor. Intenta nuevamente.',
      };
    }

    const newOwnerId = reg.user.id;
    const slug = normalizeText(payload.businessName)
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');
    const newBizId = `${slug || 'comercio'}-${Date.now().toString().slice(-4)}`;

    const newOwner: OwnerRecord = {
      id: newOwnerId,
      nombre: payload.ownerName,
      telefono: cleanPhone,
      email: payload.ownerEmail,
      password: '',
    };

    const baseCoords = getBusinessCoordinates({ id: newBizId });
    const newBusiness: BusinessRecord = {
      id: newBizId,
      ownerId: newOwnerId,
      nombre: payload.businessName,
      sector: payload.businessSector,
      tags: sectorDefaultTags(payload.businessSector),
      plan: 'vecino',
      publicStatus: 'pendiente_aprobacion',
      aliadoVerificado: false,
      kybStatus: 'pendiente_verificacion',
      kyb: payload.kyb,
      direccion: payload.businessAddress,
      lat: baseCoords.lat,
      lng: baseCoords.lng,
      telefono: waPhone,
      foto: SECTOR_DEFAULT_PHOTO[payload.businessSector],
      horario: 'Lun a Sáb · 8:00 a.m. – 6:00 p.m.',
      descripcion: `Comercio local de ${payload.businessSector} ubicado en ${payload.businessAddress}, Cisneros.`,
    };

    const merchantRes = await apiCreateMerchant(newBusiness, {
      accepted: true,
    });
    const savedBusiness = merchantRes.ok && merchantRes.merchant
      ? merchantRes.merchant
      : newBusiness;

    setOwners((prev) => [...prev, newOwner]);
    setBusinesses((prev) => [savedBusiness, ...prev]);

    appendAuditLog(
      'estado',
      'Nueva solicitud comercial (pendiente de aprobación)',
      savedBusiness.nombre,
      `Modalidad ${payload.kyb?.modality === 'formal' ? `Formal · NIT ${maskSensitiveValue(payload.kyb?.nit) || 'N/A'}` : `Tradicional · C.C. ${maskSensitiveValue(payload.kyb?.ownerCedula) || 'N/A'}`}. Estado inicial: pendiente_aprobacion (oculto del directorio público hasta validación gerencial).`,
    );
    setSessionOwnerId(newOwnerId);
    setUserSession(
      normalizeUserSession({
        id: newOwnerId,
        nombre: newOwner.nombre,
        telefono: newOwner.telefono,
        rol: 'comerciante',
        comercios: [savedBusiness.id],
        transporte: null,
        datosBancarios: null,
        role: 'owner',
        userId: newOwnerId,
        email: newOwner.email,
        displayName: newOwner.nombre,
      }),
    );
    setSelectedBusinessId(savedBusiness.id);
    setModalState({ type: 'closed' });
    setDashboardTab('ficha');
    setCurrentView('panel');
    window.scrollTo({ top: 0, behavior: 'smooth' });

    return { ok: true };
  };

  const openSuperadminSession = (account?: {
    id: string;
    nombre: string;
    email: string;
    telefono?: string;
    displayName?: string;
  }) => {
    const master = adminAuth.masterAdmin;
    const resolvedId = account?.id || master?.id || SUPERADMIN_ACCOUNT.id;
    const resolvedNombre =
      account?.nombre || master?.nombre || SUPERADMIN_ACCOUNT.nombre;
    const resolvedEmail =
      account?.email ||
      master?.email ||
      adminAuth.emailGerenteAutorizado ||
      AUTHORIZED_ADMIN_EMAIL;
    const resolvedPhone =
      account?.telefono || master?.telefono || SUPERADMIN_ACCOUNT.telefono;
    const resolvedDisplayName = account?.displayName || resolvedNombre;

    const adminSession = normalizeUserSession({
      id: resolvedId,
      nombre: resolvedNombre,
      telefono: resolvedPhone,
      rol: 'superadmin',
      comercios: [],
      transporte: null,
      datosBancarios: null,
      role: 'superadmin',
      userId: resolvedId,
      email: resolvedEmail,
      displayName: resolvedDisplayName,
    });
    try {
      const serialized = JSON.stringify(adminSession);
      window.localStorage.setItem(ATENNTO_SESSION_STORAGE_KEY, serialized);
      window.localStorage.setItem(STORAGE_KEYS.userSession, serialized);
      window.localStorage.setItem(
        STORAGE_KEYS.activeView,
        'superadmin_dashboard',
      );
    } catch {
      // Ignore storage errors
    }
    setSessionOwnerId(null);
    setSessionCourierId(null);
    setSessionBuyerId(null);
    setSelectedBusinessId(null);
    setSecurityNotice(null);
    setUserSession(adminSession);
    setModalState({ type: 'closed' });
    setCurrentView('superadmin_dashboard');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSetupInitialAdmin = async (payload: {
    nombre: string;
    email: string;
    telefono: string;
    password: string;
    confirmPassword: string;
  }): Promise<{ ok: boolean; error?: string }> => {
    if (getAdminAuthMode(adminAuth) === 'modo_login') {
      return {
        ok: false,
        error:
          'El sistema ya fue inicializado. La pantalla de activación inicial está bloqueada permanentemente.',
      };
    }

    const cleanName = payload.nombre.trim();
    const normalizedEmail = payload.email.trim().toLowerCase();
    const cleanPhone = payload.telefono.trim();

    if (cleanName.length < 3) {
      return {
        ok: false,
        error: 'Ingresa el nombre completo del Administrador Maestro (mínimo 3 caracteres).',
      };
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      return {
        ok: false,
        error: 'Ingresa un correo institucional o principal válido.',
      };
    }

    if (normalizePhoneDigits(cleanPhone).length < 7) {
      return {
        ok: false,
        error: 'Ingresa un teléfono de contacto válido (mínimo 7 dígitos).',
      };
    }

    if (payload.password.length < ADMIN_MIN_PASSWORD_LENGTH) {
      return {
        ok: false,
        error: `La Contraseña Maestra debe tener mínimo ${ADMIN_MIN_PASSWORD_LENGTH} caracteres.`,
      };
    }

    if (payload.password !== payload.confirmPassword) {
      return {
        ok: false,
        error: 'Las contraseñas maestras no coinciden. Verifica ambos campos.',
      };
    }

    // Activación 100 % validada en el servidor SQLite — sin fallback local ni hashes en localStorage
    const serverBootstrap = await apiBootstrapAdmin({
      name: cleanName,
      email: normalizedEmail,
      phone: cleanPhone,
      password: payload.password,
    });
    if (!serverBootstrap.ok || !serverBootstrap.user) {
      if (serverBootstrap.error?.toLowerCase().includes('inicializado')) {
        void refreshAdminBootstrapStatus();
      }
      return {
        ok: false,
        error:
          serverBootstrap.error ||
          'No se pudo completar la activación inicial en el servidor. Intenta nuevamente.',
      };
    }

    const serverUserId = serverBootstrap.user.id || SUPERADMIN_ACCOUNT.id;
    const nowTs = Date.now();
    setAdminAuth({
      system_initialized: true,
      inicializado: true,
      emailGerenteAutorizado: normalizedEmail,
      passwordHash: 'server_managed',
      initializedAt: nowTs,
      masterAdmin: {
        id: serverUserId,
        nombre: cleanName,
        email: normalizedEmail,
        telefono: cleanPhone,
        rol: 'SUPER_ADMIN',
        createdAt: nowTs,
      },
      perfilesAdmin: [],
    });
    resetAdminLockoutState();
    openSuperadminSession({
      id: serverUserId,
      nombre: cleanName,
      email: normalizedEmail,
      telefono: cleanPhone,
      displayName: `${cleanName} · SUPER_ADMIN`,
    });
    void syncServerOperationalState({ authenticated: true });
    return { ok: true };
  };

  const handleUpdateCurrentAdminPassword = async (payload: {
    currentPassword: string;
    newPassword: string;
    confirmPassword: string;
  }): Promise<{ ok: boolean; error?: string; message?: string }> => {
    if (!isSuperadmin) {
      return { ok: false, error: 'Sesión administrativa no autorizada.' };
    }
    if (!payload.currentPassword.trim()) {
      return {
        ok: false,
        error: 'Ingresa tu contraseña actual para validar el cambio en el servidor.',
      };
    }
    if (payload.newPassword.length < ADMIN_MIN_PASSWORD_LENGTH) {
      return {
        ok: false,
        error: `La nueva contraseña debe tener mínimo ${ADMIN_MIN_PASSWORD_LENGTH} caracteres.`,
      };
    }
    if (payload.newPassword !== payload.confirmPassword) {
      return {
        ok: false,
        error: 'La confirmación de la nueva contraseña no coincide.',
      };
    }

    const res = await apiChangeOwnPassword({
      currentPassword: payload.currentPassword,
      newPassword: payload.newPassword,
    });
    if (!res.ok) {
      return {
        ok: false,
        error:
          res.error ||
          'No se pudo actualizar la contraseña en el servidor SQLite.',
      };
    }

    setAdminAuth((prev) => ({
      ...prev,
      passwordUpdatedAt: Date.now(),
    }));
    const profileIdentifier =
      userSession.email ||
      userSession.telefono ||
      userSession.nombre ||
      'Super Administrador';
    appendAuditLog(
      'credenciales',
      'Actualización de contraseña administrativa (SQLite)',
      profileIdentifier,
      `${userSession.nombre || profileIdentifier} actualizó su propia contraseña con cifrado bcrypt en SQLite.`,
    );
    return {
      ok: true,
      message:
        res.message ||
        `Contraseña de ${profileIdentifier} actualizada correctamente en SQLite.`,
    };
  };

  const canCurrentAdminManageProfiles = (): boolean => {
    if (!isSuperadmin) return false;
    const masterEmail = (
      adminAuth.masterAdmin?.email ||
      adminAuth.emailGerenteAutorizado ||
      AUTHORIZED_ADMIN_EMAIL
    )
      .trim()
      .toLowerCase();
    const activeEmail = (userSession.email || '').trim().toLowerCase();
    return (
      activeEmail === masterEmail ||
      (Boolean(adminAuth.masterAdmin?.id) &&
        userSession.id === adminAuth.masterAdmin?.id)
    );
  };

  const handleCreateAdminProfile = async (payload: {
    nombre: string;
    email: string;
    telefono?: string;
    cargo: AdminProfileRole;
    permissions?: import('./utils/adminSecurity').AdminPermissionsMap;
    password: string;
  }): Promise<{
    ok: boolean;
    error?: string;
    profile?: AdminProfileRecord;
  }> => {
    if (!canCurrentAdminManageProfiles()) {
      const masterEmail =
        adminAuth.masterAdmin?.email ||
        adminAuth.emailGerenteAutorizado ||
        AUTHORIZED_ADMIN_EMAIL;
      return {
        ok: false,
        error: `Solo el Super Administrador (${masterEmail}) puede crear y gestionar accesos del equipo ATENNTO.`,
      };
    }
    if (payload.password.length < ADMIN_MIN_PASSWORD_LENGTH) {
      return {
        ok: false,
        error: `La contraseña asignada debe tener mínimo ${ADMIN_MIN_PASSWORD_LENGTH} caracteres.`,
      };
    }
    const res = await apiCreateAdminStaffProfile<AdminProfileRecord>({
      nombre: payload.nombre,
      email: payload.email,
      telefono: payload.telefono,
      cargo: payload.cargo,
      permissions: payload.permissions as unknown as
        | Record<string, unknown>
        | undefined,
      password: payload.password,
    });
    if (!res.ok || !res.profile) {
      return {
        ok: false,
        error:
          res.error ||
          'No se pudo crear el perfil de equipo en el servidor SQLite.',
      };
    }
    const createdProfile = res.profile;
    setAdminAuth((prev) => ({
      ...prev,
      perfilesAdmin: [
        createdProfile,
        ...prev.perfilesAdmin.filter((p) => p.id !== createdProfile.id),
      ],
    }));
    const identifier =
      createdProfile.email || createdProfile.telefono || createdProfile.nombre;
    const roleLabel =
      ADMIN_PROFILE_ROLE_META[createdProfile.cargo]?.label ||
      createdProfile.cargo;
    appendAuditLog(
      'credenciales',
      'Nuevo acceso de equipo ATENNTO creado (SQLite)',
      `${createdProfile.nombre} (${identifier})`,
      `Rol asignado: ${roleLabel}. Credencial cifrada con bcrypt en SQLite y matriz RBAC guardada.`,
    );
    return { ok: true, profile: createdProfile };
  };

  const handleUpdateAdminProfilePermissions = async (
    profileId: string,
    permissions: import('./utils/adminSecurity').AdminPermissionsMap,
  ): Promise<{ ok: boolean; error?: string }> => {
    if (!canCurrentAdminManageProfiles()) {
      return {
        ok: false,
        error: 'No tienes permisos para modificar perfiles del equipo.',
      };
    }
    const res = await apiUpdateAdminStaffProfile<AdminProfileRecord>(profileId, {
      permissions: permissions as unknown as Record<string, unknown>,
    });
    if (!res.ok || !res.profile) {
      const msg =
        res.error || 'No se pudieron actualizar los permisos RBAC en SQLite.';
      setSecurityNotice(msg);
      return { ok: false, error: msg };
    }
    const updatedProfile = res.profile;
    setAdminAuth((prev) => ({
      ...prev,
      perfilesAdmin: prev.perfilesAdmin.map((p) =>
        p.id === profileId ? updatedProfile : p,
      ),
    }));
    const identifier =
      updatedProfile.email || updatedProfile.telefono || updatedProfile.nombre;
    appendAuditLog(
      'credenciales',
      'Permisos RBAC actualizados (SQLite)',
      `${updatedProfile.nombre} (${identifier})`,
      'El Super Administrador actualizó los permisos granulares por módulo (RBAC) en SQLite.',
    );
    return { ok: true };
  };

  const handleToggleAdminProfileActive = async (
    profileId: string,
    active: boolean,
  ): Promise<{ ok: boolean; error?: string }> => {
    if (!canCurrentAdminManageProfiles()) {
      return {
        ok: false,
        error: 'No tienes permisos para suspender o reactivar perfiles.',
      };
    }
    const res = await apiUpdateAdminStaffProfile<AdminProfileRecord>(profileId, {
      activo: active,
    });
    if (!res.ok || !res.profile) {
      const msg =
        res.error || 'No se pudo actualizar el estado del colaborador en SQLite.';
      setSecurityNotice(msg);
      return { ok: false, error: msg };
    }
    const updatedProfile = res.profile;
    setAdminAuth((prev) => ({
      ...prev,
      perfilesAdmin: prev.perfilesAdmin.map((p) =>
        p.id === profileId ? updatedProfile : p,
      ),
    }));
    const identifier =
      updatedProfile.email || updatedProfile.telefono || updatedProfile.nombre;
    appendAuditLog(
      'credenciales',
      active
        ? 'Acceso de equipo reactivado (SQLite)'
        : 'Acceso de equipo suspendido (SQLite)',
      `${updatedProfile.nombre} (${identifier})`,
      active
        ? 'Se habilitó nuevamente el acceso del colaborador a la Torre de Control en SQLite.'
        : 'Se suspendió preventivamente el acceso del colaborador a la Torre de Control en SQLite.',
    );
    return { ok: true };
  };

  const handleResetAdminProfilePassword = async (
    profileId: string,
    newPassword: string,
  ): Promise<{ ok: boolean; error?: string }> => {
    if (!canCurrentAdminManageProfiles()) {
      return {
        ok: false,
        error: 'No tienes permisos para restablecer contraseñas del equipo.',
      };
    }
    if (newPassword.length < ADMIN_MIN_PASSWORD_LENGTH) {
      return {
        ok: false,
        error: `La contraseña debe tener mínimo ${ADMIN_MIN_PASSWORD_LENGTH} caracteres.`,
      };
    }
    const res = await apiUpdateAdminStaffProfile<AdminProfileRecord>(profileId, {
      password: newPassword,
    });
    if (!res.ok || !res.profile) {
      return {
        ok: false,
        error:
          res.error ||
          'No se pudo restablecer la contraseña del colaborador en SQLite.',
      };
    }
    const updatedProfile = res.profile;
    setAdminAuth((prev) => ({
      ...prev,
      perfilesAdmin: prev.perfilesAdmin.map((p) =>
        p.id === profileId ? updatedProfile : p,
      ),
    }));
    const identifier =
      updatedProfile.email || updatedProfile.telefono || updatedProfile.nombre;
    appendAuditLog(
      'credenciales',
      'Restablecimiento de contraseña de miembro del equipo (SQLite)',
      `${updatedProfile.nombre} (${identifier})`,
      'El Super Administrador asignó una nueva contraseña cifrada con bcrypt en SQLite.',
    );
    return { ok: true };
  };

  const handleDeleteAdminProfile = async (
    profileId: string,
  ): Promise<{ ok: boolean; error?: string }> => {
    if (!canCurrentAdminManageProfiles()) {
      return {
        ok: false,
        error: 'No tienes permisos para eliminar perfiles del equipo.',
      };
    }
    const existing = adminAuth.perfilesAdmin.find((p) => p.id === profileId);
    const res = await apiDeleteAdminStaffProfile(profileId);
    if (!res.ok) {
      const msg =
        res.error || 'No se pudo eliminar el perfil del equipo en SQLite.';
      setSecurityNotice(msg);
      return { ok: false, error: msg };
    }
    setAdminAuth((prev) => ({
      ...prev,
      perfilesAdmin: prev.perfilesAdmin.filter((p) => p.id !== profileId),
    }));
    if (existing) {
      const identifier = existing.email || existing.telefono || existing.nombre;
      const roleLabel =
        ADMIN_PROFILE_ROLE_META[existing.cargo]?.label || existing.cargo;
      appendAuditLog(
        'credenciales',
        'Acceso de equipo eliminado (SQLite)',
        `${existing.nombre} (${identifier})`,
        `Se revocó y eliminó permanentemente el acceso (${roleLabel}) en SQLite.`,
      );
    }
    return { ok: true };
  };

  const handleUniversalLogin = async (payload: UniversalLoginPayload) => {
    const rawId = payload.identifier.trim();
    const normalizedEmail = rawId.toLowerCase();
    const cleanPhone = rawId.replace(/\D/g, '');
    const password = payload.password;

    // 1. Autenticación principal contra servidor SQLite + JWT (/api/auth/login)
    const serverLogin = await apiLoginUser({
      identifier: rawId,
      password,
      role: payload.role,
    });

    if (serverLogin.ok && serverLogin.user) {
      const srv = serverLogin.user;
      if (srv.role === 'superadmin') {
        resetAdminLockoutState();
        setAdminAuth((prev) => ({
          ...prev,
          system_initialized: true,
          inicializado: true,
          emailGerenteAutorizado: srv.email || prev.emailGerenteAutorizado,
        }));
        openSuperadminSession({
          id: srv.id,
          nombre: srv.name || 'Super Administrador ATENNTO',
          email: srv.email || rawId,
          telefono: srv.phone || '',
          displayName: `${srv.name || 'Super Administrador'} · SUPER_ADMIN`,
        });
        await syncServerOperationalState({ authenticated: true });
        return { ok: true };
      }

      if (srv.role === 'owner') {
        let matchedOwner = owners.find(
          (o) =>
            o.id === srv.id ||
            (srv.email && o.email.toLowerCase() === srv.email.toLowerCase()),
        );
        if (!matchedOwner) {
          matchedOwner = {
            id: srv.id,
            nombre: srv.name || 'Comerciante ATENNTO',
            email: srv.email || rawId,
            telefono: srv.phone || '',
            password: '',
          };
          setOwners((prev) => [matchedOwner!, ...prev]);
        }
        const ownerBizList = businesses.filter(
          (b) => b.ownerId === matchedOwner!.id || b.id === srv.merchant_id,
        );
        setSessionCourierId(null);
        setSessionBuyerId(null);
        setSessionOwnerId(matchedOwner.id);
        setSelectedBusinessId(ownerBizList[0]?.id ?? srv.merchant_id ?? null);
        setUserSession(
          normalizeUserSession({
            id: matchedOwner.id,
            nombre: matchedOwner.nombre,
            telefono: matchedOwner.telefono,
            rol: 'comerciante',
            comercios: ownerBizList.map((b) => b.id),
            transporte: null,
            datosBancarios: maskReceiverBankAccount(
              ownerBizList[0]?.receiverAccount ?? null,
            ),
            role: 'owner',
            userId: matchedOwner.id,
            email: matchedOwner.email,
            displayName: matchedOwner.nombre,
          }),
        );
        setModalState({ type: 'closed' });
        setDashboardTab('ficha');
        setCurrentView('panel');
        window.scrollTo({ top: 0, behavior: 'smooth' });
        await syncServerOperationalState({ authenticated: true });
        return { ok: true };
      }

      if (srv.role === 'courier') {
        const existingCourier = couriers.find(
          (c) =>
            c.id === srv.id ||
            (srv.email && c.email.toLowerCase() === srv.email.toLowerCase()),
        );
        const resolvedCourier: CourierRecord = existingCourier ?? {
          id: srv.id,
          nombre: srv.name || 'Mandadero ATENNTO',
          email: srv.email || rawId,
          telefono: srv.phone || '',
          password: '',
          coverageZones: ['urbano_centro'],
          transportMode: 'moto',
          status: 'pendiente_aprobacion',
          inService: false,
          docsVerified: false,
        };
        if (!existingCourier) {
          setCouriers((prev) => [resolvedCourier, ...prev]);
        }
        setSessionOwnerId(null);
        setSessionBuyerId(null);
        setSessionCourierId(resolvedCourier.id);
        setUserSession(
          normalizeUserSession({
            id: resolvedCourier.id,
            nombre: resolvedCourier.nombre,
            telefono: resolvedCourier.telefono,
            rol: 'mandadero',
            comercios: [],
            transporte: {
              tipo: resolvedCourier.transportMode,
              placa: resolvedCourier.placa,
              estado: resolvedCourier.inService ? 'activo' : 'inactivo',
              lat: resolvedCourier.lat,
              lng: resolvedCourier.lng,
            },
            datosBancarios: maskCourierPayoutAccount(
              resolvedCourier.payoutAccount ?? null,
            ),
            role: 'courier',
            userId: resolvedCourier.id,
            email: resolvedCourier.email,
            displayName: resolvedCourier.nombre,
          }),
        );
        setModalState({ type: 'closed' });
        setCurrentView('mandadero');
        window.scrollTo({ top: 0, behavior: 'smooth' });
        await syncServerOperationalState({ authenticated: true });
        return { ok: true };
      }

      // Buyer / Comprador
      let matchedBuyer = buyers.find(
        (b) =>
          b.id === srv.id ||
          (srv.email && b.email?.toLowerCase() === srv.email.toLowerCase()),
      );
      if (!matchedBuyer) {
        matchedBuyer = {
          id: srv.id,
          nombre: srv.name || 'Cliente ATENNTO',
          whatsapp: srv.phone || rawId,
          email: srv.email || undefined,
          vereda: 'Casco Urbano',
          direccion: 'Cisneros, Antioquia',
          password: '',
        };
        setBuyers((prev) => [matchedBuyer!, ...prev]);
      }
      setSessionOwnerId(null);
      setSessionCourierId(null);
      setSessionBuyerId(matchedBuyer.id);
      setUserSession(
        normalizeUserSession({
          id: matchedBuyer.id,
          nombre: matchedBuyer.nombre,
          telefono: matchedBuyer.whatsapp,
          rol: 'comprador',
          comercios: [],
          transporte: null,
          datosBancarios: null,
          role: 'buyer',
          userId: matchedBuyer.id,
          email: matchedBuyer.email ?? matchedBuyer.whatsapp,
          displayName: matchedBuyer.nombre,
        }),
      );
      setModalState({ type: 'closed' });
      setCurrentView('directorio');
      await syncServerOperationalState({ authenticated: true });
      return { ok: true };
    }

    // Autenticación estricta en servidor (POST /api/auth/login): sin fallback local SHA-256.
    if (payload.role === 'superadmin') {
      const nextLock = recordAdminFailedAttempt();
      if (nextLock.lockedUntil > Date.now()) {
        return {
          ok: false,
          error: `3 intentos fallidos consecutivos. Acceso bloqueado por 10 minutos (${formatLockoutRemaining(nextLock.lockedUntil)} restantes).`,
        };
      }
      return {
        ok: false,
        error:
          serverLogin.error ||
          'Credenciales de Torre de Control inválidas. Verifica tu correo y contraseña.',
      };
    }

    return {
      ok: false,
      error:
        serverLogin.error ||
        'Correo/teléfono o contraseña incorrectos. Verifica tus credenciales.',
    };
  };

  const handleResetOperationalHistory = () => {
    try {
      [
        STORAGE_KEYS.orders,
        STORAGE_KEYS.appointments,
        STORAGE_KEYS.wallet,
        STORAGE_KEYS.ratings,
        STORAGE_KEYS.messages,
        STORAGE_KEYS.courierTx,
        STORAGE_KEYS.carriel,
        STORAGE_KEYS.metrics,
        STORAGE_KEYS.sectorSearches,
        STORAGE_KEYS.auditLogs,
        STORAGE_KEYS.dailyTags,
        STORAGE_KEYS.sessionOrderIds,
        OFFLINE_ROUTE_CACHE_KEY,
      ].forEach((k) => window.localStorage.removeItem(k));
    } catch {
      // Ignore storage errors
    }
    setOrders([]);
    setAppointments([]);
    setWalletTransactions([]);
    setCourierTransactions([]);
    setRatings([]);
    setOmnichannelMessages([]);
    setAuditLogs([]);
    setDailyTags([]);
    setSessionOrderIds([]);
    setActiveOrderId(null);
    setCarriel(INITIAL_CARRIEL_STATE);
    setBusinessMetrics(buildInitialBusinessMetrics(businesses));
    setSectorSearches({ ...INITIAL_SECTOR_SEARCHES });
    setCouriers((prev) =>
      prev.map((c) => ({
        ...c,
        gpsHistory: [],
        gpsUpdatedAt: undefined,
      })),
    );
  };

  const handleRegisterBuyerFromModal = async (
    payload: RegisterBuyerPayload,
  ): Promise<{ ok: boolean; error?: string }> => {
    const cleanPhone = payload.whatsapp.replace(/\D/g, '');
    const duplicate = buyers.some(
      (b) => b.whatsapp.replace(/\D/g, '') === cleanPhone,
    );
    if (duplicate) {
      return {
        ok: false,
        error:
          'Ya existe un comprador con ese WhatsApp. Ingresa desde Iniciar Sesión.',
      };
    }

    if (!payload.legalConsentAccepted) {
      return {
        ok: false,
        error:
          'Debes aceptar la Política de Tratamiento de Datos Personales (Ley 1581 de 2012) para crear tu cuenta.',
      };
    }

    const reg = await apiRegisterUser({
      role: 'buyer',
      name: payload.nombre,
      email: payload.email,
      phone: payload.whatsapp,
      password: payload.password,
      accepted: true,
      legalConsentAccepted: true,
      consent_type: 'buyer_lead',
    });
    if (!reg.ok || !reg.user) {
      return {
        ok: false,
        error:
          reg.error ||
          'No fue posible completar el registro en el servidor. Intenta nuevamente.',
      };
    }

    const newBuyer: BuyerRecord = {
      id: reg.user.id,
      nombre: payload.nombre,
      whatsapp: payload.whatsapp,
      email: payload.email,
      vereda: payload.vereda,
      direccion: payload.direccion,
      password: '',
    };
    setBuyers((prev) => [newBuyer, ...prev]);
    setSessionOwnerId(null);
    setSessionCourierId(null);
    setSessionBuyerId(newBuyer.id);
    setUserSession(
      normalizeUserSession({
        id: newBuyer.id,
        nombre: newBuyer.nombre,
        telefono: newBuyer.whatsapp,
        rol: 'comprador',
        comercios: [],
        transporte: null,
        datosBancarios: null,
        role: 'buyer',
        userId: newBuyer.id,
        email: newBuyer.email ?? newBuyer.whatsapp,
        displayName: newBuyer.nombre,
      }),
    );
    setModalState({ type: 'closed' });
    setCurrentView('directorio');
    return { ok: true };
  };

  const handleAddBusiness = (payload: AddBusinessPayload) => {
    if (!currentOwner) return;
    const cleanPhone = payload.telefono.replace(/\D/g, '');
    const waPhone = cleanPhone.startsWith('57')
      ? cleanPhone
      : `57${cleanPhone}`;
    const slug = normalizeText(payload.nombre)
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');
    const newId = `${slug || 'comercio'}-${Date.now().toString().slice(-4)}`;

    const baseCoords = getBusinessCoordinates({ id: newId });
    const created: BusinessRecord = {
      id: newId,
      ownerId: currentOwner.id,
      nombre: payload.nombre,
      sector: payload.sector,
      tags: sectorDefaultTags(payload.sector),
      plan: 'vecino',
      publicStatus: 'pendiente_aprobacion',
      aliadoVerificado: false,
      kybStatus: 'pendiente_verificacion',
      kyb: payload.kyb,
      direccion: payload.direccion,
      lat: baseCoords.lat,
      lng: baseCoords.lng,
      telefono: waPhone,
      foto: SECTOR_DEFAULT_PHOTO[payload.sector],
      horario: 'Lun a Sáb · 8:00 a.m. – 6:00 p.m.',
      descripcion: payload.descripcion,
    };

    void apiCreateMerchant(created, { accepted: true }).then((res) => {
      if (!res.ok || !res.merchant) {
        setSecurityNotice(
          res.error ||
            'No fue posible registrar el nuevo comercio en SQLite. Verifica tu sesión e intenta de nuevo.',
        );
        return;
      }
      const saved = res.merchant;
      setBusinesses((prev) => [saved, ...prev]);
      appendAuditLog(
        'estado',
        'Nuevo comercio registrado (pendiente de aprobación)',
        saved.nombre,
        `Modalidad ${payload.kyb?.modality === 'formal' ? `Formal · NIT ${payload.kyb?.nit || 'N/A'}` : `Tradicional · C.C. ${payload.kyb?.ownerCedula || 'N/A'}`}. En cola de revisión antes de publicarse en el directorio.`,
      );
      setSelectedBusinessId(saved.id);
      setDashboardTab('ficha');
    });
  };

  const appendAuditLog = (
    category: AdminAuditCategory,
    action: string,
    targetLabel: string,
    detail: string,
    options?: { force?: boolean },
  ) => {
    if (
      !options?.force &&
      !auditSettingsRef.current.autoLogEvents[category]
    ) {
      return;
    }
    const now = new Date();
    const timeLabel = now.toLocaleTimeString('es-CO', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
    const entry: AdminAuditLog = {
      id: `audit-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      actorName: userSession.displayName || SUPERADMIN_ACCOUNT.nombre,
      actorEmail: userSession.email || SUPERADMIN_ACCOUNT.email,
      category,
      action,
      targetLabel,
      detail,
      createdAt: `Hoy · ${timeLabel}`,
      createdAtTs: Date.now(),
    };
    setAuditLogs((prev) => [entry, ...prev].slice(0, 200));
  };

  const handleSendGlobalBroadcast = (payload: {
    category: GlobalBroadcastCategory;
    audience: GlobalBroadcastAudience;
    title: string;
    message: string;
    pinnedBanner: boolean;
  }): { ok: boolean; error?: string; record?: GlobalBroadcastRecord } => {
    if (!isSuperadmin) {
      return {
        ok: false,
        error:
          'Solo los administradores de la Torre de Control pueden enviar avisos globales.',
      };
    }

    const cleanTitle = payload.title.trim();
    const cleanMessage = payload.message.trim();
    if (cleanTitle.length < 4 || cleanMessage.length < 10) {
      return {
        ok: false,
        error: 'Completa un título y mensaje válidos antes de emitir el aviso.',
      };
    }

    const merchantOwners = owners.filter((o) => o.role !== 'superadmin');
    const targetedCouriers =
      payload.audience === 'comerciantes' ? [] : couriers;
    const targetedMerchants =
      payload.audience === 'mandaderos' ? [] : merchantOwners;

    const targetedUsersCount =
      targetedCouriers.length + targetedMerchants.length;

    let grantedPushCount = 0;
    targetedCouriers.forEach((c) => {
      const rec = pushRegistry[`courier:${c.id}`];
      if (rec && rec.permission === 'granted' && rec.enabled) {
        grantedPushCount += 1;
      }
    });
    targetedMerchants.forEach((m) => {
      const rec = pushRegistry[`merchant:${m.id}`];
      if (rec && rec.permission === 'granted' && rec.enabled) {
        grantedPushCount += 1;
      }
    });

    const nowTs = Date.now();
    const createdAtLabel = new Date(nowTs).toLocaleString('es-CO', {
      dateStyle: 'short',
      timeStyle: 'short',
    });
    const broadcastId = `bcast-${nowTs}-${Math.floor(Math.random() * 900 + 100)}`;

    const categoryLabel =
      payload.category === 'mantenimiento'
        ? 'Mantenimiento ATENNTO'
        : payload.category === 'seguridad'
          ? 'Alerta de Seguridad'
          : payload.category === 'operativo'
            ? 'Aviso Operativo'
            : 'Torre de Control ATENNTO';

    const osTitle = `${categoryLabel} · ${cleanTitle}`;
    const osResult = sendWebNotification({
      role: 'system',
      title: osTitle,
      body: cleanMessage,
      tag: `atennto-global-${broadcastId}`,
      requireInteraction:
        payload.category === 'mantenimiento' ||
        payload.category === 'seguridad',
    });

    if (pushPrefs.soundEnabled) {
      playNotificationChime('system');
    }

    markEventNotified(`global_broadcast:${broadcastId}`);
    enqueueLivePushAlert({
      id: `global-${broadcastId}-${nowTs}`,
      role: 'system',
      title: osTitle,
      body: cleanMessage,
      createdAt: nowTs,
      deliveredViaOs: osResult.delivered,
    });

    const record: GlobalBroadcastRecord = {
      id: broadcastId,
      category: payload.category,
      audience: payload.audience,
      title: cleanTitle,
      message: cleanMessage,
      pinnedBanner: payload.pinnedBanner,
      sentByName: userSession.displayName || SUPERADMIN_ACCOUNT.nombre,
      sentByEmail: userSession.email || SUPERADMIN_ACCOUNT.email,
      createdAt: nowTs,
      createdAtLabel,
      targetedUsersCount,
      grantedPushCount,
      deliveredViaOs: osResult.delivered,
    };

    setGlobalBroadcasts((prev) => [record, ...prev].slice(0, 40));

    broadcastOrderEvent({
      type: 'GLOBAL_ADMIN_BROADCAST',
      broadcast: record,
      emittedAt: nowTs,
    });

    const audienceName =
      payload.audience === 'todos'
        ? 'Mandaderos y Comerciantes'
        : payload.audience === 'mandaderos'
          ? 'Solo Mandaderos'
          : 'Solo Comerciantes';

    appendAuditLog(
      'estado',
      `Notificación global (${categoryLabel})`,
      cleanTitle,
      `Enviado a ${audienceName} (${targetedUsersCount} usuarios, ${grantedPushCount} con push activo)${payload.pinnedBanner ? ' · Fijado en paneles.' : '.'}`,
      { force: true },
    );

    return { ok: true, record };
  };

  const handleUnpinGlobalBroadcast = (broadcastId: string) => {
    if (!isSuperadmin) return;
    setGlobalBroadcasts((prev) =>
      prev.map((item) =>
        item.id === broadcastId ? { ...item, pinnedBanner: false } : item,
      ),
    );
  };

  const handleSaveAuditSettings = async (
    next: AuditSettingsConfig,
  ): Promise<{ ok: boolean; error?: string }> => {
    if (!isSuperadmin) {
      return { ok: false, error: 'Se requiere sesión de Super Administrador.' };
    }
    const nowLabel = new Date().toLocaleString('es-CO', {
      dateStyle: 'short',
      timeStyle: 'short',
    });
    const normalized: AuditSettingsConfig = {
      ...normalizeAuditSettingsConfig(next),
      updatedAt: nowLabel,
      updatedBy: userSession.email || SUPERADMIN_ACCOUNT.email,
    };
    const res = await apiSaveAdminAuditSettings(normalized);
    if (!res.ok) {
      const errMsg =
        res.error ||
        'No se pudo guardar la configuración de auditoría en el servidor SQLite.';
      setSecurityNotice(errMsg);
      return { ok: false, error: errMsg };
    }
    const persisted = normalizeAuditSettingsConfig(res.settings ?? normalized);
    auditSettingsRef.current = persisted;
    setAuditSettings(persisted);
    const enabledCategories = (
      [
        'plan',
        'estado',
        'escrow',
        'edicion',
        'mandadero',
        'credenciales',
        'reputacion',
      ] as AdminAuditCategory[]
    ).filter((cat) => persisted.autoLogEvents[cat]);
    appendAuditLog(
      'edicion',
      'Configuración de Auditoría actualizada',
      'Torre de Control ATENNTO',
      `Umbral sospechoso: ${formatCop(persisted.suspiciousThresholdCop)} · Alertas de umbral: ${persisted.autoLogEvents.transaccionesSospechosas ? 'Activas' : 'Pausadas'} · Categorías automáticas activas (${enabledCategories.length}/7): ${enabledCategories.join(', ') || 'ninguna'}.`,
      { force: true },
    );
    return { ok: true };
  };

  const handleUpdateBusiness = async (
    updated: BusinessRecord,
  ): Promise<{ ok: boolean; error?: string; merchant?: BusinessRecord }> => {
    const prevBiz = businesses.find((b) => b.id === updated.id);
    const sanitizedUpdated: BusinessRecord =
      !isSuperadmin &&
      isBusinessPendingKyb(updated) &&
      Array.isArray(updated.catalog)
        ? {
            ...updated,
            catalog: updated.catalog.filter(
              (item) =>
                parseCopPrice(item.precio) <= KYB_PENDING_MAX_ITEM_PRICE_COP,
            ),
          }
        : updated;
    return persistMerchantUpdate(sanitizedUpdated, (saved) => {
      if (isSuperadmin) {
        appendAuditLog(
          'edicion',
          'Edición integral desde Torre de Control',
          saved.nombre,
          prevBiz && prevBiz.plan !== saved.plan
            ? `Ficha actualizada (plan ${prevBiz.plan} → ${saved.plan}, fotos/datos/catálogo).`
            : 'Portada, logo, catálogo, ubicación GPS o datos generales actualizados.',
        );
      }
    });
  };

  const handleApproveBusinessFormal = async (
    businessId: string,
    note?: string,
  ): Promise<{ ok: boolean; error?: string }> => {
    const targetBiz = businesses.find((b) => b.id === businessId);
    if (!targetBiz) return { ok: false, error: 'Comercio no encontrado.' };
    const now = Date.now();
    const nextBiz: BusinessRecord = {
      ...targetBiz,
      kybStatus: 'aprobado_formal',
      publicStatus: 'activo',
      aliadoVerificado: true,
      kyb: {
        ...(targetBiz.kyb ?? { modality: 'formal', submittedAt: now }),
        modality: 'formal',
        reviewedAt: now,
        reviewNote:
          note?.trim() ||
          targetBiz.kyb?.reviewNote ||
          'Aprobado como Empresa Legalmente Constituida.',
      },
    };
    const res = await persistMerchantUpdate(nextBiz, () => {
      appendAuditLog(
        'estado',
        'Aprobación KYB · Empresa Legalmente Constituida',
        targetBiz.nombre,
        `Sello otorgado: 🛡️ Empresa Registrada (Azul/Oro). Tope de catálogo liberado.${note?.trim() ? ` Nota: ${note.trim()}` : ''}`,
      );
    });
    return { ok: res.ok, error: res.error };
  };

  const handleApproveBusinessTraditional = async (
    businessId: string,
    note?: string,
  ): Promise<{ ok: boolean; error?: string }> => {
    const targetBiz = businesses.find((b) => b.id === businessId);
    if (!targetBiz) return { ok: false, error: 'Comercio no encontrado.' };
    const now = Date.now();
    const nextBiz: BusinessRecord = {
      ...targetBiz,
      kybStatus: 'aprobado_tradicional',
      publicStatus: 'activo',
      aliadoVerificado: true,
      kyb: {
        ...(targetBiz.kyb ?? { modality: 'tradicional', submittedAt: now }),
        modality: 'tradicional',
        reviewedAt: now,
        reviewNote:
          note?.trim() ||
          targetBiz.kyb?.reviewNote ||
          'Aprobado como Comercio Tradicional Verificado.',
      },
    };
    const res = await persistMerchantUpdate(nextBiz, () => {
      appendAuditLog(
        'estado',
        'Aprobación KYB · Comercio Tradicional Verificado',
        targetBiz.nombre,
        `Sello otorgado: 🌿 Tradición de Cisneros (Verde). Tope de catálogo liberado.${note?.trim() ? ` Nota: ${note.trim()}` : ''}`,
      );
    });
    return { ok: res.ok, error: res.error };
  };

  const handleRejectBusinessKyb = async (
    businessId: string,
    reason: string,
  ): Promise<{ ok: boolean; error?: string }> => {
    const targetBiz = businesses.find((b) => b.id === businessId);
    if (!targetBiz) return { ok: false, error: 'Comercio no encontrado.' };
    const now = Date.now();
    const nextBiz: BusinessRecord = {
      ...targetBiz,
      kybStatus: 'rechazado',
      publicStatus: 'oculto',
      aliadoVerificado: false,
      kyb: {
        ...(targetBiz.kyb ?? { modality: 'tradicional', submittedAt: now }),
        reviewedAt: now,
        reviewNote: reason,
      },
    };
    const res = await persistMerchantUpdate(nextBiz, () => {
      appendAuditLog(
        'estado',
        'Rechazo de solicitud comercial (KYB)',
        targetBiz.nombre,
        `Solicitud rechazada y retirada del directorio público. Motivo: ${reason}`,
      );
    });
    return { ok: res.ok, error: res.error };
  };

  const handleValidateAndPublishPendingBusiness = async (
    businessId: string,
  ): Promise<{ ok: boolean; error?: string }> => {
    if (!isSuperadmin) {
      return { ok: false, error: 'Sesión administrativa requerida.' };
    }
    const targetBiz = businesses.find((b) => b.id === businessId);
    if (!targetBiz) return { ok: false, error: 'Comercio no encontrado.' };
    if (targetBiz.kyb?.modality === 'formal') {
      return handleApproveBusinessFormal(
        businessId,
        'Validado y publicado desde Comercios por Aprobar (Torre de Control).',
      );
    }
    return handleApproveBusinessTraditional(
      businessId,
      'Validado y publicado desde Comercios por Aprobar (Torre de Control).',
    );
  };

  const handleDiscardPendingBusiness = async (
    businessId: string,
  ): Promise<{ ok: boolean; error?: string }> => {
    if (!isSuperadmin) {
      return { ok: false, error: 'Sesión administrativa requerida.' };
    }
    const targetBiz = businesses.find((b) => b.id === businessId);
    if (!targetBiz) return { ok: false, error: 'Comercio no encontrado.' };
    const res = await apiDeleteMerchant(businessId);
    if (!res.ok) {
      const msg =
        res.error ||
        'No se pudo descartar (soft-delete) el comercio en el servidor SQLite.';
      setSecurityNotice(msg);
      return { ok: false, error: msg };
    }
    setBusinesses((prev) => prev.filter((b) => b.id !== businessId));
    appendAuditLog(
      'estado',
      'Comercio pendiente descartado (Antifraude)',
      targetBiz.nombre,
      `Registro web pendiente (WhatsApp ${targetBiz.telefono}) descartado (soft-delete) por Gerencia en Torre de Control sin publicarse en el directorio.`,
    );
    return { ok: true };
  };

  const handleSuspendBusinessKyb = async (
    businessId: string,
    reason?: string,
  ): Promise<{ ok: boolean; error?: string }> => {
    const targetBiz = businesses.find((b) => b.id === businessId);
    if (!targetBiz) return { ok: false, error: 'Comercio no encontrado.' };
    const now = Date.now();
    const nextBiz: BusinessRecord = {
      ...targetBiz,
      kybStatus: 'suspendido',
      publicStatus: 'suspendido',
      kyb: {
        ...(targetBiz.kyb ?? { modality: 'tradicional', submittedAt: now }),
        reviewedAt: now,
        reviewNote:
          reason?.trim() ||
          'Comercio suspendido preventivamente por auditoría o incumplimiento.',
      },
    };
    const res = await persistMerchantUpdate(nextBiz, () => {
      appendAuditLog(
        'estado',
        'Suspensión preventiva de comercio (KYB)',
        targetBiz.nombre,
        `Comercio suspendido.${reason?.trim() ? ` Motivo: ${reason.trim()}` : ''}`,
      );
    });
    return { ok: res.ok, error: res.error };
  };

  const persistDailyTagsToServer = useCallback(
    async (
      nextTags: DailyTagRecord[],
      onConfirmed?: (saved: DailyTagRecord[]) => void,
    ): Promise<boolean> => {
      const res = await apiSaveDailyTags<DailyTagRecord>(nextTags);
      if (res.ok && Array.isArray(res.tags)) {
        setDailyTags(res.tags);
        onConfirmed?.(res.tags);
        return true;
      }
      setSecurityNotice(
        res.error ||
          'No se pudieron guardar las etiquetas diarias en la base de datos SQLite.',
      );
      return false;
    },
    [],
  );

  const handleCreateDailyTag = (
    payload: CreateDailyTagPayload,
  ): { ok: boolean; error?: string } => {
    const normalizedLower = payload.tag.toLowerCase();
    const existsBase = DIRECTORY_TAGS.some(
      (t) => t.toLowerCase() === normalizedLower,
    );
    const existsCustom = dailyTags.some(
      (t) => t.tag.toLowerCase() === normalizedLower,
    );
    if (existsBase || existsCustom) {
      return {
        ok: false,
        error: `La etiqueta ${payload.tag} ya existe en el directorio.`,
      };
    }

    const now = new Date();
    const todayIso = toLocalDateIso(now.getTime());
    const timeLabel = now.toLocaleTimeString('es-CO', {
      hour: '2-digit',
      minute: '2-digit',
    });

    const record: DailyTagRecord = {
      id: `tag-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      tag: payload.tag,
      label: payload.label,
      description: payload.description,
      activeDateIso: todayIso,
      expiresMode: payload.expiresMode,
      active: true,
      sectorHint: payload.sectorHint,
      createdAt: `${todayIso} · ${timeLabel}`,
      createdAtTs: Date.now(),
      createdBy: userSession.displayName || SUPERADMIN_ACCOUNT.nombre,
    };

    const nextTags = [record, ...dailyTags];
    const affected =
      payload.autoAssignToSector && payload.sectorHint !== 'Todos'
        ? businesses.filter(
            (biz) =>
              biz.sector === payload.sectorHint &&
              !biz.tags.includes(payload.tag),
          )
        : [];

    void persistDailyTagsToServer(nextTags, () => {
      if (affected.length > 0) {
        void persistBatchMerchantUpdates(
          affected.map((biz) => ({
            id: biz.id,
            version: biz.version,
            patch: { tags: [...biz.tags, payload.tag] },
          })),
          `AUTO_ASSIGN_TAG_${payload.tag}`,
        );
      }

      appendAuditLog(
        'edicion',
        'Nueva etiqueta diaria publicada',
        payload.tag,
        payload.expiresMode === 'solo_hoy'
          ? `Etiqueta del día (${todayIso})${payload.sectorHint !== 'Todos' ? ` · Sector ${payload.sectorHint}` : ''}${affected.length > 0 ? ` · Autoasignada a ${affected.length} comercios` : ''}.`
          : `Etiqueta permanente activada en el directorio${affected.length > 0 ? ` · Autoasignada a ${affected.length} comercios` : ''}.`,
      );
    });

    return { ok: true };
  };

  const handleToggleDailyTagActive = (tagId: string) => {
    const target = dailyTags.find((t) => t.id === tagId);
    if (!target) return;
    const nextActive = !target.active;
    const nextTags = dailyTags.map((t) =>
      t.id === tagId ? { ...t, active: nextActive } : t,
    );
    void persistDailyTagsToServer(nextTags, () => {
      if (!nextActive && selectedTag === target.tag) {
        setSelectedTag('Todos');
      }
      appendAuditLog(
        'estado',
        nextActive ? 'Etiqueta activada en directorio' : 'Etiqueta pausada',
        target.tag,
        nextActive
          ? `Etiqueta ${target.tag} visible nuevamente para compradores y comercios.`
          : `Etiqueta ${target.tag} pausada temporalmente en el directorio público.`,
      );
    });
  };

  const handleRenewDailyTagForToday = (tagId: string) => {
    const target = dailyTags.find((t) => t.id === tagId);
    if (!target) return;
    const todayIso = toLocalDateIso(Date.now());
    const nextTags = dailyTags.map((t) =>
      t.id === tagId ? { ...t, activeDateIso: todayIso, active: true } : t,
    );
    void persistDailyTagsToServer(nextTags, () => {
      appendAuditLog(
        'edicion',
        'Etiqueta diaria renovada para hoy',
        target.tag,
        `Vigencia de ${target.tag} actualizada a la jornada ${todayIso}.`,
      );
    });
  };

  const handleDeleteDailyTag = (tagId: string) => {
    const target = dailyTags.find((t) => t.id === tagId);
    if (!target) return;
    const nextTags = dailyTags.filter((t) => t.id !== tagId);
    const affected = businesses.filter((biz) => biz.tags.includes(target.tag));
    void persistDailyTagsToServer(nextTags, () => {
      if (affected.length > 0) {
        void persistBatchMerchantUpdates(
          affected.map((biz) => ({
            id: biz.id,
            version: biz.version,
            patch: { tags: biz.tags.filter((t) => t !== target.tag) },
          })),
          `REMOVE_TAG_${target.tag}`,
        );
      }
      if (selectedTag === target.tag) {
        setSelectedTag('Todos');
      }
      appendAuditLog(
        'edicion',
        'Etiqueta eliminada del directorio',
        target.tag,
        `Se retiró la etiqueta ${target.tag} y se desvinculó de los comercios asociados.`,
      );
    });
  };

  const handleAssignTagToBusinesses = (
    tag: DirectoryTag,
    businessIds: string[],
  ) => {
    const targetSet = new Set(businessIds);
    const updates: Array<{
      id: string;
      version?: number;
      patch: Partial<BusinessRecord>;
    }> = [];
    businesses.forEach((biz) => {
      const shouldHave = targetSet.has(biz.id);
      const alreadyHas = biz.tags.includes(tag);
      if (shouldHave && !alreadyHas) {
        updates.push({
          id: biz.id,
          version: biz.version,
          patch: { tags: [...biz.tags, tag] },
        });
      } else if (!shouldHave && alreadyHas) {
        updates.push({
          id: biz.id,
          version: biz.version,
          patch: { tags: biz.tags.filter((t) => t !== tag) },
        });
      }
    });
    void persistBatchMerchantUpdates(updates, `ASSIGN_TAG_${tag}`, () => {
      appendAuditLog(
        'edicion',
        'Asignación de etiqueta a comercios',
        tag,
        `Etiqueta ${tag} asignada a ${businessIds.length} comercio(s) del directorio.`,
      );
    });
  };

  const handleChangePlan = async (
    businessId: string,
    plan: BusinessPlan,
  ): Promise<{ ok: boolean; error?: string; merchant?: BusinessRecord }> => {
    const targetBiz = businesses.find((b) => b.id === businessId);
    if (!targetBiz) {
      return { ok: false, error: 'Comercio no encontrado.' };
    }
    const nextItem: BusinessRecord = {
      ...targetBiz,
      plan,
      planSinAsignar: false,
      brandColors:
        plan !== 'vecino' && !targetBiz.brandColors
          ? { primary: '#6B1724', accent: '#1B4332' }
          : targetBiz.brandColors,
      erp:
        plan === 'padrino' && !targetBiz.erp
          ? {
              staff: [],
              inventory: [],
              accounting: [],
            }
          : targetBiz.erp,
    };
    return persistMerchantUpdate(nextItem, () => {
      if (isSuperadmin) {
        appendAuditLog(
          'plan',
          'Cambio de membresía en 1 clic',
          targetBiz.nombre,
          `Plan actualizado de ${targetBiz.plan} a ${plan} sin cobro de pasarela.`,
        );
      }
    });
  };

  const handleBulkForceBusinessPlan = async (
    businessIds: string[],
    plan: BusinessPlan,
  ): Promise<boolean> => {
    const idSet = new Set(businessIds);
    const updates = businesses
      .filter((item) => idSet.has(item.id))
      .map((item) => ({
        id: item.id,
        version: item.version,
        patch: {
          plan,
          planSinAsignar: false,
          brandColors:
            plan !== 'vecino' && !item.brandColors
              ? { primary: '#6B1724', accent: '#1B4332' }
              : item.brandColors,
          erp:
            plan === 'padrino' && !item.erp
              ? {
                  staff: [],
                  inventory: [],
                  accounting: [],
                }
              : item.erp,
        } as Partial<BusinessRecord>,
      }));
    return persistBatchMerchantUpdates(updates, `BULK_PLAN_${plan}`, () => {
      appendAuditLog(
        'plan',
        'Asignación de plan en lote',
        `${businessIds.length} comercio(s)`,
        `Plan ${plan} aplicado simultáneamente a ${businessIds.length} comercio(s).`,
      );
    });
  };

  const handleCreateCarrielPocket = (
    nombre: string,
    icono: string,
    destino: CarrielDestinoTipo = 'urbano',
  ): CarrielBolsillo => {
    const cleanName = nombre.trim() || 'Nuevo bolsillo';
    const newPocket: CarrielBolsillo = {
      id: `b_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
      nombre: cleanName,
      icono: icono || '📦',
      destino,
      zonaId: destino === 'vereda' ? 'vereda-el-limon' : 'urbano-cisneros',
      direccionDestino: '',
      items: [],
    };
    setCarriel((prev) => ({
      bolsillos: [...prev.bolsillos, newPocket],
    }));
    return newPocket;
  };

  const handleRenameCarrielPocket = (
    bolsilloId: string,
    nombre: string,
    icono?: string,
  ) => {
    const cleanName = nombre.trim();
    if (!cleanName) return;
    setCarriel((prev) => ({
      bolsillos: prev.bolsillos.map((b) =>
        b.id === bolsilloId
          ? { ...b, nombre: cleanName, icono: icono ?? b.icono }
          : b,
      ),
    }));
  };

  const handleDeleteCarrielPocket = (bolsilloId: string) => {
    setCarriel((prev) => ({
      bolsillos: prev.bolsillos.filter((b) => b.id !== bolsilloId),
    }));
  };

  const handleUpdateCarrielPocketDestination = (
    bolsilloId: string,
    patch: Partial<
      Pick<CarrielBolsillo, 'destino' | 'zonaId' | 'direccionDestino'>
    >,
  ) => {
    setCarriel((prev) => ({
      bolsillos: prev.bolsillos.map((b) =>
        b.id === bolsilloId ? { ...b, ...patch } : b,
      ),
    }));
  };

  const handleCreateAppointment = (appointment: AppointmentRecord) => {
    knownAppointmentIdsRef.current.add(appointment.id);
    setAppointments((prev) =>
      prev.some((a) => a.id === appointment.id) ? prev : [appointment, ...prev],
    );
    broadcastOrderEvent({
      type: 'NEW_APPOINTMENT',
      appointment,
      emittedAt: Date.now(),
    });
  };

  const handleUpdateAppointment = async (
    updated: AppointmentRecord,
  ): Promise<{ ok: boolean; error?: string }> => {
    const res = await apiUpdateAppointment(updated.id, {
      status: updated.status,
      date: updated.date,
      startTime: updated.startTime,
      endTime: updated.endTime,
      merchantNotes: updated.merchantNotes,
    });
    if (!res.ok) {
      const errMsg =
        res.error ||
        'No fue posible actualizar el estado de la cita en el servidor SQLite.';
      setSecurityNotice(errMsg);
      return { ok: false, error: errMsg };
    }
    const saved = res.appointment ?? updated;
    setAppointments((prev) =>
      prev.map((a) => (a.id === saved.id ? saved : a)),
    );
    return { ok: true };
  };

  const handleAddToCarriel = (
    business: BusinessRecord,
    item: CatalogItem,
    bolsilloId?: string,
  ) => {
    // Blindaje: nunca permitir que un servicio con cita previa entre al Carriel Montañero
    if (item.offerType === 'SERVICIO_CITA') {
      return;
    }
    const unitAmount = parseCopPrice(item.precio);
    setCarriel((prev) => {
      const targetPocketId =
        bolsilloId && prev.bolsillos.some((b) => b.id === bolsilloId)
          ? bolsilloId
          : prev.bolsillos[0]?.id ?? 'b_mercado';

      const basePockets =
        prev.bolsillos.length > 0
          ? prev.bolsillos
          : [
              {
                id: targetPocketId,
                nombre: 'Mercado y Comida',
                icono: '🥩',
                destino: 'urbano' as const,
                zonaId: 'urbano-cisneros',
                direccionDestino: '',
                items: [],
              },
            ];

      const hasTarget = basePockets.some((b) => b.id === targetPocketId);
      const updatedPockets = hasTarget
        ? basePockets.map((b) => {
            if (b.id !== targetPocketId) return b;
            const existing = b.items.find(
              (ci) =>
                ci.comercioId === business.id && ci.productoId === item.id,
            );
            if (existing) {
              return {
                ...b,
                items: b.items.map((ci) =>
                  ci.id === existing.id
                    ? { ...ci, cantidad: ci.cantidad + 1 }
                    : ci,
                ),
              };
            }
            const nextItem: CarrielBolsilloItem = {
              id: `ci-${business.id}-${item.id}-${Date.now()}`,
              productoId: item.id,
              comercioId: business.id,
              comercioNombre: business.nombre,
              nombre: item.nombre,
              precio: item.precio,
              unitAmount,
              cantidad: 1,
              foto: item.fotos[0] || business.foto,
            };
            return { ...b, items: [...b.items, nextItem] };
          })
        : [
            ...basePockets,
            {
              id: targetPocketId,
              nombre: 'Nuevo bolsillo',
              icono: '🛍️',
              destino: 'urbano' as const,
              zonaId: 'urbano-cisneros',
              direccionDestino: '',
              items: [
                {
                  id: `ci-${business.id}-${item.id}-${Date.now()}`,
                  productoId: item.id,
                  comercioId: business.id,
                  comercioNombre: business.nombre,
                  nombre: item.nombre,
                  precio: item.precio,
                  unitAmount,
                  cantidad: 1,
                  foto: item.fotos[0] || business.foto,
                },
              ],
            },
          ];

      return { bolsillos: updatedPockets };
    });
    setCarrielBounceTick((prev) => prev + 1);
  };

  const handleUpdateCarrielQuantity = (
    bolsilloId: string,
    itemId: string,
    delta: number,
  ) => {
    const safeDelta = Number.isFinite(delta) ? Math.trunc(delta) : 0;
    setCarriel((prev) => ({
      bolsillos: prev.bolsillos.map((b) =>
        b.id !== bolsilloId
          ? b
          : {
              ...b,
              items: b.items
                .map((ci) => {
                  if (ci.id !== itemId) return ci;
                  const currentQty = Number.isFinite(ci.cantidad)
                    ? ci.cantidad
                    : 1;
                  return { ...ci, cantidad: currentQty + safeDelta };
                })
                .filter((ci) => Number.isFinite(ci.cantidad) && ci.cantidad > 0),
            },
      ),
    }));
  };

  const handleRemoveCarrielItem = (bolsilloId: string, itemId: string) => {
    setCarriel((prev) => ({
      bolsillos: prev.bolsillos.map((b) =>
        b.id !== bolsilloId
          ? b
          : { ...b, items: b.items.filter((ci) => ci.id !== itemId) },
      ),
    }));
  };

  const handleMoveCarrielItem = (
    fromBolsilloId: string,
    itemId: string,
    toBolsilloId: string,
  ) => {
    if (fromBolsilloId === toBolsilloId) return;
    setCarriel((prev) => {
      const source = prev.bolsillos.find((b) => b.id === fromBolsilloId);
      const itemToMove = source?.items.find((it) => it.id === itemId);
      if (!itemToMove) return prev;

      return {
        bolsillos: prev.bolsillos.map((b) => {
          if (b.id === fromBolsilloId) {
            return {
              ...b,
              items: b.items.filter((it) => it.id !== itemId),
            };
          }
          if (b.id === toBolsilloId) {
            const existing = b.items.find(
              (it) =>
                it.comercioId === itemToMove.comercioId &&
                it.productoId === itemToMove.productoId,
            );
            if (existing) {
              return {
                ...b,
                items: b.items.map((it) =>
                  it.id === existing.id
                    ? { ...it, cantidad: it.cantidad + itemToMove.cantidad }
                    : it,
                ),
              };
            }
            return {
              ...b,
              items: [...b.items, itemToMove],
            };
          }
          return b;
        }),
      };
    });
  };

  const handleRegisterOrLoginBuyer = (buyer: BuyerRecord, isNew: boolean) => {
    if (isNew) {
      setBuyers((prev) => [...prev, buyer]);
    }
    setSessionBuyerId(buyer.id);
  };

  const handleLogoutBuyer = () => {
    handleGlobalLogout();
  };

  const handleConfirmCarrielCheckout = (payload: CarrielCheckoutPayload) => {
    const activePockets = payload.bolsillos.filter((b) => b.items.length > 0);
    if (activePockets.length === 0) return;

    // Agrupar ítems por comercioId preservando la estructura de bolsillos para la comanda y la ruta
    const businessIds = new Set<string>();
    activePockets.forEach((b) => {
      b.items.forEach((it) => businessIds.add(it.comercioId));
    });

    const nowTs = Date.now();
    const carrielBatchCode =
      payload.serverOrderReference ||
      `#CR-${Math.floor(1000 + Math.random() * 9000)}`;
    const billedRouteIds = new Set<string>();
    const createdOrders: OrderRecord[] = [];
    const createdWalletTx: WalletTransaction[] = [];
    let groupIndex = 0;

    businessIds.forEach((businessId) => {
      const merchantPockets: OrderPocketSummary[] = [];
      const merchantItems: CarrielBolsilloItem[] = [];
      const merchantZones = new Set<string>();
      const merchantCustomAddresses = new Set<string>();
      let orderFreight = 0;

      activePockets.forEach((bolsillo) => {
        const itemsInPocketForBiz = bolsillo.items.filter(
          (it) => it.comercioId === businessId,
        );
        if (itemsInPocketForBiz.length === 0) return;

        const zone = getZoneForPocket(bolsillo);
        merchantZones.add(zone.label);
        if (bolsillo.direccionDestino.trim()) {
          merchantCustomAddresses.add(bolsillo.direccionDestino.trim());
        }
        if (!billedRouteIds.has(zone.id)) {
          billedRouteIds.add(zone.id);
          const dynamicRoute = payload.freightRoutes.find(
            (r) => r.zonaId === zone.id,
          );
          orderFreight += dynamicRoute ? dynamicRoute.fee : zone.fee;
        }

        merchantItems.push(...itemsInPocketForBiz);
        merchantPockets.push({
          bolsilloId: bolsillo.id,
          bolsilloNombre: bolsillo.nombre,
          bolsilloIcono: bolsillo.icono,
          categoriaCarga: classifyPocketCargo(bolsillo.icono, bolsillo.nombre),
          destino: bolsillo.destino,
          zonaLabel: zone.label,
          direccionDestino: bolsillo.direccionDestino.trim() || undefined,
          items: itemsInPocketForBiz.map((it) => ({
            productoId: it.productoId,
            comercioId: it.comercioId,
            comercioNombre: it.comercioNombre,
            nombre: it.nombre,
            precio: it.precio,
            unitAmount: it.unitAmount,
            cantidad: it.cantidad,
          })),
        });
      });

      if (merchantItems.length === 0) return;

      const randomNum = Math.floor(1000 + Math.random() * 9000);
      const code = `#AT-${randomNum}`;
      const orderId = `ord-${nowTs}-${groupIndex}`;
      const productsSubtotal = merchantItems.reduce(
        (acc, it) => acc + it.unitAmount * it.cantidad,
        0,
      );
      const totalQty = merchantItems.reduce((acc, it) => acc + it.cantidad, 0);
      const itemSummary = merchantItems
        .map((it) =>
          it.cantidad > 1 ? `${it.nombre} (x${it.cantidad})` : it.nombre,
        )
        .join(' + ');
      const unitAmount =
        totalQty > 0
          ? Math.round(productsSubtotal / totalQty)
          : productsSubtotal;
      const unitPrice =
        merchantItems.length === 1
          ? merchantItems[0].precio
          : formatCop(productsSubtotal);
      const orderConnectionFee =
        groupIndex === 0
          ? (payload.serverServiceFee ?? payload.connectionFee ?? ATENNTO_CONNECTION_FEE_COP)
          : 0;
      const authoritativeSubtotal =
        businessIds.size === 1 && typeof payload.serverSubtotal === 'number'
          ? payload.serverSubtotal
          : productsSubtotal;
      const authoritativeFreight =
        businessIds.size === 1 && typeof payload.serverDeliveryFee === 'number'
          ? payload.serverDeliveryFee
          : orderFreight;
      const totalAmount =
        businessIds.size === 1 && typeof payload.serverTotal === 'number'
          ? payload.serverTotal
          : authoritativeSubtotal + authoritativeFreight + orderConnectionFee;

      const tierConfig = getPackageTierConfig(payload.packageTier);
      const cargoSummary = Array.from(
        new Set(merchantPockets.map((p) => `${p.bolsilloIcono} ${p.categoriaCarga}`)),
      ).join(' · ');

      const addressParts = [payload.buyer.direccion];
      merchantCustomAddresses.forEach((addr) => {
        if (addr !== payload.buyer.direccion) addressParts.push(addr);
      });

      const newOrder: OrderRecord = {
        id: orderId,
        code,
        businessId,
        buyerId: payload.buyer.id,
        customerName: payload.buyer.nombre,
        customerPhone: payload.buyer.whatsapp,
        customerAddress: addressParts.join(' · '),
        shortReference: payload.shortReference,
        deliveryZone: Array.from(merchantZones).join(' + '),
        deliveryFee: authoritativeFreight,
        cargoType: `${tierConfig.emoji} ${tierConfig.label} · ${cargoSummary || `${totalQty} artículo(s)`}`,
        packageTier: payload.packageTier,
        estimatedMinutes: payload.estimatedMinutes,
        estimatedDistanceKm: payload.estimatedDistanceKm,
        itemName: itemSummary,
        quantity: totalQty,
        unitPrice,
        unitAmount,
        productsSubtotal: authoritativeSubtotal,
        connectionFee: orderConnectionFee,
        totalAmount,
        paymentMethod: payload.paymentMethod,
        cashGivenAmount:
          groupIndex === 0 ? payload.cashGivenAmount : undefined,
        cashChangeAmount:
          groupIndex === 0 ? payload.cashChangeAmount : undefined,
        paidOnDelivery: Boolean(payload.paidOnline),
        paidOnline: Boolean(payload.paidOnline),
        wompiTransactionId: payload.wompiTransactionId,
        wompiReference: payload.wompiReference || payload.serverOrderReference,
        wompiPaymentMethodType: payload.wompiPaymentMethodType,
        dispatchModel: 'despacho_directo',
        notes: payload.notes,
        status: 'Despacho Solicitado',
        escrowState: payload.paidOnline ? 'liberado' : 'retenido',
        escrowFeeReleased: Boolean(payload.paidOnline),
        customerConfirmed: false,
        priority: totalAmount >= 50000 ? 'Alta' : 'Normal',
        createdAt: 'Ahora mismo',
        createdAtTs: nowTs + groupIndex,
        courierRouteStage: 'Pendiente',
        lat: payload.deliveryLat,
        lng: payload.deliveryLng,
        carrielBatchCode,
        bolsillos: merchantPockets,
        deliveryPin: payload.serverOtpPin || '',
      };

      const pocketNamesLabel = merchantPockets
        .map((p) => `${p.bolsilloIcono} ${p.bolsilloNombre}`)
        .join(', ');

      const isWompiPendingVerification =
        payload.paymentMethod === 'pasarela_wompi' && !payload.paidOnline;

      const newTx: WalletTransaction = {
        id: `tx-${nowTs}-${groupIndex}`,
        businessId,
        type: 'escrow_hold',
        concept: payload.paidOnline
          ? `Despacho ${code} (${pocketNamesLabel}) · Pagado en línea Wompi (${payload.wompiTransactionId ?? 'OK'})`
          : isWompiPendingVerification
            ? `Despacho ${code} (${pocketNamesLabel}) · En verificación Wompi (${payload.wompiReference || payload.serverOrderReference || 'pendiente webhook'})`
            : `Despacho ${code} (${pocketNamesLabel}) · Pago contra entrega`,
        amount: productsSubtotal,
        status: payload.paidOnline ? 'Disponible' : 'En Custodia',
        createdAt: 'Ahora mismo',
        orderId,
      };

      createdOrders.push(newOrder);
      createdWalletTx.push(newTx);
      groupIndex += 1;
    });

    if (createdOrders.length === 0) return;

    const isWompiPendingVerification =
      payload.paymentMethod === 'pasarela_wompi' && !payload.paidOnline;

    createdOrders.forEach((o) => knownOrderIdsRef.current.add(o.id));
    setOrders((prev) => [...createdOrders, ...prev]);
    broadcastOrderEvent({
      type: 'NEW_ORDERS',
      orders: createdOrders,
      emittedAt: Date.now(),
    });
    dispatchPushAlertsForOrders(createdOrders, 'new');
    setSessionOrderIds((prev) => [
      ...createdOrders.map((o) => o.id),
      ...prev,
    ]);
    setWalletTransactions((prev) => [...createdWalletTx, ...prev]);

    // Registrar despacho en tiempo real en la Torre de Control
    const totalBatchDoor = createdOrders.reduce(
      (sum, ord) => sum + ord.totalAmount,
      0,
    );
    const totalBatchConn = createdOrders.reduce(
      (sum, ord) => sum + (ord.connectionFee ?? 0),
      0,
    );
    appendAuditLog(
      'escrow',
      payload.paidOnline
        ? 'Despacho Pagado en Línea (Wompi)'
        : isWompiPendingVerification
          ? 'Despacho Wompi (En verificación webhook)'
          : 'Despacho Inteligente Enrutado',
      `${createdOrders.map((o) => o.code).join(', ')} (${createdOrders.length} local${createdOrders.length === 1 ? '' : 'es'})`,
      `${payload.paidOnline ? `Pagado en línea vía Wompi (${payload.wompiTransactionId ?? 'OK'}) · ` : isWompiPendingVerification ? `En verificación Wompi (${payload.wompiReference || payload.serverOrderReference || 'webhook'}) · ` : 'Volumen en puerta: '}${formatCop(totalBatchDoor)} · Tarifa conexión ATENNTO: ${formatCop(totalBatchConn)} · Cliente: ${payload.buyer.nombre}.`,
    );

    const currentAuditCfg = auditSettingsRef.current;
    const shouldCheckCheckoutAlert =
      currentAuditCfg.autoLogEvents.transaccionesSospechosas &&
      (payload.paidOnline ||
        isWompiPendingVerification ||
        currentAuditCfg.flagHighValueCashOrders) &&
      totalBatchDoor >= currentAuditCfg.suspiciousThresholdCop;

    if (shouldCheckCheckoutAlert) {
      appendAuditLog(
        'escrow',
        '⚠️ Alerta: Transacción sospechosa sobre umbral',
        `${createdOrders.map((o) => o.code).join(', ')} · ${payload.buyer.nombre}`,
        `Monto total ${formatCop(totalBatchDoor)} superó el umbral configurado de ${formatCop(currentAuditCfg.suspiciousThresholdCop)} (${payload.paidOnline ? 'Wompi en línea' : isWompiPendingVerification ? 'En verificación Wompi' : 'Pago contra entrega'}).`,
        { force: true },
      );
    }

    if (payload.paidOnline) {
      setWompiFeedbackBanner({
        tone: 'success',
        text: `Pago aprobado vía Wompi (${payload.wompiTransactionId}). Orden ${createdOrders[0].code} marcada como pagada en línea y lista para despacho.`,
      });
    } else if (isWompiPendingVerification) {
      setWompiFeedbackBanner({
        tone: 'success',
        text: `Orden ${createdOrders[0].code} registrada en SQLite (${payload.wompiReference || payload.serverOrderReference || createdOrders[0].code}). Pago en verificación Wompi por webhook del servidor.`,
      });
    }

    // Vaciar los ítems tras confirmar despacho manteniendo los bolsillos cosidos del usuario
    setCarriel((prev) => ({
      bolsillos: prev.bolsillos.map((b) => ({ ...b, items: [] })),
    }));
    setActiveOrderId(createdOrders[0].id);
    setActiveLocalId(createdOrders[0].businessId);
    setCurrentView('seguimiento');
    window.scrollTo({ top: 0, behavior: 'smooth' });
    if (hasValidUserSession(userSession)) {
      void syncServerOperationalState({ authenticated: true });
    }
    if (isWompiPendingVerification) {
      void verifyWompiPaymentWithPolling({
        reference: payload.wompiReference || payload.serverOrderReference,
        transactionId: payload.wompiTransactionId,
        clearCarrielOnConfirm: true,
      });
    }
  };

  // Motor unificado de pagos digitales Wompi Bancolombia (Carriel, Membresías Comerciales y Recarga Mandaderos)
  const showWompiBanner = useCallback(
    (tone: 'success' | 'error', text: string) => {
      setWompiFeedbackBanner({ tone, text });
    },
    [],
  );

  const verifyWompiPaymentWithPolling = useCallback(
    async (params: {
      reference?: string;
      transactionId?: string;
      clearCarrielOnConfirm?: boolean;
    }) => {
      const ref = (params.reference || '').trim();
      const txId = (params.transactionId || '').trim();
      if (!ref && !txId) return;

      showWompiBanner(
        'success',
        `Verificando tu pago con Wompi${ref ? ` (${ref})` : ''}...`,
      );

      const delaysMs = [0, 2200, 2800, 3200, 3500];
      let finalStatus = '';
      let finalRef = ref;
      let lastError = '';

      for (let attempt = 0; attempt < delaysMs.length; attempt += 1) {
        if (delaysMs[attempt] > 0) {
          await new Promise((resolve) => window.setTimeout(resolve, delaysMs[attempt]));
        }
        const res = await apiReconcileWompiPayment({
          ...(ref ? { reference: ref } : {}),
          ...(txId ? { transactionId: txId } : {}),
        });
        if (res.reference) finalRef = res.reference;
        const statusUpper = String(res.wompiStatus || '').toUpperCase();

        if (res.ok && statusUpper === 'APPROVED') {
          finalStatus = 'APPROVED';
          if (params.clearCarrielOnConfirm) {
            setCarriel((prev) => ({
              bolsillos: prev.bolsillos.map((b) => ({ ...b, items: [] })),
            }));
          }
          try {
            window.sessionStorage.removeItem('atennto_pending_wompi_ref_v1');
          } catch {
            // Ignore storage errors
          }
          showWompiBanner(
            'success',
            `¡Pago confirmado por Wompi${finalRef ? ` (${finalRef})` : ''}! Tu pedido ya quedó aprobado y registrado.`,
          );
          if (hasValidUserSession(userSession)) {
            void syncServerOperationalState({ authenticated: true });
          }
          return;
        }

        if (
          statusUpper === 'DECLINED' ||
          statusUpper === 'VOIDED' ||
          statusUpper === 'ERROR'
        ) {
          finalStatus = statusUpper;
          try {
            window.sessionStorage.removeItem('atennto_pending_wompi_ref_v1');
          } catch {
            // Ignore storage errors
          }
          showWompiBanner(
            'error',
            `El pago en Wompi${finalRef ? ` (${finalRef})` : ''} no fue aprobado (${statusUpper}). Puedes reintentar o elegir pago contra entrega.`,
          );
          return;
        }

        if (statusUpper === 'PENDING') {
          finalStatus = 'PENDING';
          showWompiBanner(
            'success',
            `Verificando tu pago con Wompi${finalRef ? ` (${finalRef})` : ''}... Confirmación bancaria en curso.`,
          );
          continue;
        }

        if (res.error) {
          lastError = res.error;
        }
      }

      if (finalStatus === 'PENDING') {
        showWompiBanner(
          'success',
          `Tu pago${finalRef ? ` (${finalRef})` : ''} sigue en validación bancaria de Wompi. Se actualizará automáticamente apenas el banco confirme.`,
        );
      } else if (lastError) {
        showWompiBanner(
          'error',
          `No pudimos confirmar aún el estado del pago${finalRef ? ` (${finalRef})` : ''} por señal lenta. Antes de pagar de nuevo, revisa tu comprobante o Mis Pedidos.`,
        );
      }
      if (hasValidUserSession(userSession)) {
        void syncServerOperationalState({ authenticated: true });
      }
    },
    [showWompiBanner, syncServerOperationalState, userSession],
  );

  // Detectar retorno directo desde redirección de Wompi (?id=<tx_id>) en móviles / PSE / Nequi
  const wompiReturnHandledRef = useRef<boolean>(false);
  useEffect(() => {
    if (typeof window === 'undefined' || wompiReturnHandledRef.current) return;
    const params = new URLSearchParams(window.location.search);
    const returnedTxId = (params.get('id') || '').trim();
    if (!returnedTxId || !/^[A-Za-z0-9_-]{4,120}$/.test(returnedTxId)) return;

    wompiReturnHandledRef.current = true;
    let pendingRef = '';
    let isCarrielFlow = true;
    try {
      const rawPending = window.sessionStorage.getItem('atennto_pending_wompi_ref_v1');
      if (rawPending) {
        const parsed = JSON.parse(rawPending) as { reference?: string; flow?: string };
        pendingRef = typeof parsed.reference === 'string' ? parsed.reference.trim() : '';
        isCarrielFlow = parsed.flow !== 'plan' && parsed.flow !== 'recarga';
      }
    } catch {
      // Ignore storage errors
    }

    // Limpiar ?id= y ?env= de la URL para evitar re-consultas al recargar con F5
    params.delete('id');
    params.delete('env');
    const cleanQuery = params.toString();
    const cleanUrl = `${window.location.pathname}${cleanQuery ? `?${cleanQuery}` : ''}${window.location.hash}`;
    window.history.replaceState(window.history.state, '', cleanUrl);

    void verifyWompiPaymentWithPolling({
      reference: pendingRef || undefined,
      transactionId: returnedTxId,
      clearCarrielOnConfirm: isCarrielFlow,
    });
  }, [verifyWompiPaymentWithPolling]);

  const handleLaunchWompiPayment = useCallback(
    (request: WompiPaymentRequest) => {
      openOfficialWompiWidget({
        request,
        config: wompiConfig,
        onComplete: (status, txId, methodType) => {
          const savedTx = buildWompiTransactionRecord({
            request,
            status,
            txId,
            metodoPago: methodType,
            modo: 'produccion',
            config: wompiConfig,
          });
          setWompiTransactions((prev) => [savedTx, ...prev]);
          const cfg = auditSettingsRef.current;
          if (
            cfg.autoLogEvents.transaccionesSospechosas &&
            savedTx.montoCop >= cfg.suspiciousThresholdCop
          ) {
            appendAuditLog(
              'escrow',
              '⚠️ Alerta: Transacción Wompi sobre umbral sospechoso',
              `${savedTx.reference || savedTx.id} · ${savedTx.entidadNombre || savedTx.concepto}`,
              `Pago ${savedTx.estado} por ${formatCop(savedTx.montoCop)} superó el umbral de ${formatCop(cfg.suspiciousThresholdCop)} (${savedTx.concepto}).`,
              { force: true },
            );
          }
          request.onResult(status, savedTx);
        },
        onUnavailable: (reason) => {
          showWompiBanner('error', reason);
        },
      });
    },
    [wompiConfig, showWompiBanner],
  );

  const handlePayMerchantOffer = useCallback(
    async (businessId: string, offerId: MerchantWompiOffer['id']) => {
      const offer = MERCHANT_WOMPI_OFFERS.find((o) => o.id === offerId);
      const biz = businesses.find((b) => b.id === businessId);
      if (!offer || !biz) return;

      const intentRes = await apiCreatePaymentIntent({
        flowType: offer.tipoFlujo,
        entityId: biz.id,
        offerId: offer.id,
      });

      if (!intentRes.ok || !intentRes.reference || !intentRes.amountCop) {
        showWompiBanner(
          'error',
          intentRes.error ||
            'No fue posible generar la intención de pago firmada en el servidor. Verifica tu sesión e intenta de nuevo.',
        );
        return;
      }

      const reference = intentRes.reference;
      const officialAmount = intentRes.amountCop;

      handleLaunchWompiPayment({
        amountCop: officialAmount,
        subtotalBaseCop: officialAmount,
        reference,
        concepto: intentRes.concept || `${offer.shortTitle} — ${biz.nombre}`,
        tipoFlujo: offer.tipoFlujo,
        entidadId: biz.id,
        entidadNombre: biz.nombre,
        integritySignature: intentRes.integrity ?? null,
        onResult: (status, savedTx) => {
          if (status === 'APPROVED' || status === 'PENDING') {
            // Sin mutación optimista: membresías y auditorías solo se activan cuando
            // el webhook verificado de Wompi actualiza SQLite en el servidor.
            appendAuditLog(
              'plan',
              `${offer.shortTitle} en verificación oficial Wompi`,
              biz.nombre,
              `Widget Wompi reportó ${status} · Ref ${reference} (${savedTx.id}). Esperando confirmación del webhook en SQLite.`,
            );
            showWompiBanner(
              'success',
              `Verificando confirmación oficial de Wompi en el servidor... Ref ${reference}. ${biz.nombre} se actualizará automáticamente desde SQLite al confirmarse el pago.`,
            );
            void syncServerOperationalState({ authenticated: true });
            window.setTimeout(() => {
              void syncServerOperationalState({ authenticated: true });
            }, 2500);
          } else {
            appendAuditLog(
              'plan',
              'Pago comercial Wompi rechazado',
              biz.nombre,
              `${offer.shortTitle} no aprobado (${status}) · Ref ${reference}.`,
            );
            showWompiBanner(
              'error',
              `El pago de ${offer.shortTitle} para ${biz.nombre} fue rechazado (${status}). No se hicieron cambios en el plan.`,
            );
          }
        },
      });
    },
    [
      businesses,
      handleLaunchWompiPayment,
      showWompiBanner,
      syncServerOperationalState,
    ],
  );

  const handleRechargeCourierCredit = useCallback(
    async (courierId: string, amountCop: number) => {
      const courier = couriers.find((c) => c.id === courierId);
      if (!courier || amountCop <= 0) return;

      const intentRes = await apiCreatePaymentIntent({
        flowType: 'recarga_mandadero',
        entityId: courier.id,
        amountCop,
      });

      if (!intentRes.ok || !intentRes.reference || !intentRes.amountCop) {
        showWompiBanner(
          'error',
          intentRes.error ||
            'No fue posible generar la intención de recarga firmada en el servidor. Verifica tu sesión e intenta de nuevo.',
        );
        return;
      }

      const reference = intentRes.reference;
      const officialAmount = intentRes.amountCop;

      handleLaunchWompiPayment({
        amountCop: officialAmount,
        subtotalBaseCop: officialAmount,
        reference,
        concepto:
          intentRes.concept ||
          `Recarga Cupo Mandadero Aquí Fue — ${courier.nombre}`,
        tipoFlujo: 'recarga_mandadero',
        entidadId: courier.id,
        entidadNombre: courier.nombre,
        integritySignature: intentRes.integrity ?? null,
        onResult: (status, savedTx) => {
          if (status === 'APPROVED' || status === 'PENDING') {
            // Sin mutación optimista: el saldo operativo solo se acredita cuando
            // el webhook verificado de Wompi confirma la recarga en el servidor.
            appendAuditLog(
              'mandadero',
              'Recarga de Cupo Mandadero en verificación (Wompi)',
              courier.nombre,
              `Pago ${formatCop(officialAmount)} recibido por widget (${status}) · Ref ${reference} (${savedTx.id}). Esperando confirmación oficial del webhook.`,
            );
            showWompiBanner(
              'success',
              `Verificando confirmación con Wompi... Ref ${reference}. Tu recarga de ${formatCop(officialAmount)} se acreditará al confirmarse el webhook del servidor.`,
            );
            void syncServerOperationalState({ authenticated: true });
            window.setTimeout(() => {
              void syncServerOperationalState({ authenticated: true });
            }, 2500);
          } else {
            appendAuditLog(
              'mandadero',
              'Recarga de Cupo Mandadero Rechazada',
              courier.nombre,
              `Intento de recarga ${formatCop(officialAmount)} rechazado (${status}) · Ref ${reference}.`,
            );
            showWompiBanner(
              'error',
              `La recarga de ${formatCop(officialAmount)} fue rechazada (${status}). Tu saldo operativo no cambió.`,
            );
          }
        },
      });
    },
    [
      couriers,
      handleLaunchWompiPayment,
      showWompiBanner,
      syncServerOperationalState,
    ],
  );

  const handleSaveWompiConfig = useCallback(
    async (next: WompiGatewayConfig): Promise<{ ok: boolean; error?: string }> => {
      const normalized = normalizeWompiConfig(next);
      const res = await apiSaveAdminWompiConfig(normalized);
      if (!res.ok) {
        const errMsg =
          res.error ||
          'No se pudo guardar la configuración de Wompi en el servidor SQLite.';
        setSecurityNotice(errMsg);
        return { ok: false, error: errMsg };
      }
      const persisted = normalizeWompiConfig(res.config ?? normalized);
      setWompiConfig(persisted);
      appendAuditLog(
        'escrow',
        'Configuración Pasarela Wompi Actualizada',
        persisted.modoPasarela === 'produccion' ? 'Producción' : 'Sandbox',
        `Comisión Carriel: ${persisted.comisionPorcentaje}% + ${formatCop(persisted.tarifaFijaCop)} fija.`,
      );
      return { ok: true };
    },
    [],
  );

  const handleExportMasterBackup = useCallback(async () => {
    const serverExport = await apiExportMerchants();
    const serverMerchants =
      serverExport.ok &&
      serverExport.payload &&
      Array.isArray(serverExport.payload.merchants)
        ? (serverExport.payload.merchants as BusinessRecord[])
        : businesses;

    const payload = {
      schema: 'atennto-cisneros-master-backup-v1',
      exportedAt: new Date().toISOString(),
      source: serverExport.ok ? 'sqlite-server' : 'local-cache',
      data: {
        businesses: serverMerchants,
        orders,
        couriers,
        wompiConfig,
        wompiTransactions,
        siteSettings,
      },
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `atennto-respaldo-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    appendAuditLog(
      'credenciales',
      'Respaldo Maestro JSON Descargado',
      `${serverMerchants.length} comercios · ${orders.length} órdenes`,
      `Exportación estructurada (incluye Galería Portada y medios) desde ${serverExport.ok ? 'base de datos SQLite del servidor' : 'estado local'}.`,
    );
  }, [businesses, orders, couriers, wompiConfig, wompiTransactions, siteSettings]);

  const handleImportMasterBackup = useCallback(
    async (rawJson: string): Promise<{ ok: boolean; message: string }> => {
      const validation = validateMasterBackupJson(rawJson);
      if (!validation.ok || !validation.data) {
        return {
          ok: false,
          message: validation.error || 'Archivo JSON inválido.',
        };
      }
      const {
        businesses: inBiz,
        orders: inOrders,
        couriers: inCouriers,
        wompiConfig: inCfg,
        wompiTransactions: inTx,
        siteSettings: inSiteSettings,
      } = validation.data;
      const summaryParts: string[] = [];

      if (inBiz && inBiz.length > 0) {
        const validBiz = inBiz.filter(
          (b): b is BusinessRecord =>
            Boolean(b && typeof b === 'object' && 'id' in b && 'nombre' in b),
        );
        if (validBiz.length > 0) {
          const importRes = await apiImportMerchants(validBiz, 'merge', false);
          if (!importRes.ok) {
            return {
              ok: false,
              message:
                importRes.error ||
                'El servidor SQLite rechazó la restauración de comercios. Verifica tu sesión.',
            };
          }
          if (Array.isArray(importRes.merchants)) {
            setBusinesses(importRes.merchants);
          }
          summaryParts.push(`${validBiz.length} comercios`);
        }
      }
      if (inOrders) {
        const validOrders = inOrders.filter(
          (o): o is OrderRecord =>
            Boolean(o && typeof o === 'object' && 'id' in o && 'code' in o),
        );
        setOrders(validOrders);
        summaryParts.push(`${validOrders.length} órdenes`);
      }
      if (inCouriers) {
        const validCouriers = inCouriers.filter(
          (c): c is CourierRecord =>
            Boolean(c && typeof c === 'object' && 'id' in c && 'nombre' in c),
        );
        if (validCouriers.length > 0) {
          setCouriers(validCouriers);
          summaryParts.push(`${validCouriers.length} mandaderos`);
        }
      }
      if (inCfg) {
        setWompiConfig(normalizeWompiConfig(inCfg as Partial<WompiGatewayConfig>));
        summaryParts.push('configuración Wompi');
      }
      if (inTx) {
        const validTx = inTx.filter(
          (t): t is WompiTransactionRecord =>
            Boolean(t && typeof t === 'object' && 'id' in t && 'reference' in t),
        );
        setWompiTransactions(validTx);
        summaryParts.push(`${validTx.length} transacciones Wompi`);
      }
      if (inSiteSettings) {
        const restoredMedia = normalizeSiteMediaSettings(
          inSiteSettings as Partial<SiteMediaSettings>,
        );
        const mediaRes = await apiSaveSiteSettings(restoredMedia);
        if (!mediaRes.ok) {
          return {
            ok: false,
            message:
              mediaRes.error ||
              'Los comercios se restauraron, pero falló la sincronización de Galería Portada en SQLite.',
          };
        }
        const savedMedia = normalizeSiteMediaSettings(
          mediaRes.settings ?? restoredMedia,
        );
        setSiteSettings(savedMedia);
        saveCachedSiteMediaSettings(savedMedia);
        summaryParts.push('Galería Portada y configuración visual');
      }

      const detail =
        summaryParts.length > 0
          ? summaryParts.join(', ')
          : 'sin registros modificados';
      appendAuditLog(
        'edicion',
        'Respaldo JSON Restaurado y Sincronizado',
        detail,
        'Importación validada desde Torre de Control y sincronizada al servidor SQLite.',
      );
      return {
        ok: true,
        message: `Respaldo JSON cargado y sincronizado al servidor (${detail}).`,
      };
    },
    [],
  );

  const handleMigrateLocalMerchantsToServer = useCallback(async (): Promise<{
    ok: boolean;
    message: string;
  }> => {
    if (!isSuperadmin) {
      return {
        ok: false,
        message:
          'Solo un usuario autenticado de Torre de Control puede migrar datos al servidor.',
      };
    }

    const storedLocal = readStored<BusinessRecord[]>(STORAGE_KEYS.businesses, []);
    const byId = new Map<string, BusinessRecord>();
    storedLocal.forEach((b) => {
      if (b && typeof b === 'object' && b.id && b.nombre) {
        byId.set(b.id, b);
      }
    });
    businesses.forEach((b) => {
      if (b && typeof b === 'object' && b.id && b.nombre) {
        byId.set(b.id, b);
      }
    });

    const toUpload = Array.from(byId.values());
    if (toUpload.length === 0) {
      return {
        ok: false,
        message:
          'No se encontraron comercios guardados en localStorage ni en memoria para migrar.',
      };
    }

    const res = await apiImportMerchants(toUpload, 'merge');
    if (!res.ok) {
      return {
        ok: false,
        message:
          res.error ||
          'No se pudo migrar al servidor. Verifica que iniciaste sesión con tu cuenta de Torre de Control.',
      };
    }

    if (Array.isArray(res.merchants)) {
      const ensured = ensureRealMerchantProfiles(res.merchants, owners);
      setBusinesses(ensured.businesses);
      setOwners(ensured.owners);
    }

    // Limpiar clave heredada de localStorage tras confirmar migración en SQLite
    try {
      window.localStorage.removeItem(STORAGE_KEYS.businesses);
    } catch {
      // Ignore storage cleanup errors
    }

    const summary = `${res.imported ?? 0} nuevos, ${res.updated ?? 0} actualizados (Total en SQLite: ${res.total ?? toUpload.length})`;
    appendAuditLog(
      'edicion',
      'Rescate de datos locales migrado a SQLite',
      `${toUpload.length} comercios`,
      summary,
    );
    return {
      ok: true,
      message: `Migración completada al servidor SQLite y copia local depurada: ${summary}.`,
    };
  }, [isSuperadmin, businesses, owners]);

  const handleImportBusinessesFromExcel = useCallback(
    async (payload: {
      nextBusinesses: BusinessRecord[];
      mode: ExcelImportMode;
      confirmReplace?: boolean;
      fileName: string;
      nuevos: number;
      actualizados: number;
      sinCambios: number;
    }): Promise<{ ok: boolean; message: string }> => {
      if (!isSuperadmin) {
        return {
          ok: false,
          message:
            'Solo una sesión autorizada de Torre de Control puede actualizar la base de datos.',
        };
      }
      if (!Array.isArray(payload.nextBusinesses) || payload.nextBusinesses.length === 0) {
        return {
          ok: false,
          message: 'No se recibieron comercios válidos para actualizar la base de datos.',
        };
      }

      const ensured = ensureRealMerchantProfiles(payload.nextBusinesses, owners);
      const res = await apiImportMerchants(
        ensured.businesses,
        payload.mode === 'reemplazar' ? 'replace' : 'merge',
        Boolean(payload.confirmReplace),
      );
      if (!res.ok) {
        return {
          ok: false,
          message:
            res.error ||
            'El servidor SQLite no pudo completar la importación de Excel.',
        };
      }

      const syncedBusinesses = Array.isArray(res.merchants)
        ? res.merchants
        : ensured.businesses;
      const syncedEnsured = ensureRealMerchantProfiles(syncedBusinesses, owners);
      setBusinesses(syncedEnsured.businesses);
      setOwners(syncedEnsured.owners);

      const modeLabel =
        payload.mode === 'reemplazar'
          ? 'Reemplazo controlado'
          : 'Actualizar y agregar';
      const detail = `${modeLabel} · +${res.imported ?? payload.nuevos} nuevos, ${res.updated ?? payload.actualizados} actualizados, ${payload.sinCambios} sin cambios (Total en SQLite: ${res.total ?? syncedEnsured.businesses.length} comercios)`;

      appendAuditLog(
        'edicion',
        'Base de datos actualizada desde Excel',
        payload.fileName,
        detail,
      );

      return {
        ok: true,
        message: `Base de datos actualizada y sincronizada al servidor desde "${payload.fileName}" (${detail}).`,
      };
    },
    [isSuperadmin, owners],
  );

  const handleUpdateOrderStatus = (orderId: string, status: OrderStatus) => {
    const targetOrder = orders.find((o) => o.id === orderId);
    if (status === 'Entregado') {
      handleConfirmOrderReceived(orderId);
      return;
    }
    const serverStatus: 'pendiente_despacho' | 'en_camino' =
      status === 'Listo / En Camino' ? 'en_camino' : 'pendiente_despacho';
    const orderRef = targetOrder?.wompiReference || targetOrder?.code;

    const applyLocalStatus = () => {
      setOrders((prev) =>
        prev.map((o) => (o.id === orderId ? { ...o, status } : o)),
      );
      if (
        targetOrder &&
        status === 'Listo / En Camino' &&
        !targetOrder.courierId
      ) {
        const updatedOrder: OrderRecord = { ...targetOrder, status };
        broadcastOrderEvent({
          type: 'ORDER_READY_FOR_COURIER',
          order: updatedOrder,
          emittedAt: Date.now(),
        });
        dispatchPushAlertsForOrders([updatedOrder], 'ready_for_courier');
      }
    };

    if (!orderRef) {
      applyLocalStatus();
      return;
    }

    void apiUpdateOrderStatus(orderRef, {
      status: serverStatus,
      route_stage: status === 'Listo / En Camino' ? 'En camino' : undefined,
    }).then((res) => {
      if (!res.ok) {
        setSecurityNotice(
          res.error ||
            'No fue posible actualizar el estado del pedido en SQLite.',
        );
        return;
      }
      applyLocalStatus();
    });
  };

  const handleConfirmOrderReceived = (
    orderId: string,
    options?: { verifiedByPin?: boolean },
  ) => {
    const target = orders.find((o) => o.id === orderId);
    if (!target || (target.customerConfirmed && target.paidOnDelivery)) return;

    const breakdown = getOrderBreakdown(target);
    const freightFee = breakdown.deliveryFee;
    const merchantProductAmount = breakdown.productsSubtotal;
    const confirmedAt = Date.now();

    setOrders((prev) =>
      prev.map((o) =>
        o.id === orderId
          ? {
              ...o,
              status: 'Entregado',
              paidOnDelivery: true,
              customerConfirmed: true,
              escrowState: 'liberado',
              escrowFeeReleased: true,
              courierRouteStage: o.courierId ? 'Entregado' : o.courierRouteStage,
              pinVerifiedAt: options?.verifiedByPin
                ? confirmedAt
                : o.pinVerifiedAt,
              deliveredAt: o.deliveredAt ?? confirmedAt,
            }
          : o,
      ),
    );

    setWalletTransactions((prev) => {
      const hasMatch = prev.some((t) => t.orderId === orderId);
      if (hasMatch) {
        return prev.map((t) =>
          t.orderId === orderId
            ? {
                ...t,
                type: 'escrow_release',
                status: 'Disponible',
                amount: merchantProductAmount,
                concept: `Entregado y Pagado ${target.code} · ${target.itemName}`,
              }
            : t,
        );
      }
      return [
        {
          id: `tx-rel-${confirmedAt}`,
          businessId: target.businessId,
          type: 'escrow_release',
          concept: `Entregado y Pagado ${target.code} · ${target.itemName}`,
          amount: merchantProductAmount,
          status: 'Disponible',
          createdAt: 'Ahora mismo',
          orderId,
        },
        ...prev,
      ];
    });

    if (target.courierId) {
      const assignedCourierId = target.courierId;
      const deliveryCoords = getOrderDeliveryCoordinates(target);
      const deliveredAt = confirmedAt;
      setCouriers((prev) =>
        prev.map((c) => {
          if (c.id !== assignedCourierId) return c;
          const ptLat =
            typeof c.lat === 'number' && Number.isFinite(c.lat)
              ? c.lat
              : deliveryCoords.lat;
          const ptLng =
            typeof c.lng === 'number' && Number.isFinite(c.lng)
              ? c.lng
              : deliveryCoords.lng;
          const nextDeliveries = (c.completedDeliveries ?? 0) + 1;
          const nextReputation = (c.reputationPoints ?? 0) + 15;
          const nextTrustLevel = computeEffectiveCourierTrustLevel({
            trustLevel: c.trustLevel,
            completedDeliveries: nextDeliveries,
          });
          return {
            ...c,
            lat: ptLat,
            lng: ptLng,
            gpsUpdatedAt: deliveredAt,
            completedDeliveries: nextDeliveries,
            reputationPoints: nextReputation,
            trustLevel: nextTrustLevel,
            gpsHistory: appendCourierGpsPoint(c.gpsHistory, {
              lat: ptLat,
              lng: ptLng,
              gpsUpdatedAt: deliveredAt,
              accuracy: c.gpsAccuracy,
              orderCode: target.code,
              stage: 'Entregado',
              source: 'milestone',
            }),
          };
        }),
      );
    }

    if (target.courierId && freightFee > 0) {
      const assignedCourierId = target.courierId;
      setCourierTransactions((prev) => {
        const hasFreightMatch = prev.some(
          (tx) => tx.orderId === orderId && tx.courierId === assignedCourierId,
        );
        if (hasFreightMatch) {
          return prev.map((tx) =>
            tx.orderId === orderId && tx.courierId === assignedCourierId
              ? {
                  ...tx,
                  type: 'freight_release',
                  status: 'Disponible',
                  amount: freightFee,
                  concept: `Flete liquidado ${target.code} · ${target.deliveryZone || 'Cisneros'}`,
                }
              : tx,
          );
        }
        return [
          {
            id: `ctx-rel-${Date.now()}`,
            courierId: assignedCourierId,
            type: 'freight_release',
            concept: `Flete liquidado ${target.code} · ${target.deliveryZone || 'Cisneros'}`,
            amount: freightFee,
            status: 'Disponible',
            createdAt: 'Ahora mismo',
            orderId,
          },
          ...prev,
        ];
      });
    }
  };

  const handleSubmitStampRating = (
    orderId: string,
    score: CocoStampScore,
    comment?: string,
  ) => {
    if (effectiveRole === 'comerciante') return;
    const targetOrder = orders.find((o) => o.id === orderId);
    if (!targetOrder || targetOrder.status !== 'Entregado') return;
    if (ratings.some((r) => r.orderId === orderId)) return;

    const newRating: BusinessRating = {
      id: `rat-${Date.now()}`,
      businessId: targetOrder.businessId,
      orderId,
      customerName: targetOrder.customerName,
      score,
      comment: comment ?? '',
      createdAt: 'Hoy',
    };

    setRatings((prev) => [newRating, ...prev]);
    setOrders((prev) =>
      prev.map((o) => (o.id === orderId ? { ...o, ratingScore: score } : o)),
    );
  };

  const handleSaveReceiverAccount = async (
    businessId: string,
    receiverAccount: ReceiverBankAccount,
  ): Promise<{ ok: boolean; error?: string; merchant?: BusinessRecord }> => {
    const targetBiz = businesses.find((b) => b.id === businessId);
    if (!targetBiz) {
      return { ok: false, error: 'Comercio no encontrado.' };
    }
    return persistMerchantUpdate({
      ...targetBiz,
      receiverAccount,
    });
  };

  const handleSaveBillingConfig = async (
    businessId: string,
    billingConfig: AtenntoBillingConfig,
  ): Promise<{ ok: boolean; error?: string; merchant?: BusinessRecord }> => {
    const targetBiz = businesses.find((b) => b.id === businessId);
    if (!targetBiz) {
      return { ok: false, error: 'Comercio no encontrado.' };
    }
    return persistMerchantUpdate({
      ...targetBiz,
      billingConfig,
    });
  };

  const handleRequestBankTransfer = async (
    businessId: string,
    amount: number,
  ): Promise<{ ok: boolean; error?: string }> => {
    const res = await apiCreateMerchantWalletTransaction(businessId, {
      type: 'bank_payout',
      amountCop: amount,
    });
    if (!res.ok || !res.transaction) {
      return {
        ok: false,
        error:
          res.error ||
          'No se pudo registrar la transferencia bancaria en SQLite.',
      };
    }
    const createdTx: WalletTransaction = {
      id: res.transaction.id,
      businessId: res.transaction.businessId,
      type: res.transaction.type,
      concept: res.transaction.concept,
      amount: Number(res.transaction.amount || 0),
      status: res.transaction.status,
      createdAt: res.transaction.createdAt,
    };
    setWalletTransactions((prev) => [
      createdTx,
      ...prev.filter((tx) => tx.id !== createdTx.id),
    ]);
    return { ok: true };
  };

  const handleCrossMembershipFromBalance = async (
    businessId: string,
    amount: number,
    _planLabel: string,
  ): Promise<{ ok: boolean; error?: string }> => {
    const res = await apiCreateMerchantWalletTransaction(businessId, {
      type: 'membership_offset',
      amountCop: amount,
    });
    if (!res.ok || !res.transaction) {
      return {
        ok: false,
        error:
          res.error ||
          'No se pudo registrar el cruce de membresía en SQLite.',
      };
    }
    const createdTx: WalletTransaction = {
      id: res.transaction.id,
      businessId: res.transaction.businessId,
      type: res.transaction.type,
      concept: res.transaction.concept,
      amount: Number(res.transaction.amount || 0),
      status: res.transaction.status,
      createdAt: res.transaction.createdAt,
    };
    setWalletTransactions((prev) => [
      createdTx,
      ...prev.filter((tx) => tx.id !== createdTx.id),
    ]);
    if (typeof res.planValidUntil === 'number' && Number.isFinite(res.planValidUntil)) {
      const nextValidUntil = res.planValidUntil;
      const nextPlan =
        res.plan === 'parcero' ||
        res.plan === 'socio' ||
        res.plan === 'padrino' ||
        res.plan === 'vecino'
          ? res.plan
          : null;
      setBusinesses((prev) =>
        prev.map((b) =>
          b.id === businessId
            ? {
                ...b,
                ...(nextPlan ? { plan: nextPlan } : {}),
                planSinAsignar: false,
                planValidUntil: nextValidUntil,
              }
            : b,
        ),
      );
    }
    return { ok: true };
  };

  const handleInspectOrderTracker = (orderId: string) => {
    const target = orders.find((o) => o.id === orderId) ?? null;
    if (!target) return;
    if (!canInspectOrder(target)) {
      triggerSecurityRedirect('#seguimiento');
      return;
    }
    setActiveOrderId(orderId);
    setActiveLocalId(target.businessId);
    navigateToView('seguimiento');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleUpdateOmnichannelMessage = (updatedMsg: OmnichannelMessage) => {
    setOmnichannelMessages((prev) =>
      prev.map((m) => (m.id === updatedMsg.id ? updatedMsg : m)),
    );
  };

  const handleOpenCourierPortal = () => {
    if (currentCourier) {
      navigateToView('mandadero');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else {
      setCourierLoginScreenOpen(true);
    }
  };

  /** Alta exclusiva de mandaderos desde la Torre de Control (Super Admin). */
  const handleAdminCreateCourier = async (
    courier: CourierRecord,
  ): Promise<{ ok: boolean; error?: string }> => {
    if (!isSuperadmin) {
      return {
        ok: false,
        error:
          'Solo el Super Administrador en la Torre de Control puede crear perfiles de mandadero.',
      };
    }

    const duplicate = couriers.some(
      (c) => c.email.toLowerCase() === courier.email.toLowerCase(),
    );
    if (duplicate) {
      return {
        ok: false,
        error: 'Ya existe un mandadero registrado con ese correo electrónico.',
      };
    }

    const reg = await apiAdminRegisterCourier({
      name: courier.nombre,
      email: courier.email,
      phone: courier.telefono,
      password: courier.password,
    });
    if (!reg.ok || !reg.user) {
      return {
        ok: false,
        error:
          reg.error ||
          'No fue posible crear la cuenta del mandadero en el servidor.',
      };
    }

    const normalizedCourier: CourierRecord = {
      ...courier,
      id: reg.user.id,
      password: '',
      cedula: courier.cedula ? maskSensitiveValue(courier.cedula) : courier.cedula,
      payoutAccount: maskCourierPayoutAccount(courier.payoutAccount) ?? undefined,
      status: 'activo',
      inService: false,
      docsVerified: true,
      trustLevel: courier.trustLevel ?? 'novato',
      completedDeliveries: courier.completedDeliveries ?? 0,
      reputationPoints: courier.reputationPoints ?? 0,
      appliedAt: courier.appliedAt ?? Date.now(),
      approvedAt: new Date().toISOString(),
    };

    const courierRes = await apiCreateCourier({
      ...courier,
      id: reg.user.id,
      password: '',
      status: 'activo',
      inService: false,
      docsVerified: true,
      trustLevel: courier.trustLevel ?? 'novato',
      completedDeliveries: courier.completedDeliveries ?? 0,
      reputationPoints: courier.reputationPoints ?? 0,
      appliedAt: courier.appliedAt ?? Date.now(),
      approvedAt: new Date().toISOString(),
    });
    if (!courierRes.ok) {
      return {
        ok: false,
        error:
          courierRes.error ||
          'La cuenta de usuario se creó, pero no se pudo guardar el perfil operativo del mandadero en SQLite.',
      };
    }

    const savedCourier: CourierRecord = {
      ...(courierRes.courier ?? normalizedCourier),
      password: '',
    };
    setCouriers((prev) => [
      savedCourier,
      ...prev.filter((c) => c.id !== savedCourier.id),
    ]);
    appendAuditLog(
      'mandadero',
      'Mandadero creado por Torre de Control',
      savedCourier.nombre,
      `C.C. ${savedCourier.cedula || 'Sin cédula'} · Transporte: ${savedCourier.transportMode}${savedCourier.placa ? ` (${savedCourier.placa})` : ''} · Alta aprobada por Super Admin.`,
    );
    return { ok: true };
  };

  const handleLoginCourier = async (
    email: string,
    password: string,
  ): Promise<{ ok: boolean; error?: string }> => {
    const res = await handleUniversalLogin({
      role: 'courier',
      identifier: email,
      password,
    });
    if (res.ok) {
      setCourierLoginScreenOpen(false);
    }
    return res;
  };

  const handleUpdateCourier = (updated: CourierRecord) => {
    const safeUpdated: CourierRecord = isCourierOperational(updated)
      ? updated
      : { ...updated, inService: false };
    void apiUpdateCourier(safeUpdated.id, safeUpdated).then((res) => {
      if (!res.ok) {
        setSecurityNotice(
          res.error ||
            'No fue posible actualizar el perfil del mandadero en SQLite.',
        );
        return;
      }
      const saved = res.courier ? { ...res.courier, password: '' } : safeUpdated;
      setCouriers((prev) =>
        prev.map((c) => (c.id === saved.id ? saved : c)),
      );
    });
  };

  const handleUpdateCourierGps = useCallback(
    (
      courierId: string,
      coords: {
        lat: number;
        lng: number;
        accuracy?: number;
        orderCode?: string;
        stage?: string;
      },
    ) => {
      const now = Date.now();
      let shouldPersistToServer = false;

      setCouriers((prev) => {
        const idx = prev.findIndex((c) => c.id === courierId);
        if (idx === -1) return prev;
        const current = prev[idx];
        const movedLat =
          typeof current.lat === 'number'
            ? Math.abs(current.lat - coords.lat)
            : Infinity;
        const movedLng =
          typeof current.lng === 'number'
            ? Math.abs(current.lng - coords.lng)
            : Infinity;
        const elapsedSinceLast =
          typeof current.gpsUpdatedAt === 'number'
            ? now - current.gpsUpdatedAt
            : Infinity;
        const hasHistory =
          Array.isArray(current.gpsHistory) && current.gpsHistory.length > 0;

        // Evitar re-renders y tráfico redundante si el GPS no cambió significativamente
        // salvo que aún no haya historial o haya pasado más de 60 segundos.
        if (
          movedLat < 0.00005 &&
          movedLng < 0.00005 &&
          hasHistory &&
          elapsedSinceLast < 60_000
        ) {
          return prev;
        }
        shouldPersistToServer = Boolean(
          current.inService && isCourierOperational(current),
        );
        const next = [...prev];
        next[idx] = {
          ...current,
          lat: coords.lat,
          lng: coords.lng,
          gpsAccuracy: coords.accuracy,
          gpsUpdatedAt: now,
          gpsHistory: appendCourierGpsPoint(current.gpsHistory, {
            lat: coords.lat,
            lng: coords.lng,
            gpsUpdatedAt: now,
            accuracy: coords.accuracy,
            orderCode: coords.orderCode,
            stage: coords.stage,
            source: 'gps',
          }),
        };
        return next;
      });

      const activeSessionCourier = currentCourierRef.current;
      if (
        activeSessionCourier &&
        activeSessionCourier.id === courierId &&
        activeSessionCourier.inService &&
        isCourierOperational(activeSessionCourier) &&
        (shouldPersistToServer || typeof activeSessionCourier.gpsUpdatedAt !== 'number')
      ) {
        void apiPostCourierLocation({
          lat: coords.lat,
          lng: coords.lng,
          accuracy: coords.accuracy,
          orderCode: coords.orderCode,
          stage: coords.stage,
          source: 'gps',
        });
      }
    },
    [],
  );

  const handleLogoutCourier = () => {
    handleGlobalLogout();
  };

  const handleAcceptMandado = (orderId: string) => {
    if (!currentCourier) return;
    if (!isCourierOperational(currentCourier)) return;
    const target = orders.find((o) => o.id === orderId);
    if (!target || target.courierId) return;

    const batchStoreCount = target.carrielBatchCode
      ? new Set(
          orders
            .filter((o) => o.carrielBatchCode === target.carrielBatchCode)
            .map((o) => o.businessId),
        ).size
      : 1;
    const completedOrdersInState = orders.filter(
      (o) =>
        o.courierId === currentCourier.id &&
        (o.status === 'Entregado' || o.courierRouteStage === 'Entregado'),
    ).length;

    const trustCheck = evaluateCourierTrustForOrder({
      courier: currentCourier,
      order: target,
      batchStoreCount,
      completedOrdersInState,
    });
    if (!trustCheck.eligible) return;

    const eligibility = isTransportEligibleForPackage(
      currentCourier.transportMode,
      target.packageTier ?? 'mochila',
      isOrderVeredal(target.deliveryZone),
    );
    if (!eligibility.eligible) return;

    const store = businesses.find((b) => b.id === target.businessId);
    const storeCoords = getBusinessCoordinates(store);
    const deliveryCoords = getOrderDeliveryCoordinates(target);
    saveOfflineRouteCacheEntry({
      orderId: target.id,
      orderCode: target.code,
      cachedAt: Date.now(),
      storeName: store?.nombre ?? 'Comercio Cisneros',
      storeAddress: store?.direccion ?? 'Cisneros',
      storeLat: storeCoords.lat,
      storeLng: storeCoords.lng,
      deliveryZone: target.deliveryZone || 'Casco urbano de Cisneros',
      customerAddress: target.customerAddress,
      shortReference: target.shortReference,
      customerPhone: target.customerPhone,
      deliveryLat: deliveryCoords.lat,
      deliveryLng: deliveryCoords.lng,
      packageTier: target.packageTier ?? 'mochila',
    });

    const orderRef = target.wompiReference || target.code;
    const freightFee = target.deliveryFee ?? 5000;

    void apiAssignOrderCourier(orderRef, {
      courier_id: currentCourier.id,
      courier_name: currentCourier.nombre,
    }).then((assignRes) => {
      if (!assignRes.ok) {
        setSecurityNotice(
          assignRes.conflict
            ? 'Este mandado ya fue tomado por otro mandadero. Se actualizaron las órdenes disponibles.'
            : assignRes.error ||
                'No fue posible asignar el mandado en el servidor SQLite.',
        );
        void syncServerOperationalState({ authenticated: true });
        return;
      }

      setOrders((prev) =>
        prev.map((o) =>
          o.id === orderId || (o.wompiReference && o.wompiReference === orderRef)
            ? {
                ...o,
                status:
                  o.status === 'Recibido' || o.status === 'Despacho Solicitado'
                    ? 'Aceptado'
                    : o.status,
                courierId: currentCourier.id,
                courierName: currentCourier.nombre,
                courierTransport: currentCourier.transportMode,
                courierRouteStage: 'Pendiente',
              }
            : o,
        ),
      );

      const acceptedAt = Date.now();
      setCouriers((prev) =>
        prev.map((c) => {
          if (c.id !== currentCourier.id) return c;
          const ptLat =
            typeof c.lat === 'number' && Number.isFinite(c.lat)
              ? c.lat
              : storeCoords.lat;
          const ptLng =
            typeof c.lng === 'number' && Number.isFinite(c.lng)
              ? c.lng
              : storeCoords.lng;
          return {
            ...c,
            lat: ptLat,
            lng: ptLng,
            gpsUpdatedAt: acceptedAt,
            gpsHistory: appendCourierGpsPoint(c.gpsHistory, {
              lat: ptLat,
              lng: ptLng,
              gpsUpdatedAt: acceptedAt,
              accuracy: c.gpsAccuracy,
              orderCode: target.code,
              stage: 'Pendiente',
              source: 'milestone',
            }),
          };
        }),
      );

      setCourierTransactions((prev) => {
        if (
          prev.some(
            (tx) => tx.orderId === orderId && tx.courierId === currentCourier.id,
          )
        ) {
          return prev;
        }
        return [
          {
            id: `ctx-hold-${Date.now()}`,
            courierId: currentCourier.id,
            type: 'freight_hold',
            concept: `Flete en ruta ${target.code} · ${target.deliveryZone || 'Cisneros'}`,
            amount: freightFee,
            status: 'En Custodia',
            createdAt: 'Ahora mismo',
            orderId,
          },
          ...prev,
        ];
      });
    });
  };

  const handleAdvanceRouteStage = async (
    orderId: string,
    stage: CourierRouteStage,
    deliveryPin?: string,
    cashCollectedCop?: number,
  ): Promise<{ ok: boolean; error?: string; networkError?: boolean }> => {
    const targetOrder = orders.find((o) => o.id === orderId);
    if (!targetOrder) {
      return { ok: false, error: 'No se encontró la orden solicitada.' };
    }

    if (stage === 'Entregado') {
      const cleanedPin = (deliveryPin ?? '').replace(/\D/g, '').trim();
      if (cleanedPin.length !== 4) {
        return {
          ok: false,
          error:
            'Ingresa el PIN OTP de 4 dígitos suministrado por el cliente para confirmar la entrega.',
        };
      }

      const isCashOnDelivery =
        !targetOrder.paidOnline &&
        (!targetOrder.paymentMethod ||
          targetOrder.paymentMethod === 'contra_entrega' ||
          String(targetOrder.paymentMethod) === 'efectivo');

      if (
        isCashOnDelivery &&
        (typeof cashCollectedCop !== 'number' ||
          !Number.isFinite(cashCollectedCop) ||
          cashCollectedCop <= 0)
      ) {
        return {
          ok: false,
          error:
            'Ingresa el monto exacto de efectivo recaudado en puerta antes de cerrar la entrega.',
        };
      }

      const orderReference = targetOrder.wompiReference || targetOrder.code;
      const serverConfirm = await apiConfirmOrderDelivery(orderReference, {
        otp_pin: cleanedPin,
        ...(isCashOnDelivery ? { cash_collected: Math.round(cashCollectedCop!) } : {}),
      });

      if (!serverConfirm.ok) {
        return {
          ok: false,
          networkError: Boolean(serverConfirm.networkError),
          error:
            serverConfirm.error ||
            'El servidor rechazó el PIN OTP o el efectivo recaudado. Verifica con el cliente.',
        };
      }

      handleConfirmOrderReceived(orderId, {
        verifiedByPin: true,
      });
      appendAuditLog(
        'mandadero',
        'Entrega validada con PIN OTP en servidor',
        `${targetOrder.code} · ${targetOrder.courierName ?? 'Mandadero'}`,
        isCashOnDelivery
          ? `Entrega OTP validada en servidor y efectivo conciliado (${formatCop(cashCollectedCop!)}). Reputación +15 pts acreditada.`
          : 'Entrega y cobro confirmados mediante custodia OTP en servidor. Reputación +15 pts acreditada.',
      );
      return { ok: true };
    }

    if (targetOrder.courierId) {
      const store = businesses.find((b) => b.id === targetOrder.businessId);
      const fallbackCoords = getBusinessCoordinates(store);
      const stageAt = Date.now();
      const targetCourierId = targetOrder.courierId;
      setCouriers((prev) =>
        prev.map((c) => {
          if (c.id !== targetCourierId) return c;
          const ptLat =
            typeof c.lat === 'number' && Number.isFinite(c.lat)
              ? c.lat
              : fallbackCoords.lat;
          const ptLng =
            typeof c.lng === 'number' && Number.isFinite(c.lng)
              ? c.lng
              : fallbackCoords.lng;
          return {
            ...c,
            lat: ptLat,
            lng: ptLng,
            gpsUpdatedAt: stageAt,
            gpsHistory: appendCourierGpsPoint(c.gpsHistory, {
              lat: ptLat,
              lng: ptLng,
              gpsUpdatedAt: stageAt,
              accuracy: c.gpsAccuracy,
              orderCode: targetOrder.code,
              stage,
              source: 'milestone',
            }),
          };
        }),
      );
    }

    const orderReference = targetOrder.wompiReference || targetOrder.code;
    if (orderReference) {
      const serverStageRes = await apiUpdateOrderStatus(orderReference, {
        status:
          stage === 'Recogido en local' || stage === 'En camino'
            ? 'en_camino'
            : undefined,
        route_stage: stage,
      });
      if (!serverStageRes.ok) {
        return {
          ok: false,
          error:
            serverStageRes.error ||
            'No se pudo sincronizar la etapa de ruta en el servidor SQLite.',
        };
      }
    }

    setOrders((prev) =>
      prev.map((o) => {
        if (o.id !== orderId) return o;
        let nextOrderStatus = o.status;
        if (stage === 'Recogido en local' || stage === 'En camino') {
          nextOrderStatus = 'Listo / En Camino';
        }
        return {
          ...o,
          status: nextOrderStatus,
          courierRouteStage: stage,
        };
      }),
    );
    return { ok: true };
  };

  const handleRequestCourierPayout = async (
    courierId: string,
    amount: number,
  ): Promise<{ ok: boolean; error?: string }> => {
    const courier = couriers.find((c) => c.id === courierId);
    const label = courier?.payoutAccount
      ? `${courier.payoutAccount.bank} (${maskSensitiveValue(courier.payoutAccount.accountNumber)})`
      : 'Billetera registrada';

    const res = await apiCreateWalletTransaction({
      courierId,
      type: 'retiro',
      amountCop: -Math.abs(Math.round(amount)),
    });
    if (!res.ok) {
      const msg =
        res.error ||
        'No fue posible registrar el retiro de billetera en SQLite.';
      setSecurityNotice(msg);
      return { ok: false, error: msg };
    }
    setCourierTransactions((prev) => [
      {
        id: `ctx-pay-${Date.now()}`,
        courierId,
        type: 'courier_payout',
        concept: `Cobro de fletes enviado a ${label}`,
        amount,
        status: 'Cobrado',
        createdAt: 'Ahora mismo',
      },
      ...prev,
    ]);
    void syncServerOperationalState({ authenticated: true });
    return { ok: true };
  };

  const handleSetBusinessPublicStatus = async (
    businessId: string,
    publicStatus: BusinessPublicStatus,
  ): Promise<{ ok: boolean; error?: string; merchant?: BusinessRecord }> => {
    const targetBiz = businesses.find((b) => b.id === businessId);
    if (!targetBiz) {
      return { ok: false, error: 'Comercio no encontrado.' };
    }
    return persistMerchantUpdate({ ...targetBiz, publicStatus }, () => {
      const actionLabel =
        publicStatus === 'activo'
          ? 'Activación pública de comercio'
          : publicStatus === 'suspendido'
            ? 'Suspensión temporal de comercio'
            : 'Ocultamiento en directorio público';
      appendAuditLog(
        'estado',
        actionLabel,
        targetBiz.nombre,
        `Estado público cambiado de ${targetBiz.publicStatus ?? 'activo'} a ${publicStatus}.`,
      );
    });
  };

  const handleBulkSetBusinessPublicStatus = async (
    businessIds: string[],
    publicStatus: BusinessPublicStatus,
  ): Promise<boolean> => {
    const idSet = new Set(businessIds);
    const updates = businesses
      .filter((b) => idSet.has(b.id))
      .map((b) => ({
        id: b.id,
        version: b.version,
        patch: { publicStatus } as Partial<BusinessRecord>,
      }));
    return persistBatchMerchantUpdates(
      updates,
      `BULK_PUBLIC_STATUS_${publicStatus}`,
      () => {
        appendAuditLog(
          'estado',
          'Cambio de estado público en lote',
          `${businessIds.length} comercio(s)`,
          `${businessIds.length} comercio(s) marcados como "${publicStatus}".`,
        );
      },
    );
  };

  const handleApproveCourier = async (
    courierId: string,
    note?: string,
  ): Promise<{ ok: boolean; error?: string }> => {
    const target = couriers.find((c) => c.id === courierId);
    if (!target) return { ok: false, error: 'Mandadero no encontrado.' };
    const now = Date.now();
    const patch: Partial<CourierRecord> = {
      status: 'activo',
      docsVerified: true,
      trustLevel: target.trustLevel ?? 'novato',
      securityReviewNote: note?.trim() || target.securityReviewNote,
      reviewedAt: now,
    };
    const res = await apiUpdateCourier(courierId, patch);
    if (!res.ok) {
      const msg = res.error || 'No se pudo aprobar el mandadero en SQLite.';
      setSecurityNotice(msg);
      return { ok: false, error: msg };
    }
    const saved = res.courier
      ? { ...res.courier, password: '' }
      : { ...target, ...patch };
    setCouriers((prev) => prev.map((c) => (c.id === courierId ? saved : c)));
    const tierLabel = COURIER_TRUST_LEVELS[target.trustLevel ?? 'novato'].label;
    appendAuditLog(
      'mandadero',
      'Aprobación y activación de mandadero (Seguridad)',
      target.nombre,
      `Estado cambiado a ACTIVO (${tierLabel}). C.C. ${target.cedula || 'N/A'}.${note?.trim() ? ` Nota: ${note.trim()}` : ''}`,
    );
    return { ok: true };
  };

  const handleRejectCourier = async (
    courierId: string,
    note?: string,
  ): Promise<{ ok: boolean; error?: string }> => {
    const target = couriers.find((c) => c.id === courierId);
    if (!target) return { ok: false, error: 'Mandadero no encontrado.' };
    const now = Date.now();
    const patch: Partial<CourierRecord> = {
      status: 'rechazado',
      inService: false,
      docsVerified: false,
      reviewedAt: now,
      securityReviewNote:
        note?.trim() ||
        'Postulación rechazada tras revisión documental y antecedentes.',
    };
    const res = await apiUpdateCourier(courierId, patch);
    if (!res.ok) {
      const msg = res.error || 'No se pudo rechazar el mandadero en SQLite.';
      setSecurityNotice(msg);
      return { ok: false, error: msg };
    }
    const saved = res.courier
      ? { ...res.courier, password: '' }
      : { ...target, ...patch };
    setCouriers((prev) => prev.map((c) => (c.id === courierId ? saved : c)));
    appendAuditLog(
      'mandadero',
      'Rechazo de aspirante a mandadero (Seguridad)',
      target.nombre,
      `Aspirante rechazado. C.C. ${target.cedula || 'N/A'}.${note?.trim() ? ` Motivo: ${note.trim()}` : ''}`,
    );
    return { ok: true };
  };

  const handleSuspendCourier = async (
    courierId: string,
    note?: string,
  ): Promise<{ ok: boolean; error?: string }> => {
    const target = couriers.find((c) => c.id === courierId);
    if (!target) return { ok: false, error: 'Mandadero no encontrado.' };
    const now = Date.now();
    const patch: Partial<CourierRecord> = {
      status: 'suspendido',
      inService: false,
      reviewedAt: now,
      securityReviewNote:
        note?.trim() ||
        'Cuenta suspendida preventivamente por el equipo de seguridad.',
    };
    const res = await apiUpdateCourier(courierId, patch);
    if (!res.ok) {
      const msg = res.error || 'No se pudo suspender el mandadero en SQLite.';
      setSecurityNotice(msg);
      return { ok: false, error: msg };
    }
    const saved = res.courier
      ? { ...res.courier, password: '' }
      : { ...target, ...patch };
    setCouriers((prev) => prev.map((c) => (c.id === courierId ? saved : c)));
    appendAuditLog(
      'mandadero',
      'Suspensión preventiva de mandadero (Seguridad)',
      target.nombre,
      `Mandadero suspendido y retirado de servicio.${note?.trim() ? ` Motivo: ${note.trim()}` : ''}`,
    );
    return { ok: true };
  };

  const handleSetCourierTrustLevel = async (
    courierId: string,
    trustLevel: CourierTrustLevel,
  ): Promise<{ ok: boolean; error?: string }> => {
    const target = couriers.find((c) => c.id === courierId);
    if (!target) return { ok: false, error: 'Mandadero no encontrado.' };
    const res = await apiUpdateCourier(courierId, { trustLevel });
    if (!res.ok) {
      const msg =
        res.error || 'No se pudo actualizar el nivel de confianza en SQLite.';
      setSecurityNotice(msg);
      return { ok: false, error: msg };
    }
    const saved = res.courier
      ? { ...res.courier, password: '' }
      : { ...target, trustLevel };
    setCouriers((prev) => prev.map((c) => (c.id === courierId ? saved : c)));
    appendAuditLog(
      'mandadero',
      'Actualización de nivel de confianza',
      target.nombre,
      `Escalonamiento actualizado a ${COURIER_TRUST_LEVELS[trustLevel].label} (${COURIER_TRUST_LEVELS[trustLevel].summaryRule}).`,
    );
    return { ok: true };
  };

  const handleBulkApproveCouriers = async (
    courierIds: string[],
  ): Promise<{ ok: boolean; error?: string }> => {
    const now = Date.now();
    const results = await Promise.all(
      courierIds.map((id) => {
        const target = couriers.find((c) => c.id === id);
        return apiUpdateCourier(id, {
          status: 'activo',
          docsVerified: true,
          trustLevel: target?.trustLevel ?? 'novato',
          reviewedAt: now,
        });
      }),
    );
    const updatedMap = new Map<string, CourierRecord>();
    let firstError: string | undefined;
    results.forEach((r) => {
      if (r.ok && r.courier) {
        updatedMap.set(r.courier.id, { ...r.courier, password: '' });
      } else if (!r.ok && !firstError) {
        firstError = r.error;
      }
    });
    if (updatedMap.size > 0) {
      setCouriers((prev) => prev.map((c) => updatedMap.get(c.id) ?? c));
      appendAuditLog(
        'mandadero',
        'Aprobación de mandaderos en lote',
        `${updatedMap.size} mandadero(s)`,
        'Aprobados y activados en Nivel Novato en la red logística (SQLite).',
      );
    }
    if (firstError) {
      setSecurityNotice(firstError);
      return { ok: false, error: firstError };
    }
    return { ok: updatedMap.size > 0 };
  };

  const handleVerifyCourierDocsAndBank = async (
    courierId: string,
  ): Promise<{ ok: boolean; error?: string }> => {
    const target = couriers.find((c) => c.id === courierId);
    if (!target) return { ok: false, error: 'Mandadero no encontrado.' };
    const res = await apiUpdateCourier(courierId, {
      docsVerified: true,
      bankVerified: true,
    });
    if (!res.ok) {
      const msg =
        res.error ||
        'No se pudo validar documentación y cuenta bancaria en SQLite.';
      setSecurityNotice(msg);
      return { ok: false, error: msg };
    }
    const saved = res.courier
      ? { ...res.courier, password: '' }
      : { ...target, docsVerified: true, bankVerified: true };
    setCouriers((prev) => prev.map((c) => (c.id === courierId ? saved : c)));
    appendAuditLog(
      'mandadero',
      'Validación de documentos y cuenta bancaria',
      target.nombre,
      'Documentos de identidad y cuenta de dispersión verificados.',
    );
    return { ok: true };
  };

  const handleBulkVerifyCourierDocsAndBank = async (
    courierIds: string[],
  ): Promise<{ ok: boolean; error?: string }> => {
    const results = await Promise.all(
      courierIds.map((id) =>
        apiUpdateCourier(id, { docsVerified: true, bankVerified: true }),
      ),
    );
    const updatedMap = new Map<string, CourierRecord>();
    let firstError: string | undefined;
    results.forEach((r) => {
      if (r.ok && r.courier) {
        updatedMap.set(r.courier.id, { ...r.courier, password: '' });
      } else if (!r.ok && !firstError) {
        firstError = r.error;
      }
    });
    if (updatedMap.size > 0) {
      setCouriers((prev) => prev.map((c) => updatedMap.get(c.id) ?? c));
      appendAuditLog(
        'mandadero',
        'Verificación documental en lote',
        `${updatedMap.size} mandadero(s)`,
        'Documentos y cuentas bancarias verificadas en lote (SQLite).',
      );
    }
    if (firstError) {
      setSecurityNotice(firstError);
      return { ok: false, error: firstError };
    }
    return { ok: updatedMap.size > 0 };
  };

  const handleToggleCourierNetworkStatus = async (
    courierId: string,
    active: boolean,
  ): Promise<{ ok: boolean; error?: string }> => {
    const target = couriers.find((c) => c.id === courierId);
    if (!target) return { ok: false, error: 'Mandadero no encontrado.' };
    const patch: Partial<CourierRecord> = {
      status: active ? 'activo' : 'suspendido',
      inService: active ? target.inService : false,
      reviewedAt: Date.now(),
    };
    const res = await apiUpdateCourier(courierId, patch);
    if (!res.ok) {
      const msg =
        res.error ||
        'No se pudo cambiar el estado operativo del mandadero en SQLite.';
      setSecurityNotice(msg);
      return { ok: false, error: msg };
    }
    const saved = res.courier
      ? { ...res.courier, password: '' }
      : { ...target, ...patch };
    setCouriers((prev) => prev.map((c) => (c.id === courierId ? saved : c)));
    appendAuditLog(
      'mandadero',
      active ? 'Reactivación de mandadero' : 'Suspensión de mandadero',
      target.nombre,
      active
        ? 'Mandadero reactivado para operar en la red.'
        : 'Mandadero suspendido de la red operativa por moderación.',
    );
    return { ok: true };
  };

  const handleBulkToggleCourierNetworkStatus = async (
    courierIds: string[],
    active: boolean,
  ): Promise<{ ok: boolean; error?: string }> => {
    const now = Date.now();
    const results = await Promise.all(
      courierIds.map((id) => {
        const target = couriers.find((c) => c.id === id);
        return apiUpdateCourier(id, {
          status: active ? 'activo' : 'suspendido',
          inService: active ? Boolean(target?.inService) : false,
          reviewedAt: now,
        });
      }),
    );
    const updatedMap = new Map<string, CourierRecord>();
    let firstError: string | undefined;
    results.forEach((r) => {
      if (r.ok && r.courier) {
        updatedMap.set(r.courier.id, { ...r.courier, password: '' });
      } else if (!r.ok && !firstError) {
        firstError = r.error;
      }
    });
    if (updatedMap.size > 0) {
      setCouriers((prev) => prev.map((c) => updatedMap.get(c.id) ?? c));
      appendAuditLog(
        'mandadero',
        active ? 'Reactivación en lote' : 'Suspensión en lote',
        `${updatedMap.size} mandadero(s)`,
        `${updatedMap.size} mandadero(s) ${active ? 'reactivados' : 'suspendidos'} en la red (SQLite).`,
      );
    }
    if (firstError) {
      setSecurityNotice(firstError);
      return { ok: false, error: firstError };
    }
    return { ok: updatedMap.size > 0 };
  };

  const handleUpdateCourierTransport = async (
    courierId: string,
    transportMode: TransportModeId,
  ): Promise<{ ok: boolean; error?: string }> => {
    const target = couriers.find((c) => c.id === courierId);
    if (!target) return { ok: false, error: 'Mandadero no encontrado.' };
    const res = await apiUpdateCourier(courierId, { transportMode });
    if (!res.ok) {
      const msg =
        res.error || 'No se pudo actualizar el vehículo del mandadero en SQLite.';
      setSecurityNotice(msg);
      return { ok: false, error: msg };
    }
    const saved = res.courier
      ? { ...res.courier, password: '' }
      : { ...target, transportMode };
    setCouriers((prev) => prev.map((c) => (c.id === courierId ? saved : c)));
    appendAuditLog(
      'mandadero',
      'Validación de medio de transporte',
      target.nombre,
      `Medio de transporte autorizado actualizado a "${transportMode}".`,
    );
    return { ok: true };
  };

  const handleAdminForceReleaseEscrow = (orderId: string) => {
    const target = orders.find((o) => o.id === orderId);
    handleConfirmOrderReceived(orderId);
    if (target) {
      const store = businesses.find((b) => b.id === target.businessId);
      appendAuditLog(
        'escrow',
        'Cierre de despacho Entregado y Pagado',
        `Despacho ${target.code} · ${store?.nombre ?? 'Comercio'}`,
        `Orden marcada Entregada y Pagada en puerta (${formatCop(target.totalAmount)})${target.courierName ? ` · Mandadero: ${target.courierName}` : ''}.`,
      );
    }
  };

  const handleAdminCancelAndRefundOrder = (orderId: string) => {
    const target = orders.find((o) => o.id === orderId);
    if (!target || target.escrowState === 'reembolsado') return;
    const orderRef = target.wompiReference || target.code;

    const applyCancel = () => {
      setOrders((prev) =>
        prev.map((o) =>
          o.id === orderId
            ? {
                ...o,
                escrowState: 'reembolsado',
                cancelledByAdmin: true,
                adminResolutionNote:
                  'Despacho cancelado por Torre de Control ATENNTO',
              }
            : o,
        ),
      );

      setWalletTransactions((prev) =>
        prev.map((t) =>
          t.orderId === orderId
            ? {
                ...t,
                type: 'escrow_refund',
                status: 'Reembolsada',
                concept: `Despacho cancelado ${target.code} por Torre de Control`,
              }
            : t,
        ),
      );

      if (target.courierId) {
        setCourierTransactions((prev) =>
          prev.map((ctx) =>
            ctx.orderId === orderId
              ? {
                  ...ctx,
                  type: 'freight_refund',
                  status: 'Anulado',
                  concept: `Flete cancelado ${target.code}`,
                }
              : ctx,
          ),
        );
      }

      const store = businesses.find((b) => b.id === target.businessId);
      appendAuditLog(
        'escrow',
        'Cancelación de orden de despacho',
        `Despacho ${target.code} · ${store?.nombre ?? 'Comercio'}`,
        `Despacho cancelado en Torre de Control (${formatCop(target.totalAmount)}) · Cliente ${target.customerName}.`,
      );

      const cancelAuditCfg = auditSettingsRef.current;
      if (
        cancelAuditCfg.autoLogEvents.transaccionesSospechosas &&
        cancelAuditCfg.flagRapidCancellations &&
        target.totalAmount >= cancelAuditCfg.suspiciousThresholdCop
      ) {
        appendAuditLog(
          'escrow',
          '⚠️ Alerta: Cancelación de alto valor sobre umbral',
          `Despacho ${target.code} · ${store?.nombre ?? 'Comercio'}`,
          `Orden cancelada por ${formatCop(target.totalAmount)} supera el umbral de alerta de ${formatCop(cancelAuditCfg.suspiciousThresholdCop)} · Cliente ${target.customerName}.`,
          { force: true },
        );
      }
    };

    if (!orderRef) {
      applyCancel();
      return;
    }

    void apiUpdateOrderStatus(orderRef, {
      status: 'cancelado',
      payment_status: 'reembolsado',
    }).then((res) => {
      if (!res.ok) {
        setSecurityNotice(
          res.error || 'No se pudo cancelar la orden en el servidor SQLite.',
        );
        return;
      }
      applyCancel();
    });
  };

  const handleToggleRatingAudit = (ratingId: string) => {
    const target = ratings.find((r) => r.id === ratingId);
    setRatings((prev) =>
      prev.map((r) =>
        r.id === ratingId
          ? {
              ...r,
              hiddenByAdmin: !r.hiddenByAdmin,
              adminNote: !r.hiddenByAdmin
                ? 'Anulado por auditoría de Torre de Control ATENNTO'
                : undefined,
            }
          : r,
      ),
    );
    if (target) {
      const biz = businesses.find((b) => b.id === target.businessId);
      appendAuditLog(
        'reputacion',
        target.hiddenByAdmin
          ? 'Restauración de sello COCO'
          : 'Anulación de sello COCO en auditoría',
        biz?.nombre ?? 'Comercio',
        `Calificación de ${target.customerName} (${target.score}%) ${target.hiddenByAdmin ? 'restaurada' : 'anulada'} y promedio recalculado.`,
      );
    }
  };

  const handleAdminUpdateOwner = async (
    updatedOwner: OwnerRecord,
    businessId?: string,
  ): Promise<{
    ok: boolean;
    error?: string;
    owner?: OwnerRecord;
    merchant?: BusinessRecord;
  }> => {
    const linkedBiz =
      (businessId ? businesses.find((b) => b.id === businessId) : undefined) ??
      businesses.find((b) => b.ownerId === updatedOwner.id);
    const res = await apiAdminUpdateUserCredentials(updatedOwner.id, {
      role: 'owner',
      businessId: linkedBiz?.id ?? businessId,
      nombre: updatedOwner.nombre,
      email: updatedOwner.email,
      telefono: updatedOwner.telefono,
      password: updatedOwner.password,
    });
    if (!res.ok || !res.user) {
      const errMsg =
        res.error ||
        'No se pudieron actualizar las credenciales del comerciante en SQLite.';
      setSecurityNotice(errMsg);
      return { ok: false, error: errMsg };
    }

    const persistedOwner: OwnerRecord = {
      id: res.user.id,
      nombre: res.user.nombre || updatedOwner.nombre,
      email: res.user.email,
      telefono: res.user.telefono || updatedOwner.telefono,
      // Solo en memoria React para copia inmediata del Superadmin; nunca se escribe en localStorage
      password: res.user.tempPassword || updatedOwner.password || '',
    };

    setOwners((prev) => {
      const exists = prev.some((o) => o.id === persistedOwner.id);
      return exists
        ? prev.map((o) => (o.id === persistedOwner.id ? persistedOwner : o))
        : [persistedOwner, ...prev];
    });

    const savedMerchant = res.merchant
      ? (res.merchant as unknown as BusinessRecord)
      : undefined;
    if (savedMerchant?.id) {
      setBusinesses((prev) =>
        prev.map((item) => (item.id === savedMerchant.id ? savedMerchant : item)),
      );
    }

    if (sessionOwnerId === persistedOwner.id) {
      setUserSession((prev) =>
        prev.role === 'owner'
          ? {
              ...prev,
              email: persistedOwner.email,
              displayName: persistedOwner.nombre,
            }
          : prev,
      );
    }

    appendAuditLog(
      'credenciales',
      'Actualización de credenciales de comerciante',
      persistedOwner.nombre,
      `Usuario (${persistedOwner.email}) / contraseña persistidos con bcrypt en SQLite desde Torre de Control.`,
    );
    return { ok: true, owner: persistedOwner, merchant: savedMerchant };
  };

  const handleAdminAssignIndividualOwner = async (
    businessId: string,
    newOwner: OwnerRecord,
  ): Promise<{
    ok: boolean;
    error?: string;
    owner?: OwnerRecord;
    merchant?: BusinessRecord;
  }> => {
    const targetBiz = businesses.find((b) => b.id === businessId);
    if (!targetBiz) {
      return { ok: false, error: 'Comercio no encontrado.' };
    }

    const res = await apiAdminAssignOwner({
      businessId,
      owner: {
        id: newOwner.id,
        nombre: newOwner.nombre,
        email: newOwner.email,
        telefono: newOwner.telefono,
        password: newOwner.password,
      },
    });
    if (!res.ok || !res.owner) {
      const errMsg =
        res.error ||
        'No se pudo asignar y persistir la cuenta del propietario en SQLite.';
      setSecurityNotice(errMsg);
      return { ok: false, error: errMsg };
    }

    const persistedOwner: OwnerRecord = {
      id: res.owner.id,
      nombre: res.owner.nombre,
      email: res.owner.email,
      telefono: res.owner.telefono,
      // Solo en memoria React para copia/entrega inmediata; jamás se persiste en localStorage
      password: res.owner.tempPassword || newOwner.password || '',
    };

    setOwners((prev) => {
      const exists = prev.some((o) => o.id === persistedOwner.id);
      return exists
        ? prev.map((o) => (o.id === persistedOwner.id ? persistedOwner : o))
        : [persistedOwner, ...prev];
    });

    let savedMerchant: BusinessRecord | undefined;
    if (res.merchant) {
      savedMerchant = res.merchant as unknown as BusinessRecord;
      setBusinesses((prev) =>
        prev.map((item) => (item.id === savedMerchant!.id ? savedMerchant! : item)),
      );
    } else {
      setBusinesses((prev) =>
        prev.map((item) =>
          item.id === businessId ? { ...item, ownerId: persistedOwner.id } : item,
        ),
      );
    }

    appendAuditLog(
      'credenciales',
      'Asignación de acceso individual a negocio',
      targetBiz.nombre,
      `Cuenta exclusiva creada y sincronizada en SQLite (${persistedOwner.email}) para entrega al titular.`,
    );
    return { ok: true, owner: persistedOwner, merchant: savedMerchant };
  };

  const handleAdminGenerateLaunchOwners = async (
    targetBusinessIds?: string[],
  ): Promise<{
    ok: boolean;
    count: number;
    createdOwners: OwnerRecord[];
    error?: string;
  }> => {
    const ownerUsageCount = new Map<string, number>();
    businesses.forEach((b) => {
      ownerUsageCount.set(b.ownerId, (ownerUsageCount.get(b.ownerId) ?? 0) + 1);
    });

    const targetSet = targetBusinessIds ? new Set(targetBusinessIds) : null;
    const usedEmails = new Set(owners.map((o) => o.email.toLowerCase()));
    const itemsToCreate: Array<{
      businessId: string;
      owner: {
        id: string;
        nombre: string;
        email: string;
        telefono: string;
        password: string;
      };
    }> = [];
    const seedTs = Date.now();

    businesses.forEach((biz, idx) => {
      if (targetSet && !targetSet.has(biz.id)) return;
      const isSeedOrShared =
        biz.ownerId === 'owner-julian' ||
        biz.ownerId === 'owner-andres' ||
        (ownerUsageCount.get(biz.ownerId) ?? 0) > 1;
      if (!isSeedOrShared) return;

      const baseSlug =
        normalizeText(biz.nombre)
          .replace(/[^a-z0-9]+/g, '.')
          .replace(/^\.|\.$/g, '')
          .slice(0, 26) || `comercio.${idx + 1}`;
      let emailCandidate = `${baseSlug}@atennto.co`;
      let suffix = 2;
      while (usedEmails.has(emailCandidate)) {
        emailCandidate = `${baseSlug}.${suffix}@atennto.co`;
        suffix += 1;
      }
      usedEmails.add(emailCandidate);

      const rawDigits = biz.telefono.replace(/\D/g, '');
      const localPhone =
        rawDigits.length >= 10
          ? rawDigits.startsWith('57')
            ? rawDigits.slice(2, 12)
            : rawDigits.slice(0, 10)
          : `314${String(1000000 + ((seedTs + idx * 137) % 8999999))}`;

      const ownerId = `owner-launch-${biz.id}-${seedTs.toString().slice(-4)}`;
      itemsToCreate.push({
        businessId: biz.id,
        owner: {
          id: ownerId,
          nombre: `Admin ${biz.nombre}`,
          telefono: localPhone,
          email: emailCandidate,
          password: '',
        },
      });
    });

    if (itemsToCreate.length === 0) {
      return { ok: true, count: 0, createdOwners: [] };
    }

    const res = await apiAdminGenerateLaunchOwners(itemsToCreate);
    if (!res.ok) {
      const errMsg =
        res.error ||
        'No se pudieron generar las cuentas individuales de lanzamiento en SQLite.';
      setSecurityNotice(errMsg);
      return { ok: false, count: 0, createdOwners: [], error: errMsg };
    }

    const persistedOwners: OwnerRecord[] = res.createdOwners.map((o) => ({
      id: o.id,
      nombre: o.nombre,
      email: o.email,
      telefono: o.telefono,
      // Solo en memoria React para copia/entrega inmediata del Superadmin
      password: o.tempPassword || '',
    }));

    if (persistedOwners.length > 0) {
      setOwners((prev) => {
        const byId = new Map<string, OwnerRecord>();
        prev.forEach((o) => byId.set(o.id, o));
        persistedOwners.forEach((o) => byId.set(o.id, o));
        return Array.from(byId.values());
      });
    }

    if (res.updatedMerchants.length > 0) {
      const updatedById = new Map<string, BusinessRecord>();
      res.updatedMerchants.forEach((m) => {
        const cast = m as unknown as BusinessRecord;
        if (cast?.id) updatedById.set(cast.id, cast);
      });
      setBusinesses((prev) =>
        prev.map((item) => updatedById.get(item.id) ?? item),
      );
    }

    appendAuditLog(
      'credenciales',
      'Generación masiva de accesos de lanzamiento',
      `${persistedOwners.length} comercios`,
      `Se generaron y persistieron ${persistedOwners.length} credenciales individuales para lanzamiento en SQLite.`,
    );

    return {
      ok: true,
      count: persistedOwners.length,
      createdOwners: persistedOwners,
    };
  };

  const handleAdminUpdateCourierCredentials = async (
    courierId: string,
    patch: { email: string; telefono: string; password: string },
  ): Promise<{ ok: boolean; error?: string; tempPassword?: string }> => {
    const target = couriers.find((c) => c.id === courierId);
    const res = await apiAdminUpdateUserCredentials(courierId, {
      role: 'courier',
      nombre: target?.nombre,
      email: patch.email,
      telefono: patch.telefono,
      password: patch.password,
    });
    if (!res.ok || !res.user) {
      const errMsg =
        res.error ||
        'No se pudieron actualizar las credenciales del mandadero en SQLite.';
      setSecurityNotice(errMsg);
      return { ok: false, error: errMsg };
    }

    setCouriers((prev) =>
      prev.map((c) =>
        c.id === courierId
          ? {
              ...c,
              email: res.user!.email,
              telefono: res.user!.telefono || patch.telefono,
              password: res.user!.tempPassword || patch.password || '',
            }
          : c,
      ),
    );
    if (sessionCourierId === courierId) {
      setUserSession((prev) =>
        prev.role === 'courier' ? { ...prev, email: res.user!.email } : prev,
      );
    }
    if (target) {
      appendAuditLog(
        'credenciales',
        'Actualización de clave de mandadero',
        target.nombre,
        `Credenciales persistidas con bcrypt en SQLite (${res.user.email}) para soporte técnico.`,
      );
    }
    return { ok: true, tempPassword: res.user.tempPassword };
  };

  const handleAdminUpdateBuyerCredentials = async (
    buyerId: string,
    patch: { email?: string; whatsapp: string; password: string },
  ): Promise<{ ok: boolean; error?: string; tempPassword?: string }> => {
    const target = buyers.find((b) => b.id === buyerId);
    const res = await apiAdminUpdateUserCredentials(buyerId, {
      role: 'buyer',
      nombre: target?.nombre,
      email: patch.email,
      telefono: patch.whatsapp,
      password: patch.password,
    });
    if (!res.ok || !res.user) {
      const errMsg =
        res.error ||
        'No se pudieron actualizar las credenciales del comprador en SQLite.';
      setSecurityNotice(errMsg);
      return { ok: false, error: errMsg };
    }

    setBuyers((prev) =>
      prev.map((b) =>
        b.id === buyerId
          ? {
              ...b,
              email: res.user!.email || undefined,
              whatsapp: res.user!.telefono || patch.whatsapp,
              password: res.user!.tempPassword || patch.password || '',
            }
          : b,
      ),
    );
    if (sessionBuyerId === buyerId) {
      setUserSession((prev) =>
        prev.role === 'buyer'
          ? { ...prev, email: res.user!.email || patch.whatsapp }
          : prev,
      );
    }
    if (target) {
      appendAuditLog(
        'credenciales',
        'Actualización de clave de comprador',
        target.nombre,
        `Acceso de comprador (${res.user.email || patch.whatsapp}) actualizado y cifrado en SQLite.`,
      );
    }
    return { ok: true, tempPassword: res.user.tempPassword };
  };

  const handleGlobalLogout = () => {
    void apiLogoutUser();
    try {
      window.localStorage.removeItem(ATENNTO_SESSION_STORAGE_KEY);
      window.localStorage.removeItem(STORAGE_KEYS.userSession);
      window.localStorage.removeItem(STORAGE_KEYS.sessionOwnerId);
      window.localStorage.removeItem(STORAGE_KEYS.sessionBuyerId);
      window.localStorage.removeItem(STORAGE_KEYS.sessionCourierId);
      window.localStorage.removeItem(STORAGE_KEYS.activeView);
    } catch {
      // Ignore storage errors
    }
    setSessionOwnerId(null);
    setSessionBuyerId(null);
    setSessionCourierId(null);
    knownAppointmentIdsRef.current.clear();
    appointmentsSeededRef.current = false;
    setSelectedBusinessId(null);
    setActiveLocalId(null);
    setCarrielOpen(false);
    setCocoOpen(false);
    setModalState({ type: 'closed' });
    setCourierLoginScreenOpen(false);
    setSecurityNotice(null);
    setUserSession(buildEmptyUserSession());
    setCurrentView('directorio');
    if (typeof window !== 'undefined') {
      try {
        window.history.replaceState(null, '', `/${SPA_VIEW_TO_HASH.directorio}`);
      } catch {
        // Ignore history errors
      }
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handleLogoutSuperadmin = () => {
    handleGlobalLogout();
  };

  const handleLogout = () => {
    handleGlobalLogout();
  };

  const handleResetFilters = () => {
    setSearchQuery('');
    setSelectedSector('Todos');
    setSelectedCategoria('Todas');
    setSelectedTag('Todos');
  };

  const handleOpenCoco = (prefill?: string) => {
    if (prefill) {
      setCocoInitialPrompt(prefill);
    }
    setCocoOpen(true);
  };

  const totalCarrielCount = carriel.bolsillos.reduce(
    (acc, b) =>
      acc + b.items.reduce((sum, item) => sum + item.cantidad, 0),
    0,
  );

  const hasSessionActive = hasValidUserSession(userSession);

  const activeSessionLabel = isSuperadmin
    ? 'Equipo ATENNTO (Superadmin)'
    : currentOwner
      ? `Comerciante · ${currentOwner.nombre}`
      : currentCourier
        ? `Mandadero · ${currentCourier.nombre}`
        : currentBuyer
          ? `Comprador · ${currentBuyer.nombre}`
          : undefined;

  const anyOverlayOpen =
    modalState.type !== 'closed' ||
    carrielOpen ||
    cocoOpen ||
    legalModalOpen ||
    navMenuOpen;

  // Evita parpadeo del formulario de acceso mientras se hidrata la sesión real en /admin o /mandadero
  if (
    authHydrating &&
    ((adminLoginScreenOpen && !isSuperadmin) ||
      (courierLoginScreenOpen && !currentCourier))
  ) {
    return (
      <SiteSettingsContext.Provider value={siteSettings}>
        <div className="min-h-screen bg-[#F9F8F6] flex items-center justify-center p-6">
          <div className="text-center space-y-2">
            <div className="w-8 h-8 border-2 border-[#6B1724] border-t-transparent rounded-full animate-spin mx-auto" />
            <p className="text-sm font-medium text-slate-600">
              Verificando sesión...
            </p>
          </div>
        </div>
      </SiteSettingsContext.Provider>
    );
  }

  // Ruta privada dedicada /admin/login (oculta del portal público)
  if (adminLoginScreenOpen && !isSuperadmin) {
    return (
      <SiteSettingsContext.Provider value={siteSettings}>
        <AdminLoginView
          adminAuth={adminAuth}
          onSetupInitialAdmin={handleSetupInitialAdmin}
          onLoginAdmin={async ({ identifier, password }) => {
            const res = await handleUniversalLogin({
              role: 'superadmin',
              identifier,
              password,
            });
            if (res.ok) {
              setAdminLoginScreenOpen(false);
            }
            return res;
          }}
          onBackToPublic={() => {
            setAdminLoginScreenOpen(false);
            setCurrentView('directorio');
            try {
              window.history.replaceState(null, '', '/');
            } catch {
              // Ignore history errors
            }
          }}
          onEnterDevDemo={
            import.meta.env.DEV
              ? () => {
                  resetAdminLockoutState();
                  setAdminLoginScreenOpen(false);
                  const demoMasterEmail =
                    adminAuth.masterAdmin?.email ||
                    adminAuth.emailGerenteAutorizado ||
                    AUTHORIZED_ADMIN_EMAIL;
                  openSuperadminSession({
                    id: 'demo-preview-admin',
                    nombre: 'Demo Torre de Control',
                    email: demoMasterEmail,
                    telefono: '573147321152',
                    displayName: 'Modo Demo · Torre de Control',
                  });
                }
              : undefined
          }
        />
      </SiteSettingsContext.Provider>
    );
  }

  // Ruta privada dedicada /mandadero o ?acceso=mandadero (solo inicio de sesión)
  if (courierLoginScreenOpen && !currentCourier) {
    return (
      <SiteSettingsContext.Provider value={siteSettings}>
        <CourierLoginView
          onLoginCourier={handleLoginCourier}
          onBackToPublic={() => {
            setCourierLoginScreenOpen(false);
            setCurrentView('directorio');
            try {
              window.history.replaceState(null, '', '/');
            } catch {
              // Ignore history errors
            }
          }}
        />
      </SiteSettingsContext.Provider>
    );
  }

  const activeMobileTab: MobileTabId = carrielOpen
    ? 'carriel'
    : cocoOpen
      ? 'coco'
      : currentView === 'mapa_publico'
        ? 'mapa'
        : currentView === 'mi_cuenta' ||
            currentView === 'panel' ||
            currentView === 'mandadero' ||
            currentView === 'superadmin_dashboard'
          ? 'cuenta'
          : 'inicio';

  const showMobileTabBar =
    !carrielOpen &&
    !cocoOpen &&
    currentView !== 'superadmin_dashboard' &&
    currentView !== 'mandadero' &&
    currentView !== 'panel';

  return (
    <SiteSettingsContext.Provider value={siteSettings}>
    <div className="min-h-[100dvh] w-full max-w-full overflow-x-hidden flex flex-col bg-[#F8F9FA] text-[#1A1D20]">
      {securityNotice && (
        <div
          role="alert"
          className="bg-[#6B1724] text-white px-4 py-2.5 text-xs sm:text-sm font-semibold flex items-center justify-between gap-3 z-[70]"
        >
          <span>{securityNotice}</span>
          <button
            type="button"
            onClick={() => setSecurityNotice(null)}
            className="underline text-xs shrink-0 hover:text-amber-200"
          >
            Entendido
          </button>
        </div>
      )}

      {currentView !== 'local' &&
        currentView !== 'seguimiento' &&
        currentView !== 'superadmin_dashboard' &&
        currentView !== 'mandadero' && (
        <Navbar
          currentOwner={currentOwner}
          currentCourier={currentCourier}
          currentBuyer={currentBuyer}
          isSuperadmin={isSuperadmin}
          hasActiveSession={hasSessionActive}
          activeSessionLabel={activeSessionLabel}
          currentView={currentView}
          carrielCount={totalCarrielCount}
          activeOrderCode={
            canRoleAccessView('seguimiento', effectiveRole)
              ? activeOrder?.code
              : undefined
          }
          onOpenActiveOrder={() => {
            if (!activeOrder || !canInspectOrder(activeOrder)) return;
            navigateToView('seguimiento');
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          onOpenPublicMap={() => {
            navigateToView('mapa_publico');
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          onNavigateAnchor={handleNavigateAnchor}
          onOpenUniversalLogin={() =>
            setModalState({
              type: 'onboarding',
              initialTab: 'login',
              initialRole: 'buyer',
            })
          }
          onOpenOnboarding={() =>
            setModalState({
              type: 'onboarding',
              initialTab: 'register',
              initialRole: 'owner',
            })
          }
          onOpenDashboard={() => handleOpenDashboard('ficha')}
          onOpenCourierPortal={handleOpenCourierPortal}
          onOpenSuperadmin={() => {
            if (isSuperadmin) {
              setCurrentView('superadmin_dashboard');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            } else {
              void refreshAdminBootstrapStatus();
              setAdminLoginScreenOpen(true);
              try {
                window.history.pushState(null, '', '/admin/login');
              } catch {
                // Ignore
              }
            }
          }}
          onOpenBuyerAccount={() => {
            navigateToView('mi_cuenta');
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          onLogoutBuyer={handleLogoutBuyer}
          onGlobalLogout={handleGlobalLogout}
          onBackToPublic={() => setCurrentView('directorio')}
          onMenuOpenChange={setNavMenuOpen}
          onOpenCoco={() => setCocoOpen(true)}
          onOpenCarriel={() => setCarrielOpen(true)}
        />
      )}

      {currentView === 'superadmin_dashboard' && isSuperadmin ? (
        <main className="flex-1">
          <SuperadminDashboard
            adminName={userSession.displayName || SUPERADMIN_ACCOUNT.nombre}
            adminEmail={userSession.email || SUPERADMIN_ACCOUNT.email}
            businesses={businesses}
            owners={owners}
            couriers={couriers}
            buyers={buyers}
            orders={orders}
            carrielItemsCount={totalCarrielCount}
            businessMetrics={businessMetrics}
            sectorSearches={sectorSearches}
            walletTransactions={walletTransactions}
            courierTransactions={courierTransactions}
            ratings={ratings}
            auditLogs={auditLogs}
            auditSettings={auditSettings}
            onSaveAuditSettings={handleSaveAuditSettings}
            onForceBusinessPlan={handleChangePlan}
            onBulkForceBusinessPlan={handleBulkForceBusinessPlan}
            onSetBusinessPublicStatus={handleSetBusinessPublicStatus}
            onBulkSetBusinessPublicStatus={handleBulkSetBusinessPublicStatus}
            onApproveBusinessFormal={handleApproveBusinessFormal}
            onApproveBusinessTraditional={handleApproveBusinessTraditional}
            onRejectBusinessKyb={handleRejectBusinessKyb}
            onSuspendBusinessKyb={handleSuspendBusinessKyb}
            onValidateAndPublishPendingBusiness={
              handleValidateAndPublishPendingBusiness
            }
            onDiscardPendingBusiness={handleDiscardPendingBusiness}
            onAdminUpdateBusiness={handleUpdateBusiness}
            onAdminUpdateOwner={handleAdminUpdateOwner}
            onAdminAssignIndividualOwner={handleAdminAssignIndividualOwner}
            onAdminGenerateLaunchOwners={handleAdminGenerateLaunchOwners}
            onAdminUpdateCourierCredentials={
              handleAdminUpdateCourierCredentials
            }
            onAdminUpdateBuyerCredentials={handleAdminUpdateBuyerCredentials}
            onAdminCreateCourier={handleAdminCreateCourier}
            onApproveCourier={handleApproveCourier}
            onRejectCourier={handleRejectCourier}
            onSuspendCourier={handleSuspendCourier}
            onSetCourierTrustLevel={handleSetCourierTrustLevel}
            onBulkApproveCouriers={handleBulkApproveCouriers}
            onVerifyCourierDocsAndBank={handleVerifyCourierDocsAndBank}
            onBulkVerifyCourierDocsAndBank={handleBulkVerifyCourierDocsAndBank}
            onToggleCourierNetworkStatus={handleToggleCourierNetworkStatus}
            onBulkToggleCourierNetworkStatus={
              handleBulkToggleCourierNetworkStatus
            }
            onUpdateCourierTransport={handleUpdateCourierTransport}
            onUpdateCourierGps={handleUpdateCourierGps}
            onAdminCancelAndRefundOrder={handleAdminCancelAndRefundOrder}
            onAdminForceReleaseEscrow={handleAdminForceReleaseEscrow}
            onToggleRatingAudit={handleToggleRatingAudit}
            onInspectOrderTracker={handleInspectOrderTracker}
            dailyTags={dailyTags}
            onCreateDailyTag={handleCreateDailyTag}
            onToggleDailyTagActive={handleToggleDailyTagActive}
            onRenewDailyTagForToday={handleRenewDailyTagForToday}
            onDeleteDailyTag={handleDeleteDailyTag}
            onAssignTagToBusinesses={handleAssignTagToBusinesses}
            onLogCredentialsExport={(format, totalAccounts, filename) =>
              appendAuditLog(
                'credenciales',
                `Descarga de documento de usuarios y claves (${format})`,
                filename,
                `Se descargó el listado maestro en formato ${format} con ${totalAccounts} cuenta(s) activas y sus credenciales.`,
              )
            }
            onPreviewBusiness={(bizId) => handleEnterLocal(bizId)}
            onResetOperationalHistory={handleResetOperationalHistory}
            onExportMasterBackup={handleExportMasterBackup}
            onImportMasterBackup={handleImportMasterBackup}
            onMigrateLocalMerchantsToServer={handleMigrateLocalMerchantsToServer}
            onImportBusinessesFromExcel={handleImportBusinessesFromExcel}
            wompiConfig={wompiConfig}
            wompiTransactions={wompiTransactions}
            onSaveWompiConfig={handleSaveWompiConfig}
            adminAuth={adminAuth}
            onUpdateCurrentAdminPassword={handleUpdateCurrentAdminPassword}
            onCreateAdminProfile={handleCreateAdminProfile}
            onUpdateAdminProfilePermissions={handleUpdateAdminProfilePermissions}
            onToggleAdminProfileActive={handleToggleAdminProfileActive}
            onResetAdminProfilePassword={handleResetAdminProfilePassword}
            onDeleteAdminProfile={handleDeleteAdminProfile}
            pushRegistry={pushRegistry}
            notificationPermission={notificationPermission}
            globalBroadcasts={globalBroadcasts}
            onSendGlobalBroadcast={handleSendGlobalBroadcast}
            onUnpinGlobalBroadcast={handleUnpinGlobalBroadcast}
            siteSettings={siteSettings}
            onSaveSiteSettings={handleSaveSiteSettings}
            onBackToPublic={() => setCurrentView('directorio')}
            onLogout={handleLogoutSuperadmin}
          />
        </main>
      ) : currentView === 'mandadero' && currentCourier ? (
        <main className="flex-1">
          {(() => {
            const activeBanner = globalBroadcasts.find(
              (b) =>
                b.pinnedBanner &&
                (b.audience === 'todos' || b.audience === 'mandaderos') &&
                !dismissedBroadcastIds.includes(b.id),
            );
            if (!activeBanner) return null;
            return (
              <div className="bg-[#1D3557] text-white border-b border-amber-400/50 px-4 py-3">
                <div className="max-w-7xl mx-auto flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-0.5 text-xs sm:text-sm">
                    <p className="font-bold text-amber-300">
                      📢 Aviso de la Torre de Control · {activeBanner.title}
                    </p>
                    <p className="text-slate-100 leading-relaxed">
                      {activeBanner.message}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setDismissedBroadcastIds((prev) => [
                        ...prev,
                        activeBanner.id,
                      ])
                    }
                    className="px-2.5 py-1 rounded bg-white/15 hover:bg-white/25 text-xs font-semibold text-white shrink-0"
                  >
                    Entendido
                  </button>
                </div>
              </div>
            );
          })()}
          <CourierDashboard
            courier={currentCourier}
            orders={courierScopedOrders}
            businesses={businesses}
            courierTransactions={courierScopedTransactions}
            onUpdateCourier={handleUpdateCourier}
            onUpdateCourierGps={handleUpdateCourierGps}
            onAcceptMandado={handleAcceptMandado}
            onAdvanceRouteStage={handleAdvanceRouteStage}
            onRequestCourierPayout={handleRequestCourierPayout}
            onRechargeCourierCredit={handleRechargeCourierCredit}
            onBackToPublic={() => setCurrentView('directorio')}
            onLogout={handleLogoutCourier}
            pushNotifications={courierPushControls}
          />
        </main>
      ) : currentView === 'panel' && currentOwner ? (
        <main className="flex-1">
          {(() => {
            const activeBanner = globalBroadcasts.find(
              (b) =>
                b.pinnedBanner &&
                (b.audience === 'todos' || b.audience === 'comerciantes') &&
                !dismissedBroadcastIds.includes(b.id),
            );
            if (!activeBanner) return null;
            return (
              <div className="bg-[#1D3557] text-white border-b border-amber-400/50 px-4 py-3">
                <div className="max-w-7xl mx-auto flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-0.5 text-xs sm:text-sm">
                    <p className="font-bold text-amber-300">
                      📢 Aviso de la Torre de Control · {activeBanner.title}
                    </p>
                    <p className="text-slate-100 leading-relaxed">
                      {activeBanner.message}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setDismissedBroadcastIds((prev) => [
                        ...prev,
                        activeBanner.id,
                      ])
                    }
                    className="px-2.5 py-1 rounded bg-white/15 hover:bg-white/25 text-xs font-semibold text-white shrink-0"
                  >
                    Entendido
                  </button>
                </div>
              </div>
            );
          })()}
          <MerchantDashboard
            owner={currentOwner}
            businesses={ownerBusinesses}
            selectedBusiness={selectedDashboardBusiness}
            orders={merchantScopedOrders}
            walletTransactions={merchantScopedWalletTx}
            ratings={ratings}
            omnichannelMessages={omnichannelMessages}
            activeTab={dashboardTab}
            onChangeTab={setDashboardTab}
            onSelectBusiness={setSelectedBusinessId}
            onUpdateBusiness={handleUpdateBusiness}
            onAddBusiness={handleAddBusiness}
            onChangePlan={handleChangePlan}
            onUpdateOrderStatus={handleUpdateOrderStatus}
            onInspectOrderTracker={handleInspectOrderTracker}
            onSaveReceiverAccount={handleSaveReceiverAccount}
            onSaveBillingConfig={handleSaveBillingConfig}
            onRequestBankTransfer={handleRequestBankTransfer}
            onCrossMembershipFromBalance={handleCrossMembershipFromBalance}
            onUpdateOmnichannelMessage={handleUpdateOmnichannelMessage}
            onLogout={handleLogout}
            onBackToPublic={() => setCurrentView('directorio')}
            onPreviewBusiness={(biz) => handleEnterLocal(biz.id)}
            pushNotifications={merchantPushControls}
            availableTags={activeDirectoryTags}
            appointments={appointments}
            onUpdateAppointment={handleUpdateAppointment}
          />
        </main>
      ) : currentView === 'mi_cuenta' && currentBuyer && sessionBuyerId ? (
        <main className="flex-1">
          <BuyerAccountView
            buyer={currentBuyer}
            sessionBuyerId={sessionBuyerId}
            orders={orders}
            appointments={appointments}
            businesses={businesses}
            carrielCount={totalCarrielCount}
            onOpenCarriel={() => setCarrielOpen(true)}
            onInspectOrderTracker={handleInspectOrderTracker}
            onEnterLocal={(bizId) => handleEnterLocal(bizId)}
            onBackToDirectory={handleBackToDirectory}
            onLogout={handleLogoutBuyer}
          />
        </main>
      ) : currentView === 'seguimiento' &&
        activeOrder &&
        activeOrderBusiness &&
        canInspectOrder(activeOrder) ? (
        <main className="flex-1">
          <OrderTrackerView
            order={activeOrder}
            business={activeOrderBusiness}
            batchOrders={
              activeOrder.carrielBatchCode
                ? orders.filter(
                    (o) => o.carrielBatchCode === activeOrder.carrielBatchCode,
                  )
                : [activeOrder]
            }
            allBusinesses={businesses}
            onSelectBatchOrder={(ordId) => {
              const targetOrd = orders.find((o) => o.id === ordId);
              if (targetOrd) {
                setActiveOrderId(targetOrd.id);
                setActiveLocalId(targetOrd.businessId);
              }
            }}
            courier={
              activeOrder.courierId
                ? couriers.find((c) => c.id === activeOrder.courierId) ?? null
                : null
            }
            ratings={ratings}
            onBackToLocal={() => handleEnterLocal(activeOrderBusiness.id)}
            onBackToDirectory={handleBackToDirectory}
            onConfirmReceived={handleConfirmOrderReceived}
            onSubmitStampRating={handleSubmitStampRating}
            showOtpPin={
              effectiveRole !== 'mandadero' && effectiveRole !== 'comerciante'
            }
            onLogout={hasSessionActive ? handleGlobalLogout : undefined}
          />
        </main>
      ) : currentView === 'local' && activeLocalBusiness ? (
        <main className="flex-1">
          <LocalVirtualView
            business={activeLocalBusiness}
            ratings={ratings}
            carrielCount={totalCarrielCount}
            carrielBolsillos={carriel.bolsillos}
            onBackToDirectory={handleBackToDirectory}
            onAddToCarriel={handleAddToCarriel}
            onCreateCarrielPocket={handleCreateCarrielPocket}
            onOpenCarriel={() => setCarrielOpen(true)}
            onTrackWhatsAppClick={handleTrackWhatsAppClick}
            onPayMerchantOffer={handlePayMerchantOffer}
            onLogout={hasSessionActive ? handleGlobalLogout : undefined}
            existingAppointments={appointments}
            currentBuyer={
              currentBuyer
                ? {
                    id: currentBuyer.id,
                    nombre: currentBuyer.nombre,
                    telefono: currentBuyer.whatsapp,
                    direccion: currentBuyer.direccion,
                  }
                : null
            }
            onCreateAppointment={handleCreateAppointment}
            onLaunchWompiPayment={handleLaunchWompiPayment}
          />
        </main>
      ) : currentView === 'mapa_publico' ? (
        <main className="flex-1">
          <LazyPublicCisnerosMapView
            businesses={businesses}
            ratings={ratings}
            onEnterLocal={(bizId) => handleEnterLocal(bizId)}
            onBackToDirectory={() => {
              navigateToView('directorio');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
          />
        </main>
      ) : (
        <main className="flex-1">
          <HeroSection
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            selectedSector={selectedSector}
            onSelectSector={(sector) => {
              setSelectedSector(sector);
              setSelectedCategoria('Todas');
              if (sector !== 'Todos') {
                setSectorSearches((prev) => ({
                  ...prev,
                  [sector]: (prev[sector] ?? 0) + 1,
                }));
              }
            }}
            matchCount={filteredBusinesses.length}
          />

          <DirectorySection
            businesses={filteredBusinesses}
            featuredAds={featuredAds}
            ratings={ratings}
            categories={availableCategories}
            searchQuery={searchQuery}
            selectedSector={selectedSector}
            selectedCategoria={selectedCategoria}
            selectedTag={selectedTag}
            availableTags={activeDirectoryTags}
            todayTags={todayActiveTagList}
            highlightedBusinessId={highlightedBusinessId}
            currentOwner={currentOwner}
            onSelectCategoria={setSelectedCategoria}
            onSelectTag={setSelectedTag}
            onResetFilters={handleResetFilters}
            onRotateParceros={() => setPlanRotationOffset((n) => n + 1)}
            onOpenOnboarding={() =>
              setModalState({
                type: 'onboarding',
                initialTab: 'register',
                initialRole: 'owner',
              })
            }
            onOpenDashboard={() => handleOpenDashboard('ficha')}
            onEnterLocal={handleEnterLocal}
            onOpenCoco={handleOpenCoco}
          />

          <AquiFueSection
            onAskCocoAboutVision={() =>
              handleOpenCoco(
                'Cuéntame cómo funciona la hoja de ruta de Aquí Fue desde Cisneros hasta las veredas.',
              )
            }
          />

          <AdvisorySection
            currentOwner={currentOwner}
            onGoToPanelServices={() => handleOpenDashboard('servicios')}
            onOpenOnboarding={() =>
              setModalState({
                type: 'onboarding',
                initialTab: 'register',
                initialRole: 'owner',
              })
            }
          />

          <SoftwareAgencySection
            onRequestCustomQuote={(subject) =>
              setModalState({
                type: 'quote',
                subject: subject || 'Desarrollo de Software a la Medida',
              })
            }
          />

          <PlansSection
            currentOwner={currentOwner}
            businesses={businesses}
            ownerBusinesses={ownerBusinesses}
            onGoToPanelMembership={() => handleOpenDashboard('membresia')}
            onOpenOnboarding={() =>
              setModalState({
                type: 'onboarding',
                initialTab: 'register',
                initialRole: 'owner',
              })
            }
            onPayMerchantOffer={handlePayMerchantOffer}
          />
        </main>
      )}

      {currentView !== 'superadmin_dashboard' && currentView !== 'mandadero' && (
        <Footer />
      )}

      <LeadModal
        state={modalState}
        businesses={businesses}
        adminAuth={adminAuth}
        onClose={() => setModalState({ type: 'closed' })}
        onRegisterOwnerAndBusiness={handleRegisterOwnerAndBusiness}
        onRegisterBuyer={handleRegisterBuyerFromModal}
        onSetupInitialAdmin={handleSetupInitialAdmin}
        onUniversalLogin={handleUniversalLogin}
      />

      {currentView !== 'panel' &&
        currentView !== 'mandadero' &&
        currentView !== 'superadmin_dashboard' && (
          <CarrielDrawer
            carriel={carriel}
            businesses={businesses}
            isOpen={carrielOpen}
            hideFloatingButton={anyOverlayOpen}
            bounceTick={carrielBounceTick}
            activeServiceCouriersCount={activeServiceCouriersCount}
            currentBuyer={currentBuyer}
            buyers={buyers}
            onOpenChange={setCarrielOpen}
            onCreatePocket={handleCreateCarrielPocket}
            onRenamePocket={handleRenameCarrielPocket}
            onDeletePocket={handleDeleteCarrielPocket}
            onUpdatePocketDestination={handleUpdateCarrielPocketDestination}
            onUpdateItemQuantity={handleUpdateCarrielQuantity}
            onRemoveItem={handleRemoveCarrielItem}
            onMoveItem={handleMoveCarrielItem}
            onRegisterOrLoginBuyer={handleRegisterOrLoginBuyer}
            onLogoutBuyer={handleLogoutBuyer}
            onConfirmCarrielCheckout={handleConfirmCarrielCheckout}
            onLaunchWompiPayment={handleLaunchWompiPayment}
          />
        )}

      <LegalTermsModal
        isOpen={legalModalOpen}
        activeTab={legalModalTab}
        onChangeTab={setLegalModalTab}
        onClose={() => setLegalModalOpen(false)}
      />

      {wompiFeedbackBanner && (
        <div
          role="status"
          className={`fixed bottom-20 sm:bottom-6 inset-x-4 sm:inset-x-auto sm:right-6 z-[70] max-w-[calc(100vw-32px)] sm:max-w-md rounded-xl border px-4 py-3 shadow-xl flex items-start justify-between gap-3 text-xs sm:text-sm font-semibold ${
            wompiFeedbackBanner.tone === 'success'
              ? 'bg-[#1B4332] border-[#143325] text-white'
              : 'bg-[#6B1724] border-[#58121D] text-white'
          }`}
        >
          <span>{wompiFeedbackBanner.text}</span>
          <button
            type="button"
            onClick={() => setWompiFeedbackBanner(null)}
            aria-label="Cerrar aviso Wompi"
            className="px-2 py-0.5 rounded bg-white/15 hover:bg-white/25 text-xs shrink-0"
          >
            ✕
          </button>
        </div>
      )}

      {currentView !== 'superadmin_dashboard' && currentView !== 'mandadero' && (
        <CocoAssistant
          isOpen={cocoOpen}
          hideFloatingButton={anyOverlayOpen}
          initialPrompt={cocoInitialPrompt}
          onOpenChange={setCocoOpen}
          onClearInitialPrompt={() => setCocoInitialPrompt('')}
        />
      )}

      {showMobileTabBar && (
        <MobileBottomTabBar
          activeTab={activeMobileTab}
          carrielCount={totalCarrielCount}
          hasActiveSession={hasSessionActive}
          onSelectInicio={() => {
            navigateToView('directorio');
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          onSelectMapa={() => {
            navigateToView('mapa_publico');
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          onSelectCarriel={() => setCarrielOpen(true)}
          onSelectCoco={() => setCocoOpen(true)}
          onSelectCuenta={() => {
            if (isSuperadmin) {
              setCurrentView('superadmin_dashboard');
            } else if (currentOwner) {
              handleOpenDashboard('ficha');
            } else if (currentCourier) {
              handleOpenCourierPortal();
            } else if (currentBuyer) {
              navigateToView('mi_cuenta');
            } else {
              setModalState({
                type: 'onboarding',
                initialTab: 'login',
                initialRole: 'buyer',
              });
            }
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
        />
      )}

      <PushAlertToast
        alerts={livePushAlerts}
        onDismiss={(id) =>
          setLivePushAlerts((prev) => prev.filter((a) => a.id !== id))
        }
        onAction={handlePushAlertAction}
      />

      <OfflineIndicator />
    </div>
    </SiteSettingsContext.Provider>
  );
}
