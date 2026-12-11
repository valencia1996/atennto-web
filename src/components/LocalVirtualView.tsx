import { useState, useEffect, useRef } from 'react';
import {
  ArrowLeft,
  Share2,
  Check,
  MapPin,
  Clock,
  Phone,
  MessageCircle,
  ExternalLink,
  Instagram,
  Facebook,
  Globe,
  ChevronLeft,
  ChevronRight,
  Store,
  HeartHandshake,
  Plus,
  X,
  LogOut,
  CreditCard,
  Calendar,
  Home,
  Building2,
} from 'lucide-react';
import {
  CARRIEL_POCKET_ICONS,
  getWhatsAppDigits,
  hasPhoneContact,
  type AppointmentRecord,
  type BusinessRating,
  type BusinessRecord,
  type CarrielBolsillo,
  type CatalogItem,
} from '../data/directory';
import { ResilientImage } from './ResilientImage';
import { CocoRubberStamp, getBusinessAttentionStats } from './CocoStamp';
import { CarrielIcon } from './CarrielIcon';
import { MerchantKybSeal } from './MerchantKybSeal';
import { AppointmentBookingModal } from './AppointmentBookingModal';
import {
  formatShortPlanDate,
  MERCHANT_WOMPI_OFFERS,
  type MerchantWompiOffer,
  type WompiPaymentRequest,
} from '../utils/wompiGateway';
import { sanitizeSafeExternalUrl } from '../utils/safeUrl';

interface LocalVirtualViewProps {
  business: BusinessRecord;
  ratings: BusinessRating[];
  carrielCount: number;
  carrielBolsillos: CarrielBolsillo[];
  onBackToDirectory: () => void;
  onAddToCarriel: (
    business: BusinessRecord,
    item: CatalogItem,
    bolsilloId?: string,
  ) => void;
  onCreateCarrielPocket: (nombre: string, icono: string) => CarrielBolsillo;
  onOpenCarriel: () => void;
  onTrackWhatsAppClick?: (businessId: string) => void;
  onPayMerchantOffer?: (
    businessId: string,
    offerId: MerchantWompiOffer['id'],
  ) => void;
  onLogout?: () => void;
  existingAppointments?: AppointmentRecord[];
  currentBuyer?: {
    id?: string;
    nombre: string;
    telefono: string;
    direccion?: string;
  } | null;
  onCreateAppointment?: (appointment: AppointmentRecord) => void;
  onLaunchWompiPayment?: (request: WompiPaymentRequest) => void;
}

function getColombiaTimeInfo(): { day: number; minutes: number } {
  try {
    const now = new Date();
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: 'America/Bogota',
      weekday: 'short',
      hour: 'numeric',
      minute: 'numeric',
      hour12: false,
    }).formatToParts(now);

    const weekdayMap: Record<string, number> = {
      Sun: 0,
      Mon: 1,
      Tue: 2,
      Wed: 3,
      Thu: 4,
      Fri: 5,
      Sat: 6,
    };

    const wd = parts.find((p) => p.type === 'weekday')?.value ?? 'Mon';
    const hr = Number(parts.find((p) => p.type === 'hour')?.value ?? '12') % 24;
    const min = Number(parts.find((p) => p.type === 'minute')?.value ?? '0');

    return {
      day: weekdayMap[wd] ?? now.getDay(),
      minutes: hr * 60 + min,
    };
  } catch {
    const now = new Date();
    return {
      day: now.getDay(),
      minutes: now.getHours() * 60 + now.getMinutes(),
    };
  }
}

function computeOpenStatus(horario?: string): {
  isOpen: boolean;
  label: string;
} {
  if (!horario) {
    return { isOpen: true, label: 'Horario por confirmar' };
  }

  const normalized = horario.toLowerCase();
  if (normalized.includes('24 horas') || normalized.includes('24h')) {
    return { isOpen: true, label: 'Abierto 24h' };
  }

  const { day, minutes } = getColombiaTimeInfo();

  if (normalized.includes('lun a sáb') || normalized.includes('lun a sab')) {
    if (day === 0) return { isOpen: false, label: 'Cerrado hoy' };
  } else if (normalized.includes('mar a dom')) {
    if (day === 1) return { isOpen: false, label: 'Cerrado hoy' };
  }

  const timeMatches = [
    ...normalized.matchAll(/(\d{1,2}):(\d{2})\s*(a\.m\.|p\.m\.|am|pm|m\.)?/g),
  ];

  if (timeMatches.length >= 2) {
    const toMinutes = (match: RegExpMatchArray): number => {
      let hour = Number(match[1]);
      const min = Number(match[2]);
      const meridiem = match[3] || '';
      if (meridiem.includes('p') && hour < 12) hour += 12;
      if (meridiem.includes('a') && hour === 12) hour = 0;
      if (meridiem === 'm.' && hour === 12) hour = 12;
      return hour * 60 + min;
    };

    const startMin = toMinutes(timeMatches[0]);
    const endMin = toMinutes(timeMatches[1]);

    if (minutes >= startMin && minutes <= endMin) {
      return { isOpen: true, label: 'Abierto ahora' };
    }
    return { isOpen: false, label: 'Cerrado ahora' };
  }

  return { isOpen: true, label: 'Abierto' };
}

