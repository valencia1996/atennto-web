import { useState, useEffect, useRef, type FormEvent } from 'react';
import {
  Plus,
  LogOut,
  ArrowLeft,
  Save,
  Check,
  CheckCircle2,
  Store,
  CreditCard,
  Wrench,
  MessageCircle,
  ExternalLink,
  X,
  Share2,
  Palette,
  BookOpen,
  PackageCheck,
  BarChart3,
  Bot,
  Lock,
  Wallet,
  LocateFixed,
  MapPin,
  Calendar,
  Copy,
  QrCode,
} from 'lucide-react';
import {
  copyBusinessDirectUrl,
  downloadBusinessQrPng,
} from '../utils/businessShareQr';
import { compressImageUnder500Kb } from '../services/repositories/mediaService';
import {
  ATENNTO_WHATSAPP,
  DIRECTORY_TAGS,
  MACRO_SECTORS,
  getBusinessCoordinates,
  type AppointmentRecord,
  type AtenntoBillingConfig,
  type BrandColors,
  type BusinessKybProfile,
  type BusinessPlan,
  type BusinessRating,
  type BusinessRecord,
  type CatalogItem,
  type DirectoryTag,
  type ErpData,
  type MacroSector,
  type OmnichannelMessage,
  type OrderRecord,
  type OrderStatus,
  type OwnerRecord,
  type ReceiverBankAccount,
  type SocialLinks,
  type WalletTransaction,
} from '../data/directory';
import {
  ADVISORY_SERVICES,
  MERCHANT_PLANS,
  SOFTWARE_TIERS,
} from '../data/catalog';
import { AtenntoLogo } from './AtenntoLogo';
import {
  BrandTabPanel,
  canAccessFeature,
  CatalogTabPanel,
  CocoAdvisorTabPanel,
  ErpTabPanel,
  LockedFeatureCard,
  SalesTabPanel,
  SocialsTabPanel,
} from './DashboardModules';
import { WalletTabPanel } from './WalletTabPanel';
import { AppointmentManagerPanel } from './AppointmentManagerPanel';
import { PushNotificationBar } from './PushNotificationBar';
import { MerchantKybSeal } from './MerchantKybSeal';
import { MerchantKybApplicationForm } from './MerchantKybApplicationForm';
import type {
  NotificationPermissionState,
  QuietHoursConfig,
} from '../utils/webNotifications';

export interface DashboardPushControls {
  permission: NotificationPermissionState;
  enabled: boolean;
  soundEnabled: boolean;
  quietHours: QuietHoursConfig;
  feedbackMessage: string | null;
  onEnable: () => void;
  onToggleEnabled: () => void;
  onToggleSound: () => void;
  onUpdateQuietHours: (next: QuietHoursConfig) => void;
  onSendTest: () => void;
}

export type DashboardTab =
  | 'ficha'
  | 'redes'
  | 'marca'
  | 'catalogo'
  | 'agenda'
  | 'ventas'
  | 'billetera'
  | 'erp'
  | 'coco'
  | 'membresia'
  | 'servicios';

export interface AddBusinessPayload {
  nombre: string;
  sector: MacroSector;
  direccion: string;
  telefono: string;
  descripcion: string;
  kyb?: BusinessKybProfile;
}

export type AsyncSaveResult = { ok: boolean; error?: string; merchant?: BusinessRecord };

interface MerchantDashboardProps {
  owner: OwnerRecord;
  businesses: BusinessRecord[];
  selectedBusiness: BusinessRecord | null;
  orders: OrderRecord[];
  walletTransactions: WalletTransaction[];
  ratings: BusinessRating[];
  omnichannelMessages: OmnichannelMessage[];
  activeTab: DashboardTab;
  onChangeTab: (tab: DashboardTab) => void;
  onSelectBusiness: (businessId: string) => void;
  onUpdateBusiness: (
    updated: BusinessRecord,
  ) => Promise<AsyncSaveResult | void> | void;
  onAddBusiness: (payload: AddBusinessPayload) => void;
  onChangePlan: (
    businessId: string,
    plan: BusinessPlan,
  ) => Promise<AsyncSaveResult | void> | void;
  onUpdateOrderStatus: (orderId: string, status: OrderStatus) => void;
  onInspectOrderTracker: (orderId: string) => void;
  onSaveReceiverAccount: (
    businessId: string,
    account: ReceiverBankAccount,
  ) => Promise<AsyncSaveResult | void> | void;
  onSaveBillingConfig: (
    businessId: string,
    config: AtenntoBillingConfig,
  ) => Promise<AsyncSaveResult | void> | void;
  onRequestBankTransfer: (
    businessId: string,
    amount: number,
  ) => Promise<{ ok: boolean; error?: string } | void> | void;
  onCrossMembershipFromBalance: (
    businessId: string,
    amount: number,
    planLabel: string,
  ) => Promise<{ ok: boolean; error?: string } | void> | void;
  onUpdateOmnichannelMessage: (msg: OmnichannelMessage) => void;
  onLogout: () => void;
  onBackToPublic: () => void;
  onPreviewBusiness: (business: BusinessRecord) => void;
  pushNotifications: DashboardPushControls;
  availableTags?: DirectoryTag[];
  appointments?: AppointmentRecord[];
  onUpdateAppointment?: (
    updated: AppointmentRecord,
  ) => Promise<{ ok: boolean; error?: string } | void> | void;
}

