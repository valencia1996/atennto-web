import React, { useEffect, useMemo, useState } from 'react';
import {
  X,
  Calendar,
  Clock,
  MapPin,
  CheckCircle,
  ShieldCheck,
  MessageCircle,
  ArrowLeft,
  ArrowRight,
  Home,
  Building2,
  CreditCard,
  AlertCircle,
  LocateFixed,
} from 'lucide-react';
import {
  AppointmentPaymentMode,
  AppointmentRecord,
  BusinessBookingConfig,
  CatalogItem,
  CISNEROS_ZONAS,
  DEFAULT_BUSINESS_BOOKING_CONFIG,
  ServiceModality,
} from '../types/booking';
import { getZoneCoordinates } from '../data/directory';
import { LazyCheckoutLocationMap } from './LazyLeafletMaps';
import {
  buildAppointmentWhatsAppMessage,
  formatFriendlyDateEs,
  formatTime12h,
  getAvailableSlotsForDate,
  getUpcomingDateOptions,
  normalizeColombiaWhatsApp,
  parsePrecioCop,
  resolveHomeZone,
} from '../utils/appointmentSlots';
import type { WompiPaymentRequest } from '../utils/wompiGateway';
import {
  apiCreateAppointment,
  apiCreatePaymentIntent,
  apiFetchAppointments,
  apiFetchMerchants,
  apiRecordLegalConsent,
} from '../utils/apiClient';

interface AppointmentBookingModalProps {
  isOpen: boolean;
  onClose: () => void;
  service: CatalogItem | null;
  businessName: string;
  businessPhone: string; // Formato internacional ej: 57310xxxxxxx
  businessId: string;
  onAppointmentCreated?: (appointment: AppointmentRecord) => void;
  // Props opcionales para integración completa con agenda, cliente autenticado y Wompi
  bookingConfig?: BusinessBookingConfig;
  existingAppointments?: AppointmentRecord[];
  currentBuyer?: {
    id?: string;
    nombre: string;
    telefono: string;
    direccion?: string;
  } | null;
  onLaunchWompiPayment?: (request: WompiPaymentRequest) => void;
  canUseWompi?: boolean;
}

type BookingStep = 1 | 2 | 3 | 4;

