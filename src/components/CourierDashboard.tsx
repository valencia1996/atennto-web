import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  ArrowLeft,
  Award,
  Bell,
  BellOff,
  CheckCircle2,
  Clock,
  CreditCard,
  ExternalLink,
  HardDrive,
  LocateFixed,
  Lock,
  LogOut,
  Map as MapIcon,
  MapPin,
  Navigation,
  Package,
  Power,
  Radio,
  ShieldAlert,
  ShieldCheck,
  Store,
  Truck,
  User,
  Wallet,
  WifiOff,
  Zap,
} from 'lucide-react';
import {
  CISNEROS_CENTER_COORDS,
  CISNEROS_DELIVERY_ZONES,
  COURIER_TRUST_LEVELS,
  PAYMENT_METHOD_LABELS,
  TRANSPORT_MODES,
  buildGoogleMapsDirectionsUrl,
  buildWazeDirectionsUrl,
  computeEffectiveCourierTrustLevel,
  estimateDeliveryEta,
  evaluateCourierTrustForOrder,
  formatCop,
  getBusinessCoordinates,
  getCourierApprovedVehicles,
  getOrderDeliveryCoordinates,
  getPackageTierConfig,
  isCourierOperational,
  isCourierPendingStatus,
  isCourierRejectedStatus,
  isCourierSuspendedStatus,
  isMotorizedTransportMode,
  isOrderVeredal,
  isTransportEligibleForPackage,
  readOfflineRouteCache,
  removeOfflineRouteCacheEntry,
  saveOfflineRouteCacheEntry,
  type BusinessRecord,
  type CourierPayoutAccount,
  type CourierRecord,
  type CourierRouteStage,
  type CourierTransaction,
  type OfflineRouteCacheEntry,
  type OrderRecord,
  type TransportModeId,
} from '../data/directory';
import { AtenntoLogo } from './AtenntoLogo';
import { LazyCourierRouteMap } from './LazyLeafletMaps';
import { PushNotificationBar } from './PushNotificationBar';
import type { DashboardPushControls } from './MerchantDashboard';
import { getOrderBreakdown } from '../utils/dispatchRouting';
import { COURIER_RECHARGE_PRESETS } from '../utils/wompiGateway';
import { apiSaveCourierPayoutAccount } from '../utils/apiClient';
import {
  isMaskedSensitiveValue,
  maskCourierPayoutAccount,
  maskSensitiveValue,
} from '../utils/piiMask';

type CourierTab = 'mandados' | 'billetera' | 'cobertura' | 'perfil';

const OFFLINE_OTP_QUEUE_STORAGE_KEY = 'atennto_courier_offline_otp_queue_v2';
const LEGACY_OFFLINE_OTP_QUEUE_KEY = 'atennto_courier_offline_otp_queue_v1';

/**
 * Cola offline segura (F-10): NUNCA persiste el PIN OTP en texto claro en localStorage.
 * Guarda únicamente la metadata del intento pendiente/firmado ligada al orderId/orderCode
 * real del servidor para re-sincronizar contra POST /api/orders/:reference/confirm-delivery.
 */
interface QueuedDeliveryConfirmation {
  queueId: string;
  orderId: string;
  orderCode: string;
  courierId: string;
  cashCollectedCop?: number;
  attemptSignature: string;
  status: 'pending_pin_verification';
  queuedAt: number;
}

function buildOfflineAttemptSignature(
  orderId: string,
  orderCode: string,
  courierId: string,
  queuedAt: number,
): string {
  const seed = `${orderId}|${orderCode}|${courierId}|${queuedAt}`;
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i += 1) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return `att-${(hash >>> 0).toString(16).padStart(8, '0')}-${queuedAt.toString(36)}`;
}