export function MerchantDashboard({
  owner,
  businesses,
  selectedBusiness,
  orders,
  walletTransactions,
  ratings,
  omnichannelMessages,
  activeTab,
  onChangeTab,
  onSelectBusiness,
  onUpdateBusiness,
  onAddBusiness,
  onChangePlan,
  onUpdateOrderStatus,
  onInspectOrderTracker,
  onSaveReceiverAccount,
  onSaveBillingConfig,
  onRequestBankTransfer,
  onCrossMembershipFromBalance,
  onUpdateOmnichannelMessage,
  onLogout,
  onBackToPublic,
  onPreviewBusiness,
  pushNotifications,
  availableTags = DIRECTORY_TAGS,
  appointments = [],
  onUpdateAppointment,
}: MerchantDashboardProps) {
  // Editable form state for "Mi Ficha"
  const [nombre, setNombre] = useState('');
  const [sector, setSector] = useState<MacroSector>('Gastronomía');
  const [telefono, setTelefono] = useState('');
  const [direccion, setDireccion] = useState('');
  const [mapsQuery, setMapsQuery] = useState('');
  const [latInput, setLatInput] = useState('6.5390');
  const [lngInput, setLngInput] = useState('-75.0875');
  const [gpsStatus, setGpsStatus] = useState<string | null>(null);
  const [horario, setHorario] = useState('');
  const [descripcion, setDescripcion] = useState('');
  const [foto, setFoto] = useState('');
  const [tags, setTags] = useState<DirectoryTag[]>([]);
  const [saveFeedback, setSaveFeedback] = useState<string | null>(null);
  const [fichaError, setFichaError] = useState<string | null>(null);
  const [savingFicha, setSavingFicha] = useState(false);
  const [shareFeedback, setShareFeedback] = useState<string | null>(null);
  const [downloadingQr, setDownloadingQr] = useState(false);

  // Add another business modal state
  const [showAddModal, setShowAddModal] = useState(false);

  useEffect(() => {
    if (!showAddModal) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setShowAddModal(false);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [showAddModal]);

  // Membership & 1-click service requests feedback
  const [planFeedback, setPlanFeedback] = useState<string | null>(null);
  const [planError, setPlanError] = useState<string | null>(null);
  const [requestedService, setRequestedService] = useState<{
    title: string;
    price: string;
    whatsappUrl: string;
  } | null>(null);

  const lastBusinessIdRef = useRef<string | null>(null);

  useEffect(() => {
    if (!selectedBusiness) return;
    const switchedBusiness = lastBusinessIdRef.current !== selectedBusiness.id;
    lastBusinessIdRef.current = selectedBusiness.id;
    const baseCoords = getBusinessCoordinates(selectedBusiness);
    setNombre(selectedBusiness.nombre);
    setSector(selectedBusiness.sector);
    setTelefono(selectedBusiness.telefono);
    setDireccion(selectedBusiness.direccion);
    setMapsQuery(selectedBusiness.mapsQuery || '');
    setLatInput(String(baseCoords.lat));
    setLngInput(String(baseCoords.lng));
    setGpsStatus(null);
    setHorario(selectedBusiness.horario || '');
    setDescripcion(selectedBusiness.descripcion);
    setFoto(selectedBusiness.foto ?? '');
    setTags(selectedBusiness.tags);
    if (switchedBusiness) {
      setSaveFeedback(null);
      setFichaError(null);
      setPlanFeedback(null);
      setPlanError(null);
      setShareFeedback(null);
    }
  }, [selectedBusiness]);

  const handleCopyDirectLink = async () => {
    if (!selectedBusiness) return;
    const result = await copyBusinessDirectUrl(selectedBusiness);
    setShareFeedback(
      result.ok
        ? 'Enlace directo (?comercio=) copiado al portapapeles.'
        : `Copia manual del enlace: ${result.url}`,
    );
    window.setTimeout(() => setShareFeedback(null), 3200);
  };

  const handleDownloadBusinessQr = async () => {
    if (!selectedBusiness || downloadingQr) return;
    setDownloadingQr(true);
    try {
      await downloadBusinessQrPng(selectedBusiness);
      setShareFeedback('Código QR PNG listo para imprimir o compartir.');
      window.setTimeout(() => setShareFeedback(null), 3200);
    } catch {
      setShareFeedback('No se pudo generar el QR en este dispositivo.');
      window.setTimeout(() => setShareFeedback(null), 3200);
    } finally {
      setDownloadingQr(false);
    }
  };

  const handleCaptureMerchantGps = () => {
    setGpsStatus(null);
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setGpsStatus('Navegador sin GPS. Ajusta manualmente latitud y longitud.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLatInput(pos.coords.latitude.toFixed(6));
        setLngInput(pos.coords.longitude.toFixed(6));
        setGpsStatus('Coordenadas GPS del local capturadas. Recuerda guardar cambios.');
      },
      () => {
        setGpsStatus('No se pudo obtener ubicación (señal débil o permiso denegado). Puedes editar los campos manualmente.');
      },
      { enableHighAccuracy: true, timeout: 6500, maximumAge: 45000 },
    );
  };

  const handleToggleTag = (tag: DirectoryTag) => {
    setTags((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag],
    );
  };

  const handleSaveFicha = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedBusiness || savingFicha) return;
    setFichaError(null);
    setSaveFeedback(null);

    if (nombre.trim().length < 2 || direccion.trim().length < 3) {
      setFichaError('El nombre y la dirección del comercio son obligatorios.');
      return;
    }
    const cleanPhone = telefono.replace(/\D/g, '');
    if (cleanPhone.length < 7) {
      setFichaError('Ingresa un número de WhatsApp válido.');
      return;
    }

    const parsedLat = Number(latInput);
    const parsedLng = Number(lngInput);
    const fallbackCoords = getBusinessCoordinates(selectedBusiness);
    const finalLat =
      Number.isFinite(parsedLat) && parsedLat >= -90 && parsedLat <= 90
        ? Number(parsedLat.toFixed(6))
        : fallbackCoords.lat;
    const finalLng =
      Number.isFinite(parsedLng) && parsedLng >= -180 && parsedLng <= 180
        ? Number(parsedLng.toFixed(6))
        : fallbackCoords.lng;

    setSavingFicha(true);
    try {
      const result = await onUpdateBusiness({
        ...selectedBusiness,
        nombre: nombre.trim(),
        sector,
        telefono: cleanPhone.startsWith('57') ? cleanPhone : `57${cleanPhone}`,
        direccion: direccion.trim(),
        mapsQuery: mapsQuery.trim() || undefined,
        lat: finalLat,
        lng: finalLng,
        horario: horario.trim() || undefined,
        descripcion: descripcion.trim(),
        foto: foto.trim() || selectedBusiness.foto,
        tags: tags.length > 0 ? tags : selectedBusiness.tags,
      });
      if (result && result.ok === false) {
        setFichaError(
          result.error ||
            'No se pudieron guardar los cambios en el servidor. Intenta de nuevo.',
        );
        return;
      }
      setSaveFeedback(
        'Cambios guardados en el servidor. Tu ficha y coordenadas GPS ya se actualizaron en la vitrina pública.',
      );
    } finally {
      setSavingFicha(false);
    }
  };

  const handlePlanSwitch = async (planId: BusinessPlan, planLabel: string) => {
    if (!selectedBusiness) return;
    setPlanError(null);
    setPlanFeedback(null);
    const result = await onChangePlan(selectedBusiness.id, planId);
    if (result && result.ok === false) {
      setPlanError(
        result.error ||
          'El cambio de plan requiere confirmación de pago Wompi o activación desde Torre de Control.',
      );
      return;
    }
    setPlanFeedback(
      `Plan actualizado a ${planLabel} para "${selectedBusiness.nombre}". Los permisos y la vitrina pública ya están actualizados.`,
    );
  };

  const handleOneClickService = (title: string, price: string) => {
    const bizLabel = selectedBusiness ? selectedBusiness.nombre : 'mi negocio';
    const message = `Hola ATENNTO, soy ${owner.nombre} (desde Mi Panel de Comerciante).\nQuiero contratar con tarifa preferencial para "${bizLabel}":\n• Servicio / Desarrollo: ${title}\n• Tarifa de referencia: ${price}\n• Mi WhatsApp: ${owner.telefono}`;
    setRequestedService({
      title,
      price,
      whatsappUrl: `https://wa.me/${ATENNTO_WHATSAPP}?text=${encodeURIComponent(
        message,
      )}`,
    });
  };

  const activePlan = selectedBusiness?.plan ?? 'vecino';
  const businessOrders = selectedBusiness
    ? orders.filter((o) => o.businessId === selectedBusiness.id)
    : [];
  const businessTransactions = selectedBusiness
    ? walletTransactions.filter((t) => t.businessId === selectedBusiness.id)
    : [];
  const businessMessages = selectedBusiness
    ? omnichannelMessages.filter((m) => m.businessId === selectedBusiness.id)
    : [];

  const tabItems: Array<{
    id: DashboardTab;
    label: string;
    icon: typeof Store;
    minPlan: BusinessPlan;
  }> = [
    { id: 'ficha', label: 'Mi Ficha', icon: Store, minPlan: 'vecino' },
    { id: 'redes', label: 'Redes', icon: Share2, minPlan: 'parcero' },
    { id: 'marca', label: 'Marca', icon: Palette, minPlan: 'parcero' },
    { id: 'catalogo', label: 'Catálogo', icon: BookOpen, minPlan: 'parcero' },
    { id: 'agenda', label: 'Agenda y Citas', icon: Calendar, minPlan: 'parcero' },
    {
      id: 'ventas',
      label: 'Gestión de Pedidos',
      icon: PackageCheck,
      minPlan: 'socio',
    },
    {
      id: 'billetera',
      label: 'Billetera y Cuentas',
      icon: Wallet,
      minPlan: 'vecino',
    },
    { id: 'erp', label: 'Gestión ERP', icon: BarChart3, minPlan: 'padrino' },
    { id: 'coco', label: 'COCO Asesor', icon: Bot, minPlan: 'padrino' },
    { id: 'membresia', label: 'Mi Membresía', icon: CreditCard, minPlan: 'vecino' },
    { id: 'servicios', label: 'Servicios', icon: Wrench, minPlan: 'vecino' },
  ];

  return (
    <div className="min-h-[calc(100dvh-4rem)] bg-[#F8F9FA] pb-20">
      {/* Private Dashboard Top Workspace Bar */}
      <div className="bg-white border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-5 space-y-5">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <AtenntoLogo className="h-11 sm:h-12 w-auto shrink-0" />
              <div className="border-l border-slate-200 pl-4">
                <p className="text-xs font-semibold text-[#1B4332]">
                  Panel Privado de Comerciante
                </p>
                <h1 className="font-display text-lg sm:text-xl font-bold text-[#1D3557]">
                  Hola, {owner.nombre}
                </h1>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={onBackToPublic}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#F8F9FA] hover:bg-slate-200/70 border border-slate-300 text-xs sm:text-sm font-medium text-[#1D3557] transition-colors min-h-[40px]"
              >
                <ArrowLeft className="w-4 h-4" aria-hidden="true" />
                <span>Portal Público</span>
              </button>
              <button
                type="button"
                onClick={onLogout}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white hover:bg-rose-50 border border-slate-300 text-xs sm:text-sm font-medium text-[#6B1724] transition-colors min-h-[40px] whitespace-nowrap"
              >
                <LogOut className="w-4 h-4" aria-hidden="true" />
                <span>Cerrar Sesión</span>
              </button>
            </div>
          </div>

          {/* Multi-business Selector Row */}
          <div className="bg-[#F8F9FA] border border-slate-200 rounded-xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex flex-col sm:flex-row sm:items-center gap-3 flex-1">
              <label
                htmlFor="business-selector"
                className="text-xs font-semibold text-[#1D3557] whitespace-nowrap"
              >
                Comercio activo ({businesses.length}):
              </label>
              <select
                id="business-selector"
                value={selectedBusiness?.id || ''}
                onChange={(e) => onSelectBusiness(e.target.value)}
                className="flex-1 max-w-md px-3.5 py-2.5 rounded-lg border border-slate-300 bg-white text-sm font-semibold text-[#1D3557] focus:outline-none focus:border-[#6B1724]"
              >
                {businesses.map((biz) => (
                  <option key={biz.id} value={biz.id}>
                    {biz.nombre} · Plan{' '}
                    {biz.plan.charAt(0).toUpperCase() + biz.plan.slice(1)}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              {selectedBusiness && (
                <>
                  <button
                    type="button"
                    onClick={() => onPreviewBusiness(selectedBusiness)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white hover:bg-slate-100 border border-slate-300 text-xs sm:text-sm font-medium text-[#1D3557] transition-colors min-h-[40px]"
                  >
                    <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Ver ficha pública</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      void handleCopyDirectLink();
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white hover:bg-slate-100 border border-slate-300 text-xs sm:text-sm font-medium text-[#1D3557] transition-colors min-h-[40px]"
                  >
                    <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Copiar enlace</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      void handleDownloadBusinessQr();
                    }}
                    disabled={downloadingQr}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#1B4332] hover:bg-[#143326] disabled:opacity-60 text-white text-xs sm:text-sm font-medium transition-colors min-h-[40px]"
                  >
                    <QrCode className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{downloadingQr ? 'Generando QR…' : 'Descargar QR PNG'}</span>
                  </button>
                </>
              )}
              <button
                type="button"
                onClick={() => setShowAddModal(true)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#6B1724] hover:bg-[#58121D] text-white text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap min-h-[40px]"
              >
                <Plus className="w-4 h-4" aria-hidden="true" />
                <span>+ Registrar otro comercio</span>
              </button>
            </div>
          </div>

          {shareFeedback && (
            <div className="px-3.5 py-2 rounded-lg bg-emerald-50 border border-emerald-200 text-xs font-semibold text-[#1B4332] flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{shareFeedback}</span>
            </div>
          )}

          {selectedBusiness && (
            <MerchantKybSeal business={selectedBusiness} variant="banner" />
          )}

          <PushNotificationBar
            role="merchant"
            permission={pushNotifications.permission}
            enabled={pushNotifications.enabled}
            soundEnabled={pushNotifications.soundEnabled}
            quietHours={pushNotifications.quietHours}
            feedbackMessage={pushNotifications.feedbackMessage}
            onEnable={pushNotifications.onEnable}
            onToggleEnabled={pushNotifications.onToggleEnabled}
            onToggleSound={pushNotifications.onToggleSound}
            onUpdateQuietHours={pushNotifications.onUpdateQuietHours}
            onSendTest={pushNotifications.onSendTest}
          />

          {/* Conditional Plan-Aware Dashboard Tabs */}
          <div
            role="tablist"
            aria-label="Secciones del panel de comerciante"
            className="flex flex-wrap items-center gap-2 pt-1"
          >
            {tabItems.map((tab) => {
              const Icon = tab.icon;
              const unlocked = canAccessFeature(activePlan, tab.minPlan);
              const isActive = activeTab === tab.id;

              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => onChangeTab(tab.id)}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap min-h-[40px] ${
                    isActive
                      ? 'bg-[#1D3557] text-white'
                      : unlocked
                        ? 'bg-[#F8F9FA] text-slate-700 hover:text-[#1D3557] border border-slate-200'
                        : 'bg-slate-100 text-slate-500 border border-slate-200 hover:border-[#6B1724]/40'
                  }`}
                >
                  {unlocked ? (
                    <Icon className="w-4 h-4" aria-hidden="true" />
                  ) : (
                    <Lock className="w-3.5 h-3.5 text-[#6B1724]" aria-hidden="true" />
                  )}
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Main Dashboard Content */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {!selectedBusiness ? (
          <div className="bg-white border border-slate-200 rounded-xl p-8 text-center space-y-4">
            <h2 className="font-display text-xl font-bold text-[#1D3557]">
              Aún no tienes comercios registrados en tu cuenta
            </h2>
            <button
              type="button"
              onClick={() => setShowAddModal(true)}
              className="inline-flex items-center gap-2 px-5 py-3 rounded-lg bg-[#6B1724] text-white text-sm font-semibold"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              <span>+ Registrar otro comercio</span>
            </button>
          </div>
        ) : activeTab === 'ficha' ? (
          <form
            onSubmit={handleSaveFicha}
            className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8 space-y-6 max-w-4xl"
            noValidate
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-slate-200">
              <div>
                <h2 className="font-display text-xl font-bold text-[#1D3557]">
                  Editar Datos Básicos y Mapa
                </h2>
                <p className="text-xs sm:text-sm text-slate-600">
                  {selectedBusiness.plan === 'vecino'
                    ? 'En Plan Vecino ($0) editas únicamente tus datos básicos, ubicación en Google Maps y 1 foto fija.'
                    : `Actualiza los datos principales y ubicación de ${selectedBusiness.nombre}.`}
                </p>
              </div>
              <span className="text-xs font-semibold text-[#1B4332]">
                Plan activo: {selectedBusiness.plan.toUpperCase()}
              </span>
            </div>

            {fichaError && (
              <p
                role="alert"
                className="text-xs sm:text-sm text-[#6B1724] bg-rose-50 border border-[#6B1724]/25 rounded-lg px-4 py-3"
              >
                {fichaError}
              </p>
            )}

            {saveFeedback && (
              <div
                role="status"
                className="flex items-center gap-2.5 text-xs sm:text-sm text-[#1B4332] bg-emerald-50 border border-[#1B4332]/25 rounded-lg px-4 py-3 font-medium"
              >
                <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{saveFeedback}</span>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
              <div className="space-y-1.5">
                <label
                  htmlFor="edit-nombre"
                  className="block text-xs font-semibold text-[#1D3557]"
                >
                  Nombre comercial *
                </label>
                <input
                  id="edit-nombre"
                  type="text"
                  value={nombre}
                  onChange={(e) => setNombre(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:border-[#6B1724]"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="edit-sector"
                  className="block text-xs font-semibold text-[#1D3557]"
                >
                  Categoría / Sector Macro
                </label>
                <select
                  id="edit-sector"
                  value={sector}
                  onChange={(e) => setSector(e.target.value as MacroSector)}
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm bg-white focus:outline-none focus:border-[#6B1724]"
                >
                  {MACRO_SECTORS.filter((s) => s.id !== 'Todos').map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="edit-whatsapp"
                  className="block text-xs font-semibold text-[#1D3557]"
                >
                  Teléfono / WhatsApp directo *
                </label>
                <input
                  id="edit-whatsapp"
                  type="tel"
                  value={telefono}
                  onChange={(e) => setTelefono(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm font-mono tabular-nums focus:outline-none focus:border-[#6B1724]"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="edit-horario"
                  className="block text-xs font-semibold text-[#1D3557]"
                >
                  Horarios de atención
                </label>
                <input
                  id="edit-horario"
                  type="text"
                  value={horario}
                  onChange={(e) => setHorario(e.target.value)}
                  placeholder="Ej. Lun a Sáb · 8:00 a.m. – 7:00 p.m."
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:border-[#6B1724]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
              <div className="space-y-1.5">
                <label
                  htmlFor="edit-direccion"
                  className="block text-xs font-semibold text-[#1D3557]"
                >
                  Dirección física en Cisneros o vereda *
                </label>
                <input
                  id="edit-direccion"
                  type="text"
                  value={direccion}
                  onChange={(e) => setDireccion(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:border-[#6B1724]"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="edit-maps"
                  className="block text-xs font-semibold text-[#1D3557]"
                >
                  Referencia para Google Maps
                </label>
                <input
                  id="edit-maps"
                  type="text"
                  value={mapsQuery}
                  onChange={(e) => setMapsQuery(e.target.value)}
                  placeholder="Ej. Parque Principal Cisneros Antioquia"
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:border-[#6B1724]"
                />
              </div>
            </div>

            {/* Coordenadas GPS editables para recogida de mandaderos */}
            <div className="bg-[#F8F9FA] border border-slate-200 rounded-xl p-4 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-bold text-[#1D3557] inline-flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-[#6B1724]" aria-hidden="true" />
                    <span>Coordenadas GPS del Local (Cisneros)</span>
                  </p>
                  <p className="text-[11px] text-slate-500">
                    Usadas por mandaderos y mapa de seguimiento para recoger tus
                    pedidos sin demoras.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleCaptureMerchantGps}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#1D3557] hover:bg-[#162944] text-white text-xs font-semibold shrink-0 min-h-[38px]"
                >
                  <LocateFixed className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Capturar GPS actual</span>
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label
                    htmlFor="edit-lat"
                    className="block text-[11px] font-semibold text-[#1D3557]"
                  >
                    Latitud GPS
                  </label>
                  <input
                    id="edit-lat"
                    type="number"
                    step="0.000001"
                    value={latInput}
                    onChange={(e) => setLatInput(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white font-mono text-xs sm:text-sm tabular-nums"
                  />
                </div>
                <div className="space-y-1">
                  <label
                    htmlFor="edit-lng"
                    className="block text-[11px] font-semibold text-[#1D3557]"
                  >
                    Longitud GPS
                  </label>
                  <input
                    id="edit-lng"
                    type="number"
                    step="0.000001"
                    value={lngInput}
                    onChange={(e) => setLngInput(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white font-mono text-xs sm:text-sm tabular-nums"
                  />
                </div>
              </div>
              {gpsStatus && (
                <p className="text-xs font-semibold text-[#1B4332]">
                  {gpsStatus}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="edit-descripcion"
                className="block text-xs font-semibold text-[#1D3557]"
              >
                Descripción corta en el directorio
              </label>
              <textarea
                id="edit-descripcion"
                rows={3}
                value={descripcion}
                onChange={(e) => setDescripcion(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:border-[#6B1724]"
              />
            </div>

            <div className="space-y-2">
              <label
                htmlFor="edit-foto"
                className="block text-xs font-semibold text-[#1D3557]"
              >
                Foto principal del local (se muestra en tu tarjeta)
              </label>
              <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3">
                {foto.trim() && (
                  <img
                    src={foto.trim()}
                    alt={nombre || 'Vista previa del local'}
                    className="w-16 h-16 rounded-lg object-cover border border-slate-200 shrink-0 bg-slate-100"
                  />
                )}
                <input
                  id="edit-foto"
                  type="text"
                  value={foto}
                  onChange={(e) => setFoto(e.target.value)}
                  placeholder="Pega una URL de imagen o sube una foto"
                  className="flex-1 w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:border-[#6B1724]"
                />
                <label className="inline-flex items-center justify-center px-3.5 py-2.5 rounded-lg bg-[#F8F9FA] hover:bg-slate-200/70 border border-slate-300 text-xs font-semibold text-[#1D3557] cursor-pointer whitespace-nowrap min-h-[42px]">
                  <span>Subir foto</span>
                  <input
                    type="file"
                    accept="image/*"
                    className="sr-only"
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      e.target.value = '';
                      if (!file) return;
                      try {
                        const compressed = await compressImageUnder500Kb(file);
                        setFoto(compressed.dataUrl);
                      } catch {
                        if (file.size <= 900 * 1024) {
                          const reader = new FileReader();
                          reader.onload = () => {
                            if (typeof reader.result === 'string') {
                              setFoto(reader.result);
                            }
                          };
                          reader.readAsDataURL(file);
                        } else {
                          setFichaError(
                            'La foto seleccionada es demasiado pesada o incompatible. Prueba con una imagen JPG/PNG.',
                          );
                        }
                      }
                    }}
                  />
                </label>
              </div>
            </div>

            <div className="space-y-2">
              <span className="block text-xs font-semibold text-[#1D3557]">
                Etiquetas (Tags de búsqueda)
              </span>
              <div className="flex flex-wrap gap-2">
                {availableTags.map((tag) => {
                  const selected = tags.includes(tag);
                  return (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => handleToggleTag(tag)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors min-h-[36px] ${
                        selected
                          ? 'bg-[#6B1724] text-white'
                          : 'bg-[#F8F9FA] text-slate-700 border border-slate-300 hover:border-[#6B1724]'
                      }`}
                    >
                      {tag}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="pt-2 flex justify-end">
              <button
                type="submit"
                disabled={savingFicha}
                className="inline-flex items-center gap-2 px-6 py-3 rounded-lg bg-[#1B4332] hover:bg-[#2D6A4F] disabled:opacity-60 disabled:cursor-not-allowed text-white text-sm font-semibold transition-colors min-h-[44px]"
              >
                <Save className="w-4 h-4" aria-hidden="true" />
                <span>
                  {savingFicha ? 'Guardando...' : 'Guardar cambios en mi ficha'}
                </span>
              </button>
            </div>
          </form>
        ) : activeTab === 'redes' ? (
          canAccessFeature(activePlan, 'parcero') ? (
            <SocialsTabPanel
              business={selectedBusiness}
              onSaveRedes={(redes: SocialLinks) =>
                onUpdateBusiness({ ...selectedBusiness, redes })
              }
            />
          ) : (
            <LockedFeatureCard
              featureName="Botones Directos a Redes Sociales"
              requiredPlan="Parcero"
              requiredPrice="$40.000 COP/mes"
              benefits={[
                'Muestra Instagram, Facebook, TikTok y Web directo en tu tarjeta del directorio',
                'Aumenta seguidores y visitas desde búsquedas de turistas en Cisneros',
                'Prioridad equitativa en la vitrina frente a perfiles básicos',
              ]}
              onUpgradeClick={() => onChangeTab('membresia')}
            />
          )
        ) : activeTab === 'marca' ? (
          canAccessFeature(activePlan, 'parcero') ? (
            <BrandTabPanel
              business={selectedBusiness}
              onSaveColors={(brandColors: BrandColors) =>
                onUpdateBusiness({ ...selectedBusiness, brandColors })
              }
            />
          ) : (
            <LockedFeatureCard
              featureName="Colores Personalizados de Marca"
              requiredPlan="Parcero"
              requiredPrice="$40.000 COP/mes"
              benefits={[
                'Personaliza tu tarjeta pública y modal de ficha con los colores de tu logo',
                'Destaca visualmente entre los resultados del directorio regional',
                'Incluye vitrina informativa de productos y botones a tus redes',
              ]}
              onUpgradeClick={() => onChangeTab('membresia')}
            />
          )
        ) : activeTab === 'catalogo' ? (
          canAccessFeature(activePlan, 'parcero') ? (
            <CatalogTabPanel
              business={selectedBusiness}
              onSaveCatalog={(catalog: CatalogItem[]) =>
                onUpdateBusiness({ ...selectedBusiness, catalog })
              }
            />
          ) : (
            <LockedFeatureCard
              featureName="Catálogo de Productos y Servicios"
              requiredPlan="Parcero"
              requiredPrice="$40.000 COP/mes"
              benefits={[
                'Publica tus productos o servicios con descripción, precio o escala',
                'Carga hasta 3 fotografías por cada ítem del catálogo',
                'En Plan Parcero funciona como vitrina informativa; en Socio y Padrino habilita venta directa',
              ]}
              onUpgradeClick={() => onChangeTab('membresia')}
            />
          )
        ) : activeTab === 'agenda' ? (
          canAccessFeature(activePlan, 'parcero') ? (
            <AppointmentManagerPanel
              business={selectedBusiness}
              appointments={appointments}
              onUpdateBusiness={onUpdateBusiness}
              onUpdateAppointment={(updated) => onUpdateAppointment?.(updated)}
            />
          ) : (
            <LockedFeatureCard
              featureName="Agenda y Citas (En local / A domicilio)"
              requiredPlan="Parcero"
              requiredPrice="$40.000 COP/mes"
              benefits={[
                'Permite a tus clientes agendar citas en tu local o a domicilio en casco urbano y veredas',
                'Bloquea horas en 2 toques cuando tengas clientes presenciales o diligencias',
                'Confirma, reprograma o cancela citas con mensajes automáticos de WhatsApp',
              ]}
              onUpgradeClick={() => onChangeTab('membresia')}
            />
          )
        ) : activeTab === 'ventas' ? (
          canAccessFeature(activePlan, 'socio') ? (
            <SalesTabPanel
              business={selectedBusiness}
              orders={businessOrders}
              ratings={ratings}
              omnichannelMessages={businessMessages}
              onUpdateOrderStatus={onUpdateOrderStatus}
              onInspectOrderTracker={onInspectOrderTracker}
              onSaveAdHeadline={(adHeadline: string) =>
                onUpdateBusiness({ ...selectedBusiness, adHeadline })
              }
              onUpdateOmnichannelMessage={onUpdateOmnichannelMessage}
              onUpgradeToPadrino={() => onChangeTab('membresia')}
            />
          ) : (
            <LockedFeatureCard
              featureName="Gestión de Pedidos y Publicidad Destacada"
              requiredPlan="Socio"
              requiredPrice="$90.000 COP/mes"
              benefits={[
                'Activa el botón "Pedir / Comprar" directamente en los productos de tu vitrina',
                'Administra tus pedidos tipo comanda con seguimiento en vivo para el cliente',
                'Aparece en el espacio destacado de publicidad general en el encabezado del directorio',
              ]}
              onUpgradeClick={() => onChangeTab('membresia')}
            />
          )
        ) : activeTab === 'billetera' ? (
          <WalletTabPanel
            business={selectedBusiness}
            orders={businessOrders}
            transactions={businessTransactions}
            onSaveReceiverAccount={(account) =>
              onSaveReceiverAccount(selectedBusiness.id, account)
            }
            onSaveBillingConfig={(config) =>
              onSaveBillingConfig(selectedBusiness.id, config)
            }
            onRequestBankTransfer={onRequestBankTransfer}
            onCrossMembershipFromBalance={onCrossMembershipFromBalance}
          />
        ) : activeTab === 'erp' ? (
          canAccessFeature(activePlan, 'padrino') ? (
            <ErpTabPanel
              business={selectedBusiness}
              onSaveErp={(erp: ErpData) =>
                onUpdateBusiness({ ...selectedBusiness, erp })
              }
            />
          ) : (
            <LockedFeatureCard
              featureName="Gestión ERP (Personal, Inventarios y Contabilidad)"
              requiredPlan="Padrino"
              requiredPrice="$250.000 COP/mes"
              benefits={[
                'Control de colaboradores y turnos de atención',
                'Inventario en vivo con alertas automáticas de stock mínimo',
                'Libro diario de ingresos, egresos y balance neto en COP',
              ]}
              onUpgradeClick={() => onChangeTab('membresia')}
            />
          )
        ) : activeTab === 'coco' ? (
          canAccessFeature(activePlan, 'padrino') ? (
            <CocoAdvisorTabPanel
              business={selectedBusiness}
              orders={businessOrders}
            />
          ) : (
            <LockedFeatureCard
              featureName="COCO Asesor & Omnicanalidad IA"
              requiredPlan="Padrino"
              requiredPrice="$250.000 COP/mes"
              benefits={[
                'Chat privado con COCO Asesor conectado a los números reales de tu negocio',
                'Recomendaciones estratégicas para temporadas turísticas en Cisneros',
                'Respuestas asistidas con IA para WhatsApp, Instagram y Facebook',
              ]}
              onUpgradeClick={() => onChangeTab('membresia')}
            />
          )
        ) : activeTab === 'membresia' ? (
          <div className="space-y-6">
            <div className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h2 className="font-display text-xl font-bold text-[#1D3557]">
                  Membresía y Tarifas Reales para {selectedBusiness.nombre}
                </h2>
                <p className="text-sm text-slate-600">
                  Cambia de plan al instante para habilitar marca, catálogo,
                  venta directa, ERP o COCO Asesor.
                </p>
              </div>
              <div className="text-sm font-semibold text-[#6B1724]">
                Plan activo:{' '}
                <span className="uppercase">{selectedBusiness.plan}</span>
              </div>
            </div>

            {planError && (
              <div
                role="alert"
                className="flex items-center gap-2.5 text-sm text-[#6B1724] bg-rose-50 border border-[#6B1724]/25 rounded-xl px-4 py-3 font-medium"
              >
                <span>{planError}</span>
              </div>
            )}

            {planError && (
              <div
                role="alert"
                className="flex items-center gap-2.5 text-sm text-[#6B1724] bg-rose-50 border border-[#6B1724]/25 rounded-xl px-4 py-3 font-medium"
              >
                <span>{planError}</span>
              </div>
            )}

            {planFeedback && (
              <div
                role="status"
                className="flex items-center gap-2.5 text-sm text-[#1B4332] bg-emerald-50 border border-[#1B4332]/25 rounded-xl px-4 py-3 font-medium"
              >
                <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{planFeedback}</span>
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
              {MERCHANT_PLANS.map((plan) => {
                const isCurrent = selectedBusiness.plan === plan.id;

                return (
                  <article
                    key={plan.id}
                    className={`bg-white rounded-xl p-6 flex flex-col justify-between space-y-5 ${
                      isCurrent
                        ? 'border-2 border-[#1B4332]'
                        : plan.highlighted
                          ? 'border-2 border-[#6B1724]'
                          : 'border border-slate-200'
                    }`}
                  >
                    <div className="space-y-3">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span
                          className={`font-semibold ${
                            isCurrent ? 'text-[#1B4332]' : 'text-[#6B1724]'
                          }`}
                        >
                          {isCurrent ? 'Plan actual activo' : plan.status}
                        </span>
                      </div>

                      <h3 className="font-display text-xl font-bold text-[#1D3557]">
                        {plan.name}
                      </h3>

                      <div className="flex items-baseline gap-1.5">
                        <span className="font-mono text-2xl font-bold text-[#1A1D20] tabular-nums">
                          {plan.privatePrice}
                        </span>
                        <span className="text-xs text-slate-500">
                          {plan.period}
                        </span>
                      </div>

                      <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                        {plan.summary}
                      </p>

                      <ul className="space-y-2 pt-3 border-t border-slate-100">
                        {plan.features.map((feat) => (
                          <li
                            key={feat}
                            className="flex items-start gap-2 text-xs text-slate-700"
                          >
                            <Check
                              className="w-3.5 h-3.5 text-[#1B4332] shrink-0 mt-0.5"
                              aria-hidden="true"
                            />
                            <span>{feat}</span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    <div className="pt-2">
                      <button
                        type="button"
                        disabled={isCurrent}
                        onClick={() => handlePlanSwitch(plan.id, plan.name)}
                        className={`w-full px-4 py-2.5 rounded-lg text-sm font-semibold transition-colors min-h-[44px] ${
                          isCurrent
                            ? 'bg-emerald-50 text-[#1B4332] border border-[#1B4332]/30 cursor-default'
                            : 'bg-[#6B1724] hover:bg-[#58121D] text-white'
                        }`}
                      >
                        {isCurrent
                          ? 'Plan activo actualmente'
                          : `Activar ${plan.name}`}
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          </div>
        ) : (
          /* Pestaña "Servicios y Desarrollos" */
          <div className="space-y-8">
            <div className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h2 className="font-display text-xl font-bold text-[#1D3557]">
                  Tarifas Exclusivas para Comerciantes ATENNTO
                </h2>
                <p className="text-sm text-slate-600">
                  Contrata optimización digital o desarrollo a medida para{' '}
                  <span className="font-semibold text-[#6B1724]">
                    {selectedBusiness.nombre}
                  </span>{' '}
                  con un solo clic.
                </p>
              </div>
            </div>

            {requestedService && (
              <div
                role="status"
                className="bg-white border-2 border-[#1B4332] rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div className="flex items-start gap-3">
                  <CheckCircle2
                    className="w-5 h-5 text-[#1B4332] shrink-0 mt-0.5"
                    aria-hidden="true"
                  />
                  <div>
                    <p className="font-display text-sm sm:text-base font-bold text-[#1D3557]">
                      Solicitud preparada: {requestedService.title}
                    </p>
                    <p className="text-xs sm:text-sm text-slate-600">
                      Tarifa preferencial:{' '}
                      <span className="font-mono font-semibold text-[#1B4332]">
                        {requestedService.price}
                      </span>
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2.5 shrink-0">
                  <a
                    href={requestedService.whatsappUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#1B4332] hover:bg-[#2D6A4F] text-white text-xs sm:text-sm font-semibold min-h-[40px]"
                  >
                    <MessageCircle className="w-4 h-4" aria-hidden="true" />
                    <span>Confirmar por WhatsApp</span>
                  </a>
                  <button
                    type="button"
                    onClick={() => setRequestedService(null)}
                    aria-label="Cerrar notificación"
                    className="p-2 rounded-lg text-slate-500 hover:bg-slate-100"
                  >
                    <X className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>
              </div>
            )}

            <div className="space-y-4">
              <h3 className="font-display text-lg font-bold text-[#1D3557]">
                Servicios de Optimización Digital (Caja Rápida)
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                {ADVISORY_SERVICES.map((service) => (
                  <article
                    key={service.id}
                    className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between space-y-5"
                  >
                    <div className="space-y-3">
                      <p className="text-xs font-semibold text-[#6B1724]">
                        {service.modality}
                      </p>
                      <h4 className="font-display text-lg font-bold text-[#1D3557]">
                        {service.title}
                      </h4>
                      <p className="font-mono text-xl font-bold text-[#1B4332] tabular-nums">
                        {service.privatePrice}
                      </p>
                      <p className="text-sm text-slate-600 leading-relaxed">
                        {service.description}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        handleOneClickService(
                          service.title,
                          service.privatePrice,
                        )
                      }
                      className="w-full px-4 py-2.5 rounded-lg bg-[#6B1724] hover:bg-[#58121D] text-white text-sm font-semibold transition-colors min-h-[44px]"
                    >
                      Solicitar con 1 clic
                    </button>
                  </article>
                ))}
              </div>
            </div>

            <div className="space-y-4">
              <h3 className="font-display text-lg font-bold text-[#1D3557]">
                Desarrollos Web a la Medida (Tarifas Base Preferenciales)
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
                {SOFTWARE_TIERS.map((tier) => (
                  <article
                    key={tier.id}
                    className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between space-y-5"
                  >
                    <div className="space-y-3">
                      <p className="text-xs font-medium text-slate-500 tabular-nums">
                        Entrega: {tier.deliveryWindow}
                      </p>
                      <h4 className="font-display text-base font-bold text-[#1D3557]">
                        {tier.title}
                      </h4>
                      <p className="font-mono text-lg font-bold text-[#1B4332] tabular-nums">
                        {tier.privatePrice}
                      </p>
                      <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                        {tier.description}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        handleOneClickService(tier.title, tier.privatePrice)
                      }
                      className="w-full px-4 py-2.5 rounded-lg bg-[#1D3557] hover:bg-[#162944] text-white text-sm font-semibold transition-colors min-h-[44px]"
                    >
                      Contratar / Cotizar
                    </button>
                  </article>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* "+ Registrar otro comercio" Modal con Verificación Dual KYB */}
      {showAddModal && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/55 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="add-biz-title"
          onClick={() => setShowAddModal(false)}
        >
          <div
            className="bg-white rounded-xl max-w-2xl w-full p-6 sm:p-7 space-y-5 border border-slate-200 shadow-xl max-h-[90dvh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs font-semibold text-[#1B4332]">
                  Cuenta de {owner.nombre}
                </p>
                <h3
                  id="add-biz-title"
                  className="font-display text-xl font-bold text-[#1D3557]"
                >
                  Registrar otro comercio (Verificación Dual KYB)
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                aria-label="Cerrar"
                className="p-2 rounded-lg text-slate-500 hover:bg-slate-100"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>

            <MerchantKybApplicationForm
              mode="add_business"
              businesses={businesses}
              defaultOwnerName={owner.nombre}
              defaultOwnerPhone={owner.telefono}
              onSubmitApplication={(data) => {
                onAddBusiness({
                  nombre: data.businessName,
                  sector: data.businessSector,
                  direccion: data.businessAddress,
                  telefono: data.ownerPhone,
                  descripcion:
                    data.businessDescription ||
                    `Comercio local del sector ${data.businessSector} en Cisneros, Antioquia.`,
                  kyb: data.kyb,
                });
                setShowAddModal(false);
                return { ok: true };
              }}
            />
          </div>
        </div>
      )}
    </div>
  );
}