function ProductCatalogCard({
  item,
  business,
  brandPrimary,
  brandAccent,
  canDirectBuy,
  canBookAppointment,
  carrielBolsillos,
  onAddToCarriel,
  onBookService,
  onCreateCarrielPocket,
  onOpenCarriel,
  onTrackWhatsAppClick,
}: {
  item: CatalogItem;
  business: BusinessRecord;
  brandPrimary: string;
  brandAccent: string;
  canDirectBuy: boolean;
  canBookAppointment: boolean;
  carrielBolsillos: CarrielBolsillo[];
  onAddToCarriel: (item: CatalogItem, bolsilloId?: string) => void;
  onBookService: (item: CatalogItem) => void;
  onCreateCarrielPocket: (nombre: string, icono: string) => CarrielBolsillo;
  onOpenCarriel: () => void;
  onTrackWhatsAppClick?: (businessId: string) => void;
}) {
  const isAppointmentService = item.offerType === 'SERVICIO_CITA';
  const photos = item.fotos.length > 0 ? item.fotos.slice(0, 3) : [business.foto];
  const [photoIdx, setPhotoIdx] = useState(0);
  const [justAddedPocket, setJustAddedPocket] = useState<{
    nombre: string;
    icono: string;
  } | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [creatingPocket, setCreatingPocket] = useState(false);
  const [newPocketName, setNewPocketName] = useState('');
  const [newPocketIcon, setNewPocketIcon] = useState('🛍️');
  const feedbackTimerRef = useRef<number | null>(null);

  useEffect(() => {
    setPhotoIdx(0);
    setJustAddedPocket(null);
    setPickerOpen(false);
    setCreatingPocket(false);
    setNewPocketName('');
    return () => {
      if (feedbackTimerRef.current !== null) {
        window.clearTimeout(feedbackTimerRef.current);
        feedbackTimerRef.current = null;
      }
    };
  }, [item.id]);

  const currentPhoto = photos[photoIdx] ?? photos[0];
  const hasMultiplePhotos = photos.length > 1;
  const waDigits = getWhatsAppDigits(business.telefono);

  const waProductHref = waDigits
    ? `https://wa.me/${waDigits}?text=${encodeURIComponent(
        `Hola ${business.nombre}, vi "${item.nombre}" (${item.precio}) en tu Local Virtual de ATENNTO y quiero consultar disponibilidad.`,
      )}`
    : undefined;

  const confirmAddedFeedback = (bolsillo?: CarrielBolsillo) => {
    setJustAddedPocket({
      nombre: bolsillo?.nombre || 'Tu Carriel',
      icono: bolsillo?.icono || '🎒',
    });
    setPickerOpen(false);
    setCreatingPocket(false);
    if (feedbackTimerRef.current !== null) {
      window.clearTimeout(feedbackTimerRef.current);
    }
    feedbackTimerRef.current = window.setTimeout(() => {
      setJustAddedPocket(null);
      feedbackTimerRef.current = null;
    }, 2200);
  };

  const handleEcharAlCarriel = () => {
    if (carrielBolsillos.length > 1) {
      setPickerOpen((prev) => !prev);
      setCreatingPocket(false);
      return;
    }
    const singlePocket = carrielBolsillos[0];
    onAddToCarriel(item, singlePocket?.id);
    confirmAddedFeedback(singlePocket);
  };

  const handleSelectPocket = (bolsillo: CarrielBolsillo) => {
    onAddToCarriel(item, bolsillo.id);
    confirmAddedFeedback(bolsillo);
  };

  const handleCreateAndAdd = () => {
    const cleanName = newPocketName.trim() || 'Nuevo Encargo';
    const created = onCreateCarrielPocket(cleanName, newPocketIcon);
    onAddToCarriel(item, created.id);
    setNewPocketName('');
    confirmAddedFeedback(created);
  };

  return (
    <article className="bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col justify-between transition-shadow hover:shadow-md">
      <div>
        <div className="relative aspect-[4/3] bg-slate-100 overflow-hidden">
          <ResilientImage
            src={currentPhoto}
            alt={`${item.nombre} — foto ${photoIdx + 1}`}
            className="w-full h-full object-cover"
            fallbackLabel={item.nombre}
          />

          {hasMultiplePhotos && (
            <>
              <button
                type="button"
                onClick={() =>
                  setPhotoIdx((prev) => (prev - 1 + photos.length) % photos.length)
                }
                aria-label={`Foto anterior de ${item.nombre}`}
                className="absolute left-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-black/55 hover:bg-black/75 text-white inline-flex items-center justify-center transition-colors"
              >
                <ChevronLeft className="w-4 h-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => setPhotoIdx((prev) => (prev + 1) % photos.length)}
                aria-label={`Siguiente foto de ${item.nombre}`}
                className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-black/55 hover:bg-black/75 text-white inline-flex items-center justify-center transition-colors"
              >
                <ChevronRight className="w-4 h-4" aria-hidden="true" />
              </button>

              <div className="absolute bottom-2 right-2 px-2 py-0.5 rounded bg-black/65 text-white text-[11px] font-mono tabular-nums">
                {photoIdx + 1}/{photos.length}
              </div>
            </>
          )}
        </div>

        {hasMultiplePhotos && (
          <div className="grid grid-cols-3 gap-1.5 p-2 bg-[#F8F9FA] border-b border-slate-200">
            {photos.map((url, idx) => (
              <button
                key={`${item.id}-thumb-${idx}`}
                type="button"
                onClick={() => setPhotoIdx(idx)}
                aria-label={`Ver foto ${idx + 1} de ${item.nombre}`}
                className={`aspect-[4/3] rounded overflow-hidden border-2 transition-all ${
                  idx === photoIdx
                    ? 'border-[#1D3557] opacity-100'
                    : 'border-transparent opacity-65 hover:opacity-100'
                }`}
              >
                <ResilientImage
                  src={url}
                  alt={`${item.nombre} miniatura ${idx + 1}`}
                  className="w-full h-full object-cover"
                  fallbackLabel={item.nombre}
                />
              </button>
            ))}
          </div>
        )}

        <div className="p-4 sm:p-5 space-y-2">
          {isAppointmentService && (
            <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold">
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#1D3557]/10 text-[#1D3557]">
                <Clock className="w-3 h-3" aria-hidden="true" />
                <span>{item.durationMinutes || 45} min</span>
              </span>
              {(item.serviceModalities?.enLocal ?? true) && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-100 text-slate-700">
                  <Building2 className="w-3 h-3" aria-hidden="true" />
                  <span>En local</span>
                </span>
              )}
              {(item.serviceModalities?.aDomicilio ?? false) && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-50 text-[#1B4332]">
                  <Home className="w-3 h-3" aria-hidden="true" />
                  <span>A domicilio</span>
                </span>
              )}
            </div>
          )}
          <h3
            className="font-display text-base sm:text-lg font-bold leading-snug"
            style={{ color: brandPrimary }}
          >
            {item.nombre}
          </h3>
          <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
            {item.descripcion}
          </p>
        </div>
      </div>

      <div className="px-4 sm:px-5 pb-4 sm:pb-5 pt-2 space-y-3 border-t border-slate-100">
        <div className="flex items-baseline justify-between gap-2">
          <span className="font-mono text-base sm:text-lg font-bold text-[#1B4332] tabular-nums">
            {item.precio}
          </span>
          {item.escala && (
            <span className="text-[11px] text-slate-500 truncate">
              {item.escala}
            </span>
          )}
        </div>

        {isAppointmentService ? (
          canBookAppointment ? (
            <button
              type="button"
              onClick={() => onBookService(item)}
              style={{ backgroundColor: brandPrimary }}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg text-white text-sm font-semibold hover:opacity-90 transition-opacity min-h-[44px]"
            >
              <Calendar className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Agendar cita</span>
            </button>
          ) : waProductHref ? (
            <a
              href={waProductHref}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => onTrackWhatsAppClick?.(business.id)}
              style={{ backgroundColor: brandAccent }}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg text-white text-sm font-semibold hover:opacity-90 transition-opacity min-h-[44px]"
            >
              <MessageCircle className="w-4 h-4" aria-hidden="true" />
              <span>Solicitar cita por WhatsApp</span>
            </a>
          ) : (
            <span className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-slate-100 text-slate-500 text-xs font-semibold min-h-[44px]">
              Agenda presencial en el local
            </span>
          )
        ) : canDirectBuy ? (
          <div className="space-y-2.5">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleEcharAlCarriel}
                aria-expanded={pickerOpen}
                style={{
                  backgroundColor: justAddedPocket ? '#1B4332' : brandAccent,
                }}
                className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg text-white text-sm font-semibold hover:opacity-90 transition-opacity min-h-[44px]"
              >
                {justAddedPocket ? (
                  <>
                    <Check className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span className="truncate">
                      ¡En {justAddedPocket.icono} {justAddedPocket.nombre}!
                    </span>
                  </>
                ) : (
                  <>
                    <CarrielIcon className="w-5 h-5 shrink-0" variant="mono" />
                    <span>Echar al carriel</span>
                  </>
                )}
              </button>
              {justAddedPocket && (
                <button
                  type="button"
                  onClick={onOpenCarriel}
                  className="px-3 py-2.5 rounded-lg border border-[#6B1724] text-[#6B1724] hover:bg-rose-50 text-xs font-bold whitespace-nowrap min-h-[44px]"
                >
                  Abrir Carriel
                </button>
              )}
            </div>

            {pickerOpen && (
              <div className="bg-[#FAF6F0] border border-[#6B1724]/30 rounded-xl p-3 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-bold text-[#6B1724]">
                    ¿En qué bolsillo del carriel lo guardas?
                  </p>
                  <button
                    type="button"
                    onClick={() => setPickerOpen(false)}
                    aria-label="Cerrar selector de bolsillo"
                    className="w-6 h-6 rounded inline-flex items-center justify-center text-slate-500 hover:bg-white"
                  >
                    <X className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>

                <div className="space-y-1.5 max-h-40 overflow-y-auto">
                  {carrielBolsillos.map((b) => {
                    const countInPocket = b.items.reduce(
                      (sum, it) => sum + it.cantidad,
                      0,
                    );
                    return (
                      <button
                        key={b.id}
                        type="button"
                        onClick={() => handleSelectPocket(b)}
                        className="w-full px-3 py-2 rounded-lg bg-white hover:bg-emerald-50/70 border border-slate-200 hover:border-[#1B4332] flex items-center justify-between gap-2 text-left transition-colors"
                      >
                        <span className="flex items-center gap-2 min-w-0">
                          <span aria-hidden="true" className="text-sm shrink-0">
                            {b.icono}
                          </span>
                          <span className="text-xs font-bold text-[#1D3557] truncate">
                            {b.nombre}
                          </span>
                        </span>
                        <span className="text-[11px] font-mono text-slate-500 tabular-nums shrink-0">
                          {countInPocket} ítems
                        </span>
                      </button>
                    );
                  })}
                </div>

                {!creatingPocket ? (
                  <button
                    type="button"
                    onClick={() => setCreatingPocket(true)}
                    className="w-full px-3 py-2 rounded-lg border border-dashed border-[#6B1724]/50 text-[#6B1724] hover:bg-white text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors"
                  >
                    <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Crear nuevo bolsillo</span>
                  </button>
                ) : (
                  <div className="bg-white border border-slate-200 rounded-lg p-2.5 space-y-2">
                    <input
                      type="text"
                      value={newPocketName}
                      onChange={(e) => setNewPocketName(e.target.value)}
                      placeholder="Nombre (ej. Ferretería, Desayuno)"
                      className="w-full px-2.5 py-1.5 rounded border border-slate-300 text-xs bg-white"
                      autoFocus
                    />
                    <div className="flex flex-wrap gap-1">
                      {CARRIEL_POCKET_ICONS.slice(0, 6).map((ic) => (
                        <button
                          key={ic}
                          type="button"
                          onClick={() => setNewPocketIcon(ic)}
                          className={`w-7 h-7 rounded text-sm inline-flex items-center justify-center border ${
                            newPocketIcon === ic
                              ? 'border-[#6B1724] bg-rose-50'
                              : 'border-slate-200 bg-slate-50'
                          }`}
                        >
                          {ic}
                        </button>
                      ))}
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={handleCreateAndAdd}
                        className="flex-1 px-2.5 py-1.5 rounded bg-[#1B4332] hover:bg-[#143325] text-white text-xs font-semibold"
                      >
                        Crear y guardar
                      </button>
                      <button
                        type="button"
                        onClick={() => setCreatingPocket(false)}
                        className="px-2.5 py-1.5 rounded border border-slate-200 text-xs text-slate-600"
                      >
                        Cancelar
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        ) : waProductHref ? (
          <a
            href={waProductHref}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => onTrackWhatsAppClick?.(business.id)}
            style={{ backgroundColor: brandAccent }}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg text-white text-sm font-semibold hover:opacity-90 transition-opacity min-h-[44px]"
          >
            <MessageCircle className="w-4 h-4" aria-hidden="true" />
            <span>Consultar por WhatsApp</span>
          </a>
        ) : (
          <span className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-slate-100 text-slate-500 text-xs font-semibold min-h-[44px]">
            Disponible en tienda física
          </span>
        )}
      </div>
    </article>
  );
}

