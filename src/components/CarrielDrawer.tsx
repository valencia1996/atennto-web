import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRightLeft,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Loader2,
  LocateFixed,
  LogOut,
  Minus,
  Package,
  Pencil,
  Plus,
  ShieldCheck,
  Trash2,
  Truck,
  UserCheck,
  X,
} from 'lucide-react';
import {
  ATENNTO_CONNECTION_FEE_COP,
  CARRIEL_POCKET_ICONS,
  CISNEROS_CENTER_COORDS,
  CISNEROS_DELIVERY_ZONES,
  PACKAGE_TIERS,
  TRANSPORT_MODES,
  calculateDynamicDeliveryFee,
  classifyPocketCargo,
  estimateDeliveryEta,
  estimateRoadDistanceKm,
  formatCop,
  getBusinessCoordinates,
  getPackageTierConfig,
  getZoneCoordinates,
  getZoneForPocket,
  inferPackageTierFromPockets,
  isTransportEligibleForPackage,
  type BusinessRecord,
  type BuyerRecord,
  type CarrielBolsillo,
  type CarrielDestinoTipo,
  type CarrielState,
  type PackageTierId,
  type PaymentMethodId,
} from '../data/directory';
import { CarrielIcon } from './CarrielIcon';
import { CheckoutLocationMap } from './LeafletMapViews';
import { ResilientImage } from './ResilientImage';
import { MerchantKybSeal } from './MerchantKybSeal';
import type { WompiPaymentRequest } from '../utils/wompiGateway';
import { apiCreateOrder } from '../utils/apiClient';

export interface CarrielFreightRoute {
  zonaId: string;
  zonaLabel: string;
  kind: 'Urbano' | 'Veredal';
  baseFee: number;
  fee: number;
  pocketNames: string[];
}

export interface CarrielCheckoutPayload {
  bolsillos: CarrielBolsillo[];
  freightRoutes: CarrielFreightRoute[];
  totalFreight: number;
  connectionFee: number;
  totalDoorAmount: number;
  packageTier: PackageTierId;
  shortReference?: string;
  estimatedMinutes: number;
  estimatedDistanceKm: number;
  notes?: string;
  deliveryLat: number;
  deliveryLng: number;
  paymentMethod: PaymentMethodId;
  cashGivenAmount?: number;
  cashChangeAmount?: number;
  paidOnline?: boolean;
  wompiTransactionId?: string;
  wompiReference?: string;
  wompiPaymentMethodType?: string;
  serverOrderReference?: string;
  serverOtpPin?: string;
  serverSubtotal?: number;
  serverDeliveryFee?: number;
  serverServiceFee?: number;
  serverTotal?: number;
  buyer: BuyerRecord;
}

interface CarrielDrawerProps {
  carriel: CarrielState;
  businesses?: BusinessRecord[];
  isOpen: boolean;
  hideFloatingButton?: boolean;
  bounceTick: number;
  activeServiceCouriersCount: number;
  currentBuyer: BuyerRecord | null;
  buyers: BuyerRecord[];
  onOpenChange: (open: boolean) => void;
  onCreatePocket: (
    nombre: string,
    icono: string,
    destino?: CarrielDestinoTipo,
  ) => CarrielBolsillo;
  onRenamePocket: (bolsilloId: string, nombre: string, icono?: string) => void;
  onDeletePocket: (bolsilloId: string) => void;
  onUpdatePocketDestination: (
    bolsilloId: string,
    patch: Partial<
      Pick<CarrielBolsillo, 'destino' | 'zonaId' | 'direccionDestino'>
    >,
  ) => void;
  onUpdateItemQuantity: (
    bolsilloId: string,
    itemId: string,
    delta: number,
  ) => void;
  onRemoveItem: (bolsilloId: string, itemId: string) => void;
  onMoveItem: (
    fromBolsilloId: string,
    itemId: string,
    toBolsilloId: string,
  ) => void;
  onRegisterOrLoginBuyer: (buyer: BuyerRecord, isNew: boolean) => void;
  onLogoutBuyer: () => void;
  onConfirmCarrielCheckout: (payload: CarrielCheckoutPayload) => void;
  onLaunchWompiPayment?: (request: WompiPaymentRequest) => void;
}

const VEREDAL_ZONES = CISNEROS_DELIVERY_ZONES.filter(
  (z) => z.kind === 'Veredal',
);

const CARRIEL_FAB_MINIMIZED_KEY = 'atennto_carriel_fab_minimized_v1';