function readOfflineOtpQueue(): QueuedDeliveryConfirmation[] {
  if (typeof window === 'undefined') return [];
  try {
    // Limpiar clave v1 legada si existía con PINs en claro
    window.localStorage.removeItem(LEGACY_OFFLINE_OTP_QUEUE_KEY);
    const raw = window.localStorage.getItem(OFFLINE_OTP_QUEUE_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter(
          (item): item is QueuedDeliveryConfirmation =>
            Boolean(
              item &&
                typeof item === 'object' &&
                typeof item.orderId === 'string' &&
                typeof item.orderCode === 'string' &&
                typeof item.attemptSignature === 'string' &&
                !('deliveryPin' in item),
            ),
        )
      : [];
  } catch {
    return [];
  }
}

function saveOfflineOtpQueue(queue: QueuedDeliveryConfirmation[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(LEGACY_OFFLINE_OTP_QUEUE_KEY);
    if (queue.length === 0) {
      window.localStorage.removeItem(OFFLINE_OTP_QUEUE_STORAGE_KEY);
    } else {
      const sanitizedQueue = queue.map((item) => ({
        queueId: item.queueId,
        orderId: item.orderId,
        orderCode: item.orderCode,
        courierId: item.courierId,
        ...(typeof item.cashCollectedCop === 'number'
          ? { cashCollectedCop: item.cashCollectedCop }
          : {}),
        attemptSignature: item.attemptSignature,
        status: 'pending_pin_verification' as const,
        queuedAt: item.queuedAt,
      }));
      window.localStorage.setItem(
        OFFLINE_OTP_QUEUE_STORAGE_KEY,
        JSON.stringify(sanitizedQueue),
      );
    }
  } catch {
    // Ignore storage quota errors
  }
}

function isLikelyNetworkFailure(
  err: unknown,
  errorText?: string,
  networkErrorFlag?: boolean,
): boolean {
  if (networkErrorFlag) return true;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return true;
  const combined = [
    err instanceof Error ? err.message : typeof err === 'string' ? err : '',
    errorText ?? '',
  ]
    .join(' ')
    .toLowerCase();
  return /failed to fetch|networkerror|network request failed|load failed|conectar con el servidor|sin conexión|offline/.test(
    combined,
  );
}

interface CourierDashboardProps {
  courier: CourierRecord;
  orders: OrderRecord[];
  businesses: BusinessRecord[];
  courierTransactions: CourierTransaction[];
  onUpdateCourier: (updated: CourierRecord) => void;
  onUpdateCourierGps: (
    courierId: string,
    coords: {
      lat: number;
      lng: number;
      accuracy?: number;
      orderCode?: string;
      stage?: string;
    },
  ) => void;
  onAcceptMandado: (orderId: string) => void;
  onAdvanceRouteStage: (
    orderId: string,
    stage: CourierRouteStage,
    deliveryPin?: string,
    cashCollectedCop?: number,
  ) =>
    | Promise<{ ok: boolean; error?: string; networkError?: boolean } | void>
    | { ok: boolean; error?: string; networkError?: boolean }
    | void;
  onRequestCourierPayout: (
    courierId: string,
    amount: number,
  ) => Promise<{ ok: boolean; error?: string } | void> | void;
  onRechargeCourierCredit?: (courierId: string, amountCop: number) => void;
  onBackToPublic: () => void;
  onLogout: () => void;
  pushNotifications: DashboardPushControls;
}

const ROUTE_SEQUENCE: Array<{
  stage: CourierRouteStage;
  buttonLabel: string;
}> = [
  { stage: 'Recogido en local', buttonLabel: 'Recogido en local' },
  { stage: 'En camino', buttonLabel: 'En camino a la vereda/casa' },
  { stage: 'Entregado', buttonLabel: 'Entregado y Pagado' },
];

export function CourierDashboard({
  courier,
  orders,
  businesses,
  courierTransactions,
  onUpdateCourier,
  onUpdateCourierGps,
  onAcceptMandado,
  onAdvanceRouteStage,
  onRequestCourierPayout,
  onRechargeCourierCredit,
  onBackToPublic,
  onLogout,
  pushNotifications,
}: CourierDashboardProps) {
  const [activeTab, setActiveTab] = useState<CourierTab>('mandados');
  const [pushPanelOpen, setPushPanelOpen] = useState(false);
  const [rechargeOpen, setRechargeOpen] = useState(false);
  const [selectedRechargeAmount, setSelectedRechargeAmount] = useState<number>(20000);
  const [vehicleUpgradeTarget, setVehicleUpgradeTarget] =
    useState<TransportModeId | null>(null);
  const [upgradePlate, setUpgradePlate] = useState(courier.placa ?? '');
  const [upgradeSoatExpiry, setUpgradeSoatExpiry] = useState(
    courier.soatExpiryDate ?? '',
  );
  const [upgradeRtmExpiry, setUpgradeRtmExpiry] = useState(
    courier.rtmExpiryDate ?? '',
  );
  const [upgradeNotice, setUpgradeNotice] = useState<string | null>(null);
  const [coverageNotice, setCoverageNotice] = useState<string | null>(null);
  const [gpsError, setGpsError] = useState<string | null>(null);
  const [openRouteMaps, setOpenRouteMaps] = useState<Record<string, boolean>>(
    {},
  );
  const [showCourierPinMap, setShowCourierPinMap] = useState<
    Record<string, boolean>
  >({});
  const [showBlockedOrders, setShowBlockedOrders] = useState(false);
  const [otpInputs, setOtpInputs] = useState<Record<string, string>>({});
  const [cashInputs, setCashInputs] = useState<Record<string, string>>({});
  const [submittingOrderIds, setSubmittingOrderIds] = useState<
    Record<string, boolean>
  >({});
  const [otpErrors, setOtpErrors] = useState<Record<string, string>>({});
  const [isOfflineMode, setIsOfflineMode] = useState<boolean>(
    typeof navigator !== 'undefined' ? !navigator.onLine : false,
  );
  const [offlineCache, setOfflineCache] = useState<
    Record<string, OfflineRouteCacheEntry>
  >(() => readOfflineRouteCache());
  const [offlineOtpQueue, setOfflineOtpQueue] = useState<
    QueuedDeliveryConfirmation[]
  >(() => readOfflineOtpQueue());
  const [offlineQueueNotice, setOfflineQueueNotice] = useState<string | null>(
    null,
  );
  const [isFlushingOfflineQueue, setIsFlushingOfflineQueue] = useState(false);
  const [isSubmittingPayout, setIsSubmittingPayout] = useState(false);

  // Formulario cuenta receptora del mandadero (titular y cédula bloqueados con identidad verificada)
  const [bank, setBank] = useState<CourierPayoutAccount['bank']>(
    courier.payoutAccount?.bank ?? 'Nequi',
  );
  const [accountNumber, setAccountNumber] = useState(
    courier.payoutAccount?.accountNumber
      ? maskSensitiveValue(courier.payoutAccount.accountNumber)
      : '',
  );
  const verifiedHolderName = courier.nombre;
  const rawDocId = courier.cedula || courier.payoutAccount?.documentId || '';
  const verifiedDocumentId = rawDocId
    ? maskSensitiveValue(rawDocId)
    : 'Pendiente de validación';
  const [walletNotice, setWalletNotice] = useState<string | null>(null);

  const approvedVehicles = useMemo(
    () => getCourierApprovedVehicles(courier),
    [courier],
  );

  const activeTransport =
    TRANSPORT_MODES.find((m) => m.id === courier.transportMode) ??
    TRANSPORT_MODES[3];

  const availableMandados = useMemo(
    () =>
      orders.filter(
        (o) =>
          !o.courierId &&
          o.status !== 'Entregado' &&
          o.status !== 'Cancelado',
      ),
    [orders],
  );
  const myActiveMandados = useMemo(
    () =>
      orders.filter(
        (o) =>
          o.courierId === courier.id &&
          o.courierRouteStage !== 'Entregado' &&
          o.status !== 'Cancelado',
      ),
    [orders, courier.id],
  );
  const myCompletedMandados = useMemo(
    () =>
      orders.filter(
        (o) =>
          o.courierId === courier.id &&
          o.courierRouteStage === 'Entregado' &&
          o.status !== 'Cancelado',
      ),
    [orders, courier.id],
  );

  const completedDeliveriesCount = Math.max(
    courier.completedDeliveries ?? 0,
    myCompletedMandados.length,
  );
  const effectiveTrustLevel = computeEffectiveCourierTrustLevel(
    courier,
    myCompletedMandados.length,
  );
  const trustConfig = COURIER_TRUST_LEVELS[effectiveTrustLevel];

  const batchStoreCountByCode = useMemo(() => {
    const map = new Map<string, Set<string>>();
    orders.forEach((o) => {
      if (!o.carrielBatchCode || o.status === 'Cancelado') return;
      const set = map.get(o.carrielBatchCode) ?? new Set<string>();
      set.add(o.businessId);
      map.set(o.carrielBatchCode, set);
    });
    const counts = new Map<string, number>();
    map.forEach((set, code) => counts.set(code, set.size));
    return counts;
  }, [orders]);

  const activeBatchDoorTotalByCode = useMemo(() => {
    const totals = new Map<string, number>();
    orders.forEach((o) => {
      if (!o.carrielBatchCode || o.status === 'Cancelado') return;
      const b = getOrderBreakdown(o);
      totals.set(
        o.carrielBatchCode,
        (totals.get(o.carrielBatchCode) ?? 0) + b.totalDoorAmount,
      );
    });
    return totals;
  }, [orders]);

  const confirmInFlightRef = useRef<Record<string, boolean>>({});

  // Filtro automático por capacidad del vehículo + escalonamiento de confianza por niveles
  const { eligibleMandados, blockedMandados } = useMemo(() => {
    const eligible: OrderRecord[] = [];
    const blocked: Array<{ order: OrderRecord; reason: string }> = [];
    availableMandados.forEach((order) => {
      const batchStores = order.carrielBatchCode
        ? (batchStoreCountByCode.get(order.carrielBatchCode) ?? 1)
        : 1;
      const trustCheck = evaluateCourierTrustForOrder({
        courier,
        order,
        batchStoreCount: batchStores,
        completedOrdersInState: myCompletedMandados.length,
      });
      if (!trustCheck.eligible) {
        blocked.push({
          order,
          reason:
            trustCheck.reason ||
            'Este despacho requiere un nivel superior de confianza.',
        });
        return;
      }

      const check = isTransportEligibleForPackage(
        courier.transportMode,
        order.packageTier ?? 'mochila',
        isOrderVeredal(order.deliveryZone),
      );
      if (check.eligible) {
        eligible.push(order);
      } else {
        blocked.push({
          order,
          reason: check.reason || 'Excede capacidad de tu vehículo actual.',
        });
      }
    });
    return { eligibleMandados: eligible, blockedMandados: blocked };
  }, [
    availableMandados,
    batchStoreCountByCode,
    courier,
    myCompletedMandados.length,
  ]);

  // Referencia volátil en RAM únicamente (jamás persistida en localStorage) para intentos durante la misma sesión sin señal
  const volatileSessionPinRef = useRef<Record<string, string>>({});
  const flushingOfflineQueueRef = useRef(false);

  const flushOfflineOtpQueue = async () => {
    if (flushingOfflineQueueRef.current) return;
    const currentQueue = readOfflineOtpQueue();
    const myPending = currentQueue.filter((q) => q.courierId === courier.id);
    if (myPending.length === 0) return;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return;

    flushingOfflineQueueRef.current = true;
    setIsFlushingOfflineQueue(true);
    let syncedCount = 0;
    let needsPinReentryCount = 0;
    const remaining: QueuedDeliveryConfirmation[] = currentQueue.filter(
      (q) => q.courierId !== courier.id,
    );

    try {
      for (const item of myPending) {
        const targetOrder = orders.find(
          (o) => o.id === item.orderId || o.code === item.orderCode,
        );
        if (targetOrder && targetOrder.status === 'Entregado') {
          delete volatileSessionPinRef.current[item.orderId];
          continue;
        }

        const volatilePin = (
          volatileSessionPinRef.current[item.orderId] ||
          otpInputs[item.orderId] ||
          ''
        )
          .replace(/\D/g, '')
          .trim();

        if (!/^\d{4}$/.test(volatilePin)) {
          needsPinReentryCount += 1;
          remaining.push(item);
          setOtpErrors((prev) => ({
            ...prev,
            [item.orderId]:
              'Señal recuperada: por seguridad, vuelve a ingresar el PIN OTP de 4 dígitos del cliente para validar esta entrega en el servidor.',
          }));
          continue;
        }

        try {
          const res = await onAdvanceRouteStage(
            item.orderId,
            'Entregado',
            volatilePin,
            item.cashCollectedCop,
          );
          if (!res || res.ok) {
            syncedCount += 1;
            delete volatileSessionPinRef.current[item.orderId];
            setOfflineCache(removeOfflineRouteCacheEntry(item.orderId));
            setOtpInputs((prev) => {
              const next = { ...prev };
              delete next[item.orderId];
              return next;
            });
            setCashInputs((prev) => {
              const next = { ...prev };
              delete next[item.orderId];
              return next;
            });
            setOtpErrors((prev) => {
              if (!prev[item.orderId]) return prev;
              const next = { ...prev };
              delete next[item.orderId];
              return next;
            });
          } else if (isLikelyNetworkFailure(null, res.error, res.networkError)) {
            remaining.push(item);
          } else {
            delete volatileSessionPinRef.current[item.orderId];
            setOtpErrors((prev) => ({
              ...prev,
              [item.orderId]:
                res.error ||
                'El servidor rechazó la confirmación que estaba en cola. Verifica el PIN y el efectivo.',
            }));
          }
        } catch (err) {
          if (isLikelyNetworkFailure(err)) {
            remaining.push(item);
          } else {
            setOtpErrors((prev) => ({
              ...prev,
              [item.orderId]:
                'Error al enviar la confirmación en cola. Revisa los datos e intenta de nuevo.',
            }));
          }
        }
      }

      saveOfflineOtpQueue(remaining);
      setOfflineOtpQueue(remaining);
    } finally {
      flushingOfflineQueueRef.current = false;
      setIsFlushingOfflineQueue(false);
    }

    if (syncedCount > 0) {
      setOfflineQueueNotice(
        `Conexión recuperada: se sincronizó correctamente ${syncedCount} confirmación(es) OTP pendiente(s) contra el servidor.`,
      );
    } else if (needsPinReentryCount > 0) {
      setOfflineQueueNotice(
        `Conexión recuperada: tienes ${needsPinReentryCount} entrega(s) pendiente(s) de confirmar. Ingresa el PIN de 4 dígitos para validar con el servidor.`,
      );
    }
  };

  const flushOfflineOtpQueueRef = useRef(flushOfflineOtpQueue);
  flushOfflineOtpQueueRef.current = flushOfflineOtpQueue;

  useEffect(() => {
    const handleOnline = () => {
      setIsOfflineMode(false);
      void flushOfflineOtpQueueRef.current();
    };
    const handleOffline = () => setIsOfflineMode(true);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    if (typeof navigator !== 'undefined' && navigator.onLine) {
      void flushOfflineOtpQueueRef.current();
    }
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [courier.id]);

  // Guardar automáticamente coordenadas y referencia en caché local para zonas sin señal (sin ciclo en dependencias)
  useEffect(() => {
    if (myActiveMandados.length === 0) return;
    setOfflineCache((prev) => {
      let next = prev;
      let changed = false;
      myActiveMandados.forEach((order) => {
        if (next[order.id]) return;
        const store = businesses.find((b) => b.id === order.businessId);
        const storeCoords = getBusinessCoordinates(store);
        const deliveryCoords = getOrderDeliveryCoordinates(order);
        next = saveOfflineRouteCacheEntry({
          orderId: order.id,
          orderCode: order.code,
          cachedAt: Date.now(),
          storeName: store?.nombre ?? 'Comercio Cisneros',
          storeAddress: store?.direccion ?? 'Cisneros',
          storeLat: storeCoords.lat,
          storeLng: storeCoords.lng,
          deliveryZone: order.deliveryZone || 'Casco urbano de Cisneros',
          customerAddress: order.customerAddress,
          shortReference: order.shortReference,
          customerPhone: order.customerPhone,
          deliveryLat: deliveryCoords.lat,
          deliveryLng: deliveryCoords.lng,
          packageTier: order.packageTier ?? 'mochila',
        });
        changed = true;
      });
      return changed ? next : prev;
    });
  }, [myActiveMandados, businesses]);

  const handleAcceptWithOfflineCache = (order: OrderRecord) => {
    if (!isCourierOperational(courier) || !courier.inService) return;
    const batchStores = order.carrielBatchCode
      ? (batchStoreCountByCode.get(order.carrielBatchCode) ?? 1)
      : 1;
    const trustCheck = evaluateCourierTrustForOrder({
      courier,
      order,
      batchStoreCount: batchStores,
      completedOrdersInState: myCompletedMandados.length,
    });
    if (!trustCheck.eligible) return;

    const check = isTransportEligibleForPackage(
      courier.transportMode,
      order.packageTier ?? 'mochila',
      isOrderVeredal(order.deliveryZone),
    );
    if (!check.eligible) return;

    const store = businesses.find((b) => b.id === order.businessId);
    const storeCoords = getBusinessCoordinates(store);
    const deliveryCoords = getOrderDeliveryCoordinates(order);
    const nextCache = saveOfflineRouteCacheEntry({
      orderId: order.id,
      orderCode: order.code,
      cachedAt: Date.now(),
      storeName: store?.nombre ?? 'Comercio Cisneros',
      storeAddress: store?.direccion ?? 'Cisneros',
      storeLat: storeCoords.lat,
      storeLng: storeCoords.lng,
      deliveryZone: order.deliveryZone || 'Casco urbano de Cisneros',
      customerAddress: order.customerAddress,
      shortReference: order.shortReference,
      customerPhone: order.customerPhone,
      deliveryLat: deliveryCoords.lat,
      deliveryLng: deliveryCoords.lng,
      packageTier: order.packageTier ?? 'mochila',
    });
    setOfflineCache(nextCache);
    onAcceptMandado(order.id);
  };

  // Auto-hidratar caché offline de rutas para todos los mandados activos (ej. tras recarga F5 o asignación desde Torre de Control)
  useEffect(() => {
    if (myActiveMandados.length === 0) return;
    let latestCache = readOfflineRouteCache();
    let changed = false;
    for (const order of myActiveMandados) {
      const store = businesses.find((b) => b.id === order.businessId);
      const storeCoords = getBusinessCoordinates(store);
      const deliveryCoords = getOrderDeliveryCoordinates(order);
      const existing = latestCache[order.id];
      const needsUpdate =
        !existing ||
        existing.deliveryLat !== deliveryCoords.lat ||
        existing.deliveryLng !== deliveryCoords.lng ||
        existing.storeLat !== storeCoords.lat ||
        existing.storeLng !== storeCoords.lng;
      if (needsUpdate) {
        latestCache = saveOfflineRouteCacheEntry({
          orderId: order.id,
          orderCode: order.code,
          cachedAt: Date.now(),
          storeName: store?.nombre ?? 'Comercio Cisneros',
          storeAddress: store?.direccion ?? 'Cisneros',
          storeLat: storeCoords.lat,
          storeLng: storeCoords.lng,
          deliveryZone: order.deliveryZone || 'Casco urbano de Cisneros',
          customerAddress: order.customerAddress,
          shortReference: order.shortReference,
          customerPhone: order.customerPhone,
          deliveryLat: deliveryCoords.lat,
          deliveryLng: deliveryCoords.lng,
          packageTier: order.packageTier ?? 'mochila',
        });
        changed = true;
      }
    }
    if (changed) {
      setOfflineCache(latestCache);
    }
  }, [myActiveMandados, businesses]);

  const enqueueOfflineDeliveryConfirmation = (
    orderId: string,
    deliveryPin?: string,
    cashCollectedCop?: number,
  ) => {
    const order = orders.find((o) => o.id === orderId);
    const resolvedOrderCode = order?.code || orderId;
    const queuedAt = Date.now();
    const cleanPin = (deliveryPin ?? '').replace(/\D/g, '').trim();
    // El PIN solo se conserva en memoria volátil de la sesión actual (NUNCA en localStorage)
    if (/^\d{4}$/.test(cleanPin)) {
      volatileSessionPinRef.current[orderId] = cleanPin;
    }

    const entry: QueuedDeliveryConfirmation = {
      queueId: `q-${orderId}-${queuedAt}`,
      orderId,
      orderCode: resolvedOrderCode,
      courierId: courier.id,
      cashCollectedCop:
        typeof cashCollectedCop === 'number' && Number.isFinite(cashCollectedCop)
          ? Math.round(cashCollectedCop)
          : undefined,
      attemptSignature: buildOfflineAttemptSignature(
        orderId,
        resolvedOrderCode,
        courier.id,
        queuedAt,
      ),
      status: 'pending_pin_verification',
      queuedAt,
    };
    const nextQueue = [
      ...readOfflineOtpQueue().filter((q) => q.orderId !== orderId),
      entry,
    ];
    saveOfflineOtpQueue(nextQueue);
    setOfflineOtpQueue(nextQueue);
    setOfflineQueueNotice(
      'Sin señal: intento de cierre firmado y en cola segura (sin guardar el PIN en disco). Se validará contra el servidor al recuperar conexión.',
    );
    setOtpErrors((prev) => {
      if (!prev[orderId]) return prev;
      const next = { ...prev };
      delete next[orderId];
      return next;
    });
  };

  const handleAdvanceWithCacheCleanup = async (
    orderId: string,
    stage: CourierRouteStage,
    deliveryPin?: string,
    cashCollectedCop?: number,
  ) => {
    if (confirmInFlightRef.current[orderId]) {
      return;
    }
    if (
      stage === 'Entregado' &&
      typeof navigator !== 'undefined' &&
      navigator.onLine === false
    ) {
      enqueueOfflineDeliveryConfirmation(orderId, deliveryPin, cashCollectedCop);
      return;
    }

    confirmInFlightRef.current[orderId] = true;
    setSubmittingOrderIds((prev) => ({ ...prev, [orderId]: true }));
    try {
      const result = await onAdvanceRouteStage(
        orderId,
        stage,
        deliveryPin,
        cashCollectedCop,
      );
      if (result && !result.ok) {
        if (
          stage === 'Entregado' &&
          isLikelyNetworkFailure(null, result.error, result.networkError)
        ) {
          enqueueOfflineDeliveryConfirmation(
            orderId,
            deliveryPin,
            cashCollectedCop,
          );
          return;
        }
        setOtpErrors((prev) => ({
          ...prev,
          [orderId]:
            result.error ||
            'PIN de entrega o efectivo recaudado incorrecto. Verifica con el cliente.',
        }));
        return;
      }

      setOtpErrors((prev) => {
        if (!prev[orderId]) return prev;
        const next = { ...prev };
        delete next[orderId];
        return next;
      });

      if (stage === 'Entregado') {
        const nextQueue = readOfflineOtpQueue().filter(
          (q) => q.orderId !== orderId,
        );
        saveOfflineOtpQueue(nextQueue);
        setOfflineOtpQueue(nextQueue);
        setOtpInputs((prev) => {
          const next = { ...prev };
          delete next[orderId];
          return next;
        });
        setCashInputs((prev) => {
          const next = { ...prev };
          delete next[orderId];
          return next;
        });
        setOfflineCache(removeOfflineRouteCacheEntry(orderId));
      }
    } catch (err) {
      if (stage === 'Entregado' && isLikelyNetworkFailure(err)) {
        enqueueOfflineDeliveryConfirmation(
          orderId,
          deliveryPin,
          cashCollectedCop,
        );
      } else {
        setOtpErrors((prev) => ({
          ...prev,
          [orderId]:
            'No fue posible confirmar la entrega en este momento. Intenta de nuevo.',
        }));
      }
    } finally {
      delete confirmInFlightRef.current[orderId];
      setSubmittingOrderIds((prev) => {
        const next = { ...prev };
        delete next[orderId];
        return next;
      });
    }
  };

  const activeRouteOrder = myActiveMandados.find(
    (o) =>
      o.status === 'Aceptado' ||
      o.status === 'En Preparación' ||
      o.status === 'Listo / En Camino' ||
      o.courierRouteStage === 'Pendiente' ||
      o.courierRouteStage === 'Recogido en local' ||
      o.courierRouteStage === 'En camino',
  );
  const hasAcceptedOrEnRouteOrder = Boolean(activeRouteOrder);
  // Privacidad Ley 1581: solo transmitir GPS cuando el mandadero activa explícitamente "En servicio".
  // Al desconectarse o cerrar sesión, clearWatch apaga inmediatamente el rastreo.
  const shouldStreamGps = Boolean(
    courier.inService && isCourierOperational(courier),
  );

  const onUpdateCourierGpsRef = useRef(onUpdateCourierGps);
  onUpdateCourierGpsRef.current = onUpdateCourierGps;
  const activeRouteMetaRef = useRef<{ orderCode?: string; stage?: string }>({});
  activeRouteMetaRef.current = {
    orderCode: activeRouteOrder?.code,
    stage: activeRouteOrder?.courierRouteStage || activeRouteOrder?.status,
  };
  const lastGpsDispatchRef = useRef<{
    lat: number;
    lng: number;
    ts: number;
  } | null>(null);

  useEffect(() => {
    if (!shouldStreamGps) {
      setGpsError(null);
      lastGpsDispatchRef.current = null;
      return;
    }

    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setGpsError('Tu navegador no admite geolocalización continua.');
      return;
    }

    // Modo ahorro de batería y señal rural:
    // - Con pedido en curso: 30s / ~45m con alta precisión (satelital).
    // - Libre en servicio: 60s / ~100m con baja energía (red/torres).
    const minIntervalMs = hasAcceptedOrEnRouteOrder ? 30_000 : 60_000;
    const heartbeatIntervalMs = hasAcceptedOrEnRouteOrder ? 90_000 : 180_000;
    const minDistanceDeg = hasAcceptedOrEnRouteOrder ? 0.0004 : 0.0009;

    const watchId = navigator.geolocation.watchPosition(
      (position) => {
        setGpsError((prev) => (prev === null ? prev : null));
        const nextLat = Number(position.coords.latitude.toFixed(6));
        const nextLng = Number(position.coords.longitude.toFixed(6));
        const now = Date.now();
        const prevFix = lastGpsDispatchRef.current;

        if (prevFix) {
          const elapsed = now - prevFix.ts;
          const movedEnough =
            Math.abs(nextLat - prevFix.lat) >= minDistanceDeg ||
            Math.abs(nextLng - prevFix.lng) >= minDistanceDeg;
          const isHeartbeatDue = elapsed >= heartbeatIntervalMs;
          if (elapsed < minIntervalMs || (!movedEnough && !isHeartbeatDue)) {
            return;
          }
        }

        lastGpsDispatchRef.current = { lat: nextLat, lng: nextLng, ts: now };
        onUpdateCourierGpsRef.current(courier.id, {
          lat: nextLat,
          lng: nextLng,
          accuracy: Math.round(position.coords.accuracy),
          orderCode: activeRouteMetaRef.current.orderCode,
          stage: activeRouteMetaRef.current.stage,
        });
      },
      (err) => {
        const msg =
          err.code === 1
            ? 'Permiso GPS denegado. Activa la ubicación en tu navegador para operar en el radar.'
            : 'Señal GPS débil en zona rural de Cisneros. Reintentando sin consumir batería extra...';
        setGpsError((prev) => (prev === msg ? prev : msg));
      },
      {
        enableHighAccuracy: hasAcceptedOrEnRouteOrder,
        maximumAge: hasAcceptedOrEnRouteOrder ? 20_000 : 60_000,
        timeout: 7_000,
      },
    );

    return () => {
      navigator.geolocation.clearWatch(watchId);
    };
  }, [shouldStreamGps, hasAcceptedOrEnRouteOrder, courier.id]);

  // Saldos del mandadero
  const myCourierOrders = orders.filter((o) => o.courierId === courier.id);
  const freightInEscrow = myCourierOrders
    .filter((o) => !o.customerConfirmed)
    .reduce((acc, o) => acc + (o.deliveryFee ?? 5000), 0);

  const myTx = courierTransactions.filter((t) => t.courierId === courier.id);
  const totalReleasedFromOrders = myCourierOrders
    .filter((o) => o.customerConfirmed)
    .reduce((acc, o) => acc + (o.deliveryFee ?? 5000), 0);
  const totalCashedOut = myTx
    .filter((t) => t.type === 'courier_payout')
    .reduce((acc, t) => acc + t.amount, 0);
  const availableToCashOut = Math.max(
    0,
    totalReleasedFromOrders - totalCashedOut,
  );

  const getStore = (businessId: string) =>
    businesses.find((b) => b.id === businessId);

  // Consolidar bolsillos completos por lote de Carriel (#CR-XXXX) para la hoja de ruta del mandadero
  const getBatchPocketsForOrder = (order: OrderRecord) => {
    const relatedOrders = order.carrielBatchCode
      ? orders.filter((o) => o.carrielBatchCode === order.carrielBatchCode)
      : [order];

    const pocketMap = new Map<
      string,
      {
        bolsilloId: string;
        bolsilloNombre: string;
        bolsilloIcono: string;
        categoriaCarga: string;
        zonaLabel: string;
        direccionDestino?: string;
        items: Array<{
          nombre: string;
          cantidad: number;
          comercioNombre: string;
        }>;
      }
    >();

    relatedOrders.forEach((rel) => {
      const storeName = getStore(rel.businessId)?.nombre ?? 'Comercio Cisneros';
      if (rel.bolsillos && rel.bolsillos.length > 0) {
        rel.bolsillos.forEach((b) => {
          const existing = pocketMap.get(b.bolsilloId);
          const mappedItems = b.items.map((it) => ({
            nombre: it.nombre,
            cantidad: it.cantidad,
            comercioNombre: it.comercioNombre || storeName,
          }));
          if (existing) {
            existing.items.push(...mappedItems);
          } else {
            pocketMap.set(b.bolsilloId, {
              bolsilloId: b.bolsilloId,
              bolsilloNombre: b.bolsilloNombre,
              bolsilloIcono: b.bolsilloIcono,
              categoriaCarga: b.categoriaCarga ?? 'Encargo general / Paquetería',
              zonaLabel: b.zonaLabel,
              direccionDestino: b.direccionDestino,
              items: mappedItems,
            });
          }
        });
      }
    });

    const siblingUnassignedIds = order.carrielBatchCode
      ? relatedOrders.filter((o) => !o.courierId && o.status !== 'Entregado').map((o) => o.id)
      : [order.id];

    return {
      pockets: Array.from(pocketMap.values()),
      relatedOrdersCount: relatedOrders.length,
      siblingUnassignedIds,
    };
  };

  const isDeactivated = isCourierSuspendedStatus(courier.status);
  const isRejected = isCourierRejectedStatus(courier.status);
  const isPendingApproval = isCourierPendingStatus(courier.status);
  const isServiceBlocked = !isCourierOperational(courier);

  const handleToggleService = () => {
    if (isServiceBlocked) return;
    onUpdateCourier({ ...courier, inService: !courier.inService });
  };

  const handleSelectTransport = (mode: TransportModeId) => {
    setUpgradeNotice(null);
    if (isMotorizedTransportMode(mode) && !approvedVehicles.includes(mode)) {
      setVehicleUpgradeTarget(mode);
      return;
    }
    setVehicleUpgradeTarget(null);
    onUpdateCourier({ ...courier, transportMode: mode });
  };

  const handleSubmitVehicleUpgrade = (e: FormEvent) => {
    e.preventDefault();
    if (!vehicleUpgradeTarget) return;
    setUpgradeNotice(null);
    const cleanPlate = upgradePlate.trim().toUpperCase();
    if (cleanPlate.length < 5) {
      setUpgradeNotice(
        'Ingresa una placa válida (mínimo 5 caracteres) para consultar en el RUNT.',
      );
      return;
    }
    if (!upgradeSoatExpiry) {
      setUpgradeNotice('Indica la fecha de vencimiento vigente del SOAT.');
      return;
    }
    const todayIso = new Date().toISOString().slice(0, 10);
    if (upgradeSoatExpiry < todayIso) {
      setUpgradeNotice(
        'El SOAT ingresado se encuentra vencido. Renueva tu póliza antes de solicitar habilitación.',
      );
      return;
    }
    onUpdateCourier({
      ...courier,
      pendingVehicleUpgrade: {
        mode: vehicleUpgradeTarget,
        plate: cleanPlate,
        soatExpiry: upgradeSoatExpiry,
        rtmExpiry: upgradeRtmExpiry || undefined,
        requestedAt: Date.now(),
      },
    });
    const targetLabel =
      TRANSPORT_MODES.find((m) => m.id === vehicleUpgradeTarget)?.label ??
      vehicleUpgradeTarget;
    setUpgradeNotice(
      `Solicitud enviada para habilitar ${targetLabel} (${cleanPlate}). Seguridad ATENNTO validará RUNT y SOAT antes de activarlo.`,
    );
    setVehicleUpgradeTarget(null);
  };

  const handleToggleCoverage = (zoneLabel: string) => {
    setCoverageNotice(null);
    const currentZones = courier.coverageZones ?? [];
    const exists = currentZones.includes(zoneLabel);
    if (!exists && !trustConfig.allowsVeredas && isOrderVeredal(zoneLabel)) {
      setCoverageNotice(
        'Las rutas veredales se habilitan automáticamente al alcanzar el Nivel 2 (20 entregas completadas).',
      );
      return;
    }
    const updatedZones = exists
      ? currentZones.filter((z) => z !== zoneLabel)
      : [...currentZones, zoneLabel];
    onUpdateCourier({ ...courier, coverageZones: updatedZones });
  };

  const handleSavePayoutAccount = async (e: FormEvent) => {
    e.preventDefault();
    setWalletNotice(null);
    const trimmedAccount = accountNumber.trim();
    const isAlreadyMasked = isMaskedSensitiveValue(trimmedAccount);
    const cleanDigits = trimmedAccount.replace(/\D/g, '');
    if (!isAlreadyMasked && cleanDigits.length < 7) {
      setWalletNotice('Ingresa un número de cuenta o celular válido.');
      return;
    }

    const saveRes = await apiSaveCourierPayoutAccount({
      bank,
      accountNumber: trimmedAccount,
      holderName: verifiedHolderName,
      documentId: courier.cedula || courier.payoutAccount?.documentId || '',
    });

    if (!saveRes.ok) {
      setWalletNotice(
        saveRes.error ||
          'No se pudo guardar la cuenta cifrada en el servidor. Verifica tu sesión e intenta nuevamente.',
      );
      return;
    }

    const maskedAccount =
      maskCourierPayoutAccount({
        bank,
        accountNumber: saveRes.payoutAccount?.accountNumber || trimmedAccount,
        holderName: verifiedHolderName,
        documentId:
          saveRes.payoutAccount?.documentId ||
          courier.cedula ||
          courier.payoutAccount?.documentId ||
          '',
      }) ?? {
        bank,
        accountNumber: maskSensitiveValue(trimmedAccount),
        holderName: verifiedHolderName,
        documentId: maskSensitiveValue(
          courier.cedula || courier.payoutAccount?.documentId || '',
        ),
      };

    setAccountNumber(maskedAccount.accountNumber);
    onUpdateCourier({
      ...courier,
      payoutAccount: maskedAccount,
    });
    setWalletNotice(
      `Cuenta ${bank} (${maskedAccount.accountNumber}) cifrada y guardada a nombre de ${verifiedHolderName}.`,
    );
  };

  const handlePayoutClick = async () => {
    if (isSubmittingPayout) return;
    setWalletNotice(null);
    if (isServiceBlocked) {
      setWalletNotice(
        'Los cortes de fletes estarán habilitados cuando Seguridad ATENNTO apruebe tu cuenta.',
      );
      return;
    }
    if (availableToCashOut <= 0) {
      setWalletNotice(
        'Aún no tienes fletes liberados disponibles para registrar corte.',
      );
      return;
    }
    if (!courier.payoutAccount?.accountNumber) {
      setWalletNotice(
        'Guarda primero tu cuenta de Nequi, Daviplata o Bancolombia a la Mano.',
      );
      return;
    }
    setIsSubmittingPayout(true);
    try {
      const res = await onRequestCourierPayout(courier.id, availableToCashOut);
      if (res && res.ok === false) {
        setWalletNotice(
          res.error || 'No se pudo registrar el corte de fletes en SQLite.',
        );
        return;
      }
      setWalletNotice(
        `Corte registrado por ${formatCop(availableToCashOut)} hacia ${courier.payoutAccount.bank}.`,
      );
    } finally {
      setIsSubmittingPayout(false);
    }
  };

  const navItems: Array<{
    id: CourierTab;
    label: string;
    mobileLabel: string;
    icon: typeof Truck;
    badge?: number;
  }> = [
    {
      id: 'mandados',
      label: `Mandados (${availableMandados.length} disp. · ${myActiveMandados.length} en ruta)`,
      mobileLabel: 'Mandados',
      icon: Truck,
      badge: myActiveMandados.length > 0 ? myActiveMandados.length : undefined,
    },
    {
      id: 'billetera',
      label: 'Billetera',
      mobileLabel: 'Billetera',
      icon: Wallet,
    },
    {
      id: 'cobertura',
      label: 'Rutas y Vehículo',
      mobileLabel: 'Rutas',
      icon: Navigation,
    },
    {
      id: 'perfil',
      label: 'Mi Perfil',
      mobileLabel: 'Perfil',
      icon: User,
    },
  ];

  return (
    <div className="min-h-dvh bg-[#F8FAFC] pb-24 md:pb-16">
      {/* Cabecera Operativa Compacta y Fija */}
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 py-2.5 sm:py-3.5 space-y-2.5">
          <div className="flex items-center justify-between gap-2 sm:gap-4">
            <div className="flex items-center gap-2.5 sm:gap-3.5 min-w-0">
              <AtenntoLogo className="h-11 sm:h-12 w-auto shrink-0" />
              <div className="border-l border-slate-200 pl-2.5 sm:pl-3.5 min-w-0">
                <div className="flex items-center gap-1.5 min-w-0">
                  <h1 className="font-display text-sm sm:text-base font-bold text-[#1D3557] truncate">
                    {courier.nombre}
                  </h1>
                  <span className="hidden sm:inline-flex items-center px-1.5 py-0.5 rounded bg-slate-100 text-[10px] font-bold text-[#1D3557] shrink-0">
                    N{trustConfig.levelNumber}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab('cobertura')}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#1B4332] hover:underline truncate max-w-full"
                >
                  <Truck className="w-3 h-3 shrink-0" aria-hidden="true" />
                  <span className="truncate">
                    {activeTransport.label} · ≤{activeTransport.maxWeightKg} kg
                  </span>
                </button>
              </div>
            </div>

            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
              {/* Interruptor principal de disponibilidad (bloqueado si pending_review / suspendido / rechazado) */}
              <button
                type="button"
                disabled={isServiceBlocked}
                onClick={handleToggleService}
                aria-pressed={!isServiceBlocked && courier.inService}
                title={
                  isPendingApproval
                    ? 'Bloqueado hasta aprobación de Seguridad ATENNTO'
                    : isRejected
                      ? 'Postulación rechazada por Seguridad ATENNTO'
                      : isDeactivated
                        ? 'Cuenta suspendida por Torre de Control'
                        : undefined
                }
                className={`inline-flex items-center gap-1.5 px-3 sm:px-4 py-2 rounded-lg text-xs sm:text-sm font-bold border transition-colors min-h-[44px] whitespace-nowrap ${
                  isServiceBlocked
                    ? 'bg-rose-50 text-[#6B1724] border-[#6B1724]/30 cursor-not-allowed'
                    : courier.inService
                      ? 'bg-[#1B4332] text-white border-[#1B4332] hover:bg-[#2D6A4F]'
                      : 'bg-slate-100 text-slate-700 border-slate-300 hover:bg-slate-200'
                }`}
              >
                {isServiceBlocked ? (
                  <Lock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                ) : courier.inService ? (
                  <Radio className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                ) : (
                  <Power className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                )}
                <span className="hidden sm:inline">
                  {isPendingApproval
                    ? 'En validación'
                    : isRejected
                      ? 'Rechazada'
                      : isDeactivated
                        ? 'Suspendida'
                        : courier.inService
                          ? 'En servicio'
                          : 'Fuera de servicio'}
                </span>
                <span className="sm:hidden">
                  {isServiceBlocked
                    ? 'Bloqueado'
                    : courier.inService
                      ? 'Activo'
                      : 'Inactivo'}
                </span>
              </button>

              {/* Botón compacto de alertas / notificaciones */}
              <button
                type="button"
                onClick={() => setPushPanelOpen((prev) => !prev)}
                aria-expanded={pushPanelOpen}
                aria-label="Configurar alertas y notificaciones"
                className={`inline-flex items-center justify-center w-11 h-11 rounded-lg border transition-colors ${
                  pushPanelOpen
                    ? 'bg-[#1D3557] text-white border-[#1D3557]'
                    : pushNotifications.enabled
                      ? 'bg-emerald-50 text-[#1B4332] border-[#1B4332]/25 hover:bg-emerald-100'
                      : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                }`}
              >
                {pushNotifications.enabled ? (
                  <Bell className="w-4 h-4" aria-hidden="true" />
                ) : (
                  <BellOff className="w-4 h-4" aria-hidden="true" />
                )}
              </button>

              <button
                type="button"
                onClick={onBackToPublic}
                className="hidden md:inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#F8FAFC] hover:bg-slate-200/70 border border-slate-300 text-xs font-semibold text-[#1D3557] min-h-[44px]"
              >
                <ArrowLeft className="w-4 h-4" aria-hidden="true" />
                <span>Portal</span>
              </button>

              <button
                type="button"
                onClick={onLogout}
                className="hidden md:inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-[#6B1724] hover:bg-rose-50 min-h-[44px] whitespace-nowrap"
              >
                <LogOut className="w-4 h-4" aria-hidden="true" />
                <span>Salir</span>
              </button>
            </div>
          </div>

          {pushPanelOpen && (
            <div className="pt-1">
              <PushNotificationBar
                role="courier"
                permission={pushNotifications.permission}
                enabled={pushNotifications.enabled}
                soundEnabled={pushNotifications.soundEnabled}
                quietHours={pushNotifications.quietHours}
                courierInService={courier.inService}
                feedbackMessage={pushNotifications.feedbackMessage}
                onEnable={pushNotifications.onEnable}
                onToggleEnabled={pushNotifications.onToggleEnabled}
                onToggleSound={pushNotifications.onToggleSound}
                onUpdateQuietHours={pushNotifications.onUpdateQuietHours}
                onSendTest={pushNotifications.onSendTest}
              />
            </div>
          )}

          {/* Navegación Desktop (oculta en móvil; móvil usa Bottom Tab Bar fija) */}
          <nav
            aria-label="Secciones del panel de mandadero"
            className="hidden md:flex flex-wrap gap-2 pt-0.5"
          >
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-colors min-h-[40px] ${
                    active
                      ? 'bg-[#6B1724] text-white'
                      : 'bg-[#F8FAFC] text-[#1D3557] border border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  <Icon className="w-4 h-4" aria-hidden="true" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>
      </header>

      <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 py-4 sm:py-6 space-y-5">
        {isDeactivated && (
          <div className="bg-rose-50 border border-[#6B1724]/30 text-[#6B1724] rounded-xl px-4 py-3.5 text-xs sm:text-sm font-semibold space-y-1">
            <p className="inline-flex items-center gap-1.5 font-bold">
              <ShieldAlert className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Cuenta de mandadero suspendida por Seguridad ATENNTO</span>
            </p>
            <p className="font-normal">
              No podrás ponerte en servicio ni aceptar nuevos mandados hasta
              regularizar tu situación en la Torre de Control.
              {courier.securityReviewNote
                ? ` Motivo: ${courier.securityReviewNote}`
                : ''}
            </p>
          </div>
        )}
        {isRejected && (
          <div className="bg-rose-50 border border-[#6B1724]/30 text-[#6B1724] rounded-xl px-4 py-3.5 text-xs sm:text-sm font-semibold space-y-1">
            <p className="inline-flex items-center gap-1.5 font-bold">
              <ShieldAlert className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Postulación no aprobada</span>
            </p>
            <p className="font-normal">
              Tu postulación no superó la auditoría documental o de
              antecedentes. Acércate a nuestro punto físico en Cisneros para
              más información.
              {courier.securityReviewNote
                ? ` Observación: ${courier.securityReviewNote}`
                : ''}
            </p>
          </div>
        )}
        {isPendingApproval && !isDeactivated && !isRejected && (
          <div
            role="status"
            className="bg-amber-50 border border-amber-300 text-amber-900 rounded-xl px-4 py-3.5 text-xs sm:text-sm space-y-1"
          >
            <p className="font-bold inline-flex items-center gap-1.5">
              <Lock className="w-4 h-4 text-amber-800 shrink-0" aria-hidden="true" />
              <span>Cuenta en revisión de seguridad (Pendiente de aprobación)</span>
            </p>
            <p className="leading-relaxed">
              Tu perfil está en validación documental y de antecedentes por el
              equipo de ATENNTO. Mientras tanto, el botón En servicio, las
              recargas de cupo y los cortes de fletes permanecen bloqueados.
            </p>
          </div>
        )}

        {activeTab === 'mandados' && (
          <>
            {/* Barra compacta de estado operativo (sin empujar mandados hacia abajo) */}
            <div className="bg-white border border-slate-200 rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-2.5 text-xs">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <span className="inline-flex items-center gap-1 font-bold text-[#1D3557]">
                  <Award className="w-3.5 h-3.5 text-[#6B1724]" aria-hidden="true" />
                  <span>{trustConfig.label}</span>
                </span>
                <span className="text-slate-500 font-mono tabular-nums">
                  {activeTransport.label} · {activeTransport.avgSpeedKmh} km/h · ≤
                  {activeTransport.maxWeightKg} kg
                </span>
              </div>
              <button
                type="button"
                onClick={() => setActiveTab('cobertura')}
                className="text-xs font-semibold text-[#6B1724] hover:underline"
              >
                Cambiar vehículo o rutas
              </button>
            </div>

            {/* Control de ruta en tiempo real (Mis mandados aceptados) */}
            {myActiveMandados.length > 0 && (
              <section className="space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <h2 className="font-display text-lg font-bold text-[#1B4332]">
                    Mis Mandados en Ruta ({myActiveMandados.length})
                  </h2>

                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    {isOfflineMode && (
                      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-amber-50 border border-amber-300 text-amber-800 font-semibold">
                        <WifiOff className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Sin señal móvil · Usando coordenadas en caché</span>
                      </span>
                    )}
                    {shouldStreamGps ? (
                      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-emerald-50 border border-[#1B4332]/30 text-[#1B4332] font-semibold">
                        <Radio className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>
                          GPS activo en vivo
                          {typeof courier.lat === 'number' &&
                          typeof courier.lng === 'number'
                            ? ` · ${courier.lat.toFixed(5)}, ${courier.lng.toFixed(5)}`
                            : ''}
                          {courier.gpsAccuracy
                            ? ` (±${courier.gpsAccuracy}m)`
                            : ''}
                        </span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-slate-100 border border-slate-300 text-slate-600 font-semibold">
                        <LocateFixed className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>GPS suspendido (Fuera de servicio)</span>
                      </span>
                    )}
                  </div>
                </div>

                {gpsError && shouldStreamGps && (
                  <p className="text-xs font-semibold text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3.5 py-2">
                    {gpsError}
                  </p>
                )}

                {(offlineQueueNotice ||
                  offlineOtpQueue.some((q) => q.courierId === courier.id)) && (
                  <div
                    role="status"
                    className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs text-amber-950 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                  >
                    <div className="space-y-0.5">
                      <p className="font-bold text-[#1D3557]">
                        {offlineQueueNotice ||
                          'Sin señal: confirmación guardada en cola, se enviará al recuperar conexión'}
                      </p>
                      {offlineOtpQueue.filter((q) => q.courierId === courier.id)
                        .length > 0 && (
                        <p className="text-[11px] text-amber-900">
                          {
                            offlineOtpQueue.filter(
                              (q) => q.courierId === courier.id,
                            ).length
                          }{' '}
                          confirmación(es) OTP pendiente(s) de sincronización en
                          este dispositivo.
                        </p>
                      )}
                    </div>
                    {offlineOtpQueue.some((q) => q.courierId === courier.id) &&
                      !isOfflineMode && (
                        <button
                          type="button"
                          disabled={isFlushingOfflineQueue}
                          onClick={() => void flushOfflineOtpQueue()}
                          className="px-3 py-1.5 rounded-lg bg-[#1D3557] hover:bg-[#162944] disabled:opacity-60 text-white text-xs font-bold shrink-0"
                        >
                          {isFlushingOfflineQueue
                            ? 'Sincronizando...'
                            : 'Reintentar ahora'}
                        </button>
                      )}
                  </div>
                )}

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  {myActiveMandados.map((order) => {
                    const store = getStore(order.businessId);
                    const cachedRoute = offlineCache[order.id];
                    const currentStage = order.courierRouteStage ?? 'Pendiente';
                    const routeInfo = getBatchPocketsForOrder(order);
                    const fallbackStoreCoords = getBusinessCoordinates(store);
                    const storeCoords =
                      typeof cachedRoute?.storeLat === 'number' &&
                      typeof cachedRoute?.storeLng === 'number'
                        ? { lat: cachedRoute.storeLat, lng: cachedRoute.storeLng }
                        : fallbackStoreCoords;
                    const fallbackDeliveryCoords =
                      getOrderDeliveryCoordinates(order);
                    const deliveryCoords =
                      typeof cachedRoute?.deliveryLat === 'number' &&
                      typeof cachedRoute?.deliveryLng === 'number'
                        ? {
                            lat: cachedRoute.deliveryLat,
                            lng: cachedRoute.deliveryLng,
                          }
                        : fallbackDeliveryCoords;
                    const courierCoords =
                      typeof courier.lat === 'number' &&
                      typeof courier.lng === 'number'
                        ? { lat: courier.lat, lng: courier.lng }
                        : CISNEROS_CENTER_COORDS;
                    const tierConfig = getPackageTierConfig(
                      order.packageTier ?? cachedRoute?.packageTier,
                    );
                    const eta = estimateDeliveryEta({
                      courierCoords,
                      storeCoords,
                      deliveryCoords,
                      transportMode: courier.transportMode,
                      packageTier: tierConfig.id,
                    });
                    const shortLandmark =
                      order.shortReference || cachedRoute?.shortReference;
                    const isMapOpen = openRouteMaps[order.id] !== false;
                    const showOwnPin = Boolean(showCourierPinMap[order.id]);

                    return (
                      <article
                        key={order.id}
                        className="bg-white border-2 border-[#1B4332] rounded-xl p-5 space-y-4 shadow-sm"
                      >
                        <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3">
                          <div className="space-y-1">
                            <div className="flex flex-wrap items-center gap-2 text-xs">
                              <span className="font-mono font-bold px-2 py-0.5 rounded bg-[#1D3557] text-white">
                                {order.code}
                              </span>
                              <span className="px-2 py-0.5 rounded bg-emerald-50 border border-[#1B4332]/25 text-[#1B4332] font-bold">
                                {tierConfig.emoji} {tierConfig.label}
                              </span>
                              {cachedRoute && (
                                <span
                                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-100 border border-slate-200 text-slate-600 font-semibold text-[11px]"
                                  title="Coordenadas de recolección y entrega guardadas en caché local por si pierdes señal en vereda"
                                >
                                  <HardDrive
                                    className="w-3 h-3 text-[#1B4332]"
                                    aria-hidden="true"
                                  />
                                  <span>Caché offline lista</span>
                                </span>
                              )}
                            </div>
                            <h3 className="font-display text-base font-bold text-[#1A1D20]">
                              {order.itemName} (x{order.quantity})
                            </h3>
                            <p className="text-xs font-semibold text-[#1B4332] inline-flex items-center gap-1.5">
                              <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>
                                ~{eta.totalMin} min ({eta.pickupMin}m recogida +{' '}
                                {eta.deliveryMin}m entrega + {eta.waitMin}m
                                espera · {eta.totalKm} km a {eta.speedKmh} km/h)
                              </span>
                            </p>
                          </div>
                          <div className="text-right shrink-0">
                            <p className="text-[11px] text-slate-500">
                              Flete ganado
                            </p>
                            <p className="font-mono text-base font-bold text-[#1B4332] tabular-nums">
                              {formatCop(order.deliveryFee ?? 5000)}
                            </p>
                            <p className="text-[11px] font-semibold text-slate-500">
                              {currentStage}
                            </p>
                          </div>
                        </div>

                        {/* Referencia rural y dirección escrita destacada en tipografía grande y negrita */}
                        <div className="bg-[#FAF6F0] border-2 border-[#6B1724]/35 rounded-xl p-4 space-y-2">
                          <p className="text-[11px] font-bold uppercase tracking-wide text-[#6B1724]">
                            Referencia corta y punto de entrega
                          </p>
                          {shortLandmark && (
                            <p className="text-base sm:text-lg font-extrabold text-[#6B1724] leading-snug">
                              “{shortLandmark}”
                            </p>
                          )}
                          <p className="text-sm sm:text-base font-bold text-[#1A1D20] leading-snug">
                            {order.deliveryZone || 'Cisneros'} —{' '}
                            {order.customerAddress}
                          </p>
                          {order.notes && (
                            <p className="text-xs sm:text-sm font-semibold text-[#1D3557] bg-white border border-slate-200 rounded-lg px-3 py-2">
                              Nota clave: {order.notes}
                            </p>
                          )}
                          <p className="text-xs font-semibold text-slate-700">
                            Cliente: {order.customerName} ·{' '}
                            <span className="font-mono tabular-nums">
                              {order.customerPhone}
                            </span>
                          </p>
                        </div>

                        {(() => {
                          const breakdown = getOrderBreakdown(order);
                          const activeDoorTotal =
                            order.carrielBatchCode
                              ? (activeBatchDoorTotalByCode.get(
                                  order.carrielBatchCode,
                                ) ?? breakdown.totalDoorAmount)
                              : breakdown.totalDoorAmount;
                          const isCash = order.paymentMethod === 'contra_entrega';
                          return (
                            <div className="space-y-2.5 text-xs text-slate-700 bg-[#F8F9FA] rounded-xl p-3.5 border border-slate-200">
                              <p className="flex items-start gap-2">
                                <Store
                                  className="w-4 h-4 text-[#6B1724] shrink-0 mt-0.5"
                                  aria-hidden="true"
                                />
                                <span>
                                  <strong>1. Recoger en comercio:</strong>{' '}
                                  {store?.nombre ??
                                    cachedRoute?.storeName ??
                                    'Comercio local'}{' '}
                                  (
                                  {store?.direccion ??
                                    cachedRoute?.storeAddress ??
                                    'Cisneros'}
                                  )
                                </span>
                              </p>

                              {/* Hoja de Cobro / Verificación en Destino */}
                              <div
                                className={`rounded-lg p-3 border space-y-1 ${
                                  isCash
                                    ? 'bg-amber-50/70 border-amber-300'
                                    : 'bg-emerald-50/70 border-[#1B4332]/30'
                                }`}
                              >
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <span className="font-bold text-[#1D3557]">
                                    {isCash
                                      ? '💵 Total a COBRAR en efectivo en puerta:'
                                      : '📲 Total a VERIFICAR en Nequi / Bancolombia:'}
                                  </span>
                                  <span className="font-mono text-base font-extrabold text-[#1B4332] tabular-nums">
                                    {formatCop(activeDoorTotal)}
                                  </span>
                                </div>
                                <p className="text-[11px] font-mono text-slate-600 tabular-nums">
                                  Productos (comercio):{' '}
                                  {formatCop(breakdown.productsSubtotal)} · Flete
                                  mandadero: {formatCop(breakdown.deliveryFee)} ·
                                  Conexión ATENNTO:{' '}
                                  {formatCop(breakdown.connectionFee)}
                                </p>
                                {isCash ? (
                                  order.cashGivenAmount &&
                                  order.cashGivenAmount > 0 ? (
                                    <p className="text-xs font-bold text-[#6B1724] pt-0.5">
                                      Cliente paga con{' '}
                                      {formatCop(order.cashGivenAmount)} →
                                      Alistar cambio:{' '}
                                      {formatCop(
                                        order.cashChangeAmount ??
                                          Math.max(
                                            0,
                                            order.cashGivenAmount -
                                              breakdown.totalDoorAmount,
                                          ),
                                      )}
                                    </p>
                                  ) : (
                                    <p className="text-[11px] font-semibold text-amber-900">
                                      Pago en efectivo exacto contra entrega.
                                    </p>
                                  )
                                ) : (
                                  <p className="text-[11px] font-semibold text-[#1B4332]">
                                    {PAYMENT_METHOD_LABELS[order.paymentMethod]} ·
                                    Solicitar comprobante al entregar.
                                  </p>
                                )}
                              </div>
                            </div>
                          );
                        })()}

                        {/* Asistente de navegación activa: Ruta a Recogida y Ruta a Entrega (Google Maps + Waze) */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          <div className="rounded-xl border border-[#6B1724]/25 bg-rose-50/40 p-2.5 space-y-2">
                            <p className="text-[11px] font-bold text-[#6B1724] flex items-center gap-1">
                              <Store className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>Punto 1 · Recolección (Comercio)</span>
                            </p>
                            <div className="grid grid-cols-3 gap-1.5">
                              <a
                                href={buildGoogleMapsDirectionsUrl(
                                  storeCoords.lat,
                                  storeCoords.lng,
                                )}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="col-span-2 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-[#6B1724] hover:bg-[#58121D] text-white text-xs font-bold transition-colors min-h-[40px]"
                              >
                                <span>📍 Ruta a Recogida</span>
                                <ExternalLink
                                  className="w-3.5 h-3.5 shrink-0"
                                  aria-hidden="true"
                                />
                              </a>
                              <a
                                href={buildWazeDirectionsUrl(
                                  storeCoords.lat,
                                  storeCoords.lng,
                                )}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center justify-center gap-1 px-2 py-2 rounded-lg border border-[#6B1724]/40 bg-white hover:bg-rose-50 text-[#6B1724] text-xs font-bold transition-colors min-h-[40px]"
                              >
                                <span>Waze</span>
                              </a>
                            </div>
                          </div>

                          <div className="rounded-xl border border-[#1D3557]/25 bg-slate-50 p-2.5 space-y-2">
                            <p className="text-[11px] font-bold text-[#1D3557] flex items-center gap-1">
                              <MapPin className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>Punto 2 · Entrega (Cliente / Vereda)</span>
                            </p>
                            <div className="grid grid-cols-3 gap-1.5">
                              <a
                                href={buildGoogleMapsDirectionsUrl(
                                  deliveryCoords.lat,
                                  deliveryCoords.lng,
                                )}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="col-span-2 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-[#1D3557] hover:bg-[#162944] text-white text-xs font-bold transition-colors min-h-[40px]"
                              >
                                <span>🏁 Ruta a Entrega</span>
                                <ExternalLink
                                  className="w-3.5 h-3.5 shrink-0"
                                  aria-hidden="true"
                                />
                              </a>
                              <a
                                href={buildWazeDirectionsUrl(
                                  deliveryCoords.lat,
                                  deliveryCoords.lng,
                                )}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center justify-center gap-1 px-2 py-2 rounded-lg border border-[#1D3557]/40 bg-white hover:bg-slate-100 text-[#1D3557] text-xs font-bold transition-colors min-h-[40px]"
                              >
                                <span>Waze</span>
                              </a>
                            </div>
                            <p className="font-mono text-[10px] text-slate-500 tabular-nums">
                              Pin entrega: {deliveryCoords.lat.toFixed(5)},{' '}
                              {deliveryCoords.lng.toFixed(5)}
                              {offlineCache[order.id] ? ' · Guardado offline' : ''}
                            </p>
                          </div>
                        </div>

                        {/* Mapa interno OpenStreetMap enfocado en los 2 puntos clave (Recolección y Entrega) */}
                        <div className="space-y-2">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <button
                              type="button"
                              onClick={() =>
                                setOpenRouteMaps((prev) => ({
                                  ...prev,
                                  [order.id]: !isMapOpen,
                                }))
                              }
                              className="flex-1 inline-flex items-center justify-between gap-2 px-3 py-2 rounded-lg border border-slate-300 bg-[#F8F9FA] hover:bg-slate-100 text-xs font-bold text-[#1D3557]"
                            >
                              <span className="inline-flex items-center gap-1.5">
                                <MapIcon
                                  className="w-4 h-4 text-[#1B4332]"
                                  aria-hidden="true"
                                />
                                <span>
                                  Mapa 2 puntos (🏪 Recolección → 🏁 Entrega)
                                </span>
                              </span>
                              <span>
                                {isMapOpen ? 'Ocultar' : 'Abrir mapa'}
                              </span>
                            </button>

                            {isMapOpen && (
                              <button
                                type="button"
                                onClick={() =>
                                  setShowCourierPinMap((prev) => ({
                                    ...prev,
                                    [order.id]: !showOwnPin,
                                  }))
                                }
                                className={`px-2.5 py-2 rounded-lg border text-[11px] font-semibold transition-colors ${
                                  showOwnPin
                                    ? 'bg-[#1B4332] text-white border-[#1B4332]'
                                    : 'bg-white text-slate-600 border-slate-300 hover:bg-slate-50'
                                }`}
                              >
                                {showOwnPin ? 'Ocultar mi GPS' : '+ Mi GPS'}
                              </button>
                            )}
                          </div>

                          {isMapOpen && (
                            <LazyCourierRouteMap
                              courierCoords={courierCoords}
                              courierEmoji={activeTransport.emoji}
                              courierName={courier.nombre}
                              storeCoords={storeCoords}
                              storeName={
                                store?.nombre ??
                                cachedRoute?.storeName ??
                                'Comercio Cisneros'
                              }
                              deliveryCoords={deliveryCoords}
                              deliveryLabel={`${order.deliveryZone || 'Cisneros'} · ${shortLandmark || order.customerAddress}`}
                              showCourierPin={showOwnPin}
                            />
                          )}
                        </div>

                        {routeInfo.pockets.length > 0 && (
                          <div className="bg-[#FAF6F0] border border-[#8C4A27]/30 rounded-xl p-3.5 space-y-2.5">
                            <div className="flex items-center justify-between gap-2">
                              <p className="text-xs font-bold text-[#5C2E14]">
                                Hoja de Ruta por Bolsillos (Empaque y Reparto)
                              </p>
                              <span className="text-[11px] font-mono font-semibold text-slate-600">
                                {routeInfo.pockets.length} bolsillo(s)
                              </span>
                            </div>
                            <div className="space-y-2">
                              {routeInfo.pockets.map((p) => (
                                <div
                                  key={p.bolsilloId}
                                  className="bg-white border border-slate-200 rounded-lg p-2.5 text-xs space-y-1.5"
                                >
                                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                                    <span className="font-bold text-[#1D3557]">
                                      {p.bolsilloIcono} {p.bolsilloNombre}
                                    </span>
                                    <span className="text-[11px] font-semibold text-[#6B1724]">
                                      {p.categoriaCarga}
                                    </span>
                                  </div>
                                  <p className="text-[11px] text-[#1B4332] font-medium">
                                    Destino: {p.zonaLabel}
                                    {p.direccionDestino
                                      ? ` · ${p.direccionDestino}`
                                      : ''}
                                  </p>
                                  <ul className="text-[11px] text-slate-600 space-y-0.5 border-t border-slate-100 pt-1">
                                    {p.items.map((it, idx) => (
                                      <li key={`${p.bolsilloId}-${idx}`}>
                                        • {it.nombre} (x{it.cantidad}) —{' '}
                                        <span className="text-slate-500">
                                          {it.comercioNombre}
                                        </span>
                                      </li>
                                    ))}
                                  </ul>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}

                        {/* Control secuencial en tiempo real + Protocolo de Custodia OTP (PIN 4 dígitos) */}
                        <div className="space-y-3 pt-2 border-t border-slate-100">
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            {ROUTE_SEQUENCE.slice(0, 2).map((step, idx) => {
                              const currentIdx = ROUTE_SEQUENCE.findIndex(
                                (s) => s.stage === currentStage,
                              );
                              const isDone = idx <= currentIdx;
                              const isNext =
                                idx === currentIdx + 1 ||
                                (currentStage === 'Pendiente' && idx === 0);

                              return (
                                <button
                                  key={step.stage}
                                  type="button"
                                  disabled={!isNext && !isDone}
                                  onClick={() =>
                                    isNext &&
                                    handleAdvanceWithCacheCleanup(
                                      order.id,
                                      step.stage,
                                    )
                                  }
                                  className={`px-3 py-2.5 rounded-lg text-xs font-semibold border transition-colors min-h-[42px] ${
                                    isDone
                                      ? 'bg-[#1B4332] text-white border-[#1B4332]'
                                      : isNext
                                        ? 'bg-[#6B1724] hover:bg-[#58121D] text-white border-[#6B1724]'
                                        : 'bg-slate-50 text-slate-400 border-slate-200 cursor-not-allowed'
                                  }`}
                                >
                                  {isDone
                                    ? `✓ ${step.buttonLabel}`
                                    : step.buttonLabel}
                                </button>
                              );
                            })}
                          </div>

                          {/* Cierre protegido por PIN OTP de 4 dígitos y conciliación de efectivo */}
                          {(() => {
                            const breakdown = getOrderBreakdown(order);
                            const isCashOnDelivery =
                              !order.paidOnline &&
                              (!order.paymentMethod ||
                                order.paymentMethod === 'contra_entrega' ||
                                String(order.paymentMethod) === 'efectivo');
                            const enteredPin = otpInputs[order.id] ?? '';
                            const enteredCashRaw = cashInputs[order.id] ?? '';
                            const parsedCash =
                              enteredCashRaw.trim().length > 0
                                ? Number(enteredCashRaw.replace(/\D/g, ''))
                                : NaN;
                            const isSubmitting = Boolean(
                              submittingOrderIds[order.id],
                            );
                            const pinError = otpErrors[order.id];
                            const isPinFormatReady = /^\d{4}$/.test(enteredPin);
                            const isCashFormatReady =
                              !isCashOnDelivery ||
                              (Number.isFinite(parsedCash) && parsedCash > 0);
                            const canSubmitDelivery =
                              currentStage === 'En camino' &&
                              isPinFormatReady &&
                              isCashFormatReady &&
                              !isSubmitting;

                            return (
                              <div className="rounded-xl border border-[#1D3557]/25 bg-[#F8F9FA] p-3.5 space-y-2.5">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <p className="text-xs font-bold text-[#1D3557] inline-flex items-center gap-1.5">
                                    <Lock
                                      className="w-3.5 h-3.5 text-[#6B1724]"
                                      aria-hidden="true"
                                    />
                                    <span>
                                      Protocolo de Custodia OTP · Cierre en puerta
                                    </span>
                                  </p>
                                  <span className="text-[11px] font-semibold text-slate-500">
                                    {currentStage === 'En camino'
                                      ? isCashOnDelivery
                                        ? 'Pide el PIN al cliente y confirma efectivo recaudado'
                                        : 'Pide el PIN al cliente al entregar'
                                      : 'Marca "En camino" antes de cerrar'}
                                  </span>
                                </div>

                                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                                  <div className="sm:w-44">
                                    <label
                                      htmlFor={`otp-pin-${order.id}`}
                                      className="sr-only"
                                    >
                                      PIN de Entrega de 4 dígitos
                                    </label>
                                    <input
                                      id={`otp-pin-${order.id}`}
                                      type="text"
                                      inputMode="numeric"
                                      maxLength={4}
                                      value={enteredPin}
                                      disabled={
                                        currentStage !== 'En camino' ||
                                        isSubmitting
                                      }
                                      onChange={(e) => {
                                        const digits = e.target.value
                                          .replace(/\D/g, '')
                                          .slice(0, 4);
                                        setOtpInputs((prev) => ({
                                          ...prev,
                                          [order.id]: digits,
                                        }));
                                        if (otpErrors[order.id]) {
                                          setOtpErrors((prev) => {
                                            const next = { ...prev };
                                            delete next[order.id];
                                            return next;
                                          });
                                        }
                                      }}
                                      placeholder="PIN de 4 dígitos"
                                      className="w-full px-3 py-2.5 rounded-lg border border-slate-300 bg-white text-center font-mono text-sm font-bold tracking-[0.25em] text-[#1D3557] tabular-nums disabled:bg-slate-100 disabled:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#1D3557]/25 focus:border-[#1D3557]"
                                    />
                                  </div>

                                  {isCashOnDelivery && (
                                    <div className="sm:w-48">
                                      <label
                                        htmlFor={`cash-collected-${order.id}`}
                                        className="sr-only"
                                      >
                                        Efectivo recaudado en COP
                                      </label>
                                      <input
                                        id={`cash-collected-${order.id}`}
                                        type="text"
                                        inputMode="numeric"
                                        value={enteredCashRaw}
                                        disabled={
                                          currentStage !== 'En camino' ||
                                          isSubmitting
                                        }
                                        onChange={(e) => {
                                          const digits = e.target.value.replace(
                                            /\D/g,
                                            '',
                                          );
                                          setCashInputs((prev) => ({
                                            ...prev,
                                            [order.id]: digits,
                                          }));
                                          if (otpErrors[order.id]) {
                                            setOtpErrors((prev) => {
                                              const next = { ...prev };
                                              delete next[order.id];
                                              return next;
                                            });
                                          }
                                        }}
                                        placeholder={`Efectivo (${
                                          order.carrielBatchCode
                                            ? (activeBatchDoorTotalByCode.get(
                                                order.carrielBatchCode,
                                              ) ?? breakdown.totalDoorAmount)
                                            : breakdown.totalDoorAmount
                                        })`}
                                        className="w-full px-3 py-2.5 rounded-lg border border-slate-300 bg-white font-mono text-sm font-bold text-[#1B4332] tabular-nums disabled:bg-slate-100 disabled:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#1B4332]/25 focus:border-[#1B4332]"
                                      />
                                    </div>
                                  )}

                                  <button
                                    type="button"
                                    disabled={!canSubmitDelivery}
                                    onClick={() =>
                                      void handleAdvanceWithCacheCleanup(
                                        order.id,
                                        'Entregado',
                                        enteredPin,
                                        isCashOnDelivery
                                          ? parsedCash
                                          : undefined,
                                      )
                                    }
                                    className={`flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg text-xs sm:text-sm font-bold border transition-colors min-h-[44px] ${
                                      canSubmitDelivery
                                        ? 'bg-[#1B4332] hover:bg-[#143325] text-white border-[#1B4332]'
                                        : 'bg-slate-100 text-slate-400 border-slate-200 cursor-not-allowed'
                                    }`}
                                  >
                                    {canSubmitDelivery ? (
                                      <CheckCircle2
                                        className="w-4 h-4 shrink-0"
                                        aria-hidden="true"
                                      />
                                    ) : (
                                      <Lock
                                        className="w-3.5 h-3.5 shrink-0"
                                        aria-hidden="true"
                                      />
                                    )}
                                    <span>
                                      {isSubmitting
                                        ? 'Validando en servidor...'
                                        : 'Marcar como Entregado y Cobrado'}
                                    </span>
                                  </button>
                                </div>

                                {pinError && (
                                  <p
                                    role="alert"
                                    className="text-xs font-semibold text-[#6B1724] bg-rose-50 border border-[#6B1724]/25 rounded-lg px-3 py-2"
                                  >
                                    {pinError}
                                  </p>
                                )}
                              </div>
                            );
                          })()}
                        </div>
                      </article>
                    );
                  })}
                </div>
              </section>
            )}

            {/* Tablero de Mandados Disponibles (filtrado automáticamente por capacidad de carga) */}
            <section className="space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <h2 className="font-display text-lg font-bold text-[#1D3557]">
                    Mandados Aptos para {activeTransport.emoji}{' '}
                    {activeTransport.label} ({eligibleMandados.length})
                  </h2>
                  <p className="text-xs text-slate-500">
                    Se ocultan automáticamente cargas que superen la capacidad
                    de tu vehículo actual.
                  </p>
                </div>
                {!courier.inService && (
                  <p className="text-xs font-semibold text-[#6B1724]">
                    Activa tu interruptor “🟢 En servicio” arriba para aceptar
                    mandados.
                  </p>
                )}
              </div>

              {eligibleMandados.length === 0 ? (
                <div className="bg-white border border-slate-200 rounded-xl p-8 text-center space-y-2">
                  <Package
                    className="w-8 h-8 text-slate-400 mx-auto"
                    aria-hidden="true"
                  />
                  <p className="text-sm font-bold text-[#1D3557]">
                    No hay mandados libres compatibles con{' '}
                    {activeTransport.label} en este momento
                  </p>
                  <p className="text-xs text-slate-500">
                    {blockedMandados.length > 0
                      ? `Hay ${blockedMandados.length} mandado(s) bloqueado(s) por volumen/peso. Si dispones de moto, motocarro, mula o campero, cambia tu vehículo arriba.`
                      : 'Cuando un cliente confirme un pedido desde El Carriel en Cisneros o sus veredas, aparecerá aquí al instante.'}
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {eligibleMandados.map((order) => {
                    const store = getStore(order.businessId);
                    const fee = order.deliveryFee ?? 5000;
                    const routeInfo = getBatchPocketsForOrder(order);
                    const tierConfig = getPackageTierConfig(order.packageTier);
                    const storeCoords = getBusinessCoordinates(store);
                    const deliveryCoords = getOrderDeliveryCoordinates(order);
                    const courierCoords =
                      typeof courier.lat === 'number' &&
                      typeof courier.lng === 'number'
                        ? { lat: courier.lat, lng: courier.lng }
                        : CISNEROS_CENTER_COORDS;
                    const eta = estimateDeliveryEta({
                      courierCoords,
                      storeCoords,
                      deliveryCoords,
                      transportMode: courier.transportMode,
                      packageTier: tierConfig.id,
                    });

                    return (
                      <article
                        key={order.id}
                        className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between space-y-4"
                      >
                        <div className="space-y-3">
                          <div className="flex items-start justify-between gap-3">
                            <div className="space-y-1">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="font-mono text-xs font-bold text-[#6B1724]">
                                  {order.code}
                                  {order.carrielBatchCode
                                    ? ` · Carriel ${order.carrielBatchCode}`
                                    : ''}{' '}
                                  · {order.createdAt}
                                </span>
                                <span className="px-2 py-0.5 rounded bg-emerald-50 border border-[#1B4332]/20 text-[11px] font-bold text-[#1B4332]">
                                  {tierConfig.emoji} {tierConfig.label} (
                                  {tierConfig.weightRange})
                                </span>
                              </div>
                              <h3 className="font-display text-base font-bold text-[#1D3557]">
                                {order.deliveryZone ||
                                  'Casco urbano de Cisneros'}
                              </h3>
                              <p className="text-[11px] font-semibold text-[#1B4332] inline-flex items-center gap-1">
                                <Clock
                                  className="w-3.5 h-3.5"
                                  aria-hidden="true"
                                />
                                <span>
                                  ~{eta.totalMin} min ({eta.pickupMin}m recog. +{' '}
                                  {eta.deliveryMin}m entrega + {eta.waitMin}m
                                  espera · {eta.totalKm} km)
                                </span>
                              </p>
                            </div>
                            <div className="text-right shrink-0">
                              <span className="block text-[11px] text-slate-500">
                                Tarifa dinámica
                              </span>
                              <span className="font-mono text-base font-bold text-[#1B4332] tabular-nums">
                                {formatCop(fee)}
                              </span>
                            </div>
                          </div>

                          {(() => {
                            const breakdown = getOrderBreakdown(order);
                            const isCash =
                              order.paymentMethod === 'contra_entrega';
                            return (
                              <div className="space-y-2 text-xs text-slate-700 bg-[#F8F9FA] rounded-lg p-3 border border-slate-200">
                                <p>
                                  <strong>1. Recogida:</strong>{' '}
                                  {store?.nombre ?? 'Comercio Cisneros'} (
                                  {store?.direccion ?? 'Centro'})
                                </p>
                                <p>
                                  <strong>2. Destino:</strong>{' '}
                                  {order.customerAddress}
                                </p>
                                {order.shortReference && (
                                  <p className="text-[#6B1724] font-bold">
                                    Referencia: “{order.shortReference}”
                                  </p>
                                )}
                                <p>
                                  <strong>Carga:</strong>{' '}
                                  {order.cargoType ||
                                    `${order.itemName} (x${order.quantity})`}
                                </p>
                                <div className="pt-1.5 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2">
                                  <span className="font-bold text-[#1D3557]">
                                    {isCash
                                      ? '💵 Cobrar en efectivo:'
                                      : '📲 Verificar Nequi / Bancolombia:'}
                                  </span>
                                  <span className="font-mono font-extrabold text-[#1B4332] tabular-nums">
                                    {formatCop(breakdown.totalDoorAmount)}
                                  </span>
                                </div>
                                {isCash &&
                                  order.cashGivenAmount &&
                                  order.cashGivenAmount > 0 && (
                                    <p className="text-[11px] font-bold text-[#6B1724]">
                                      Paga con {formatCop(order.cashGivenAmount)}{' '}
                                      · Cambio:{' '}
                                      {formatCop(
                                        order.cashChangeAmount ??
                                          Math.max(
                                            0,
                                            order.cashGivenAmount -
                                              breakdown.totalDoorAmount,
                                          ),
                                      )}
                                    </p>
                                  )}
                              </div>
                            );
                          })()}

                          {routeInfo.pockets.length > 0 && (
                            <div className="bg-[#FAF6F0] border border-[#8C4A27]/25 rounded-lg p-3 space-y-1.5">
                              <p className="text-[11px] font-bold text-[#5C2E14]">
                                Bolsillos a empacar ({routeInfo.pockets.length})
                              </p>
                              {routeInfo.pockets.map((p) => (
                                <div
                                  key={p.bolsilloId}
                                  className="text-[11px] text-slate-700 bg-white border border-slate-200 rounded px-2.5 py-1.5"
                                >
                                  <div className="flex items-center justify-between gap-2 font-semibold">
                                    <span className="text-[#1D3557]">
                                      {p.bolsilloIcono} {p.bolsilloNombre}
                                    </span>
                                    <span className="text-[#6B1724]">
                                      {p.categoriaCarga}
                                    </span>
                                  </div>
                                  <p className="text-slate-500 mt-0.5">
                                    {p.items
                                      .map(
                                        (it) =>
                                          `${it.nombre} (x${it.cantidad})`,
                                      )
                                      .join(', ')}{' '}
                                    → {p.zonaLabel}
                                  </p>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>

                        <div className="space-y-2">
                          <button
                            type="button"
                            disabled={!courier.inService || isServiceBlocked}
                            onClick={() => handleAcceptWithOfflineCache(order)}
                            className={`w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg text-sm font-semibold transition-colors min-h-[44px] ${
                              courier.inService && !isServiceBlocked
                                ? 'bg-[#1B4332] hover:bg-[#2D6A4F] text-white'
                                : 'bg-slate-100 text-slate-400 cursor-not-allowed'
                            }`}
                          >
                            <Truck className="w-4 h-4" aria-hidden="true" />
                            <span>
                              {isPendingApproval
                                ? 'Cuenta en validación de seguridad'
                                : isRejected
                                  ? 'Postulación rechazada'
                                  : isDeactivated
                                    ? 'Cuenta suspendida'
                                    : 'Aceptar y guardar ruta offline'}
                            </span>
                          </button>

                          {routeInfo.siblingUnassignedIds.length > 1 && (
                            <button
                              type="button"
                              disabled={!courier.inService || isServiceBlocked}
                              onClick={() => {
                                routeInfo.siblingUnassignedIds.forEach((id) => {
                                  const sibling = orders.find(
                                    (o) => o.id === id,
                                  );
                                  if (sibling) {
                                    handleAcceptWithOfflineCache(sibling);
                                  }
                                });
                              }}
                              className="w-full px-3 py-2 rounded-lg border border-[#1D3557] text-[#1D3557] hover:bg-slate-50 disabled:opacity-40 text-xs font-bold transition-colors"
                            >
                              Aceptar ruta completa del Carriel (
                              {routeInfo.siblingUnassignedIds.length} paradas)
                            </button>
                          )}
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}

              {/* Resumen informativo de mandados filtrados/bloqueados por vehículo o nivel de confianza */}
              {blockedMandados.length > 0 && (
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5">
                      <ShieldAlert
                        className="w-4 h-4 text-[#6B1724] shrink-0"
                        aria-hidden="true"
                      />
                      <span>
                        {blockedMandados.length} mandado(s) bloqueado(s) por
                        capacidad de{' '}
                        <strong>
                          {activeTransport.emoji} {activeTransport.label}
                        </strong>{' '}
                        o por tu rango actual (
                        <strong>{trustConfig.label}</strong>)
                      </span>
                    </p>
                    <button
                      type="button"
                      onClick={() => setShowBlockedOrders((prev) => !prev)}
                      className="text-xs font-bold text-[#1D3557] hover:underline"
                    >
                      {showBlockedOrders ? 'Ocultar detalle' : 'Ver detalle'}
                    </button>
                  </div>

                  {showBlockedOrders && (
                    <div className="space-y-2 pt-1 border-t border-slate-200">
                      {blockedMandados.map(({ order, reason }) => {
                        const tier = getPackageTierConfig(order.packageTier);
                        return (
                          <div
                            key={order.id}
                            className="bg-white border border-slate-200 rounded-lg px-3 py-2 flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 text-xs opacity-80"
                          >
                            <div>
                              <span className="font-mono font-bold text-slate-700">
                                {order.code}
                              </span>{' '}
                              ·{' '}
                              <span className="font-semibold text-[#1D3557]">
                                {tier.emoji} {tier.label} ({tier.weightRange})
                              </span>{' '}
                              · {order.deliveryZone || 'Cisneros'}
                              <p className="text-[11px] text-[#6B1724] mt-0.5">
                                {reason}
                              </p>
                            </div>
                            <span className="font-mono font-bold text-slate-600 tabular-nums shrink-0">
                              {formatCop(order.deliveryFee ?? 5000)}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </section>

            {/* Historial de entregas completadas */}
            {myCompletedMandados.length > 0 && (
              <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
                <h3 className="font-display text-base font-bold text-[#1D3557]">
                  Entregas completadas ({myCompletedMandados.length})
                </h3>
                <div className="divide-y divide-slate-100 text-xs sm:text-sm">
                  {myCompletedMandados.map((o) => (
                    <div
                      key={o.id}
                      className="py-2.5 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <p className="font-bold text-[#1D3557] truncate">
                          {o.code} · {o.deliveryZone || 'Cisneros'} —{' '}
                          {o.customerName}
                        </p>
                        <p className="text-xs text-slate-500">
                          {o.customerConfirmed || o.paidOnDelivery
                            ? 'Entregado y Pagado en destino · Flete liquidado'
                            : 'Entregado · Confirmación pendiente'}
                        </p>
                      </div>
                      <span className="font-mono font-bold text-[#1B4332] tabular-nums shrink-0">
                        {formatCop(o.deliveryFee ?? 5000)}
                      </span>
                    </div>
                  ))}
                </div>
              </section>
            )}
          </>
        )}

        {activeTab === 'billetera' && (
          <div className="space-y-5">
            {/* Resumen de fletes del mandadero (Liquidación Directa Contra Entrega) */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-1">
                <p className="text-xs font-semibold text-amber-800">
                  Fletes en Ruta (Contra Entrega)
                </p>
                <p className="font-mono text-2xl font-bold text-[#1D3557] tabular-nums">
                  {formatCop(freightInEscrow)}
                </p>
                <p className="text-xs text-slate-500">
                  Despachos activos por cobrar al entregar en destino.
                </p>
              </div>

              <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-2">
                <p className="text-xs font-semibold text-[#1B4332]">
                  Fletes Entregados y Liquidables
                </p>
                <p className="font-mono text-2xl font-bold text-[#1B4332] tabular-nums">
                  {formatCop(availableToCashOut)}
                </p>
                <button
                  type="button"
                  disabled={
                    isServiceBlocked ||
                    availableToCashOut <= 0 ||
                    isSubmittingPayout
                  }
                  onClick={handlePayoutClick}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors min-h-[42px] ${
                    isServiceBlocked ||
                    availableToCashOut <= 0 ||
                    isSubmittingPayout
                      ? 'bg-slate-100 text-slate-400 border border-slate-200 cursor-not-allowed'
                      : 'bg-[#1B4332] hover:bg-[#2D6A4F] text-white'
                  }`}
                >
                  {isServiceBlocked ? (
                    <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                  ) : (
                    <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
                  )}
                  <span>
                    {isSubmittingPayout
                      ? 'Registrando corte...'
                      : 'Registrar corte de fletes'}
                  </span>
                </button>
                {(isServiceBlocked || availableToCashOut <= 0) && (
                  <p className="text-[11px] text-slate-500">
                    {isServiceBlocked
                      ? 'Disponible al aprobar tu cuenta.'
                      : 'Completa entregas para acumular saldo liquidable.'}
                  </p>
                )}
              </div>

              <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-1">
                <p className="text-xs font-semibold text-[#6B1724]">
                  Cortes Registrados
                </p>
                <p className="font-mono text-2xl font-bold text-[#1D3557] tabular-nums">
                  {formatCop(totalCashedOut)}
                </p>
                <p className="text-xs text-slate-500">
                  Fletes liquidados directamente en tus rutas.
                </p>
              </div>
            </div>

            {/* Recarga de Cupo de Trabajo vía Wompi (bloqueada en pending_review) */}
            {onRechargeCourierCredit && (
              <div className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="space-y-1">
                    <p className="text-xs font-semibold text-[#1B4332]">
                      Cupo Operativo de Trabajo · Red Aquí Fue
                    </p>
                    <div className="flex items-baseline gap-3">
                      <span className="font-mono text-2xl font-bold text-[#1D3557] tabular-nums">
                        {formatCop(courier.operationalCreditBalance ?? 0)}
                      </span>
                      <span className="text-xs text-slate-500">
                        Saldo disponible para recibir despachos
                      </span>
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={isServiceBlocked}
                    onClick={() => setRechargeOpen((prev) => !prev)}
                    className={`inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg text-xs sm:text-sm font-bold transition-colors whitespace-nowrap min-h-[44px] ${
                      isServiceBlocked
                        ? 'bg-slate-100 text-slate-400 border border-slate-200 cursor-not-allowed'
                        : 'bg-[#6B1724] hover:bg-[#58121D] text-white'
                    }`}
                  >
                    {isServiceBlocked ? (
                      <Lock className="w-4 h-4 shrink-0" aria-hidden="true" />
                    ) : (
                      <Zap className="w-4 h-4 shrink-0" aria-hidden="true" />
                    )}
                    <span>Recargar Cupo de Trabajo</span>
                  </button>
                </div>

                {isServiceBlocked && (
                  <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 flex items-center gap-2">
                    <Lock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>
                      Podrás recargar cupo en cuanto tu cuenta sea aprobada por
                      Seguridad ATENNTO.
                    </span>
                  </p>
                )}

                {!isServiceBlocked && rechargeOpen && (
                  <div className="pt-4 border-t border-slate-200 space-y-3">
                    <p className="text-xs font-semibold text-[#1D3557]">
                      Selecciona el monto a recargar en línea vía Wompi (Nequi,
                      PSE o Tarjeta):
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {COURIER_RECHARGE_PRESETS.map((amt) => {
                        const isSelected = selectedRechargeAmount === amt;
                        return (
                          <button
                            key={amt}
                            type="button"
                            onClick={() => setSelectedRechargeAmount(amt)}
                            className={`px-4 py-2.5 rounded-lg font-mono text-xs sm:text-sm font-bold border transition-colors min-h-[44px] ${
                              isSelected
                                ? 'bg-[#1D3557] text-white border-[#1D3557]'
                                : 'bg-[#F8FAFC] text-[#1D3557] border-slate-300 hover:bg-slate-100'
                            }`}
                          >
                            {formatCop(amt)}
                          </button>
                        );
                      })}
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                      <p className="text-[11px] text-slate-600">
                        Tu saldo operativo se acredita tras la validación
                        bancaria en Wompi.
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          onRechargeCourierCredit(
                            courier.id,
                            selectedRechargeAmount,
                          );
                          setRechargeOpen(false);
                        }}
                        className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-[#1B4332] hover:bg-[#143325] text-white text-xs sm:text-sm font-bold transition-colors min-h-[44px]"
                      >
                        <CreditCard className="w-4 h-4 shrink-0" aria-hidden="true" />
                        <span>
                          Pagar {formatCop(selectedRechargeAmount)} con Wompi
                        </span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            {walletNotice && (
              <div className="bg-emerald-50 border border-[#1B4332]/30 text-[#1B4332] rounded-xl px-4 py-3 text-xs sm:text-sm font-semibold flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{walletNotice}</span>
              </div>
            )}

            {/* Cuenta de dispersión del mandadero (identidad bloqueada para evitar desvío a terceros) */}
            <form
              onSubmit={handleSavePayoutAccount}
              className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-4"
            >
              <div className="space-y-1">
                <h2 className="font-display text-lg font-bold text-[#1D3557]">
                  Cuenta de Dispersión de Fletes
                </h2>
                <p className="text-xs text-slate-500">
                  Por seguridad, el titular y la cédula se vinculan de forma
                  inmutable a tu registro verificado.
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-[#1D3557]">
                    Billetera / Banco
                  </label>
                  <select
                    value={bank}
                    onChange={(e) =>
                      setBank(e.target.value as CourierPayoutAccount['bank'])
                    }
                    className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm bg-white min-h-[44px]"
                  >
                    <option value="Nequi">Nequi</option>
                    <option value="Daviplata">Daviplata</option>
                    <option value="Bancolombia a la Mano">
                      Bancolombia a la Mano
                    </option>
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-[#1D3557]">
                    Número celular / cuenta
                  </label>
                  <input
                    type="tel"
                    value={accountNumber}
                    onChange={(e) => setAccountNumber(e.target.value)}
                    placeholder="312 740 8815"
                    className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm min-h-[44px]"
                  />
                </div>
                <div className="space-y-1">
                  <label className="inline-flex items-center gap-1 text-xs font-semibold text-[#1D3557]">
                    <Lock className="w-3 h-3 text-slate-400" aria-hidden="true" />
                    <span>Titular verificado</span>
                  </label>
                  <input
                    type="text"
                    value={verifiedHolderName}
                    readOnly
                    aria-readonly="true"
                    className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 bg-slate-100 text-slate-600 text-sm cursor-not-allowed min-h-[44px]"
                  />
                </div>
                <div className="space-y-1">
                  <label className="inline-flex items-center gap-1 text-xs font-semibold text-[#1D3557]">
                    <Lock className="w-3 h-3 text-slate-400" aria-hidden="true" />
                    <span>Cédula verificada</span>
                  </label>
                  <input
                    type="text"
                    value={verifiedDocumentId}
                    readOnly
                    aria-readonly="true"
                    className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 bg-slate-100 text-slate-600 font-mono text-sm cursor-not-allowed min-h-[44px]"
                  />
                </div>
              </div>
              <button
                type="submit"
                className="px-5 py-2.5 rounded-lg bg-[#1D3557] hover:bg-[#162944] text-white text-sm font-semibold min-h-[44px]"
              >
                Guardar cuenta de cobro
              </button>
            </form>

            {/* Historial financiero del mandadero */}
            <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
              <h3 className="font-display text-base font-bold text-[#1D3557]">
                Movimientos de fletes ({myTx.length})
              </h3>
              {myTx.length === 0 ? (
                <p className="text-xs text-slate-500">
                  Acepta un mandado y completa la entrega para ver tus fletes aquí.
                </p>
              ) : (
                <div className="divide-y divide-slate-100 text-xs sm:text-sm">
                  {myTx.map((tx) => (
                    <div
                      key={tx.id}
                      className="py-2.5 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <p className="font-semibold text-[#1A1D20] truncate">
                          {tx.concept}
                        </p>
                        <p className="text-xs text-slate-500">
                          {tx.status} · {tx.createdAt}
                        </p>
                      </div>
                      <span className="font-mono font-bold text-[#1B4332] tabular-nums shrink-0">
                        {formatCop(tx.amount)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        )}

        {activeTab === 'cobertura' && (
          <div className="space-y-5">
            {/* Control estricto de vehículos aprobados (anti-evasión RUNT/SOAT) */}
            <section className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <h2 className="font-display text-lg font-bold text-[#1D3557]">
                    Vehículo o Medio de Transporte Activo
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-600">
                    Puedes alternar libremente entre medios no motorizados y tus
                    vehículos motorizados ya aprobados por Seguridad ATENNTO.
                  </p>
                </div>
                <span className="text-xs font-mono font-semibold text-[#1B4332] bg-emerald-50 border border-[#1B4332]/20 px-2.5 py-1 rounded-lg self-start sm:self-center tabular-nums">
                  {activeTransport.avgSpeedKmh} km/h · Máx.{' '}
                  {activeTransport.maxWeightKg} kg
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {TRANSPORT_MODES.map((mode) => {
                  const selected = courier.transportMode === mode.id;
                  const needsApproval =
                    isMotorizedTransportMode(mode.id) &&
                    !approvedVehicles.includes(mode.id);
                  return (
                    <button
                      key={mode.id}
                      type="button"
                      onClick={() => handleSelectTransport(mode.id)}
                      className={`p-3 rounded-xl border text-left transition-all min-h-[82px] ${
                        selected
                          ? 'bg-[#1B4332] text-white border-[#1B4332] shadow-sm'
                          : needsApproval
                            ? 'bg-slate-50 text-slate-700 border-slate-200 hover:border-amber-400'
                            : 'bg-[#F8FAFC] text-[#1D3557] border-slate-200 hover:border-[#1B4332]/50'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1 mb-1">
                        <span className="text-xs font-bold leading-tight">
                          {mode.label}
                        </span>
                        {needsApproval ? (
                          <Lock
                            className="w-3.5 h-3.5 text-amber-600 shrink-0"
                            aria-hidden="true"
                          />
                        ) : selected ? (
                          <CheckCircle2
                            className="w-3.5 h-3.5 text-emerald-200 shrink-0"
                            aria-hidden="true"
                          />
                        ) : null}
                      </div>
                      <span
                        className={`block text-[11px] font-mono tabular-nums ${
                          selected ? 'text-emerald-100' : 'text-slate-500'
                        }`}
                      >
                        {mode.avgSpeedKmh} km/h · ≤{mode.maxWeightKg} kg
                      </span>
                      {needsApproval && (
                        <span className="block text-[10px] font-semibold text-amber-700 mt-1">
                          Requiere RUNT / SOAT
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              {courier.pendingVehicleUpgrade && (
                <div className="bg-amber-50 border border-amber-200 text-amber-900 rounded-xl px-4 py-3 text-xs flex items-start gap-2">
                  <Clock className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                  <div>
                    <p className="font-bold">
                      Solicitud de habilitación en revisión:{' '}
                      {TRANSPORT_MODES.find(
                        (m) => m.id === courier.pendingVehicleUpgrade?.mode,
                      )?.label ?? courier.pendingVehicleUpgrade.mode}{' '}
                      (Placa {courier.pendingVehicleUpgrade.plate})
                    </p>
                    <p className="text-amber-800 mt-0.5">
                      SOAT vigente hasta {courier.pendingVehicleUpgrade.soatExpiry}.
                      Te notificaremos cuando Torre de Control confirme el RUNT.
                    </p>
                  </div>
                </div>
              )}

              {upgradeNotice && (
                <div className="bg-emerald-50 border border-[#1B4332]/30 text-[#1B4332] rounded-xl px-4 py-3 text-xs font-semibold">
                  {upgradeNotice}
                </div>
              )}

              {vehicleUpgradeTarget && (
                <form
                  onSubmit={handleSubmitVehicleUpgrade}
                  className="bg-[#F8FAFC] border border-amber-300 rounded-xl p-4 space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-bold text-[#1D3557]">
                        Solicitar habilitación de{' '}
                        {TRANSPORT_MODES.find(
                          (m) => m.id === vehicleUpgradeTarget,
                        )?.label ?? vehicleUpgradeTarget}
                      </h3>
                      <p className="text-xs text-slate-600 mt-0.5">
                        Para operar vehículos motorizados debes registrar placa
                        y SOAT vigentes para auditoría en el RUNT.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setVehicleUpgradeTarget(null)}
                      className="text-xs font-semibold text-slate-500 hover:text-[#6B1724]"
                    >
                      Cancelar
                    </button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="space-y-1">
                      <label className="block text-xs font-semibold text-[#1D3557]">
                        Placa del vehículo
                      </label>
                      <input
                        type="text"
                        required
                        value={upgradePlate}
                        onChange={(e) =>
                          setUpgradePlate(e.target.value.toUpperCase())
                        }
                        placeholder="Ej. ABC12D"
                        className="w-full px-3 py-2.5 rounded-lg border border-slate-300 bg-white text-sm font-mono uppercase min-h-[44px]"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="block text-xs font-semibold text-[#1D3557]">
                        Vencimiento SOAT
                      </label>
                      <input
                        type="date"
                        required
                        value={upgradeSoatExpiry}
                        onChange={(e) => setUpgradeSoatExpiry(e.target.value)}
                        className="w-full px-3 py-2.5 rounded-lg border border-slate-300 bg-white text-sm min-h-[44px]"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="block text-xs font-semibold text-[#1D3557]">
                        Vencimiento Técnico-Mecánica (opcional)
                      </label>
                      <input
                        type="date"
                        value={upgradeRtmExpiry}
                        onChange={(e) => setUpgradeRtmExpiry(e.target.value)}
                        className="w-full px-3 py-2.5 rounded-lg border border-slate-300 bg-white text-sm min-h-[44px]"
                      />
                    </div>
                  </div>
                  <button
                    type="submit"
                    className="px-4 py-2.5 rounded-lg bg-[#6B1724] hover:bg-[#58121D] text-white text-xs sm:text-sm font-bold min-h-[44px]"
                  >
                    Enviar documentos a Seguridad ATENNTO
                  </button>
                </form>
              )}
            </section>

            {/* Cobertura de Rutas Urbanas y Veredales (con bloqueo N1/N2/N3) */}
            <div className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-4">
              <div className="space-y-1">
                <h2 className="font-display text-lg font-bold text-[#1D3557]">
                  Cobertura de Entrega en Cisneros y Veredas
                </h2>
                <p className="text-xs sm:text-sm text-slate-600">
                  Marca las rutas que cubres con tu transporte actual (
                  {activeTransport.label}).
                  {!trustConfig.allowsVeredas &&
                    ' Las rutas veredales se habilitan a partir del Nivel 2.'}
                </p>
              </div>

              {coverageNotice && (
                <div className="bg-amber-50 border border-amber-300 text-amber-900 rounded-xl px-4 py-3 text-xs font-semibold flex items-center gap-2">
                  <Lock className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{coverageNotice}</span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {CISNEROS_DELIVERY_ZONES.map((z) => {
                  const active = (courier.coverageZones ?? []).includes(z.label);
                  const veredalLocked =
                    !trustConfig.allowsVeredas && isOrderVeredal(z.label);
                  return (
                    <button
                      key={z.id}
                      type="button"
                      disabled={veredalLocked && !active}
                      onClick={() => handleToggleCoverage(z.label)}
                      className={`text-left p-4 rounded-xl border transition-all min-h-[88px] ${
                        veredalLocked && !active
                          ? 'bg-slate-50 border-slate-200 opacity-75 cursor-not-allowed'
                          : active
                            ? 'bg-emerald-50/70 border-2 border-[#1B4332]'
                            : 'bg-[#F8FAFC] border-slate-200 hover:border-slate-300'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-[#6B1724]">
                          {z.kind}
                        </span>
                        <span className="font-mono text-xs font-bold text-[#1B4332] tabular-nums">
                          {formatCop(z.fee)}
                        </span>
                      </div>
                      <p className="text-sm font-bold text-[#1D3557] mt-1">
                        {z.label}
                      </p>
                      <p className="text-[11px] text-slate-600 mt-1 inline-flex items-center gap-1">
                        {veredalLocked && !active ? (
                          <>
                            <Lock
                              className="w-3 h-3 text-amber-700 shrink-0"
                              aria-hidden="true"
                            />
                            <span className="text-amber-800 font-semibold">
                              Disponible desde Nivel 2
                            </span>
                          </>
                        ) : active ? (
                          <span className="text-[#1B4332] font-semibold">
                            Ruta activa en tu perfil
                          </span>
                        ) : (
                          'Tocar para activar'
                        )}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {activeTab === 'perfil' && (
          <div className="space-y-5">
            {/* Indicador de Escalonamiento de Confianza por Niveles */}
            <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
                    <span className="inline-flex items-center gap-1 font-bold text-[#1D3557] text-sm">
                      <Award className="w-4 h-4 text-[#6B1724]" aria-hidden="true" />
                      <span>{trustConfig.label}</span>
                    </span>
                    <span className="text-slate-500">· {trustConfig.subtitle}</span>
                  </div>
                  <p className="text-xs text-slate-600">
                    {trustConfig.summaryRule}
                  </p>
                  <p className="text-xs font-mono font-semibold text-[#1B4332] tabular-nums">
                    {completedDeliveriesCount} entrega(s) cerradas con OTP ·{' '}
                    {courier.reputationPoints ?? 0} pts reputación
                  </p>
                </div>

                {trustConfig.nextMilestoneDeliveries !== null ? (
                  <div className="md:w-64 space-y-1 shrink-0">
                    <div className="flex items-center justify-between text-[11px] font-semibold text-[#1D3557]">
                      <span>Progreso al siguiente nivel</span>
                      <span className="font-mono tabular-nums">
                        {Math.min(
                          completedDeliveriesCount,
                          trustConfig.nextMilestoneDeliveries,
                        )}{' '}
                        / {trustConfig.nextMilestoneDeliveries} pedidos
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-slate-100 overflow-hidden border border-slate-200">
                      <div
                        className="h-full bg-[#1B4332] transition-all"
                        style={{
                          width: `${Math.min(
                            100,
                            Math.round(
                              (completedDeliveriesCount /
                                trustConfig.nextMilestoneDeliveries) *
                                100,
                            ),
                          )}%`,
                        }}
                      />
                    </div>
                  </div>
                ) : (
                  <span className="text-xs font-bold text-[#1B4332] shrink-0">
                    Rango máximo de confianza alcanzado
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-2 border-t border-slate-100 text-xs">
                <div className="bg-[#F8FAFC] rounded-lg px-3 py-2.5 border border-slate-200/80">
                  <span className="text-[11px] text-slate-500 block">
                    Tope de valor en mercancía
                  </span>
                  <span className="font-mono font-bold text-[#1D3557] tabular-nums">
                    {trustConfig.maxMerchandiseValue !== null
                      ? `Hasta ${formatCop(trustConfig.maxMerchandiseValue)}`
                      : 'Sin tope (Alto valor)'}
                  </span>
                </div>
                <div className="bg-[#F8FAFC] rounded-lg px-3 py-2.5 border border-slate-200/80">
                  <span className="text-[11px] text-slate-500 block">
                    Rutas veredales
                  </span>
                  <span
                    className={`font-bold ${
                      trustConfig.allowsVeredas
                        ? 'text-[#1B4332]'
                        : 'text-amber-800'
                    }`}
                  >
                    {trustConfig.allowsVeredas
                      ? 'Habilitadas'
                      : 'Se desbloquean en Nivel 2'}
                  </span>
                </div>
                <div className="bg-[#F8FAFC] rounded-lg px-3 py-2.5 border border-slate-200/80">
                  <span className="text-[11px] text-slate-500 block">
                    Compras multitienda complejas
                  </span>
                  <span
                    className={`font-bold ${
                      trustConfig.allowsMultistore
                        ? 'text-[#1B4332]'
                        : 'text-amber-800'
                    }`}
                  >
                    {trustConfig.allowsMultistore
                      ? 'Habilitadas'
                      : 'Se desbloquean en Nivel 3'}
                  </span>
                </div>
              </div>
            </section>

            {/* Identidad verificada y vehículos habilitados */}
            <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
              <h2 className="font-display text-base font-bold text-[#1D3557]">
                Identidad y Vehículos Habilitados
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div className="bg-[#F8FAFC] border border-slate-200 rounded-lg p-3">
                  <span className="text-slate-500 block">Nombre completo</span>
                  <span className="font-bold text-[#1D3557]">
                    {courier.nombre}
                  </span>
                </div>
                <div className="bg-[#F8FAFC] border border-slate-200 rounded-lg p-3">
                  <span className="text-slate-500 block">Documento (Cédula)</span>
                  <span className="font-mono font-bold text-[#1D3557]">
                    {verifiedDocumentId}
                  </span>
                </div>
                <div className="bg-[#F8FAFC] border border-slate-200 rounded-lg p-3">
                  <span className="text-slate-500 block">Teléfono / WhatsApp</span>
                  <span className="font-mono font-bold text-[#1D3557]">
                    {courier.telefono}
                  </span>
                </div>
                <div className="bg-[#F8FAFC] border border-slate-200 rounded-lg p-3">
                  <span className="text-slate-500 block">
                    Medios autorizados en tu perfil
                  </span>
                  <span className="font-semibold text-[#1B4332]">
                    {approvedVehicles
                      .map(
                        (id) =>
                          TRANSPORT_MODES.find((m) => m.id === id)?.label ?? id,
                      )
                      .join(', ')}
                  </span>
                </div>
              </div>
            </section>

            {/* Alertas y notificaciones */}
            <PushNotificationBar
              role="courier"
              permission={pushNotifications.permission}
              enabled={pushNotifications.enabled}
              soundEnabled={pushNotifications.soundEnabled}
              quietHours={pushNotifications.quietHours}
              courierInService={courier.inService}
              feedbackMessage={pushNotifications.feedbackMessage}
              onEnable={pushNotifications.onEnable}
              onToggleEnabled={pushNotifications.onToggleEnabled}
              onToggleSound={pushNotifications.onToggleSound}
              onUpdateQuietHours={pushNotifications.onUpdateQuietHours}
              onSendTest={pushNotifications.onSendTest}
            />

            {/* Acciones de sesión (especialmente cómodas en móvil) */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={onBackToPublic}
                className="inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-white hover:bg-slate-50 border border-slate-300 text-sm font-semibold text-[#1D3557] min-h-[48px]"
              >
                <ArrowLeft className="w-4 h-4" aria-hidden="true" />
                <span>Volver al Portal Público</span>
              </button>
              <button
                type="button"
                onClick={onLogout}
                className="inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-rose-50 hover:bg-rose-100 border border-[#6B1724]/30 text-sm font-bold text-[#6B1724] min-h-[48px]"
              >
                <LogOut className="w-4 h-4" aria-hidden="true" />
                <span>Cerrar Sesión</span>
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Navegación Inferior Fija en Móvil (4 pestañas operativas) */}
      <nav
        aria-label="Navegación inferior del mandadero"
        className="md:hidden fixed bottom-0 inset-x-0 z-50 bg-white/95 backdrop-blur border-t border-slate-200 pb-safe"
      >
        <div className="grid grid-cols-4 h-16">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`relative flex flex-col items-center justify-center gap-1 text-[11px] font-semibold transition-colors ${
                  active ? 'text-[#6B1724]' : 'text-slate-500 hover:text-[#1D3557]'
                }`}
              >
                {active && (
                  <span
                    aria-hidden="true"
                    className="absolute top-0 inset-x-3 h-0.5 rounded-full bg-[#6B1724]"
                  />
                )}
                <span className="relative">
                  <Icon className="w-5 h-5" aria-hidden="true" />
                  {item.badge !== undefined && (
                    <span className="absolute -top-1.5 -right-2.5 min-w-[16px] h-4 px-1 rounded-full bg-[#1B4332] text-white text-[10px] font-bold flex items-center justify-center">
                      {item.badge}
                    </span>
                  )}
                </span>
                <span>{item.mobileLabel}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