export function LocalVirtualView({
  business,
  ratings,
  carrielCount,
  carrielBolsillos,
  onBackToDirectory,
  onAddToCarriel,
  onCreateCarrielPocket,
  onOpenCarriel,
  onTrackWhatsAppClick,
  onPayMerchantOffer,
  onLogout,
  existingAppointments = [],
  currentBuyer = null,
  onCreateAppointment,
  onLaunchWompiPayment,
}: LocalVirtualViewProps) {
  const [shareCopied, setShareCopied] = useState(false);
  const [bookingService, setBookingService] = useState<CatalogItem | null>(null);

  useEffect(() => {
    setShareCopied(false);
    setBookingService(null);
  }, [business.id]);

  const isVecino = business.plan === 'vecino';
  const isSuspendedOrHidden =
    business.publicStatus === 'suspendido' || business.publicStatus === 'oculto';
  const canDirectBuy =
    !isSuspendedOrHidden &&
    (business.plan === 'socio' || business.plan === 'padrino');
  const canBookAppointment = !isSuspendedOrHidden && !isVecino;

  const firstAppointmentService =
    (business.catalog || []).find((i) => i.offerType === 'SERVICIO_CITA') || null;

  const openQuickBooking = () => {
    if (firstAppointmentService) {
      setBookingService(firstAppointmentService);
      return;
    }
    setBookingService({
      id: `svc-general-${business.id}`,
      nombre: `Cita en ${business.nombre}`,
      descripcion: business.descripcion,
      precio: 'Por confirmar',
      fotos: business.foto ? [business.foto] : [],
      offerType: 'SERVICIO_CITA',
      durationMinutes: business.bookingConfig?.defaultDurationMinutes || 45,
      serviceModalities: {
        enLocal: business.bookingConfig?.allowEnLocal ?? true,
        aDomicilio: business.bookingConfig?.allowADomicilio ?? true,
      },
    });
  };

  const brandPrimary = !isVecino
    ? business.brandColors?.primary || '#6B1724'
    : '#6B1724';
  const brandAccent = !isVecino
    ? business.brandColors?.accent || '#1B4332'
    : '#1B4332';

  const openStatus = computeOpenStatus(business.horario);
  const attentionStats = getBusinessAttentionStats(business.id, ratings);
  const businessRatings = ratings.filter(
    (r) => r.businessId === business.id && !r.hiddenByAdmin,
  );

  const mapsHref =
    business.mapsUrl && business.mapsUrl.trim().length > 0
      ? business.mapsUrl
      : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
          business.mapsQuery ||
            (business.direccion && business.direccion !== 'Sin dirección'
              ? `${business.nombre} ${business.direccion} Cisneros Antioquia`
              : `${business.nombre} Cisneros Antioquia`),
        )}`;
  const contactValid = hasPhoneContact(business.telefono);
  const waDigits = getWhatsAppDigits(business.telefono);
  const waHref = contactValid
    ? `https://wa.me/${waDigits}?text=${encodeURIComponent(
        `Hola ${business.nombre}, te encontré en ATENNTO Cisneros`,
      )}`
    : null;
  const telHref = contactValid ? `tel:+${waDigits}` : null;

  const handleShareLocal = async () => {
    const shareUrl = `${window.location.origin}${window.location.pathname}?comercio=${encodeURIComponent(
      business.id,
    )}`;
    try {
      if (navigator.share) {
        await navigator.share({
          title: `${business.nombre} — Local Virtual ATENNTO`,
          text: `${business.nombre} (${business.sector}) en Cisneros`,
          url: shareUrl,
        });
      } else if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(shareUrl);
      }
      setShareCopied(true);
      window.setTimeout(() => setShareCopied(false), 2200);
    } catch {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(shareUrl);
        setShareCopied(true);
        window.setTimeout(() => setShareCopied(false), 2200);
      }
    }
  };

  const planLabel = business.planSinAsignar
    ? 'Sin plan asignado'
    : business.plan === 'padrino'
      ? 'Padrino Comunitario (15% Social)'
      : business.plan === 'socio'
        ? 'Socio del Ecosistema'
        : business.plan === 'parcero'
          ? 'Aliado Verificado de Antioquia'
          : 'Vecino de Cisneros';

  const safeSocialInstagram = sanitizeSafeExternalUrl(business.redes?.instagram);
  const safeSocialFacebook = sanitizeSafeExternalUrl(business.redes?.facebook);
  const safeSocialTiktok = sanitizeSafeExternalUrl(business.redes?.tiktok);
  const safeSocialWeb = sanitizeSafeExternalUrl(business.redes?.web);

  const hasSocialLinks =
    !isVecino &&
    Boolean(
      safeSocialInstagram ||
        safeSocialFacebook ||
        safeSocialTiktok ||
        safeSocialWeb,
    );

  return (
    <div className="min-h-[100dvh] bg-[#F8FAFC] pb-24 md:pb-12">
      {/* Barra superior fija del Local Virtual */}
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-slate-200">
        <div
          className="h-1 w-full"
          style={{ backgroundColor: brandPrimary }}
        />
        <div className="max-w-6xl mx-auto px-3 sm:px-6 lg:px-8 h-14 flex items-center justify-between gap-2 sm:gap-3">
          <button
            type="button"
            onClick={onBackToDirectory}
            className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-2 rounded-lg bg-[#F8FAFC] hover:bg-slate-200/70 border border-slate-300 text-xs sm:text-sm font-semibold text-[#0F172A] transition-colors whitespace-nowrap shrink-0 min-h-[40px]"
          >
            <ArrowLeft className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span className="hidden sm:inline">Volver al Directorio</span>
            <span className="sm:hidden">Volver</span>
          </button>

          <p
            className="font-display text-sm sm:text-base font-bold truncate text-center flex-1 min-w-0"
            style={{ color: brandPrimary }}
          >
            {business.nombre}
          </p>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void handleShareLocal()}
              style={{ backgroundColor: shareCopied ? '#1B4332' : brandAccent }}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-white text-xs sm:text-sm font-semibold transition-opacity hover:opacity-90 whitespace-nowrap shrink-0 min-h-[40px]"
            >
              {shareCopied ? (
                <>
                  <Check className="w-4 h-4" aria-hidden="true" />
                  <span>Copiado</span>
                </>
              ) : (
                <>
                  <Share2 className="w-4 h-4" aria-hidden="true" />
                  <span className="hidden sm:inline">Compartir local</span>
                  <span className="sm:hidden">Compartir</span>
                </>
              )}
            </button>

            {onLogout && (
              <button
                type="button"
                onClick={onLogout}
                title="Cerrar sesión y volver a la pantalla de bienvenida"
                className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-2 rounded-lg bg-white hover:bg-rose-50 border border-slate-300 text-xs sm:text-sm font-semibold text-[#6B1724] transition-colors whitespace-nowrap shrink-0 min-h-[40px]"
              >
                <LogOut className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span className="hidden md:inline">Cerrar Sesión</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Cabecera independiente del Local Virtual */}
      <section className="bg-white border-b border-slate-200">
        <div className="max-w-6xl mx-auto">
          <div className="relative h-48 sm:h-72 lg:h-80 w-full bg-slate-200 overflow-hidden sm:rounded-b-2xl">
            <ResilientImage
              src={business.foto}
              alt={`${business.nombre} — portada`}
              className="w-full h-full object-cover"
              fallbackLabel={business.nombre}
            />
            <div
              aria-hidden="true"
              className="absolute inset-0 bg-gradient-to-t from-black/65 via-black/15 to-transparent"
            />
          </div>

          <div className="px-4 sm:px-6 lg:px-8 pb-6 sm:pb-8">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 -mt-10 sm:-mt-12 relative z-10">
              <div className="flex items-end gap-4 min-w-0">
                <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-xl overflow-hidden bg-white border-4 border-white shadow-lg shrink-0">
                  <ResilientImage
                    src={business.logo || business.foto}
                    alt={`Logo de ${business.nombre}`}
                    className="w-full h-full object-cover"
                    fallbackLabel={business.nombre}
                  />
                </div>

                <div className="space-y-1.5 pt-12 sm:pt-0 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <p
                      className="text-xs font-semibold truncate"
                      style={{ color: brandAccent }}
                    >
                      {business.categoria || business.sector} · {planLabel}
                    </p>
                    <MerchantKybSeal business={business} variant="inline" />
                  </div>
                  <h1
                    className="font-display text-2xl sm:text-3xl font-bold leading-tight text-balance"
                    style={{ color: brandPrimary }}
                  >
                    {business.nombre}
                  </h1>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3 shrink-0">
                <div className="flex items-center gap-2 text-xs sm:text-sm font-semibold">
                  <Clock
                    className={`w-4 h-4 ${
                      openStatus.isOpen ? 'text-[#1B4332]' : 'text-[#6B1724]'
                    }`}
                    aria-hidden="true"
                  />
                  <span
                    className={
                      openStatus.isOpen ? 'text-[#1B4332]' : 'text-[#6B1724]'
                    }
                  >
                    {openStatus.label}
                  </span>
                </div>

                {attentionStats.averagePct !== null && attentionStats.stamp && (
                  <div className="flex items-center gap-2.5 bg-[#F8F9FA] border border-slate-200 rounded-xl px-3 py-1.5">
                    <CocoRubberStamp
                      score={attentionStats.stamp.score}
                      displayPct={attentionStats.averagePct}
                      size="sm"
                    />
                    <div className="text-left leading-tight">
                      <p className="text-xs font-bold text-[#1D3557]">
                        Nivel de Atención: {attentionStats.averagePct}% ATENNTO
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {attentionStats.stamp.title} · {attentionStats.count}{' '}
                        {attentionStats.count === 1 ? 'sello' : 'sellos'}
                      </p>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {isSuspendedOrHidden && (
              <div className="mt-4 bg-rose-50 border border-[#6B1724]/30 rounded-xl px-4 py-3 text-xs sm:text-sm font-semibold text-[#6B1724]">
                Este establecimiento se encuentra temporalmente{' '}
                {business.publicStatus === 'oculto'
                  ? 'oculto del directorio'
                  : 'suspendido por revisión administrativa'}. Los pedidos en
                línea están deshabilitados.
              </div>
            )}

            <div className="mt-4">
              <MerchantKybSeal business={business} variant="banner" />
            </div>

            {business.plan === 'padrino' && (
              <div className="mt-5 bg-[#F8F9FA] border border-slate-200 rounded-xl px-4 py-3 flex items-center gap-2.5 text-xs sm:text-sm text-[#1D3557]">
                <HeartHandshake
                  className="w-4 h-4 text-[#457B9D] shrink-0"
                  aria-hidden="true"
                />
                <span>
                  <strong>Padrino Comunitario:</strong> el 15% de su membresía
                  financia causas sociales en Cisneros.
                </span>
              </div>
            )}

            <div className="mt-5 grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
              <div className="lg:col-span-7 space-y-3">
                <p className="text-sm sm:text-base text-slate-700 leading-relaxed">
                  {business.descripcion}
                </p>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs sm:text-sm text-slate-600">
                  <span className="inline-flex items-center gap-1.5">
                    <MapPin
                      className="w-4 h-4 shrink-0"
                      style={{ color: brandPrimary }}
                      aria-hidden="true"
                    />
                    <span>{business.direccion}</span>
                  </span>
                  {business.horario && (
                    <span className="inline-flex items-center gap-1.5">
                      <Clock className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span>{business.horario}</span>
                    </span>
                  )}
                </div>

                {hasSocialLinks && (
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    {safeSocialInstagram && (
                      <a
                        href={safeSocialInstagram}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#F8F9FA] border border-slate-200 text-xs font-semibold text-slate-700 hover:border-slate-400"
                      >
                        <Instagram className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Instagram</span>
                      </a>
                    )}
                    {safeSocialFacebook && (
                      <a
                        href={safeSocialFacebook}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#F8F9FA] border border-slate-200 text-xs font-semibold text-slate-700 hover:border-slate-400"
                      >
                        <Facebook className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Facebook</span>
                      </a>
                    )}
                    {safeSocialTiktok && (
                      <a
                        href={safeSocialTiktok}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#F8F9FA] border border-slate-200 text-xs font-semibold text-slate-700 hover:border-slate-400"
                      >
                        <span>TikTok</span>
                      </a>
                    )}
                    {safeSocialWeb && (
                      <a
                        href={safeSocialWeb}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#F8F9FA] border border-slate-200 text-xs font-semibold text-slate-700 hover:border-slate-400"
                      >
                        <Globe className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Sitio web</span>
                      </a>
                    )}
                  </div>
                )}
              </div>

              <div className="lg:col-span-5 grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-1 gap-2.5">
                {waHref ? (
                  <a
                    href={waHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => onTrackWhatsAppClick?.(business.id)}
                    style={{ backgroundColor: brandAccent }}
                    className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg text-white text-sm font-semibold hover:opacity-90 transition-opacity min-h-[44px]"
                  >
                    <MessageCircle className="w-4 h-4" aria-hidden="true" />
                    <span>WhatsApp directo</span>
                  </a>
                ) : (
                  <span className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-slate-100 border border-slate-200 text-slate-500 text-sm font-semibold min-h-[44px]">
                    <MessageCircle className="w-4 h-4" aria-hidden="true" />
                    <span>Sin WhatsApp registrado</span>
                  </span>
                )}
                {telHref ? (
                  <a
                    href={telHref}
                    style={{
                      borderColor: brandPrimary,
                      color: brandPrimary,
                    }}
                    className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-white border text-sm font-semibold hover:bg-[#F8F9FA] transition-colors min-h-[44px]"
                  >
                    <Phone className="w-4 h-4" aria-hidden="true" />
                    <span>Llamar ahora</span>
                  </a>
                ) : null}
                <a
                  href={mapsHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#1D3557] hover:bg-[#162944] text-white text-sm font-semibold transition-colors min-h-[44px]"
                >
                  <ExternalLink className="w-4 h-4" aria-hidden="true" />
                  <span>Cómo llegar</span>
                </a>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Sección interna de Productos y Carriel Montañero */}
      <section className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2
              className="font-display text-xl sm:text-2xl font-bold"
              style={{ color: brandPrimary }}
            >
              {isVecino
                ? 'Información del Local'
                : canDirectBuy
                  ? 'Productos para Tu Carriel'
                  : 'Vitrina de Productos y Servicios'}
            </h2>
            {!isVecino && (
              <p className="text-xs sm:text-sm text-slate-600">
                {canDirectBuy
                  ? 'Échalos al Carriel y confirma tu despacho inteligente con pago contra entrega en tu puerta.'
                  : 'Vitrina informativa · Consulta disponibilidad directo por WhatsApp.'}
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
            {canBookAppointment &&
              (business.bookingConfig?.enabled || Boolean(firstAppointmentService)) && (
                <button
                  type="button"
                  onClick={openQuickBooking}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#1B4332] hover:bg-[#143326] text-white text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap min-h-[42px]"
                >
                  <Calendar className="w-4 h-4" aria-hidden="true" />
                  <span>Agendar cita</span>
                </button>
              )}

            {canDirectBuy && carrielCount > 0 && (
              <button
                type="button"
                onClick={onOpenCarriel}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#6B1724] hover:bg-[#58121D] text-white text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap min-h-[42px]"
              >
                <CarrielIcon className="w-5 h-5" variant="mono" />
                <span>Abrir Carriel ({carrielCount})</span>
              </button>
            )}
          </div>
        </div>

        {/* Contenido según plan */}
        {isVecino ? (
          <div className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8 space-y-4">
            <div className="flex items-start gap-3.5">
              <div className="w-11 h-11 rounded-lg bg-[#6B1724]/10 text-[#6B1724] flex items-center justify-center shrink-0">
                <Store className="w-5 h-5" aria-hidden="true" />
              </div>
              <div className="space-y-2">
                <h3 className="font-display text-lg font-bold text-[#1D3557]">
                  Atención presencial en Cisneros
                </h3>
                <p className="text-sm text-slate-700 leading-relaxed">
                  {business.descripcion}
                </p>
                <p className="text-sm text-slate-600 leading-relaxed">
                  El catálogo de productos y precios de{' '}
                  <strong className="text-[#1A1D20]">{business.nombre}</strong>{' '}
                  se consulta directamente en su local físico ({business.direccion})
                  o escribiéndoles por WhatsApp.
                </p>
              </div>
            </div>
          </div>
        ) : (business.catalog?.length ?? 0) === 0 ? (
          <div className="bg-white border border-slate-200 rounded-xl p-8 text-center space-y-3">
            <p className="text-sm font-semibold text-[#1D3557]">
              Este comercio aún está cargando sus productos en el Local Virtual.
            </p>
            {waHref && (
              <a
                href={waHref}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => onTrackWhatsAppClick?.(business.id)}
                style={{ backgroundColor: brandAccent }}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg text-white text-sm font-semibold"
              >
                <MessageCircle className="w-4 h-4" aria-hidden="true" />
                <span>Consultar por WhatsApp</span>
              </a>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5 sm:gap-6">
            {business.catalog?.map((item) => (
              <ProductCatalogCard
                key={item.id}
                item={item}
                business={business}
                brandPrimary={brandPrimary}
                brandAccent={brandAccent}
                canDirectBuy={canDirectBuy}
                canBookAppointment={canBookAppointment}
                carrielBolsillos={carrielBolsillos}
                onAddToCarriel={(catItem, bolsilloId) =>
                  onAddToCarriel(business, catItem, bolsilloId)
                }
                onBookService={(svc) => setBookingService(svc)}
                onCreateCarrielPocket={onCreateCarrielPocket}
                onOpenCarriel={onOpenCarriel}
                onTrackWhatsAppClick={onTrackWhatsAppClick}
              />
            ))}
          </div>
        )}

        {/* Sellos recientes recibidos por este local */}
        {businessRatings.length > 0 && (
          <div className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <h3 className="font-display text-lg font-bold text-[#1D3557]">
                Sellos de Atención de Clientes
              </h3>
              {attentionStats.averagePct !== null && (
                <span className="text-xs sm:text-sm font-bold text-[#1B4332]">
                  Nivel de Atención: {attentionStats.averagePct}% ATENNTO
                </span>
              )}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {businessRatings.slice(0, 4).map((rat) => (
                <div
                  key={rat.id}
                  className="bg-[#F8F9FA] border border-slate-200 rounded-xl p-3.5 flex items-center gap-3.5"
                >
                  <CocoRubberStamp score={rat.score} size="sm" />
                  <div className="min-w-0 space-y-0.5">
                    <p className="text-xs font-bold text-[#1D3557] truncate">
                      {rat.customerName} · {rat.createdAt}
                    </p>
                    {rat.comment ? (
                      <p className="text-xs text-slate-600 line-clamp-2">
                        “{rat.comment}”
                      </p>
                    ) : (
                      <p className="text-xs text-slate-500">
                        Sello verificado por entrega confirmada
                      </p>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
        {/* Membresía y Servicios Comerciales vía Wompi para este Local Virtual */}
        {onPayMerchantOffer && (
          <div className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <p className="text-xs font-semibold text-[#6B1724]">
                  Activación Comercial en Línea · Wompi Bancolombia
                </p>
                <h3 className="font-display text-base sm:text-lg font-bold text-[#1D3557]">
                  Membresía y Servicios para {business.nombre}
                </h3>
              </div>
              <div className="flex flex-wrap items-center gap-2 text-xs">
                {business.planValidUntil && business.planValidUntil > Date.now() && (
                  <span className="px-2.5 py-1 rounded-lg bg-emerald-50 border border-[#1B4332]/25 text-[#1B4332] font-semibold">
                    Plan {business.plan} vigente hasta{' '}
                    {formatShortPlanDate(business.planValidUntil)}
                  </span>
                )}
                {business.whatsappAuditContracted?.active && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-sky-50 border border-[#1D3557]/25 text-[#1D3557] font-semibold">
                    <Check className="w-3.5 h-3.5 text-[#059669] shrink-0" aria-hidden="true" />
                    <span>Auditoría WhatsApp contratada</span>
                  </span>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {MERCHANT_WOMPI_OFFERS.map((offer) => (
                <button
                  key={offer.id}
                  type="button"
                  onClick={() => onPayMerchantOffer(business.id, offer.id)}
                  className={`inline-flex items-center justify-center gap-2 px-4 py-3 rounded-lg text-xs font-bold transition-colors min-h-[44px] ${
                    offer.id === 'plan_parcero'
                      ? 'bg-[#6B1724] hover:bg-[#58121D] text-white'
                      : offer.id === 'auditoria_whatsapp'
                        ? 'bg-[#1B4332] hover:bg-[#143325] text-white'
                        : 'bg-[#1D3557] hover:bg-[#152843] text-white'
                  }`}
                >
                  <CreditCard className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{offer.label}</span>
                </button>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* Modal de Agendamiento de Citas (En local / A domicilio) */}
      <AppointmentBookingModal
        isOpen={bookingService !== null}
        onClose={() => setBookingService(null)}
        service={bookingService}
        businessName={business.nombre}
        businessPhone={business.telefono}
        businessId={business.id}
        bookingConfig={business.bookingConfig}
        existingAppointments={existingAppointments}
        currentBuyer={currentBuyer}
        onAppointmentCreated={(apt) => onCreateAppointment?.(apt)}
        onLaunchWompiPayment={onLaunchWompiPayment}
        canUseWompi={canDirectBuy}
      />
    </div>
  );
}