export const AppointmentBookingModal: React.FC<AppointmentBookingModalProps> = ({
  isOpen,
  onClose,
  service,
  businessName,
  businessPhone,
  businessId,
  onAppointmentCreated,
  bookingConfig,
  existingAppointments = [],
  currentBuyer,
  onLaunchWompiPayment,
  canUseWompi = true,
}) => {
  const effectiveConfig = bookingConfig || DEFAULT_BUSINESS_BOOKING_CONFIG;

  const supportsEnLocal =
    service?.serviceModalities?.enLocal ?? effectiveConfig.allowEnLocal ?? true;
  const supportsADomicilio =
    service?.serviceModalities?.aDomicilio ?? effectiveConfig.allowADomicilio ?? true;

  const initialModality: ServiceModality = supportsEnLocal
    ? 'en_local'
    : 'a_domicilio';

  const dateOptions = useMemo(() => getUpcomingDateOptions(14), []);

  const [step, setStep] = useState<BookingStep>(1);
  const [modality, setModality] = useState<ServiceModality>(initialModality);
  const [selectedZoneId, setSelectedZoneId] = useState<string>(CISNEROS_ZONAS[0].id);
  const [selectedDate, setSelectedDate] = useState<string>(dateOptions[0]?.iso || '');
  const [selectedSlotStart, setSelectedSlotStart] = useState<string>('');
  const [selectedSlotEnd, setSelectedSlotEnd] = useState<string>('');
  const [clientName, setClientName] = useState<string>(currentBuyer?.nombre || '');
  const [clientPhone, setClientPhone] = useState<string>(currentBuyer?.telefono || '');

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);
  const [clientAddress, setClientAddress] = useState<string>(currentBuyer?.direccion || '');
  const [clientReference, setClientReference] = useState<string>('');
  const [clientLat, setClientLat] = useState<number>(
    () => getZoneCoordinates(CISNEROS_ZONAS[0].id).lat,
  );
  const [clientLng, setClientLng] = useState<number>(
    () => getZoneCoordinates(CISNEROS_ZONAS[0].id).lng,
  );
  const [hasCustomPin, setHasCustomPin] = useState<boolean>(false);
  const [gpsLoading, setGpsLoading] = useState<boolean>(false);
  const [gpsNotice, setGpsNotice] = useState<string | null>(null);
  const [clientNotes, setClientNotes] = useState<string>('');
  const [paymentMode, setPaymentMode] = useState<AppointmentPaymentMode>('pago_en_sitio');
  const [habeasAccepted, setHabeasAccepted] = useState<boolean>(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmittingBooking, setIsSubmittingBooking] = useState<boolean>(false);
  const [verifyingWompiRef, setVerifyingWompiRef] = useState<string | null>(null);
  const [confirmedAppointment, setConfirmedAppointment] =
    useState<AppointmentRecord | null>(null);

  // Reiniciar el asistente cada vez que se abre con un servicio nuevo
  useEffect(() => {
    if (!isOpen || !service) return;
    const defMod: ServiceModality =
      (service.serviceModalities?.enLocal ?? effectiveConfig.allowEnLocal ?? true)
        ? 'en_local'
        : 'a_domicilio';
    setStep(1);
    setModality(defMod);
    setSelectedZoneId(CISNEROS_ZONAS[0].id);
    const baseZoneCoords = getZoneCoordinates(CISNEROS_ZONAS[0].id);
    setClientLat(baseZoneCoords.lat);
    setClientLng(baseZoneCoords.lng);
    setHasCustomPin(false);
    setGpsLoading(false);
    setGpsNotice(null);
    // Elegir el primer día habilitado en la agenda del negocio
    const firstEnabledDate =
      dateOptions.find((d) => effectiveConfig.weeklySchedule?.[d.dayOfWeek]?.enabled)
        ?.iso || dateOptions[0]?.iso || '';
    setSelectedDate(firstEnabledDate);
    setSelectedSlotStart('');
    setSelectedSlotEnd('');
    setClientName(currentBuyer?.nombre || '');
    setClientPhone(currentBuyer?.telefono || '');
    setClientAddress(currentBuyer?.direccion || '');
    setClientReference('');
    setClientNotes('');
    setHabeasAccepted(false);
    setFormError(null);
    setVerifyingWompiRef(null);
    setConfirmedAppointment(null);

    const requiresDep =
      defMod === 'a_domicilio' &&
      Boolean(service.requiresDepositForHome || effectiveConfig.requireDepositForHome);
    setPaymentMode(requiresDep && canUseWompi && onLaunchWompiPayment ? 'anticipo_wompi' : 'pago_en_sitio');
  }, [isOpen, service?.id]);

  // Actualizar coordenadas base al cambiar de zona/vereda si el cliente no movió el pin manualmente
  useEffect(() => {
    if (hasCustomPin) return;
    const coords = getZoneCoordinates(selectedZoneId);
    setClientLat(coords.lat);
    setClientLng(coords.lng);
  }, [selectedZoneId, hasCustomPin]);

  // Ajustar modalidad de pago automáticamente si el negocio exige anticipo para domicilio
  const mustPayDeposit = useMemo(() => {
    if (modality !== 'a_domicilio') return false;
    return Boolean(
      service?.requiresDepositForHome || effectiveConfig.requireDepositForHome
    );
  }, [modality, service, effectiveConfig.requireDepositForHome]);

  useEffect(() => {
    if (mustPayDeposit && canUseWompi && onLaunchWompiPayment && paymentMode === 'pago_en_sitio') {
      setPaymentMode('anticipo_wompi');
    }
  }, [mustPayDeposit, canUseWompi, onLaunchWompiPayment, paymentMode]);

  const durationMinutes =
    service?.durationMinutes || effectiveConfig.defaultDurationMinutes || 45;
  const simultaneousCapacity =
    service?.simultaneousCapacity || effectiveConfig.simultaneousCapacity || 1;

  const selectedZone = useMemo(
    () => resolveHomeZone(selectedZoneId),
    [selectedZoneId]
  );

  const servicePriceCop = useMemo(
    () => parsePrecioCop(service?.precio),
    [service?.precio]
  );

  const travelExtraCop = useMemo(() => {
    if (modality !== 'a_domicilio') return 0;
    const customZoneOverride = effectiveConfig.customZoneExtras?.[selectedZone.id];
    const baseZoneFee =
      typeof customZoneOverride === 'number'
        ? customZoneOverride
        : selectedZone.extraCop;
    const serviceHomeFee = Math.max(0, service?.homeServiceExtraCop || 0);
    return baseZoneFee + serviceHomeFee;
  }, [modality, selectedZone, effectiveConfig.customZoneExtras, service?.homeServiceExtraCop]);

  const totalCop = servicePriceCop + travelExtraCop;

  const rawDepositPct =
    service?.depositPercentage ??
    (service as { depositPercent?: number } | undefined)?.depositPercent ??
    effectiveConfig.depositPercentage ??
    (effectiveConfig as { depositPercent?: number }).depositPercent ??
    30;
  const depositPct = Math.min(100, Math.max(10, Number(rawDepositPct) || 30));
  const depositCop =
    totalCop > 0
      ? Math.min(totalCop, Math.max(5000, Math.round((totalCop * depositPct) / 100)))
      : 0;

  const travelBufferMinutes =
    modality === 'a_domicilio' ? selectedZone.bufferMin : 0;

  const availableSlots = useMemo(() => {
    if (!selectedDate || !service) return [];
    return getAvailableSlotsForDate({
      date: selectedDate,
      bookingConfig: effectiveConfig,
      existingAppointments,
      businessId,
      durationMinutes,
      simultaneousCapacity,
      modality,
      zoneBufferMinutes: travelBufferMinutes,
    });
  }, [
    selectedDate,
    service,
    effectiveConfig,
    existingAppointments,
    businessId,
    durationMinutes,
    simultaneousCapacity,
    modality,
    travelBufferMinutes,
  ]);

  // Limpiar horario seleccionado si al cambiar fecha/zona/modalidad ya no está disponible
  useEffect(() => {
    if (!selectedSlotStart) return;
    const stillValid = availableSlots.find(
      (s) => s.startTime === selectedSlotStart && s.available
    );
    if (!stillValid) {
      setSelectedSlotStart('');
      setSelectedSlotEnd('');
    }
  }, [availableSlots, selectedSlotStart]);

  if (!isOpen || !service) return null;

  const openLegalModal = () => {
    const win = window as unknown as {
      abrirModalTerminos?: (tab?: 'general' | 'afiliacion' | 'pqrs') => void;
    };
    if (typeof win.abrirModalTerminos === 'function') {
      win.abrirModalTerminos('pqrs');
    }
  };

  const handleResetPinToZone = () => {
    const coords = getZoneCoordinates(selectedZoneId);
    setClientLat(coords.lat);
    setClientLng(coords.lng);
    setHasCustomPin(false);
    setGpsNotice('Usando coordenadas base de la zona seleccionada.');
  };

  const handleCaptureBookingGps = () => {
    setGpsNotice(null);
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      handleResetPinToZone();
      setGpsNotice(
        'Sin GPS automático en este dispositivo. Usamos las coordenadas base de tu vereda; puedes ajustar el pin en el mapa.',
      );
      return;
    }
    setGpsLoading(true);
    const onSuccess = (pos: GeolocationPosition, approx = false) => {
      setGpsLoading(false);
      setClientLat(Number(pos.coords.latitude.toFixed(6)));
      setClientLng(Number(pos.coords.longitude.toFixed(6)));
      setHasCustomPin(true);
      setGpsNotice(
        approx
          ? `Pin aproximado capturado (±${Math.round(pos.coords.accuracy)} m).`
          : `Ubicación GPS capturada (±${Math.round(pos.coords.accuracy)} m).`,
      );
    };
    const onFinalFail = (err: GeolocationPositionError) => {
      setGpsLoading(false);
      setGpsNotice(
        err.code === 1
          ? 'Permiso GPS denegado. Mantenemos las coordenadas base de la vereda; puedes mover el pin o continuar.'
          : 'Señal GPS débil. Mantenemos las coordenadas base de la vereda; puedes tocar el mapa o continuar tu cita.',
      );
    };

    navigator.geolocation.getCurrentPosition(
      (pos) => onSuccess(pos, false),
      (err) => {
        if (err.code === 1) {
          onFinalFail(err);
          return;
        }
        navigator.geolocation.getCurrentPosition(
          (pos) => onSuccess(pos, true),
          onFinalFail,
          { enableHighAccuracy: false, maximumAge: 180000, timeout: 5000 },
        );
      },
      { enableHighAccuracy: true, maximumAge: 45000, timeout: 6000 },
    );
  };

  const handleNextStep = () => {
    setFormError(null);
    if (step === 1) {
      if (modality === 'en_local' && !supportsEnLocal) {
        setFormError('Este servicio solo está disponible a domicilio.');
        return;
      }
      if (modality === 'a_domicilio' && !supportsADomicilio) {
        setFormError('Este servicio solo se atiende en el local.');
        return;
      }
      setStep(2);
      return;
    }

    if (step === 2) {
      if (!selectedDate || !selectedSlotStart) {
        setFormError('Selecciona una fecha y un horario disponible para continuar.');
        return;
      }
      setStep(3);
      return;
    }

    if (step === 3) {
      if (clientName.trim().length < 3) {
        setFormError('Ingresa tu nombre completo.');
        return;
      }
      const digits = clientPhone.replace(/\D/g, '');
      if (digits.length < 10) {
        setFormError('Ingresa un número de celular / WhatsApp válido (10 dígitos).');
        return;
      }
      if (modality === 'a_domicilio' && clientAddress.trim().length < 5) {
        setFormError(
          'Para citas a domicilio necesitamos tu dirección o nombre de la finca/casa.'
        );
        return;
      }
      setStep(4);
    }
  };

  const buildAppointmentDraft = (
    wompiPaid = false,
    wompiReference?: string
  ): AppointmentRecord => {
    const codeSuffix = String(Math.floor(1000 + Math.random() * 9000));
    const code = `CIT-${codeSuffix}`;
    return {
      id: `apt-${Date.now()}-${codeSuffix}`,
      code,
      businessId,
      businessName,
      businessPhone,
      serviceId: service.id,
      serviceName: service.nombre,
      modality,
      date: selectedDate,
      startTime: selectedSlotStart,
      endTime: selectedSlotEnd || selectedSlotStart,
      durationMinutes,
      travelBufferMinutes,
      servicePriceCop,
      travelExtraCop,
      totalCop,
      depositCop:
        paymentMode === 'anticipo_wompi'
          ? depositCop
          : paymentMode === 'pago_total_wompi'
            ? totalCop
            : 0,
      paymentMode,
      wompiReference,
      wompiPaid,
      zoneId: modality === 'a_domicilio' ? selectedZone.id : undefined,
      zoneName: modality === 'a_domicilio' ? selectedZone.name : undefined,
      clientAddress:
        modality === 'a_domicilio' ? clientAddress.trim() : undefined,
      clientReference:
        modality === 'a_domicilio' && clientReference.trim()
          ? clientReference.trim()
          : undefined,
      clientLat: modality === 'a_domicilio' ? clientLat : undefined,
      clientLng: modality === 'a_domicilio' ? clientLng : undefined,
      buyerId: currentBuyer?.id,
      clientName: clientName.trim(),
      clientPhone: clientPhone.trim(),
      clientNotes: clientNotes.trim() || undefined,
      status: wompiPaid ? 'confirmada' : 'pendiente_confirmacion',
      habeasDataAccepted: true,
      createdAt: new Date().toISOString(),
    };
  };

  const finalizeAppointment = (record: AppointmentRecord) => {
    onAppointmentCreated?.(record);
    setConfirmedAppointment(record);
  };

  const handleConfirmBooking = async () => {
    if (isSubmittingBooking) return;
    setFormError(null);
    if (!habeasAccepted) {
      setFormError(
        'Debes aceptar los Términos de Intermediación y la autorización de Habeas Data (Ley 1581) para agendar tu cita.'
      );
      return;
    }

    setIsSubmittingBooking(true);
    try {
      const cleanBuyerId =
        currentBuyer?.id || clientPhone.replace(/\D/g, '') || 'guest_booking';
      const consentRes = await apiRecordLegalConsent({
        user_id: cleanBuyerId,
        role: 'buyer',
        consent_type: 'buyer_booking_habeas',
        accepted: true,
      });
      if (!consentRes.ok) {
        setFormError(
          consentRes.error ||
            'No fue posible registrar tu autorización de Habeas Data (Ley 1581) en el servidor. Intenta nuevamente.'
        );
        return;
      }

      const wantsOnlinePayment =
        (paymentMode === 'anticipo_wompi' || paymentMode === 'pago_total_wompi') &&
        canUseWompi &&
        typeof onLaunchWompiPayment === 'function' &&
        totalCop > 0;

      if (wantsOnlinePayment && onLaunchWompiPayment) {
        const intentRes = await apiCreatePaymentIntent({
          flowType: 'anticipo_cita',
          entityId: businessId,
          serviceId: service.id,
          paymentMode,
          modality,
          zoneId: modality === 'a_domicilio' ? selectedZone.id : undefined,
          clientName: clientName.trim(),
          clientPhone: clientPhone.trim(),
          date: selectedDate,
          startTime: selectedSlotStart,
          endTime: selectedSlotEnd || undefined,
          durationMinutes,
        });

        if (!intentRes.ok || !intentRes.reference || !intentRes.amountCop) {
          setFormError(
            intentRes.error ||
              'No fue posible generar la firma de integridad Wompi en el servidor. Intenta de nuevo o elige pago en sitio.'
          );
          return;
        }

        const ref = intentRes.reference;
        const serverAmount = intentRes.amountCop;

        onLaunchWompiPayment({
          amountCop: serverAmount,
          subtotalBaseCop: serverAmount,
          reference: ref,
          concepto:
            intentRes.concept ||
            intentRes.concepto ||
            `${
              paymentMode === 'anticipo_wompi' ? 'Anticipo cita' : 'Pago cita'
            }: ${service.nombre} en ${businessName}`,
          tipoFlujo: 'anticipo_cita',
          entidadId: businessId,
          entidadNombre: businessName,
          integritySignature: intentRes.integrity ?? null,
          onResult: (status) => {
            if (status === 'APPROVED' || status === 'PENDING') {
              // Sin mutación optimista: nunca marcamos wompiPaid=true ni 'confirmada'
              // en el cliente hasta recibir confirmación oficial del webhook en servidor.
              setVerifyingWompiRef(ref);
              void apiFetchMerchants();
              void apiFetchAppointments();
              const pendingRecord = {
                ...buildAppointmentDraft(false, ref),
                ...(intentRes.appointmentId ? { id: intentRes.appointmentId } : {}),
              };
              finalizeAppointment(pendingRecord);
            } else {
              setVerifyingWompiRef(null);
              setFormError(
                'El pago en línea no fue aprobado. Puedes reintentar o coordinar directamente con el establecimiento.'
              );
            }
          },
        });
        return;
      }

      const draft = buildAppointmentDraft(false);
      const createdRes = await apiCreateAppointment(draft);
      if (!createdRes.ok || !createdRes.appointment) {
        setFormError(
          createdRes.error ||
            'No fue posible guardar la cita en el servidor de ATENNTO. Intenta de nuevo en unos segundos.'
        );
        return;
      }
      finalizeAppointment(createdRes.appointment);
    } finally {
      setIsSubmittingBooking(false);
    }
  };

  const whatsappConfirmUrl = confirmedAppointment
    ? (() => {
        const waDigits = normalizeColombiaWhatsApp(businessPhone);
        const msg = buildAppointmentWhatsAppMessage(confirmedAppointment);
        return waDigits
          ? `https://wa.me/${waDigits}?text=${encodeURIComponent(msg)}`
          : '';
      })()
    : '';

  const availableCount = availableSlots.filter((s) => s.available).length;

  return (
    <div
      className="fixed inset-0 z-[60] bg-slate-950/70 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="appointment-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full sm:w-[94vw] max-w-xl max-h-[92dvh] sm:max-h-[88dvh] flex flex-col overflow-hidden rounded-t-2xl sm:rounded-2xl bg-[#F9F8F6] shadow-2xl border border-slate-200 pb-[env(safe-area-inset-bottom,0px)] sm:pb-0"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Cabecera fija */}
        <div className="shrink-0 bg-[#1D3557] text-white px-4 sm:px-5 py-4 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[11px] uppercase tracking-wider text-amber-200 font-semibold break-words">
              Agenda Directa ATENNTO · {businessName}
            </p>
            <h2
              id="appointment-modal-title"
              className="font-display text-base sm:text-lg font-bold break-words leading-snug"
            >
              {confirmedAppointment ? '¡Cita Agendada!' : service.nombre}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar ventana de agendamiento"
            className="min-w-[44px] min-h-[44px] rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center text-white transition-colors shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Barra de progreso de 4 pasos (cuando aún no está confirmada) */}
        {!confirmedAppointment && (
          <div className="shrink-0 bg-white border-b border-slate-200 px-5 py-2.5 flex items-center justify-between gap-2 text-xs">
            {[
              { num: 1 as BookingStep, label: 'Modalidad' },
              { num: 2 as BookingStep, label: 'Fecha y Hora' },
              { num: 3 as BookingStep, label: 'Tus Datos' },
              { num: 4 as BookingStep, label: 'Confirmar' },
            ].map((s) => (
              <div
                key={s.num}
                className={`flex items-center gap-1.5 font-semibold ${
                  step === s.num
                    ? 'text-[#6B1724]'
                    : step > s.num
                      ? 'text-[#1B4332]'
                      : 'text-slate-400'
                }`}
              >
                <span
                  className={`w-5 h-5 rounded-full flex items-center justify-center text-[11px] font-bold ${
                    step === s.num
                      ? 'bg-[#6B1724] text-white'
                      : step > s.num
                        ? 'bg-[#1B4332] text-white'
                        : 'bg-slate-200 text-slate-500'
                  }`}
                >
                  {step > s.num ? '✓' : s.num}
                </span>
                <span className="hidden sm:inline">{s.label}</span>
              </div>
            ))}
          </div>
        )}

        {/* Cuerpo con scroll suave */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {formError && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-xl bg-rose-50 border border-[#6B1724]/30 px-3.5 py-3 text-xs text-[#6B1724] font-medium"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{formError}</span>
            </div>
          )}

          {/* PANTALLA FINAL DE CONFIRMACIÓN */}
          {confirmedAppointment ? (
            <div className="space-y-4">
              {verifyingWompiRef ? (
                <div
                  role="status"
                  className="rounded-xl bg-amber-50 border border-amber-300 p-4 flex items-start gap-3"
                >
                  <ShieldCheck className="w-6 h-6 text-[#1D3557] shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    <p className="font-display text-base font-bold text-[#1D3557]">
                      Verificando confirmación con Wompi...
                    </p>
                    <p className="text-xs text-slate-700 leading-relaxed">
                      Tu solicitud ({confirmedAppointment.code}) quedó registrada en estado{' '}
                      <strong>pendiente de verificación del servidor</strong> (Ref:{' '}
                      <span className="font-mono font-semibold">{verifyingWompiRef}</span>).
                      Apenas el webhook oficial de Wompi confirme la transacción, la cita
                      pasará automáticamente a confirmada en <strong>{businessName}</strong>.
                    </p>
                  </div>
                </div>
              ) : (
                <div className="rounded-xl bg-[#1B4332]/10 border border-[#1B4332]/30 p-4 flex items-start gap-3">
                  <CheckCircle className="w-6 h-6 text-[#1B4332] shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    <p className="font-display text-base font-bold text-[#1B4332]">
                      Reserva registrada ({confirmedAppointment.code})
                    </p>
                    <p className="text-xs text-slate-700 leading-relaxed">
                      Tu solicitud de cita ya quedó guardada en la agenda de{' '}
                      <strong>{businessName}</strong>. Envíala ahora por WhatsApp
                      para recibir confirmación directa del profesional.
                    </p>
                  </div>
                </div>
              )}

              <div className="rounded-xl bg-white border border-slate-200 p-4 space-y-2.5 text-sm">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-500">Servicio</span>
                  <span className="font-semibold text-[#1D3557] text-right">
                    {confirmedAppointment.serviceName}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-500">Fecha y hora</span>
                  <span className="font-semibold text-[#1A1D20] text-right">
                    {formatFriendlyDateEs(confirmedAppointment.date)} ·{' '}
                    {formatTime12h(confirmedAppointment.startTime)}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-500">Modalidad</span>
                  <span className="font-semibold text-[#1B4332]">
                    {confirmedAppointment.modality === 'a_domicilio'
                      ? `A domicilio (${confirmedAppointment.zoneName})`
                      : 'En local'}
                  </span>
                </div>
                {confirmedAppointment.clientAddress && (
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-slate-500 shrink-0">Dirección</span>
                    <span className="text-slate-700 text-right text-xs">
                      {confirmedAppointment.clientAddress}
                    </span>
                  </div>
                )}
                <div className="border-t border-slate-100 pt-2.5 flex items-center justify-between font-bold">
                  <span className="text-[#1D3557]">Total estimado</span>
                  <span className="font-mono text-[#6B1724]">
                    {confirmedAppointment.totalCop > 0
                      ? `$${confirmedAppointment.totalCop.toLocaleString('es-CO')} COP`
                      : service.precio}
                  </span>
                </div>
                {confirmedAppointment.wompiPaid && (
                  <p className="text-xs text-[#1B4332] font-semibold bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2">
                    ✓ Pago / Anticipo Wompi confirmado (Ref:{' '}
                    {confirmedAppointment.wompiReference})
                  </p>
                )}
              </div>

              {whatsappConfirmUrl && (
                <a
                  href={whatsappConfirmUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-[#1B4332] hover:bg-[#143326] text-white text-sm font-bold shadow-sm transition-colors"
                >
                  <MessageCircle className="w-5 h-5" />
                  <span>Enviar confirmación por WhatsApp a {businessName}</span>
                </a>
              )}
            </div>
          ) : step === 1 ? (
            /* PASO 1: MODALIDAD */
            <div className="space-y-4">
              <div className="rounded-xl bg-white border border-slate-200 p-4 flex items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold text-slate-500">
                    Servicio seleccionado
                  </p>
                  <p className="font-display text-base font-bold text-[#1D3557]">
                    {service.nombre}
                  </p>
                  <p className="text-xs text-slate-600 mt-0.5 flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-[#6B1724]" />
                    <span>Duración estimada: {durationMinutes} minutos</span>
                  </p>
                </div>
                <div className="text-right shrink-0">
                  <p className="font-mono font-bold text-base text-[#6B1724]">
                    {service.precio}
                  </p>
                  {service.escala && (
                    <p className="text-[11px] text-slate-500">{service.escala}</p>
                  )}
                </div>
              </div>

              <div className="space-y-2.5">
                <p className="text-sm font-bold text-[#1D3557]">
                  ¿Dónde deseas recibir la atención?
                </p>

                <button
                  type="button"
                  disabled={!supportsEnLocal}
                  onClick={() => setModality('en_local')}
                  className={`w-full text-left rounded-xl border-2 p-4 transition-all flex items-start gap-3.5 ${
                    modality === 'en_local'
                      ? 'border-[#6B1724] bg-white shadow-sm'
                      : 'border-slate-200 bg-white/70 hover:border-slate-300'
                  } ${!supportsEnLocal ? 'opacity-50 cursor-not-allowed' : ''}`}
                >
                  <div
                    className={`w-10 h-10 rounded-lg flex items-center justify-center shrink-0 ${
                      modality === 'en_local'
                        ? 'bg-[#6B1724] text-white'
                        : 'bg-slate-100 text-[#1D3557]'
                    }`}
                  >
                    <Building2 className="w-5 h-5" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-sm text-[#1D3557]">
                        Atención EN LOCAL
                      </span>
                      <span className="text-xs font-semibold text-[#1B4332]">
                        Sin recargo
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 mt-1">
                      Tú te acercas al establecimiento de {businessName} en
                      Cisneros a la hora reservada.
                    </p>
                  </div>
                </button>

                <button
                  type="button"
                  disabled={!supportsADomicilio}
                  onClick={() => setModality('a_domicilio')}
                  className={`w-full text-left rounded-xl border-2 p-4 transition-all flex items-start gap-3.5 ${
                    modality === 'a_domicilio'
                      ? 'border-[#1B4332] bg-white shadow-sm'
                      : 'border-slate-200 bg-white/70 hover:border-slate-300'
                  } ${!supportsADomicilio ? 'opacity-50 cursor-not-allowed' : ''}`}
                >
                  <div
                    className={`w-10 h-10 rounded-lg flex items-center justify-center shrink-0 ${
                      modality === 'a_domicilio'
                        ? 'bg-[#1B4332] text-white'
                        : 'bg-slate-100 text-[#1D3557]'
                    }`}
                  >
                    <Home className="w-5 h-5" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-sm text-[#1D3557]">
                        Atención A DOMICILIO
                      </span>
                      <span className="text-xs font-semibold text-[#6B1724]">
                        Urbano y veredas
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 mt-1">
                      El profesional o especialista se desplaza hasta tu casa o
                      vereda. Reservamos margen de traslado automáticamente.
                    </p>
                  </div>
                </button>
              </div>
            </div>
          ) : step === 2 ? (
            /* PASO 2: ZONA (SI DOMICILIO) + FECHA + HORARIOS REALES */
            <div className="space-y-4">
              {modality === 'a_domicilio' && (
                <div className="rounded-xl bg-white border border-slate-200 p-4 space-y-2.5">
                  <label
                    htmlFor="booking-zone-select"
                    className="flex items-center gap-1.5 text-xs font-bold text-[#1D3557]"
                  >
                    <MapPin className="w-4 h-4 text-[#6B1724]" />
                    <span>Zona o Vereda de atención en Cisneros</span>
                  </label>
                  <select
                    id="booking-zone-select"
                    value={selectedZoneId}
                    onChange={(e) => setSelectedZoneId(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-lg border border-slate-300 bg-white text-sm text-[#1A1D20] focus:outline-none focus:ring-2 focus:ring-[#1B4332]"
                  >
                    {CISNEROS_ZONAS.map((z) => {
                      const fee =
                        effectiveConfig.customZoneExtras?.[z.id] ?? z.extraCop;
                      return (
                        <option key={z.id} value={z.id}>
                          {z.name}{' '}
                          {fee > 0
                            ? `(+ $${fee.toLocaleString('es-CO')} traslado · ${z.bufferMin} min)`
                            : `(Sin recargo · ${z.bufferMin} min traslado)`}
                        </option>
                      );
                    })}
                  </select>
                  <p className="text-[11px] text-slate-600">
                    Para esta zona reservamos un margen automático de{' '}
                    <strong>{selectedZone.bufferMin} min</strong> de traslado
                    para que el profesional llegue puntual.
                  </p>
                </div>
              )}

              {/* Selector de fecha */}
              <div className="space-y-2">
                <p className="text-xs font-bold text-[#1D3557] flex items-center gap-1.5">
                  <Calendar className="w-4 h-4 text-[#6B1724]" />
                  <span>Elige el día</span>
                </p>
                <div className="grid grid-cols-4 sm:grid-cols-7 gap-2">
                  {dateOptions.map((d) => {
                    const dayEnabled =
                      effectiveConfig.weeklySchedule?.[d.dayOfWeek]?.enabled ??
                      true;
                    const isPicked = selectedDate === d.iso;
                    return (
                      <button
                        key={d.iso}
                        type="button"
                        disabled={!dayEnabled}
                        onClick={() => setSelectedDate(d.iso)}
                        className={`rounded-xl border px-2 py-2 text-center transition-all ${
                          isPicked
                            ? 'bg-[#6B1724] text-white border-[#6B1724] shadow-sm'
                            : dayEnabled
                              ? 'bg-white text-[#1D3557] border-slate-200 hover:border-[#6B1724]/50'
                              : 'bg-slate-100 text-slate-400 border-slate-200 opacity-60 cursor-not-allowed'
                        }`}
                      >
                        <p className="text-[10px] uppercase font-semibold">
                          {d.isToday ? 'Hoy' : d.weekdayShort}
                        </p>
                        <p className="text-base font-bold leading-tight">
                          {d.dayNum}
                        </p>
                        <p className="text-[10px] opacity-80">{d.monthShort}</p>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Selector de horarios disponibles */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-bold text-[#1D3557] flex items-center gap-1.5">
                    <Clock className="w-4 h-4 text-[#1B4332]" />
                    <span>Horarios disponibles ({availableCount})</span>
                  </p>
                  <span className="text-[11px] text-slate-500">
                    {formatFriendlyDateEs(selectedDate)}
                  </span>
                </div>

                {availableSlots.length === 0 ? (
                  <div className="rounded-xl bg-white border border-slate-200 p-5 text-center text-xs text-slate-600">
                    El establecimiento no atiende citas en esta fecha. Selecciona
                    otro día.
                  </div>
                ) : availableCount === 0 ? (
                  <div className="rounded-xl bg-amber-50 border border-amber-200 p-4 text-center text-xs text-amber-900">
                    No quedan cupos libres para esta fecha con la modalidad
                    seleccionada. Prueba otro día en el calendario.
                  </div>
                ) : (
                  <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
                    {availableSlots.map((slot) => {
                      const isPicked = selectedSlotStart === slot.startTime;
                      return (
                        <button
                          key={slot.startTime}
                          type="button"
                          disabled={!slot.available}
                          title={slot.reason}
                          onClick={() => {
                            setSelectedSlotStart(slot.startTime);
                            setSelectedSlotEnd(slot.endTime);
                          }}
                          className={`px-2.5 py-2.5 rounded-lg border text-xs font-semibold transition-all ${
                            isPicked
                              ? 'bg-[#1B4332] text-white border-[#1B4332] shadow-sm'
                              : slot.available
                                ? 'bg-white text-[#1D3557] border-slate-200 hover:border-[#1B4332]'
                                : 'bg-slate-100 text-slate-400 border-slate-200 line-through cursor-not-allowed'
                          }`}
                        >
                          {slot.label}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          ) : step === 3 ? (
            /* PASO 3: DATOS DEL CLIENTE Y DIRECCIÓN */
            <div className="space-y-4">
              <div className="rounded-xl bg-white border border-slate-200 p-3.5 text-xs flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold text-[#1D3557]">
                  {formatFriendlyDateEs(selectedDate)} ·{' '}
                  {formatTime12h(selectedSlotStart)}
                </span>
                <span className="font-semibold text-[#1B4332]">
                  {modality === 'a_domicilio'
                    ? `A domicilio (${selectedZone.name})`
                    : 'En local'}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="space-y-1">
                  <label
                    htmlFor="booking-client-name"
                    className="block text-xs font-semibold text-[#1D3557]"
                  >
                    Tu nombre completo *
                  </label>
                  <input
                    id="booking-client-name"
                    type="text"
                    value={clientName}
                    onChange={(e) => setClientName(e.target.value)}
                    placeholder="Ej. Laura Gómez"
                    className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 bg-white text-sm"
                  />
                </div>
                <div className="space-y-1">
                  <label
                    htmlFor="booking-client-phone"
                    className="block text-xs font-semibold text-[#1D3557]"
                  >
                    Tu WhatsApp / Celular *
                  </label>
                  <input
                    id="booking-client-phone"
                    type="tel"
                    value={clientPhone}
                    onChange={(e) => setClientPhone(e.target.value)}
                    placeholder="Ej. 3104567890"
                    className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 bg-white text-sm font-mono"
                  />
                </div>
              </div>

              {modality === 'a_domicilio' && (
                <div className="space-y-3.5 rounded-xl bg-white border border-slate-200 p-4">
                  <p className="text-xs font-bold text-[#1B4332] flex items-center gap-1.5">
                    <MapPin className="w-4 h-4" />
                    <span>Ubicación para la visita ({selectedZone.name})</span>
                  </p>
                  <div className="space-y-1">
                    <label
                      htmlFor="booking-address"
                      className="block text-xs font-semibold text-[#1D3557]"
                    >
                      Dirección exacta o nombre de la finca / casa *
                    </label>
                    <input
                      id="booking-address"
                      type="text"
                      value={clientAddress}
                      onChange={(e) => setClientAddress(e.target.value)}
                      placeholder="Ej. Cra 19 # 14-20 Barrio La Estación o Finca El Mirador"
                      className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 bg-white text-sm"
                    />
                  </div>
                  <div className="space-y-1">
                    <label
                      htmlFor="booking-ref"
                      className="block text-xs font-semibold text-[#1D3557]"
                    >
                      Punto de referencia (opcional)
                    </label>
                    <input
                      id="booking-ref"
                      type="text"
                      value={clientReference}
                      onChange={(e) => setClientReference(e.target.value)}
                      placeholder="Ej. Portón café frente a la tienda / segunda cuadra subiendo"
                      className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 bg-white text-sm"
                    />
                  </div>
                  <div className="pt-1 space-y-2 border-t border-slate-100">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[#1D3557]">
                        Pin GPS de apoyo para el profesional (opcional)
                      </span>
                      <button
                        type="button"
                        onClick={handleCaptureBookingGps}
                        disabled={gpsLoading}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#1B4332] hover:bg-[#143326] disabled:bg-slate-400 text-white text-[11px] font-semibold transition-colors"
                      >
                        <LocateFixed className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>
                          {gpsLoading ? 'Buscando GPS...' : 'Capturar mi GPS'}
                        </span>
                      </button>
                    </div>
                    <LazyCheckoutLocationMap
                      lat={clientLat}
                      lng={clientLng}
                      popupTitle="Punto de atención a domicilio"
                      zoneLabel={selectedZone.name}
                      onResetToZone={handleResetPinToZone}
                      onChangeCoords={(lat, lng) => {
                        setClientLat(lat);
                        setClientLng(lng);
                        setHasCustomPin(true);
                        setGpsNotice('Pin ajustado manualmente en el mapa.');
                      }}
                    />
                    <div className="flex flex-wrap items-center justify-between gap-1 text-[11px]">
                      <span className="font-mono text-slate-600 tabular-nums">
                        Pin: {clientLat.toFixed(6)}, {clientLng.toFixed(6)}
                      </span>
                      {gpsNotice && (
                        <span className="font-semibold text-[#1B4332]">
                          {gpsNotice}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              )}

              <div className="space-y-1">
                <label
                  htmlFor="booking-notes"
                  className="block text-xs font-semibold text-[#1D3557]"
                >
                  Observaciones para el profesional (opcional)
                </label>
                <textarea
                  id="booking-notes"
                  rows={2}
                  value={clientNotes}
                  onChange={(e) => setClientNotes(e.target.value)}
                  placeholder="Ej. Preferencias del servicio, alergias, indicaciones de llegada..."
                  className="w-full px-3.5 py-2 rounded-lg border border-slate-300 bg-white text-sm"
                />
              </div>
            </div>
          ) : (
            /* PASO 4: RESUMEN, PAGO Y HABEAS DATA */
            <div className="space-y-4">
              <div className="rounded-xl bg-white border border-slate-200 p-4 space-y-2.5 text-sm">
                <p className="text-xs font-bold uppercase tracking-wide text-[#6B1724]">
                  Resumen de tu cita
                </p>
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500">Negocio</span>
                  <span className="font-semibold text-[#1D3557] text-right">
                    {businessName}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500">Servicio</span>
                  <span className="font-semibold text-right">
                    {service.nombre} ({durationMinutes} min)
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500">Fecha y hora</span>
                  <span className="font-semibold text-right">
                    {formatFriendlyDateEs(selectedDate)} ·{' '}
                    {formatTime12h(selectedSlotStart)}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500">Modalidad</span>
                  <span className="font-semibold text-[#1B4332] text-right">
                    {modality === 'a_domicilio'
                      ? `A domicilio · ${selectedZone.name}`
                      : 'En local'}
                  </span>
                </div>
                {modality === 'a_domicilio' && clientAddress && (
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-500">Dirección</span>
                    <span className="text-xs text-slate-700 text-right">
                      {clientAddress}
                    </span>
                  </div>
                )}

                <div className="border-t border-slate-100 pt-2.5 space-y-1 text-xs">
                  <div className="flex justify-between">
                    <span className="text-slate-600">Valor servicio</span>
                    <span className="font-mono font-semibold">
                      {servicePriceCop > 0
                        ? `$${servicePriceCop.toLocaleString('es-CO')} COP`
                        : service.precio}
                    </span>
                  </div>
                  {modality === 'a_domicilio' && (
                    <div className="flex justify-between">
                      <span className="text-slate-600">
                        Traslado ({selectedZone.name})
                      </span>
                      <span className="font-mono font-semibold">
                        {travelExtraCop > 0
                          ? `+$${travelExtraCop.toLocaleString('es-CO')} COP`
                          : 'Sin recargo'}
                      </span>
                    </div>
                  )}
                  <div className="flex justify-between text-sm font-bold pt-1.5 border-t border-slate-100">
                    <span className="text-[#1D3557]">Total estimado</span>
                    <span className="font-mono text-[#6B1724]">
                      {totalCop > 0
                        ? `$${totalCop.toLocaleString('es-CO')} COP`
                        : service.precio}
                    </span>
                  </div>
                </div>
              </div>

              {/* Opciones de pago (Pago en sitio vs Anticipo Wompi) */}
              {totalCop > 0 && canUseWompi && onLaunchWompiPayment && (
                <div className="rounded-xl bg-white border border-slate-200 p-4 space-y-2.5">
                  <p className="text-xs font-bold text-[#1D3557] flex items-center gap-1.5">
                    <CreditCard className="w-4 h-4 text-[#6B1724]" />
                    <span>Forma de pago</span>
                  </p>

                  {!mustPayDeposit && (
                    <label className="flex items-start gap-2.5 p-2.5 rounded-lg border border-slate-200 cursor-pointer hover:bg-slate-50">
                      <input
                        type="radio"
                        name="booking-payment-mode"
                        checked={paymentMode === 'pago_en_sitio'}
                        onChange={() => setPaymentMode('pago_en_sitio')}
                        className="mt-0.5 accent-[#6B1724]"
                      />
                      <span className="text-xs">
                        <strong className="block text-[#1D3557]">
                          Pagar directamente al recibir el servicio
                        </strong>
                        <span className="text-slate-600">
                          Efectivo o transferencia directa con {businessName}.
                        </span>
                      </span>
                    </label>
                  )}

                  <label className="flex items-start gap-2.5 p-2.5 rounded-lg border border-slate-200 cursor-pointer hover:bg-slate-50">
                    <input
                      type="radio"
                      name="booking-payment-mode"
                      checked={paymentMode === 'anticipo_wompi'}
                      onChange={() => setPaymentMode('anticipo_wompi')}
                      className="mt-0.5 accent-[#1B4332]"
                    />
                    <span className="text-xs">
                      <strong className="block text-[#1B4332]">
                        Asegurar con anticipo Wompi ({depositPct}% · $
                        {depositCop.toLocaleString('es-CO')} COP)
                      </strong>
                      <span className="text-slate-600">
                        {mustPayDeposit
                          ? 'Requerido por el profesional para visitas a domicilio.'
                          : 'Confirma tu cupo de inmediato con Nequi, PSE o tarjeta.'}
                      </span>
                    </span>
                  </label>
                </div>
              )}

              {/* Consentimiento Habeas Data obligatorio */}
              <div className="rounded-xl bg-amber-50/70 border border-amber-200 p-3.5 space-y-2">
                <label className="flex items-start gap-2.5 cursor-pointer text-xs text-slate-800">
                  <input
                    type="checkbox"
                    checked={habeasAccepted}
                    onChange={(e) => setHabeasAccepted(e.target.checked)}
                    className="mt-0.5 w-4 h-4 accent-[#6B1724] shrink-0"
                  />
                  <span>
                    Acepto los{' '}
                    <button
                      type="button"
                      onClick={openLegalModal}
                      className="underline font-bold text-[#6B1724] hover:text-[#1D3557]"
                    >
                      Términos de Intermediación y Política de Habeas Data (Ley
                      1581)
                    </button>
                    . Autorizo compartir mis datos de contacto y ubicación con{' '}
                    <strong>{businessName}</strong> únicamente para coordinar y
                    prestar esta cita.
                  </span>
                </label>
                <p className="text-[11px] text-slate-600 flex items-center gap-1.5 pl-6">
                  <ShieldCheck className="w-3.5 h-3.5 text-[#1B4332] shrink-0" />
                  <span>
                    La prestación del servicio y su calidad son responsabilidad
                    directa del profesional o establecimiento elegido.
                  </span>
                </p>
              </div>
            </div>
          )}
        </div>

        {/* Pie fijo */}
        <div className="shrink-0 bg-white border-t border-slate-200 px-5 py-3.5 flex items-center justify-between gap-3">
          {confirmedAppointment ? (
            <button
              type="button"
              onClick={onClose}
              className="w-full px-4 py-2.5 rounded-xl bg-[#1D3557] hover:bg-[#162944] text-white text-sm font-semibold transition-colors"
            >
              Volver al Local Virtual
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={step === 1 ? onClose : () => setStep((s) => (s - 1) as BookingStep)}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-slate-300 text-slate-700 hover:bg-slate-50 text-sm font-semibold transition-colors"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>{step === 1 ? 'Cancelar' : 'Atrás'}</span>
              </button>

              {step < 4 ? (
                <button
                  type="button"
                  onClick={handleNextStep}
                  className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-[#6B1724] hover:bg-[#58121D] text-white text-sm font-semibold transition-colors"
                >
                  <span>Continuar</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              ) : (
                <button
                  type="button"
                  disabled={isSubmittingBooking}
                  onClick={handleConfirmBooking}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#1B4332] hover:bg-[#143326] disabled:opacity-60 disabled:cursor-not-allowed text-white text-sm font-bold transition-colors shadow-sm"
                >
                  {paymentMode === 'anticipo_wompi' &&
                  canUseWompi &&
                  onLaunchWompiPayment &&
                  totalCop > 0 ? (
                    <>
                      <CreditCard className="w-4 h-4" />
                      <span>
                        {isSubmittingBooking
                          ? 'Procesando...'
                          : `Pagar anticipo ($${depositCop.toLocaleString('es-CO')})`}
                      </span>
                    </>
                  ) : (
                    <>
                      <CheckCircle className="w-4 h-4" />
                      <span>
                        {isSubmittingBooking ? 'Confirmando...' : 'Confirmar cita'}
                      </span>
                    </>
                  )}
                </button>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};

export default AppointmentBookingModal;