export function CarrielDrawer({
  carriel,
  businesses = [],
  isOpen,
  hideFloatingButton = false,
  bounceTick,
  activeServiceCouriersCount,
  currentBuyer,
  buyers,
  onOpenChange,
  onCreatePocket,
  onRenamePocket,
  onDeletePocket,
  onUpdatePocketDestination,
  onUpdateItemQuantity,
  onRemoveItem,
  onMoveItem,
  onRegisterOrLoginBuyer,
  onLogoutBuyer,
  onConfirmCarrielCheckout,
  onLaunchWompiPayment,
}: CarrielDrawerProps) {
  const [isBouncing, setIsBouncing] = useState(false);
  const [fabMinimized, setFabMinimized] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem(CARRIEL_FAB_MINIMIZED_KEY) === '1';
    } catch {
      return false;
    }
  });

  const handleMinimizeFab = () => {
    setFabMinimized(true);
    try {
      window.localStorage.setItem(CARRIEL_FAB_MINIMIZED_KEY, '1');
    } catch {
      // ignore storage errors
    }
  };

  // Acordeón por bolsillo
  const [expandedPockets, setExpandedPockets] = useState<
    Record<string, boolean>
  >(() => {
    const initial: Record<string, boolean> = {};
    carriel.bolsillos.forEach((b) => {
      initial[b.id] = true;
    });
    return initial;
  });

  // "+ Coser nuevo bolsillo"
  const [isSewingNew, setIsSewingNew] = useState(false);
  const [newPocketName, setNewPocketName] = useState('');
  const [newPocketIcon, setNewPocketIcon] = useState('🍲');
  const [newPocketDestino, setNewPocketDestino] =
    useState<CarrielDestinoTipo>('urbano');

  // Renombrar / eliminar bolsillo inline
  const [renamingPocketId, setRenamingPocketId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [renameIconDraft, setRenameIconDraft] = useState('📦');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Selector inline "Mover a otro bolsillo" por ítem
  const [movingItemKey, setMovingItemKey] = useState<string | null>(null);

  // Notas, referencia corta, clasificación de paquete y pago en destino (sin custodia web)
  const [notes, setNotes] = useState('');
  const [shortReference, setShortReference] = useState('');
  const [packageTierOverride, setPackageTierOverride] =
    useState<PackageTierId | null>(null);
  const [paymentMethod, setPaymentMethod] =
    useState<PaymentMethodId>('contra_entrega');
  const [cashBillInput, setCashBillInput] = useState('');

  // Formulario directo de despacho (auto-completado si ya hay sesión activa)
  const [buyerName, setBuyerName] = useState(currentBuyer?.nombre ?? '');
  const [buyerWhatsapp, setBuyerWhatsapp] = useState(
    currentBuyer?.whatsapp ?? '',
  );
  const [buyerAddress, setBuyerAddress] = useState(
    currentBuyer?.direccion ?? '',
  );
  const [acceptedCarrielTerms, setAcceptedCarrielTerms] = useState(false);
  const [confirmedHighValueCashAddress, setConfirmedHighValueCashAddress] =
    useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const idempotencyKeyRef = useRef<{ signature: string; key: string }>({
    signature: '',
    key: '',
  });

  useEffect(() => {
    if (!currentBuyer) return;
    setBuyerName((prev) => prev || currentBuyer.nombre);
    setBuyerWhatsapp((prev) => prev || currentBuyer.whatsapp);
    setBuyerAddress((prev) => prev || currentBuyer.direccion);
  }, [currentBuyer]);

  // Geolocalización y pin interactivo de entrega
  const [deliveryLat, setDeliveryLat] = useState<number>(
    CISNEROS_CENTER_COORDS.lat,
  );
  const [deliveryLng, setDeliveryLng] = useState<number>(
    CISNEROS_CENTER_COORDS.lng,
  );
  const [hasCustomPin, setHasCustomPin] = useState(false);
  const [gpsLoading, setGpsLoading] = useState(false);
  const [gpsNotice, setGpsNotice] = useState<string | null>(null);

  useEffect(() => {
    if (bounceTick === 0) return;
    setIsBouncing(true);
    const timer = window.setTimeout(() => setIsBouncing(false), 560);
    return () => window.clearTimeout(timer);
  }, [bounceTick]);

  // Cierre limpio con tecla Escape y restauración garantizada de scroll del body
  useEffect(() => {
    if (!isOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const handleKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') {
        onOpenChange(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, onOpenChange]);

  // Asegurar que bolsillos nuevos queden desplegados automáticamente
  useEffect(() => {
    setExpandedPockets((prev) => {
      const next = { ...prev };
      let changed = false;
      carriel.bolsillos.forEach((b) => {
        if (next[b.id] === undefined) {
          next[b.id] = true;
          changed = true;
        }
      });
      return changed ? next : prev;
    });
  }, [carriel.bolsillos]);

  const inferredPackageTier = useMemo(
    () => inferPackageTierFromPockets(carriel.bolsillos),
    [carriel.bolsillos],
  );
  const activePackageTier: PackageTierId =
    packageTierOverride ?? inferredPackageTier;
  const activeTierConfig = getPackageTierConfig(activePackageTier);

  const primaryStoreCoords = useMemo(() => {
    const firstItem = carriel.bolsillos
      .flatMap((b) => b.items)
      .find((it) => Boolean(it.comercioId));
    const biz = firstItem
      ? businesses.find((b) => b.id === firstItem.comercioId)
      : undefined;
    return getBusinessCoordinates(biz);
  }, [carriel.bolsillos, businesses]);

  const deliveryDistanceKm = useMemo(
    () =>
      estimateRoadDistanceKm(primaryStoreCoords, {
        lat: deliveryLat,
        lng: deliveryLng,
      }),
    [primaryStoreCoords, deliveryLat, deliveryLng],
  );

  const summary = useMemo(() => {
    let totalCount = 0;
    let productsSubtotal = 0;
    const activePockets: CarrielBolsillo[] = [];
    const routeMap = new Map<string, CarrielFreightRoute>();

    carriel.bolsillos.forEach((bolsillo) => {
      const pocketQty = bolsillo.items.reduce(
        (acc, it) => acc + (Number.isFinite(it.cantidad) && it.cantidad > 0 ? it.cantidad : 0),
        0,
      );
      const pocketSub = bolsillo.items.reduce((acc, it) => {
        const unit = Number.isFinite(it.unitAmount) && it.unitAmount > 0 ? it.unitAmount : 0;
        const qty = Number.isFinite(it.cantidad) && it.cantidad > 0 ? it.cantidad : 0;
        return acc + unit * qty;
      }, 0);
      totalCount += pocketQty;
      productsSubtotal += pocketSub;

      if (bolsillo.items.length > 0) {
        activePockets.push(bolsillo);
        const zone = getZoneForPocket(bolsillo);
        const existingRoute = routeMap.get(zone.id);
        if (existingRoute) {
          existingRoute.pocketNames.push(`${bolsillo.icono} ${bolsillo.nombre}`);
        } else {
          const dynamicCalc = calculateDynamicDeliveryFee({
            baseZoneFee: zone.fee,
            packageTier: activePackageTier,
            distanceKm: deliveryDistanceKm,
          });
          routeMap.set(zone.id, {
            zonaId: zone.id,
            zonaLabel: zone.label,
            kind: zone.kind,
            baseFee: zone.fee,
            fee: dynamicCalc.finalFee,
            pocketNames: [`${bolsillo.icono} ${bolsillo.nombre}`],
          });
        }
      }
    });

    const freightRoutes = Array.from(routeMap.values());
    const totalFreight = freightRoutes.reduce((acc, r) => acc + r.fee, 0);
    const connectionFee = totalCount > 0 ? ATENNTO_CONNECTION_FEE_COP : 0;
    const grandTotal = productsSubtotal + totalFreight + connectionFee;

    return {
      totalCount,
      productsSubtotal,
      activePockets,
      freightRoutes,
      totalFreight,
      connectionFee,
      grandTotal,
    };
  }, [carriel.bolsillos, activePackageTier, deliveryDistanceKm]);

  const parsedCashGiven = useMemo(() => {
    const cleanDigits = cashBillInput.replace(/\D/g, '');
    if (!cleanDigits) return 0;
    const parsed = Number(cleanDigits);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
  }, [cashBillInput]);

  const estimatedCashChange = useMemo(() => {
    if (paymentMethod !== 'contra_entrega' || parsedCashGiven <= 0) return 0;
    return Math.max(0, parsedCashGiven - summary.grandTotal);
  }, [paymentMethod, parsedCashGiven, summary.grandTotal]);

  const isCashInsufficient =
    paymentMethod === 'contra_entrega' &&
    parsedCashGiven > 0 &&
    parsedCashGiven < summary.grandTotal;

  const CASH_GHOST_ORDER_THRESHOLD_COP = 30_000;
  const requiresCashGhostOrderGuard =
    paymentMethod === 'contra_entrega' &&
    summary.grandTotal > CASH_GHOST_ORDER_THRESHOLD_COP;

  // Ley 124 de 1994: detección de licores, cervezas, bares, estancos o tabaco en el Carriel
  const containsRestrictedAlcoholOrTobacco = useMemo(() => {
    const RESTRICTED_PATTERN =
      /\b(licoreras?|licores?|estancos?|estanquillos?|bares?|tabernas?|cantinas?|discotecas?|cervezas?|aguardientes?|ron|whisky|whiskey|vodka|tequila|ginebra|vinos?|aperitivos?|cigarrillos?|cigarros?|tabacos?|vapers?|vapes?|guarapos?|bebidas?\s+embriagantes?|pola|pilsen|poker|club\s+colombia)\b/i;

    const stripAccents = (value: string) =>
      value
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase();

    return summary.activePockets.some((pocket) =>
      pocket.items.some((item) => {
        const biz = businesses.find((b) => b.id === item.comercioId);
        const haystack = stripAccents(
          [
            item.nombre,
            item.comercioNombre,
            biz?.nombre ?? '',
            biz?.categoria ?? '',
            biz?.sectorOriginal ?? '',
            (biz?.tags ?? []).join(' '),
            biz?.descripcion ?? '',
          ].join(' '),
        );
        return RESTRICTED_PATTERN.test(haystack);
      }),
    );
  }, [summary.activePockets, businesses]);

  const hasVeredaDestination = summary.freightRoutes.some(
    (r) => r.kind === 'Veredal',
  );

  const recommendedTransportMode = useMemo(() => {
    const preferredOrder = [
      'moto',
      'motocarro',
      'campero',
      'bestia',
      'bicicleta',
      'a_pie',
    ] as const;
    for (const mode of preferredOrder) {
      if (
        isTransportEligibleForPackage(
          mode,
          activePackageTier,
          hasVeredaDestination,
        ).eligible
      ) {
        return mode;
      }
    }
    return 'campero' as const;
  }, [activePackageTier, hasVeredaDestination]);

  const estimatedEta = useMemo(
    () =>
      estimateDeliveryEta({
        courierCoords: CISNEROS_CENTER_COORDS,
        storeCoords: primaryStoreCoords,
        deliveryCoords: { lat: deliveryLat, lng: deliveryLng },
        transportMode: recommendedTransportMode,
        packageTier: activePackageTier,
      }),
    [
      primaryStoreCoords,
      deliveryLat,
      deliveryLng,
      recommendedTransportMode,
      activePackageTier,
    ],
  );

  const primaryZoneId = summary.freightRoutes[0]?.zonaId;

  useEffect(() => {
    if (hasCustomPin || !primaryZoneId) return;
    const coords = getZoneCoordinates(primaryZoneId);
    setDeliveryLat(coords.lat);
    setDeliveryLng(coords.lng);
  }, [primaryZoneId, hasCustomPin]);

  const handleCaptureGps = () => {
    setGpsNotice(null);
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setGpsNotice(
        'Tu navegador no soporta GPS automático. Arrastra el pin rojo en el mapa hasta tu casa o finca.',
      );
      return;
    }
    setGpsLoading(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setGpsLoading(false);
        const nextLat = Number(pos.coords.latitude.toFixed(6));
        const nextLng = Number(pos.coords.longitude.toFixed(6));
        setDeliveryLat(nextLat);
        setDeliveryLng(nextLng);
        setHasCustomPin(true);
        setGpsNotice(
          `Ubicación GPS capturada (±${Math.round(pos.coords.accuracy)} m). Puedes ajustar el pin si hace falta.`,
        );
      },
      (err) => {
        setGpsLoading(false);
        if (err.code === 1) {
          setGpsNotice(
            'Permiso de ubicación denegado. Arrastra el pin en el mapa para señalar tu entrega.',
          );
        } else {
          setGpsNotice(
            'No fue posible obtener señal GPS precisa. Ubica tu punto tocando o arrastrando el marcador.',
          );
        }
      },
      { enableHighAccuracy: true, maximumAge: 10000, timeout: 10000 },
    );
  };

  const togglePocketOpen = (bolsilloId: string) => {
    setExpandedPockets((prev) => ({
      ...prev,
      [bolsilloId]: prev[bolsilloId] === false,
    }));
  };

  const handleCreatePocketSubmit = () => {
    const clean = newPocketName.trim();
    if (clean.length < 2) return;
    const created = onCreatePocket(clean, newPocketIcon, newPocketDestino);
    setExpandedPockets((prev) => ({ ...prev, [created.id]: true }));
    setNewPocketName('');
    setIsSewingNew(false);
  };

  const startRenamePocket = (b: CarrielBolsillo) => {
    setRenamingPocketId(b.id);
    setRenameDraft(b.nombre);
    setRenameIconDraft(b.icono);
    setConfirmDeleteId(null);
  };

  const saveRenamePocket = (bolsilloId: string) => {
    const clean = renameDraft.trim();
    if (clean.length >= 2) {
      onRenamePocket(bolsilloId, clean, renameIconDraft);
    }
    setRenamingPocketId(null);
  };

  const handleRequestDeletePocket = (b: CarrielBolsillo) => {
    if (b.items.length === 0) {
      onDeletePocket(b.id);
      setConfirmDeleteId(null);
      return;
    }
    setConfirmDeleteId((prev) => (prev === b.id ? null : b.id));
    setRenamingPocketId(null);
  };

  const handleCheckoutSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    setErrorMsg(null);
    if (summary.totalCount === 0) return;

    const cleanName = buyerName.trim();
    const cleanWhatsapp = buyerWhatsapp.trim();
    const cleanAddress = buyerAddress.trim();
    const cleanRef = shortReference.trim();

    if (cleanName.length < 2) {
      setErrorMsg('Ingresa el nombre del cliente que recibe el despacho.');
      return;
    }
    if (cleanWhatsapp.replace(/\D/g, '').length < 7) {
      setErrorMsg('Ingresa un número de WhatsApp válido para coordinar la entrega.');
      return;
    }
    if (cleanAddress.length < 4) {
      setErrorMsg(
        'Ingresa tu dirección física o vereda para guiar al mandadero.',
      );
      return;
    }
    if (isCashInsufficient) {
      setErrorMsg(
        `El billete ingresado (${formatCop(parsedCashGiven)}) es menor al total a pagar en la puerta (${formatCop(summary.grandTotal)}). Ajusta el valor o déjalo vacío para pago exacto.`,
      );
      return;
    }
    if (requiresCashGhostOrderGuard) {
      if (cleanRef.length < 5) {
        setErrorMsg(
          'Para pagos en efectivo superiores a $30.000 COP debes ingresar un Punto de referencia visible (mínimo 5 caracteres) o cambiar a Pago Digital vía Wompi (Nequi/PSE).',
        );
        return;
      }
      if (!confirmedHighValueCashAddress) {
        setErrorMsg(
          'Esta orden en efectivo supera $30.000 COP. Marca la confirmación estricta de dirección o cambia a Pago Seguro en Línea vía Wompi (Nequi/PSE) para evitar pedidos fantasma.',
        );
        return;
      }
    }
    if (!acceptedCarrielTerms) {
      setErrorMsg(
        'Debes marcar la casilla obligatoria aceptando los Términos y Condiciones y autorizando el tratamiento de datos (Ley 1581) para despachar este pedido.',
      );
      return;
    }

    const primaryRoute = summary.freightRoutes[0];
    const cleanDigits = cleanWhatsapp.replace(/\D/g, '');
    const existingBuyer =
      currentBuyer ??
      buyers.find((b) => b.whatsapp.replace(/\D/g, '') === cleanDigits);

    const resolvedBuyer: BuyerRecord = existingBuyer
      ? {
          ...existingBuyer,
          nombre: cleanName,
          whatsapp: cleanWhatsapp,
          direccion: cleanAddress,
          vereda:
            primaryRoute?.zonaLabel ??
            existingBuyer.vereda ??
            CISNEROS_DELIVERY_ZONES[0].label,
        }
      : {
          id: `buyer-${Date.now()}`,
          nombre: cleanName,
          whatsapp: cleanWhatsapp,
          direccion: cleanAddress,
          vereda: primaryRoute?.zonaLabel ?? CISNEROS_DELIVERY_ZONES[0].label,
          password: '',
        };

    // Build minimal server payload: ONLY product IDs + quantities (server recalculates all prices)
    const serverItems = summary.activePockets.flatMap((pocket) =>
      pocket.items.map((item) => ({
        merchantId: item.comercioId,
        productId: item.productoId,
        quantity: item.cantidad,
      })),
    );

    const serverPaymentMethod: 'efectivo' | 'transferencia' | 'wompi' =
      paymentMethod === 'pasarela_wompi'
        ? 'wompi'
        : paymentMethod === 'transferencia_directa'
          ? 'transferencia'
          : 'efectivo';

    const routeZoneIds = summary.freightRoutes.map((r) => r.zonaId);
    const attemptSignature = JSON.stringify({
      items: serverItems,
      zones: routeZoneIds,
      tier: activePackageTier,
      pm: serverPaymentMethod,
      addr: cleanAddress,
      phone: cleanDigits,
    });

    if (idempotencyKeyRef.current.signature !== attemptSignature) {
      const randPart =
        typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
          ? crypto.randomUUID()
          : `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
      idempotencyKeyRef.current = {
        signature: attemptSignature,
        key: `carriel-${randPart}`,
      };
    }

    setIsSubmitting(true);
    try {
      const orderRes = await apiCreateOrder({
        customer_name: cleanName,
        customer_phone: cleanWhatsapp,
        customer_address: cleanRef
          ? `${cleanAddress} (Ref: ${cleanRef})`
          : cleanAddress,
        zone: routeZoneIds[0] || 'urbano-cisneros',
        zones: routeZoneIds,
        packageTier: activePackageTier,
        deliveryLat,
        deliveryLng,
        payment_method: serverPaymentMethod,
        idempotency_key: idempotencyKeyRef.current.key,
        items: serverItems,
      });

      if (!orderRes.ok || !orderRes.order) {
        setErrorMsg(
          orderRes.error ||
            'No fue posible validar los precios y registrar tu pedido en el servidor. Verifica tu conexión e intenta de nuevo.',
        );
        return;
      }

      const serverOrder = orderRes.order;
      onRegisterOrLoginBuyer(resolvedBuyer, !existingBuyer);

      const basePayload: CarrielCheckoutPayload = {
        bolsillos: summary.activePockets,
        freightRoutes: summary.freightRoutes,
        totalFreight: serverOrder.delivery_fee,
        connectionFee: serverOrder.service_fee,
        totalDoorAmount: serverOrder.total,
        packageTier: activePackageTier,
        shortReference: cleanRef || undefined,
        estimatedMinutes: estimatedEta.totalMin,
        estimatedDistanceKm: estimatedEta.totalKm,
        notes: notes.trim() || undefined,
        deliveryLat,
        deliveryLng,
        paymentMethod,
        cashGivenAmount:
          paymentMethod === 'contra_entrega' && parsedCashGiven > 0
            ? parsedCashGiven
            : undefined,
        cashChangeAmount:
          paymentMethod === 'contra_entrega' && parsedCashGiven > 0
            ? Math.max(0, parsedCashGiven - serverOrder.total)
            : undefined,
        serverOrderReference: serverOrder.reference,
        serverOtpPin: serverOrder.otp_pin,
        serverSubtotal: serverOrder.subtotal,
        serverDeliveryFee: serverOrder.delivery_fee,
        serverServiceFee: serverOrder.service_fee,
        serverTotal: serverOrder.total,
        buyer: resolvedBuyer,
      };

      if (paymentMethod === 'pasarela_wompi' && onLaunchWompiPayment) {
        const reference = serverOrder.reference;
        const storeNames = Array.from(
          new Set(
            summary.activePockets.flatMap((b) =>
              b.items.map((it) => it.comercioNombre),
            ),
          ),
        );
        onLaunchWompiPayment({
          amountCop: serverOrder.total,
          subtotalBaseCop: serverOrder.subtotal,
          reference,
          concepto: `Pedido Carriel (${summary.totalCount} ítem${summary.totalCount === 1 ? '' : 's'}) · ${storeNames.slice(0, 2).join(', ')}`,
          tipoFlujo: 'carriel',
          entidadId: resolvedBuyer.id,
          entidadNombre: resolvedBuyer.nombre,
          integritySignature: orderRes.wompiIntegritySignature ?? null,
          onResult: (status, savedTx) => {
            if (status === 'APPROVED') {
              onConfirmCarrielCheckout({
                ...basePayload,
                paidOnline: true,
                wompiTransactionId: savedTx.id,
                wompiReference: reference,
                wompiPaymentMethodType: savedTx.metodoPago,
              });
              idempotencyKeyRef.current = { signature: '', key: '' };
              setNotes('');
              setShortReference('');
              setCashBillInput('');
              setPackageTierOverride(null);
              setAcceptedCarrielTerms(false);
              setConfirmedHighValueCashAddress(false);
              onOpenChange(false);
            } else {
              setErrorMsg(
                `El pago en línea (${reference}) no fue aprobado (${status}). Tu Carriel se mantiene intacto para intentar de nuevo o cambiar a pago contra entrega.`,
              );
            }
          },
        });
        return;
      }

      onConfirmCarrielCheckout(basePayload);
      idempotencyKeyRef.current = { signature: '', key: '' };
      setNotes('');
      setShortReference('');
      setCashBillInput('');
      setPackageTierOverride(null);
      setAcceptedCarrielTerms(false);
      setConfirmedHighValueCashAddress(false);
      onOpenChange(false);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <>
      {/* Botón flotante del Carriel Montañero (oculto si hay modal/menú abierto o minimizado) */}
      {!isOpen && !hideFloatingButton && !fabMinimized && (
        <div
          className={`fixed bottom-4 left-3 sm:bottom-6 sm:left-6 z-20 inline-flex items-center rounded-full bg-white text-[#1D3557] shadow-xl border-2 border-[#6B1724] transition-transform duration-150 ${
            isBouncing ? 'animate-carriel-bounce' : ''
          }`}
        >
          <button
            type="button"
            onClick={() => onOpenChange(true)}
            aria-label={`Abrir Carriel (${summary.totalCount} artículos en ${carriel.bolsillos.length} bolsillos)`}
            className="inline-flex items-center gap-2 pl-2.5 pr-2 py-1.5 sm:pl-3.5 sm:pr-2.5 sm:py-2 rounded-l-full hover:bg-[#FAF6F0] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#6B1724]"
          >
            <span className="relative inline-flex items-center justify-center shrink-0">
              <CarrielIcon
                className="w-10 h-9 sm:w-12 sm:h-11"
                variant="color"
              />
              <span
                aria-hidden="true"
                className={`absolute -top-1 -right-1.5 min-w-[20px] h-[19px] px-1 rounded-[5px] border-[1.5px] border-[#2C1810] text-[10px] font-mono font-extrabold tabular-nums flex items-center justify-center shadow-sm ${
                  summary.totalCount > 0
                    ? 'bg-[#D7382E] text-white'
                    : 'bg-[#1B4332] text-white'
                }`}
              >
                {summary.totalCount > 0 ? `+${summary.totalCount}` : '0'}
              </span>
            </span>
            <span className="text-left leading-tight">
              <span className="block font-display text-xs sm:text-sm font-bold text-[#6B1724] whitespace-nowrap">
                {summary.totalCount > 0 ? 'Abrir Carriel' : 'Tu Carriel'}
              </span>
              <span className="hidden sm:block text-[11px] font-mono font-semibold text-[#1B4332] tabular-nums whitespace-nowrap">
                {summary.totalCount > 0
                  ? `${formatCop(summary.productsSubtotal)} · ${summary.activePockets.length} bols.`
                  : `${carriel.bolsillos.length} bolsillos listos`}
              </span>
            </span>
          </button>
          <button
            type="button"
            onClick={handleMinimizeFab}
            aria-label="Ocultar botón flotante de Tu Carriel"
            title="Ocultar botón flotante (puedes abrir Tu Carriel desde el Menú)"
            className="inline-flex items-center justify-center w-7 h-7 mr-1.5 rounded-full text-slate-500 hover:bg-rose-50 hover:text-[#6B1724] transition-colors shrink-0"
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      )}

      {/* Vista de Página Completa del Carriel Montañero (w-full min-h-[100dvh]) */}
      {isOpen && (
        <div
          className="fixed inset-0 z-50 w-full min-h-[100dvh] h-[100dvh] bg-[#FAF6F0] flex flex-col overflow-hidden"
          role="dialog"
          aria-modal="true"
          aria-labelledby="carriel-drawer-title"
        >
          {/* Barra superior fija con navegación de regreso a la tienda */}
          <header className="shrink-0 bg-white border-b-2 border-dashed border-[#8C4A27]/35 shadow-xs">
            <div className="max-w-6xl mx-auto w-full px-4 sm:px-6 lg:px-8 py-3 sm:py-3.5 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <button
                  type="button"
                  onClick={() => onOpenChange(false)}
                  className="inline-flex items-center gap-1.5 px-3 sm:px-3.5 py-2 rounded-lg bg-[#6B1724] hover:bg-[#58121D] text-white text-xs sm:text-sm font-bold transition-colors shadow-xs shrink-0 min-h-[40px]"
                >
                  <ArrowLeft className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>Volver a la tienda</span>
                </button>

                <div className="flex items-center gap-2.5 min-w-0">
                  <CarrielIcon
                    className="w-9 h-8 sm:w-10 sm:h-9 shrink-0 hidden sm:block"
                    variant="color"
                  />
                  <div className="min-w-0">
                    <p className="text-[11px] font-bold text-[#5C2E14] truncate">
                      Carriel Montañero · {carriel.bolsillos.length} bolsillo(s)
                    </p>
                    <h2
                      id="carriel-drawer-title"
                      className="font-display text-sm sm:text-lg font-bold text-[#6B1724] truncate leading-snug"
                    >
                      Tu Carriel y Confirmación de Pedido
                    </h2>
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2.5 shrink-0">
                {summary.totalCount > 0 && (
                  <div className="hidden md:flex flex-col items-end text-right pr-1">
                    <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                      {summary.totalCount} ítem{summary.totalCount === 1 ? '' : 's'} en Carriel
                    </span>
                    <span className="font-mono text-sm font-bold text-[#1B4332] tabular-nums">
                      {formatCop(summary.grandTotal)}
                    </span>
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => onOpenChange(false)}
                  aria-label="Cerrar Tu Carriel"
                  className="inline-flex items-center justify-center w-10 h-10 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100 transition-colors shrink-0"
                >
                  <X className="w-5 h-5" aria-hidden="true" />
                </button>
              </div>
            </div>
          </header>

          {/* Cuerpo principal en pantalla completa con cuadrícula responsiva de 2 columnas */}
          <div className="flex-1 overflow-y-auto overscroll-contain">
            <div
              className={`max-w-6xl mx-auto w-full px-4 sm:px-6 lg:px-8 py-5 sm:py-8 pb-16 ${
                summary.totalCount > 0
                  ? 'grid grid-cols-1 lg:grid-cols-12 gap-6 items-start'
                  : 'max-w-3xl space-y-4'
              }`}
            >
              {/* Columna izquierda: Bolsillos, artículos, datos de entrega, empaque y GPS */}
              <div
                className={
                  summary.totalCount > 0
                    ? 'lg:col-span-7 space-y-5'
                    : 'space-y-4'
                }
              >
              {/* Barra superior de control: "+ Coser nuevo bolsillo" */}
              <div className="bg-white border border-[#8C4A27]/25 rounded-xl p-3.5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs text-slate-600">
                    Organiza mercado, farmacia, comida o encargos por{' '}
                    <strong className="text-[#5C2E14]">bolsillos</strong> y
                    elige el destino de cada uno.
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsSewingNew((prev) => !prev)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#5C2E14] hover:bg-[#47220E] text-white text-xs font-bold transition-colors whitespace-nowrap shrink-0 min-h-[38px]"
                  >
                    <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>+ Coser nuevo bolsillo</span>
                  </button>
                </div>

                {isSewingNew && (
                  <div className="bg-[#FAF6F0] border border-dashed border-[#8C4A27]/45 rounded-xl p-3.5 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-bold text-[#5C2E14]">
                        Nuevo bolsillo para tu Carriel
                      </p>
                      <button
                        type="button"
                        onClick={() => setIsSewingNew(false)}
                        className="text-xs text-slate-500 hover:text-[#6B1724]"
                      >
                        Cancelar
                      </button>
                    </div>

                    <div className="space-y-2.5">
                      <input
                        type="text"
                        value={newPocketName}
                        onChange={(e) => setNewPocketName(e.target.value)}
                        placeholder="Ej. Ferretería y Agro, Desayuno, Regalos..."
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
                      />

                      <div className="space-y-1">
                        <span className="block text-[11px] font-semibold text-slate-600">
                          Ícono temático del bolsillo
                        </span>
                        <div className="flex flex-wrap gap-1.5">
                          {CARRIEL_POCKET_ICONS.map((ic) => (
                            <button
                              key={ic}
                              type="button"
                              onClick={() => setNewPocketIcon(ic)}
                              className={`w-8 h-8 rounded-lg text-base inline-flex items-center justify-center border transition-colors ${
                                newPocketIcon === ic
                                  ? 'border-[#6B1724] bg-white shadow-sm'
                                  : 'border-slate-200 bg-white/60 hover:bg-white'
                              }`}
                            >
                              {ic}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                        <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 text-xs font-semibold">
                          <button
                            type="button"
                            onClick={() => setNewPocketDestino('urbano')}
                            className={`px-2.5 py-1 rounded-md transition-colors ${
                              newPocketDestino === 'urbano'
                                ? 'bg-[#1D3557] text-white'
                                : 'text-slate-600'
                            }`}
                          >
                            Casco urbano
                          </button>
                          <button
                            type="button"
                            onClick={() => setNewPocketDestino('vereda')}
                            className={`px-2.5 py-1 rounded-md transition-colors ${
                              newPocketDestino === 'vereda'
                                ? 'bg-[#1B4332] text-white'
                                : 'text-slate-600'
                            }`}
                          >
                            Vereda
                          </button>
                        </div>

                        <button
                          type="button"
                          onClick={handleCreatePocketSubmit}
                          disabled={newPocketName.trim().length < 2}
                          className="px-4 py-2 rounded-lg bg-[#1B4332] hover:bg-[#143325] disabled:bg-slate-300 text-white text-xs font-bold transition-colors"
                        >
                          Coser bolsillo
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Despliegue por Bolsillos (Fuelles y Tapas independientes) */}
              {carriel.bolsillos.length === 0 ? (
                <div className="bg-white border border-slate-200 rounded-xl p-6 text-center space-y-3">
                  <p className="text-sm font-bold text-[#1D3557]">
                    No tienes bolsillos cosidos aún
                  </p>
                  <button
                    type="button"
                    onClick={() => setIsSewingNew(true)}
                    className="px-4 py-2 rounded-lg bg-[#6B1724] text-white text-xs font-bold"
                  >
                    + Coser nuevo bolsillo
                  </button>
                </div>
              ) : (
                <div className="space-y-3.5">
                  {carriel.bolsillos.map((bolsillo) => {
                    const isExpanded = expandedPockets[bolsillo.id] !== false;
                    const pocketCount = bolsillo.items.reduce(
                      (acc, it) => acc + it.cantidad,
                      0,
                    );
                    const pocketSubtotal = bolsillo.items.reduce(
                      (acc, it) => acc + it.unitAmount * it.cantidad,
                      0,
                    );
                    const pocketZone = getZoneForPocket(bolsillo);
                    const cargoHint = classifyPocketCargo(
                      bolsillo.icono,
                      bolsillo.nombre,
                    );
                    const otherPockets = carriel.bolsillos.filter(
                      (other) => other.id !== bolsillo.id,
                    );

                    return (
                      <section
                        key={bolsillo.id}
                        className="bg-white border border-[#8C4A27]/30 rounded-xl overflow-hidden shadow-xs"
                      >
                        {/* Tapa del bolsillo (acordeón + renombrar + descoser) */}
                        <div className="bg-gradient-to-r from-[#FAF6F0] to-white border-b border-dashed border-[#8C4A27]/35 px-4 py-3">
                          {renamingPocketId === bolsillo.id ? (
                            <div className="space-y-2">
                              <div className="flex items-center gap-2">
                                <input
                                  type="text"
                                  value={renameDraft}
                                  onChange={(e) =>
                                    setRenameDraft(e.target.value)
                                  }
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter') {
                                      e.preventDefault();
                                      saveRenamePocket(bolsillo.id);
                                    }
                                  }}
                                  className="flex-1 px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs sm:text-sm font-semibold bg-white"
                                  autoFocus
                                />
                                <button
                                  type="button"
                                  onClick={() => saveRenamePocket(bolsillo.id)}
                                  className="px-2.5 py-1.5 rounded-lg bg-[#1B4332] text-white text-xs font-bold inline-flex items-center gap-1"
                                >
                                  <Check className="w-3.5 h-3.5" />
                                  <span>Guardar</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setRenamingPocketId(null)}
                                  className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs text-slate-600"
                                >
                                  Cancelar
                                </button>
                              </div>
                              <div className="flex flex-wrap gap-1">
                                {CARRIEL_POCKET_ICONS.map((ic) => (
                                  <button
                                    key={ic}
                                    type="button"
                                    onClick={() => setRenameIconDraft(ic)}
                                    className={`w-7 h-7 rounded text-sm inline-flex items-center justify-center border ${
                                      renameIconDraft === ic
                                        ? 'border-[#6B1724] bg-white'
                                        : 'border-slate-200 bg-white/60'
                                    }`}
                                  >
                                    {ic}
                                  </button>
                                ))}
                              </div>
                            </div>
                          ) : (
                            <div className="flex items-center justify-between gap-2">
                              <button
                                type="button"
                                onClick={() => togglePocketOpen(bolsillo.id)}
                                aria-expanded={isExpanded}
                                className="flex items-center gap-2.5 min-w-0 flex-1 text-left"
                              >
                                <span
                                  aria-hidden="true"
                                  className="w-9 h-9 rounded-lg bg-white border border-[#8C4A27]/25 flex items-center justify-center text-lg shrink-0"
                                >
                                  {bolsillo.icono}
                                </span>
                                <div className="min-w-0">
                                  <div className="flex items-center gap-2">
                                    <h3 className="font-display text-sm sm:text-base font-bold text-[#1D3557] truncate">
                                      {bolsillo.nombre}
                                    </h3>
                                    <span className="text-[11px] font-mono text-slate-500 tabular-nums shrink-0">
                                      ({pocketCount})
                                    </span>
                                  </div>
                                  <p className="text-[11px] text-[#5C2E14] truncate">
                                    {cargoHint} ·{' '}
                                    {bolsillo.destino === 'vereda'
                                      ? pocketZone.label
                                      : 'Casco urbano Cisneros'}
                                  </p>
                                </div>
                              </button>

                              <div className="flex items-center gap-1 shrink-0">
                                <span className="font-mono text-xs sm:text-sm font-bold text-[#1B4332] tabular-nums mr-1">
                                  {formatCop(pocketSubtotal)}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => startRenamePocket(bolsillo)}
                                  title="Renombrar bolsillo"
                                  aria-label={`Renombrar bolsillo ${bolsillo.nombre}`}
                                  className="w-8 h-8 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 inline-flex items-center justify-center"
                                >
                                  <Pencil
                                    className="w-3.5 h-3.5"
                                    aria-hidden="true"
                                  />
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleRequestDeletePocket(bolsillo)
                                  }
                                  title="Descoser / eliminar bolsillo"
                                  aria-label={`Descoser bolsillo ${bolsillo.nombre}`}
                                  className="w-8 h-8 rounded-lg border border-slate-200 bg-white hover:bg-rose-50 hover:text-[#6B1724] text-slate-500 inline-flex items-center justify-center"
                                >
                                  <Trash2
                                    className="w-3.5 h-3.5"
                                    aria-hidden="true"
                                  />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => togglePocketOpen(bolsillo.id)}
                                  aria-label={
                                    isExpanded
                                      ? `Contraer ${bolsillo.nombre}`
                                      : `Desplegar ${bolsillo.nombre}`
                                  }
                                  className="w-8 h-8 rounded-lg text-slate-600 hover:bg-white inline-flex items-center justify-center"
                                >
                                  {isExpanded ? (
                                    <ChevronUp className="w-4 h-4" />
                                  ) : (
                                    <ChevronDown className="w-4 h-4" />
                                  )}
                                </button>
                              </div>
                            </div>
                          )}

                          {confirmDeleteId === bolsillo.id && (
                            <div className="mt-2.5 pt-2.5 border-t border-rose-200 flex flex-wrap items-center justify-between gap-2 text-xs">
                              <span className="font-semibold text-[#6B1724]">
                                ¿Descoser este bolsillo con {pocketCount}{' '}
                                artículo(s)?
                              </span>
                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => {
                                    onDeletePocket(bolsillo.id);
                                    setConfirmDeleteId(null);
                                  }}
                                  className="px-2.5 py-1 rounded bg-[#6B1724] text-white font-semibold"
                                >
                                  Sí, descoser
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(null)}
                                  className="px-2.5 py-1 rounded border border-slate-300 bg-white text-slate-700"
                                >
                                  Cancelar
                                </button>
                              </div>
                            </div>
                          )}
                        </div>

                        {/* Fuelle interior del bolsillo */}
                        {isExpanded && (
                          <div className="p-4 space-y-4">
                            {bolsillo.items.length === 0 ? (
                              <p className="text-xs text-slate-500 bg-[#F8F9FA] border border-dashed border-slate-200 rounded-lg p-3 text-center">
                                Bolsillo vacío. Entra a un local Socio o Padrino
                                y pulsa <strong>“Echar al carriel”</strong> para
                                llenarlo.
                              </p>
                            ) : (
                              <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
                                {bolsillo.items.map((item) => {
                                  const moveKey = `${bolsillo.id}::${item.id}`;
                                  const isMovingThis =
                                    movingItemKey === moveKey;

                                  return (
                                    <div
                                      key={item.id}
                                      className="p-3 bg-white space-y-2.5"
                                    >
                                      <div className="flex items-center gap-3">
                                        <div className="w-12 h-12 rounded-lg overflow-hidden bg-slate-100 border border-slate-200 shrink-0">
                                          <ResilientImage
                                            src={item.foto}
                                            alt={item.nombre}
                                            className="w-full h-full object-cover"
                                            fallbackLabel={item.nombre}
                                          />
                                        </div>

                                        <div className="flex-1 min-w-0">
                                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                                            <p className="text-[11px] font-semibold text-[#1B4332] truncate">
                                              {item.comercioNombre}
                                            </p>
                                            {(() => {
                                              const itemBiz = businesses.find(
                                                (b) => b.id === item.comercioId,
                                              );
                                              return itemBiz ? (
                                                <MerchantKybSeal
                                                  business={itemBiz}
                                                  variant="compact"
                                                />
                                              ) : null;
                                            })()}
                                          </div>
                                          <h4 className="text-xs sm:text-sm font-bold text-[#1A1D20] truncate">
                                            {item.nombre}
                                          </h4>
                                          <p className="text-xs font-mono font-bold text-[#6B1724] tabular-nums">
                                            {formatCop(
                                              item.unitAmount * item.cantidad,
                                            )}
                                          </p>
                                        </div>

                                        <div className="flex items-center gap-1 shrink-0">
                                          <button
                                            type="button"
                                            onClick={() =>
                                              onUpdateItemQuantity(
                                                bolsillo.id,
                                                item.id,
                                                -1,
                                              )
                                            }
                                            aria-label={`Quitar uno de ${item.nombre}`}
                                            className="w-8 h-8 rounded-lg border border-slate-200 hover:bg-slate-100 inline-flex items-center justify-center text-[#1D3557]"
                                          >
                                            <Minus
                                              className="w-3.5 h-3.5"
                                              aria-hidden="true"
                                            />
                                          </button>
                                          <span className="w-6 text-center text-xs font-mono font-bold tabular-nums">
                                            {item.cantidad}
                                          </span>
                                          <button
                                            type="button"
                                            onClick={() =>
                                              onUpdateItemQuantity(
                                                bolsillo.id,
                                                item.id,
                                                1,
                                              )
                                            }
                                            aria-label={`Agregar uno de ${item.nombre}`}
                                            className="w-8 h-8 rounded-lg border border-slate-200 hover:bg-slate-100 inline-flex items-center justify-center text-[#1D3557]"
                                          >
                                            <Plus
                                              className="w-3.5 h-3.5"
                                              aria-hidden="true"
                                            />
                                          </button>
                                          <button
                                            type="button"
                                            onClick={() =>
                                              onRemoveItem(bolsillo.id, item.id)
                                            }
                                            aria-label={`Eliminar ${item.nombre}`}
                                            className="w-8 h-8 rounded-lg text-slate-400 hover:text-[#6B1724] hover:bg-rose-50 inline-flex items-center justify-center"
                                          >
                                            <Trash2
                                              className="w-4 h-4"
                                              aria-hidden="true"
                                            />
                                          </button>
                                        </div>
                                      </div>

                                      {otherPockets.length > 0 && (
                                        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-100">
                                          <button
                                            type="button"
                                            onClick={() =>
                                              setMovingItemKey(
                                                isMovingThis ? null : moveKey,
                                              )
                                            }
                                            className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#1D3557] hover:text-[#6B1724]"
                                          >
                                            <ArrowRightLeft
                                              className="w-3 h-3"
                                              aria-hidden="true"
                                            />
                                            <span>Mover a otro bolsillo</span>
                                          </button>

                                          {isMovingThis && (
                                            <div className="flex flex-wrap gap-1.5">
                                              {otherPockets.map((target) => (
                                                <button
                                                  key={target.id}
                                                  type="button"
                                                  onClick={() => {
                                                    onMoveItem(
                                                      bolsillo.id,
                                                      item.id,
                                                      target.id,
                                                    );
                                                    setMovingItemKey(null);
                                                  }}
                                                  className="px-2 py-1 rounded border border-[#1B4332]/30 bg-emerald-50/70 hover:bg-[#1B4332] hover:text-white text-[11px] font-semibold text-[#1B4332] transition-colors"
                                                >
                                                  {target.icono} {target.nombre}
                                                </button>
                                              ))}
                                            </div>
                                          )}
                                        </div>
                                      )}
                                    </div>
                                  );
                                })}
                              </div>
                            )}

                            {/* Selector de destino propio del bolsillo */}
                            <div className="bg-[#F8F9FA] border border-slate-200 rounded-xl p-3 space-y-2.5">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <span className="text-xs font-bold text-[#1D3557] inline-flex items-center gap-1.5">
                                  <Truck
                                    className="w-3.5 h-3.5 text-[#1B4332]"
                                    aria-hidden="true"
                                  />
                                  <span>Destino de este bolsillo</span>
                                </span>
                                <span className="text-[11px] font-mono font-bold text-[#1B4332] tabular-nums">
                                  Flete {pocketZone.kind}:{' '}
                                  {formatCop(pocketZone.fee)}
                                </span>
                              </div>

                              <div className="grid grid-cols-2 gap-1.5 p-1 bg-white border border-slate-200 rounded-lg">
                                <button
                                  type="button"
                                  onClick={() =>
                                    onUpdatePocketDestination(bolsillo.id, {
                                      destino: 'urbano',
                                      zonaId: 'urbano-cisneros',
                                    })
                                  }
                                  className={`px-2.5 py-2 rounded-md text-xs font-semibold transition-colors ${
                                    bolsillo.destino === 'urbano'
                                      ? 'bg-[#1D3557] text-white'
                                      : 'text-slate-600 hover:bg-slate-50'
                                  }`}
                                >
                                  Casco urbano de Cisneros
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    onUpdatePocketDestination(bolsillo.id, {
                                      destino: 'vereda',
                                      zonaId:
                                        bolsillo.destino === 'vereda'
                                          ? bolsillo.zonaId
                                          : VEREDAL_ZONES[0].id,
                                    })
                                  }
                                  className={`px-2.5 py-2 rounded-md text-xs font-semibold transition-colors ${
                                    bolsillo.destino === 'vereda'
                                      ? 'bg-[#1B4332] text-white'
                                      : 'text-slate-600 hover:bg-slate-50'
                                  }`}
                                >
                                  Enviar a Vereda
                                </button>
                              </div>

                              {bolsillo.destino === 'vereda' && (
                                <select
                                  aria-label={`Vereda de destino para ${bolsillo.nombre}`}
                                  value={pocketZone.id}
                                  onChange={(e) =>
                                    onUpdatePocketDestination(bolsillo.id, {
                                      destino: 'vereda',
                                      zonaId: e.target.value,
                                    })
                                  }
                                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs font-medium bg-white text-[#1D3557]"
                                >
                                  {VEREDAL_ZONES.map((z) => (
                                    <option key={z.id} value={z.id}>
                                      {z.label} — Flete {formatCop(z.fee)}
                                    </option>
                                  ))}
                                </select>
                              )}

                              <input
                                type="text"
                                value={bolsillo.direccionDestino}
                                onChange={(e) =>
                                  onUpdatePocketDestination(bolsillo.id, {
                                    direccionDestino: e.target.value,
                                  })
                                }
                                placeholder={
                                  bolsillo.destino === 'vereda'
                                    ? 'Nombre de la finca o referencia en la vereda (opcional)'
                                    : 'Dirección específica si difiere de la principal (opcional)'
                                }
                                className="w-full px-3 py-1.5 rounded-lg border border-slate-200 text-xs bg-white"
                              />

                              <div className="flex items-center justify-between pt-1 border-t border-slate-200 text-xs">
                                <span className="font-semibold text-slate-600">
                                  Subtotal bolsillo ({pocketCount} ítems)
                                </span>
                                <span className="font-mono font-bold text-[#1D3557] tabular-nums">
                                  {formatCop(pocketSubtotal)}
                                </span>
                              </div>
                            </div>
                          </div>
                        )}
                      </section>
                    );
                  })}
                </div>
              )}

              {/* Checkout Ultra-Rápido: Despacho Inteligente sin retención de dinero en línea */}
              {summary.totalCount > 0 && (
                <form
                  id="carriel-checkout-form"
                  onSubmit={handleCheckoutSubmit}
                  className="space-y-4"
                  noValidate
                >
                  {/* Aviso Legal Ley 124 de 1994 para licores, bares, estancos y tabaco */}
                  {containsRestrictedAlcoholOrTobacco && (
                    <div
                      role="alert"
                      className="rounded-xl border-2 border-amber-500 bg-gradient-to-r from-amber-100 via-amber-50 to-yellow-50 p-3.5 flex items-start gap-2.5 shadow-xs"
                    >
                      <AlertTriangle
                        className="w-5 h-5 text-amber-800 shrink-0 mt-0.5"
                        aria-hidden="true"
                      />
                      <p className="text-xs font-bold text-amber-950 leading-relaxed">
                        🔞 Prohíbase el expendio de bebidas embriagantes y
                        tabaco a menores de edad (Ley 124 de 1994). El mandadero
                        exigirá documento de identidad original en puerta al
                        momento de la entrega.
                      </p>
                    </div>
                  )}

                  {/* Aviso de Filosofía de Intermediación Directa */}
                  <div className="bg-emerald-50/80 border border-[#1B4332]/25 rounded-xl p-3.5 flex items-start gap-2.5">
                    <ShieldCheck
                      className="w-4 h-4 text-[#1B4332] shrink-0 mt-0.5"
                      aria-hidden="true"
                    />
                    <div className="text-xs text-[#1B4332] space-y-0.5">
                      <p className="font-bold">
                        Despacho Inteligente ATENNTO · Pago 100% Contra Entrega
                      </p>
                      <p className="text-[11px] text-slate-700">
                        ATENNTO no procesa tarjetas ni retiene dinero en línea.
                        Enrutamos tu orden a cada comercio y a un mandadero de{' '}
                        <strong>Aquí Fue</strong>; pagas directamente en tu
                        puerta al recibir.
                      </p>
                    </div>
                  </div>

                  {/* Formulario Directo de Despacho */}
                  <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h3 className="text-xs font-bold text-[#1D3557] inline-flex items-center gap-1.5">
                          <UserCheck
                            className="w-4 h-4 text-[#1B4332]"
                            aria-hidden="true"
                          />
                          <span>Datos de entrega rápida</span>
                        </h3>
                        <p className="text-[11px] text-slate-500">
                          {activeServiceCouriersCount > 0
                            ? `${activeServiceCouriersCount} mandadero(s) Aquí Fue en servicio ahora`
                            : 'Red de despachos Aquí Fue Logística'}
                        </p>
                      </div>
                      {currentBuyer && (
                        <button
                          type="button"
                          onClick={onLogoutBuyer}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 text-[11px] font-medium text-slate-600 hover:bg-slate-100 shrink-0"
                        >
                          <LogOut className="w-3 h-3" aria-hidden="true" />
                          <span>Cambiar cliente</span>
                        </button>
                      )}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div className="space-y-1">
                        <label
                          htmlFor="carriel-buyer-name"
                          className="block text-[11px] font-semibold text-slate-600"
                        >
                          Nombre del cliente *
                        </label>
                        <input
                          id="carriel-buyer-name"
                          type="text"
                          placeholder="Ej. María Gómez"
                          value={buyerName}
                          onChange={(e) => setBuyerName(e.target.value)}
                          className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
                        />
                      </div>

                      <div className="space-y-1">
                        <label
                          htmlFor="carriel-buyer-wa"
                          className="block text-[11px] font-semibold text-slate-600"
                        >
                          WhatsApp *
                        </label>
                        <input
                          id="carriel-buyer-wa"
                          type="tel"
                          placeholder="Ej. 3115402290"
                          value={buyerWhatsapp}
                          onChange={(e) => setBuyerWhatsapp(e.target.value)}
                          className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
                        />
                      </div>

                      <div className="sm:col-span-2 space-y-1">
                        <label
                          htmlFor="carriel-buyer-address"
                          className="block text-[11px] font-semibold text-slate-600"
                        >
                          Dirección física o vereda *
                        </label>
                        <input
                          id="carriel-buyer-address"
                          type="text"
                          placeholder="Ej. Carrera 19 # 16-24 o Vereda El Limón, Finca La Esperanza"
                          value={buyerAddress}
                          onChange={(e) => setBuyerAddress(e.target.value)}
                          className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
                        />
                      </div>

                      <div className="sm:col-span-2 space-y-1">
                        <label
                          htmlFor="carriel-short-ref"
                          className="block text-[11px] font-bold text-[#6B1724]"
                        >
                          Punto de referencia visible (clave en casco urbano y veredas)
                        </label>
                        <input
                          id="carriel-short-ref"
                          type="text"
                          maxLength={120}
                          value={shortReference}
                          onChange={(e) => setShortReference(e.target.value)}
                          placeholder="Ej. Portón verde junto a la tienda Don Pedro, 100 m antes del puente..."
                          className="w-full px-3 py-2 rounded-lg border-2 border-[#6B1724]/30 focus:border-[#6B1724] text-sm font-medium bg-[#FAF6F0]/60"
                        />
                      </div>

                      <div className="sm:col-span-2 space-y-1">
                        <label
                          htmlFor="carriel-notes"
                          className="block text-[11px] font-semibold text-slate-600"
                        >
                          Notas de entrega / empaque (opcional)
                        </label>
                        <input
                          id="carriel-notes"
                          type="text"
                          value={notes}
                          onChange={(e) => setNotes(e.target.value)}
                          placeholder="Ej. Empacar carne separado del pan, pitar al llegar al portón..."
                          className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Clasificación del paquete por volumen/peso + tarifa y ETA dinámicos */}
                  <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <span className="text-xs font-bold text-[#1D3557] inline-flex items-center gap-1.5">
                          <Package
                            className="w-3.5 h-3.5 text-[#6B1724]"
                            aria-hidden="true"
                          />
                          <span>Tamaño y peso del paquete (Tarifa dinámica)</span>
                        </span>
                        <p className="text-[11px] text-slate-500">
                          Ajusta el flete real y filtra automáticamente los
                          vehículos aptos para tu carga.
                        </p>
                      </div>
                      <span className="font-mono text-[11px] font-bold text-[#1B4332] bg-emerald-50 border border-[#1B4332]/25 px-2 py-0.5 rounded tabular-nums">
                        Factor {activeTierConfig.tariffMultiplier.toFixed(2)}x
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      {PACKAGE_TIERS.map((tier) => {
                        const selected = activePackageTier === tier.id;
                        return (
                          <button
                            key={tier.id}
                            type="button"
                            onClick={() => setPackageTierOverride(tier.id)}
                            className={`text-left p-2.5 rounded-xl border transition-all ${
                              selected
                                ? 'bg-emerald-50/75 border-2 border-[#1B4332]'
                                : 'bg-[#F8F9FA] border-slate-200 hover:border-slate-300'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-1">
                              <span className="text-xs font-bold text-[#1D3557]">
                                {tier.emoji} {tier.label}
                              </span>
                              <span className="font-mono text-[10px] font-bold text-[#6B1724] tabular-nums">
                                {tier.tariffMultiplier.toFixed(2)}x
                              </span>
                            </div>
                            <p className="text-[11px] text-slate-500 mt-0.5">
                              {tier.weightRange} · +{tier.baseWaitMin} min base
                            </p>
                          </button>
                        );
                      })}
                    </div>

                    <div className="bg-[#FAF6F0] border border-[#8C4A27]/25 rounded-lg p-3 space-y-1.5 text-[11px]">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-bold text-[#1D3557] inline-flex items-center gap-1">
                          <Clock
                            className="w-3.5 h-3.5 text-[#1B4332]"
                            aria-hidden="true"
                          />
                          <span>
                            Tiempo estimado: ~{estimatedEta.totalMin} min
                          </span>
                        </span>
                        <span className="font-mono text-slate-600 tabular-nums">
                          {estimatedEta.pickupMin}m recogida +{' '}
                          {estimatedEta.deliveryMin}m entrega +{' '}
                          {estimatedEta.waitMin}m espera ({estimatedEta.totalKm}{' '}
                          km)
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-[#8C4A27]/15">
                        <span className="font-semibold text-[#1B4332]">
                          Vehículos habilitados:
                        </span>
                        {TRANSPORT_MODES.map((m) => {
                          const check = isTransportEligibleForPackage(
                            m.id,
                            activePackageTier,
                            hasVeredaDestination,
                          );
                          return (
                            <span
                              key={m.id}
                              className={`px-1.5 py-0.5 rounded border text-[10px] font-semibold ${
                                check.eligible
                                  ? 'bg-white border-[#1B4332]/30 text-[#1B4332]'
                                  : 'bg-slate-100 border-slate-200 text-slate-400 line-through'
                              }`}
                              title={
                                check.eligible
                                  ? `${m.label} habilitado (${m.avgSpeedKmh} km/h)`
                                  : check.reason
                              }
                            >
                              {m.emoji} {m.label.split(' ')[0]}
                            </span>
                          );
                        })}
                      </div>
                    </div>
                  </div>

                  {/* Punto exacto de entrega: Pin Leaflet arrastrable + Referencia corta rural */}
                  <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div>
                        <span className="block text-xs font-bold text-[#1D3557]">
                          Anclaje GPS exacto de entrega (Casa o Finca)
                        </span>
                        <span className="text-[11px] text-slate-500">
                          Arrastra el marcador o captura tu GPS actual para
                          guiar al mandadero sin pérdida.
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={handleCaptureGps}
                        disabled={gpsLoading}
                        className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-[#1B4332] hover:bg-[#143325] disabled:bg-slate-400 text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0 min-h-[40px]"
                      >
                        <LocateFixed className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>
                          {gpsLoading
                            ? 'Buscando GPS...'
                            : '📍 Capturar mi ubicación GPS actual'}
                        </span>
                      </button>
                    </div>

                    <CheckoutLocationMap
                      lat={deliveryLat}
                      lng={deliveryLng}
                      onChangeCoords={(lat, lng) => {
                        setDeliveryLat(lat);
                        setDeliveryLng(lng);
                        setHasCustomPin(true);
                        setGpsNotice(
                          'Punto de entrega ajustado manualmente en el mapa.',
                        );
                      }}
                    />

                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                      <span className="font-mono font-semibold text-[#1D3557] tabular-nums">
                        GPS anclado: {deliveryLat.toFixed(6)},{' '}
                        {deliveryLng.toFixed(6)}
                      </span>
                      {gpsNotice && (
                        <span className="font-semibold text-[#1B4332]">
                          {gpsNotice}
                        </span>
                      )}
                    </div>
                  </div>
                </form>
              )}
              </div>

              {/* Columna derecha fija en escritorio: Método de Pago, Desglose y Confirmación sin recortes */}
              {summary.totalCount > 0 && (
                <aside className="lg:col-span-5 lg:sticky lg:top-6 space-y-4">
                  {/* Selector de Método de Pago: Efectivo OTP, Transferencia WhatsApp o Wompi */}
                  <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-3 shadow-xs">
                    <div>
                      <span className="block text-sm font-bold text-[#1D3557]">
                        Método de Pago (Puerta o en Línea vía Wompi)
                      </span>
                      <p className="text-[11px] text-slate-500">
                        Elige entre pagar al recibir en tu puerta con código OTP
                        o pagar en línea con Nequi, PSE o Tarjetas vía Wompi.
                      </p>
                    </div>

                    <div className="grid grid-cols-1 gap-2.5">
                      {/* Opción 1: Efectivo Contra Entrega Rural */}
                      <div
                        className={`rounded-xl border transition-all ${
                          paymentMethod === 'contra_entrega'
                            ? 'bg-emerald-50/70 border-2 border-[#1B4332]'
                            : 'bg-[#F8F9FA] border-slate-200 hover:border-slate-300'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => setPaymentMethod('contra_entrega')}
                          className="w-full text-left p-3"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs sm:text-sm font-bold text-[#1D3557]">
                              💵 Efectivo Contra Entrega Rural
                            </span>
                            {paymentMethod === 'contra_entrega' && (
                              <CheckCircle2
                                className="w-4 h-4 text-[#1B4332] shrink-0"
                                aria-hidden="true"
                              />
                            )}
                          </div>
                          <p className="text-[11px] text-slate-600 mt-0.5">
                            Pagas en efectivo al mandadero al recibir tu pedido.
                            Indícanos con qué billete pagas para alistar el
                            cambio.
                          </p>
                        </button>

                        {paymentMethod === 'contra_entrega' && (
                          <div className="px-3 pb-3 pt-1 border-t border-[#1B4332]/15 space-y-2">
                            <label
                              htmlFor="carriel-cash-bill"
                              className="block text-[11px] font-bold text-[#1B4332]"
                            >
                              ¿Con cuánto billete pagas? (para alistar cambio)
                            </label>
                            <div className="flex flex-wrap gap-1.5">
                              {[
                                { label: 'Pago exacto', value: '' },
                                { label: '$20.000', value: '20000' },
                                { label: '$50.000', value: '50000' },
                                { label: '$100.000', value: '100000' },
                                { label: '$200.000', value: '200000' },
                              ].map((preset) => {
                                const isActive = cashBillInput === preset.value;
                                return (
                                  <button
                                    key={preset.label}
                                    type="button"
                                    onClick={() =>
                                      setCashBillInput(preset.value)
                                    }
                                    className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors ${
                                      isActive
                                        ? 'bg-[#1B4332] text-white border-[#1B4332]'
                                        : 'bg-white text-[#1D3557] border-slate-200 hover:bg-slate-50'
                                    }`}
                                  >
                                    {preset.label}
                                  </button>
                                );
                              })}
                            </div>

                            <div className="flex items-center gap-2">
                              <input
                                id="carriel-cash-bill"
                                type="number"
                                min={0}
                                step={1000}
                                value={cashBillInput}
                                onChange={(e) =>
                                  setCashBillInput(e.target.value)
                                }
                                placeholder={`Otro monto en COP (ej. ${Math.ceil(summary.grandTotal / 10000) * 10000})`}
                                className="flex-1 px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-mono bg-white"
                              />
                            </div>

                            {parsedCashGiven > 0 && !isCashInsufficient && (
                              <p className="text-[11px] font-semibold text-[#1B4332] font-mono tabular-nums">
                                ✓ Cambio a alistar por el mandadero:{' '}
                                {formatCop(estimatedCashChange)}
                              </p>
                            )}
                            {isCashInsufficient && (
                              <p className="text-[11px] font-semibold text-[#6B1724]">
                                El monto ({formatCop(parsedCashGiven)}) es menor
                                al total en puerta (
                                {formatCop(summary.grandTotal)}).
                              </p>
                            )}

                            {/* Medida de Seguridad Financiera contra pedidos fantasma (> $30.000 COP) */}
                            {requiresCashGhostOrderGuard && (
                              <div className="mt-2 rounded-xl border border-amber-400 bg-amber-50 p-3 space-y-2.5">
                                <div className="flex items-start gap-2">
                                  <AlertTriangle
                                    className="w-4 h-4 text-amber-800 shrink-0 mt-0.5"
                                    aria-hidden="true"
                                  />
                                  <div className="text-[11px] text-amber-950 space-y-1">
                                    <p className="font-bold">
                                      Aviso preventivo · Orden en efectivo superior a{' '}
                                      {formatCop(CASH_GHOST_ORDER_THRESHOLD_COP)}
                                    </p>
                                    <p className="leading-relaxed">
                                      Para proteger a los comercios y mandaderos de
                                      Cisneros contra pedidos fantasma o rechazos
                                      injustificados en puerta, te sugerimos pagar
                                      de forma segura por{' '}
                                      <strong>Wompi (Nequi / PSE)</strong> o
                                      confirmar estrictamente tu dirección y punto
                                      de referencia.
                                    </p>
                                  </div>
                                </div>

                                <button
                                  type="button"
                                  onClick={() => {
                                    setPaymentMethod('pasarela_wompi');
                                    setErrorMsg(null);
                                  }}
                                  className="w-full px-3 py-2 rounded-lg bg-[#1D3557] hover:bg-[#152843] text-white text-xs font-bold transition-colors"
                                >
                                  💳 Cambiar a Pago Digital Wompi (Nequi / PSE)
                                </button>

                                <label className="flex items-start gap-2 cursor-pointer rounded-lg bg-white border border-amber-300 p-2.5">
                                  <input
                                    type="checkbox"
                                    checked={confirmedHighValueCashAddress}
                                    onChange={(e) => {
                                      setConfirmedHighValueCashAddress(
                                        e.target.checked,
                                      );
                                      if (e.target.checked && errorMsg) {
                                        setErrorMsg(null);
                                      }
                                    }}
                                    className="mt-0.5 h-4 w-4 rounded border-amber-400 text-[#6B1724] focus:ring-[#6B1724] shrink-0"
                                  />
                                  <span className="text-[11px] text-slate-800 leading-snug">
                                    <strong>
                                      Confirmación estricta de dirección:
                                    </strong>{' '}
                                    verifiqué que mi dirección física y punto de
                                    referencia visible son exactos y me comprometo
                                    a recibir y pagar esta orden en puerta. *
                                  </span>
                                </label>
                              </div>
                            )}
                          </div>
                        )}
                      </div>

                      {/* Opción 2: Transferencia Directa Nequi / Bancolombia al entregar */}
                      <button
                        type="button"
                        onClick={() =>
                          setPaymentMethod('transferencia_directa')
                        }
                        className={`text-left p-3 rounded-xl border transition-all ${
                          paymentMethod === 'transferencia_directa'
                            ? 'bg-emerald-50/70 border-2 border-[#1B4332]'
                            : 'bg-[#F8F9FA] border-slate-200 hover:border-slate-300'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs sm:text-sm font-bold text-[#1D3557]">
                            📲 Transferencia Directa Nequi / Bancolombia al
                            entregar
                          </span>
                          {paymentMethod === 'transferencia_directa' && (
                            <CheckCircle2
                              className="w-4 h-4 text-[#1B4332] shrink-0"
                              aria-hidden="true"
                            />
                          )}
                        </div>
                        <p className="text-[11px] text-slate-600 mt-0.5">
                          Transfieres directo al comercio o mandadero al recibir
                          tu pedido y compartes tu comanda y comprobante por
                          WhatsApp.
                        </p>
                      </button>

                      {/* Método B: Pago Seguro en Línea (Nequi, PSE, Tarjetas vía Wompi) */}
                      <button
                        type="button"
                        onClick={() => setPaymentMethod('pasarela_wompi')}
                        className={`text-left p-3 rounded-xl border transition-all ${
                          paymentMethod === 'pasarela_wompi'
                            ? 'bg-sky-50/80 border-2 border-[#1D3557]'
                            : 'bg-[#F8F9FA] border-slate-200 hover:border-slate-300'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs sm:text-sm font-bold text-[#1D3557]">
                            💳 Pago Seguro en Línea (Nequi, PSE, Tarjetas vía
                            Wompi)
                          </span>
                          {paymentMethod === 'pasarela_wompi' && (
                            <CheckCircle2
                              className="w-4 h-4 text-[#1D3557] shrink-0"
                              aria-hidden="true"
                            />
                          )}
                        </div>
                        <p className="text-[11px] text-slate-600 mt-0.5">
                          Paga ahora con respaldo Bancolombia. Al aprobarse, tu
                          orden queda marcada como pagada en línea y se despacha
                          con código OTP de seguridad.
                        </p>
                      </button>
                    </div>
                  </div>

                  {/* Resumen de Compra y Botón de Confirmación */}
                  <div className="bg-white border-2 border-dashed border-[#8C4A27]/35 rounded-xl p-4 sm:p-5 space-y-3.5 shadow-sm">
                    <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-100">
                      <h3 className="font-display text-sm sm:text-base font-bold text-[#6B1724]">
                        Resumen de tu pedido
                      </h3>
                      <span className="text-[11px] font-semibold text-[#1B4332] bg-emerald-50 border border-[#1B4332]/20 px-2 py-0.5 rounded-md">
                        Precios verificados en servidor
                      </span>
                    </div>

                    <div className="space-y-2 text-xs sm:text-sm">
                      <div className="flex justify-between gap-2 text-slate-700">
                        <span>
                          Valor productos{' '}
                          <span className="text-[11px] text-[#1B4332] font-semibold">
                            (100% al comercio)
                          </span>
                        </span>
                        <span className="font-mono tabular-nums font-semibold text-[#1D3557] shrink-0">
                          {formatCop(summary.productsSubtotal)}
                        </span>
                      </div>

                      <div className="space-y-1">
                        <div className="flex justify-between gap-2 text-slate-700">
                          <span>
                            Flete y transporte{' '}
                            <span className="text-[11px] text-slate-500">
                              (al mandadero Aquí Fue)
                            </span>
                          </span>
                          <span className="font-mono tabular-nums font-semibold text-[#1D3557] shrink-0">
                            {formatCop(summary.totalFreight)}
                          </span>
                        </div>
                        {summary.freightRoutes.map((route) => (
                          <div
                            key={route.zonaId}
                            className="flex justify-between text-[11px] text-slate-500 pl-3"
                          >
                            <span className="truncate pr-2">
                              • {route.kind}: {route.zonaLabel} (
                              {route.pocketNames.join(', ')})
                            </span>
                            <span className="font-mono tabular-nums shrink-0">
                              {formatCop(route.fee)}
                            </span>
                          </div>
                        ))}
                      </div>

                      <div className="flex justify-between gap-2 text-slate-700">
                        <span>Tarifa de Conexión Tecnológica ATENNTO</span>
                        <span className="font-mono tabular-nums font-semibold text-[#6B1724] shrink-0">
                          {formatCop(summary.connectionFee)}
                        </span>
                      </div>

                      <div className="flex justify-between items-baseline pt-2.5 border-t border-slate-200">
                        <div>
                          <span className="block font-bold text-[#1D3557]">
                            {paymentMethod === 'pasarela_wompi'
                              ? 'TOTAL A PAGAR CON WOMPI'
                              : 'TOTAL A PAGAR EN LA PUERTA'}
                          </span>
                          <span className="text-[11px] text-slate-500">
                            {paymentMethod === 'pasarela_wompi'
                              ? 'Pago seguro en línea (Nequi, PSE o Tarjetas vía Wompi)'
                              : paymentMethod === 'contra_entrega'
                                ? parsedCashGiven > 0 && !isCashInsufficient
                                  ? `Efectivo · Pagas con ${formatCop(parsedCashGiven)} (cambio ${formatCop(estimatedCashChange)})`
                                  : 'Efectivo contra entrega rural con PIN OTP'
                                : 'Transferencia directa Nequi / Bancolombia con comanda a WhatsApp'}
                          </span>
                        </div>
                        <span className="font-mono text-xl font-bold text-[#1B4332] tabular-nums shrink-0">
                          {formatCop(summary.grandTotal)}
                        </span>
                      </div>
                    </div>

                    {/* Casilla legal obligatoria (Términos y Ley 1581) antes de confirmar */}
                    <div
                      className={`rounded-xl border p-3 transition-colors ${
                        errorMsg && !acceptedCarrielTerms
                          ? 'bg-rose-50 border-[#6B1724] ring-1 ring-[#6B1724]/30'
                          : 'bg-[#F9F8F6] border-[#8C4A27]/30'
                      }`}
                    >
                      <label className="flex items-start gap-2.5 cursor-pointer">
                        <input
                          type="checkbox"
                          required
                          checked={acceptedCarrielTerms}
                          onChange={(e) => {
                            setAcceptedCarrielTerms(e.target.checked);
                            if (e.target.checked && errorMsg) setErrorMsg(null);
                          }}
                          className="mt-0.5 h-4 w-4 rounded border-slate-400 text-[#6B1724] focus:ring-[#6B1724] shrink-0"
                        />
                        <span className="text-[11px] sm:text-xs text-slate-700 leading-snug">
                          Acepto los{' '}
                          <button
                            type="button"
                            onClick={() => window.abrirModalTerminos?.('general')}
                            className="font-bold text-[#1D3557] underline hover:text-[#6B1724]"
                          >
                            Términos y Condiciones
                          </button>{' '}
                          y autorizo el tratamiento de mis datos personales según la{' '}
                          <button
                            type="button"
                            onClick={() => window.abrirModalTerminos?.('pqrs')}
                            className="font-bold text-[#1B4332] underline hover:text-[#6B1724]"
                          >
                            Ley 1581
                          </button>{' '}
                          para despachar este pedido. *
                        </span>
                      </label>
                    </div>

                    {errorMsg && (
                      <p
                        role="alert"
                        className="text-xs sm:text-sm text-[#6B1724] bg-rose-50 border border-[#6B1724]/30 rounded-lg px-3.5 py-2.5 font-semibold"
                      >
                        {errorMsg}
                      </p>
                    )}

                    <button
                      type="submit"
                      form="carriel-checkout-form"
                      disabled={isSubmitting}
                      className={`w-full inline-flex items-center justify-center gap-2 px-5 py-3.5 rounded-xl text-white text-sm sm:text-base font-bold transition-colors shadow-sm min-h-[52px] disabled:opacity-65 disabled:cursor-not-allowed ${
                        paymentMethod === 'pasarela_wompi'
                          ? 'bg-[#1D3557] hover:bg-[#152843]'
                          : 'bg-[#6B1724] hover:bg-[#58121D]'
                      }`}
                    >
                      {isSubmitting ? (
                        <>
                          <Loader2
                            className="w-4 h-4 animate-spin shrink-0"
                            aria-hidden="true"
                          />
                          <span>Validando pedido en servidor...</span>
                        </>
                      ) : (
                        <span>
                          {paymentMethod === 'pasarela_wompi'
                            ? '💳 Pagar en Línea con Wompi'
                            : paymentMethod === 'transferencia_directa'
                              ? '📲 Confirmar Pedido y Transferencia'
                              : '🚀 Confirmar y Enviar Despacho'}
                        </span>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => onOpenChange(false)}
                      className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs sm:text-sm font-semibold transition-colors"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Seguir agregando productos</span>
                    </button>
                  </div>
                </aside>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}

export { CarrielDrawer as CarrielPage };
