import { useEffect, useId, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  Camera,
  CheckCircle2,
  FileCheck2,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  CISNEROS_DELIVERY_ZONES,
  TRANSPORT_MODES,
  requiresVehicleSecurityDocs,
  type BusinessRecord,
  type CourierDocumentCapture,
  type CourierRecord,
  type TransportModeId,
} from '../data/directory';
import {
  IS_DEV_SANDBOX,
  MIN_PASSWORD_LENGTH,
  evaluatePasswordStrength,
} from '../config/brand';

interface CourierSecurityApplicationFormProps {
  businesses?: BusinessRecord[];
  onSubmitApplication: (
    courier: CourierRecord,
  ) =>
    | { ok: boolean; error?: string }
    | Promise<{ ok: boolean; error?: string }>;
  submitLabel?: string;
  formId?: string;
  hideInternalSubmit?: boolean;
}

function getYesterdayIsoDate(): string {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  return d.toISOString().slice(0, 10);
}

type DocSlotKey = 'cedulaFront' | 'selfieWithCedula' | 'utilityBill';

function escapeSvgText(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .slice(0, 40);
}

function buildSimulatedDocDataUrl(
  slot: DocSlotKey,
  applicantName: string,
  cedula: string,
  address: string,
): string {
  const title =
    slot === 'cedulaFront'
      ? 'CEDULA DE CIUDADANIA · ANVERSO'
      : slot === 'selfieWithCedula'
        ? 'PRUEBA DE VIDA · SELFIE + CEDULA'
        : 'RECIBO SERVICIOS PUBLICOS · CISNEROS';
  const accent =
    slot === 'cedulaFront'
      ? '#1D3557'
      : slot === 'selfieWithCedula'
        ? '#1B4332'
        : '#6B1724';
  const subtitle =
    slot === 'utilityBill'
      ? escapeSvgText(address || 'Cisneros, Antioquia')
      : escapeSvgText(applicantName || 'Aspirante Aqui Fue');
  const codeLine = escapeSvgText(
    cedula ? `CC ${cedula}` : 'Verificacion documental ATENNTO',
  );
  const stamp = new Date().toLocaleDateString('es-CO');

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="480" height="300" viewBox="0 0 480 300">
    <rect width="480" height="300" rx="14" fill="#F8F9FA"/>
    <rect x="0" y="0" width="480" height="52" rx="14" fill="${accent}"/>
    <rect x="0" y="38" width="480" height="14" fill="${accent}"/>
    <text x="20" y="32" fill="#FFFFFF" font-family="Arial, sans-serif" font-size="13" font-weight="700">${title}</text>
    <rect x="20" y="72" width="110" height="130" rx="8" fill="#E2E8F0" stroke="#CBD5E1"/>
    <circle cx="75" cy="118" r="24" fill="#94A3B8"/>
    <path d="M40 185 C40 156, 110 156, 110 185" fill="#94A3B8"/>
    <text x="150" y="98" fill="#475569" font-family="Arial, sans-serif" font-size="11" font-weight="700">TITULAR / SOPORTE</text>
    <text x="150" y="122" fill="#0F172A" font-family="Arial, sans-serif" font-size="16" font-weight="700">${subtitle}</text>
    <text x="150" y="152" fill="#475569" font-family="Arial, sans-serif" font-size="11" font-weight="700">IDENTIFICACION</text>
    <text x="150" y="176" fill="${accent}" font-family="monospace" font-size="16" font-weight="700">${codeLine}</text>
    <line x1="20" y1="226" x2="460" y2="226" stroke="#CBD5E1" stroke-dasharray="4 4"/>
    <text x="20" y="254" fill="#1B4332" font-family="Arial, sans-serif" font-size="12" font-weight="700">CAPTURA VERIFICABLE · ATENNTO CISNEROS</text>
    <text x="20" y="274" fill="#64748B" font-family="monospace" font-size="11">Fecha carga: ${stamp}</text>
  </svg>`;

  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

function compressImageToDataUrl(
  file: File,
  onDone: (dataUrl: string) => void,
  onError: () => void,
): void {
  const reader = new FileReader();
  reader.onerror = onError;
  reader.onload = () => {
    if (typeof reader.result !== 'string') {
      onError();
      return;
    }
    const rawDataUrl = reader.result;
    const img = new Image();
    img.onerror = () => onDone(rawDataUrl);
    img.onload = () => {
      try {
        const maxWidth = 720;
        const scale = img.width > maxWidth ? maxWidth / img.width : 1;
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          onDone(rawDataUrl);
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        onDone(canvas.toDataURL('image/jpeg', 0.72));
      } catch {
        onDone(rawDataUrl);
      }
    };
    img.src = rawDataUrl;
  };
  reader.readAsDataURL(file);
}

export function CourierSecurityApplicationForm({
  businesses = [],
  onSubmitApplication,
  submitLabel = 'Enviar postulación para auditoría de seguridad',
  formId,
  hideInternalSubmit = false,
}: CourierSecurityApplicationFormProps) {
  const datalistId = useId();
  const [error, setError] = useState<string | null>(null);

  // 1. Identidad y filtro contra cédulas clonadas
  const [nombre, setNombre] = useState('');
  const [cedula, setCedula] = useState('');
  const [cedulaIssueDate, setCedulaIssueDate] = useState('');
  const [telefono, setTelefono] = useState('');
  const [residenceAddress, setResidenceAddress] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  // 2. Referencia de honorabilidad
  const [referenceType, setReferenceType] = useState<
    'comercio_afiliado' | 'lider_veredal'
  >('comercio_afiliado');
  const [referenceName, setReferenceName] = useState('');
  const [referencePhone, setReferencePhone] = useState('');

  // 3. Medio de transporte y documentación vial
  const [transportMode, setTransportMode] = useState<TransportModeId>('moto');
  const [placa, setPlaca] = useState('');
  const [soatExpiryDate, setSoatExpiryDate] = useState('');
  const [rtmExpiryDate, setRtmExpiryDate] = useState('');
  const [selectedZones, setSelectedZones] = useState<string[]>([
    CISNEROS_DELIVERY_ZONES[0].label,
  ]);

  // 4. Soportes visuales / Prueba de vida
  const [cedulaFrontPhoto, setCedulaFrontPhoto] =
    useState<CourierDocumentCapture | null>(null);
  const [selfieWithCedulaPhoto, setSelfieWithCedulaPhoto] =
    useState<CourierDocumentCapture | null>(null);
  const [utilityBillPhoto, setUtilityBillPhoto] =
    useState<CourierDocumentCapture | null>(null);
  const [acceptedCourierLegal, setAcceptedCourierLegal] = useState(false);

  const needsMotorizedDocs = requiresVehicleSecurityDocs(transportMode);

  const toggleZone = (label: string) => {
    setSelectedZones((prev) =>
      prev.includes(label) ? prev.filter((z) => z !== label) : [...prev, label],
    );
  };

  const setDocForSlot = (
    slot: DocSlotKey,
    doc: CourierDocumentCapture | null,
  ) => {
    if (slot === 'cedulaFront') setCedulaFrontPhoto(doc);
    else if (slot === 'selfieWithCedula') setSelfieWithCedulaPhoto(doc);
    else setUtilityBillPhoto(doc);
  };

  const handleFileChange = (
    slot: DocSlotKey,
    event: ChangeEvent<HTMLInputElement>,
  ) => {
    const file = event.target.files?.[0];
    if (!file) return;
    compressImageToDataUrl(
      file,
      (dataUrl) => {
        setDocForSlot(slot, {
          fileName: file.name,
          dataUrl,
          capturedAt: Date.now(),
          simulated: false,
        });
      },
      () => {
        setError('No se pudo leer la imagen seleccionada. Intenta con otra foto.');
      },
    );
    event.target.value = '';
  };

  // Si se edita nombre o cédula antes de enviar, invalidar cualquier documento simulado previo
  useEffect(() => {
    setCedulaFrontPhoto((prev) => (prev?.simulated ? null : prev));
    setSelfieWithCedulaPhoto((prev) => (prev?.simulated ? null : prev));
    setUtilityBillPhoto((prev) => (prev?.simulated ? null : prev));
  }, [nombre, cedula]);

  const handleSimulateCapture = (slot: DocSlotKey) => {
    if (!IS_DEV_SANDBOX) return;
    const fileName =
      slot === 'cedulaFront'
        ? `cedula_frontal_${cedula.replace(/\D/g, '') || 'aspirante'}.svg`
        : slot === 'selfieWithCedula'
          ? `selfie_prueba_vida_${cedula.replace(/\D/g, '') || 'aspirante'}.svg`
          : `recibo_servicios_cisneros.svg`;
    setDocForSlot(slot, {
      fileName,
      dataUrl: buildSimulatedDocDataUrl(
        slot,
        nombre.trim(),
        cedula.replace(/\D/g, ''),
        residenceAddress.trim(),
      ),
      capturedAt: Date.now(),
      simulated: true,
    });
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    const trimmedName = nombre.trim();
    if (trimmedName.length < 5 || !trimmedName.includes(' ')) {
      setError(
        'Ingresa tus nombres y apellidos completos tal como aparecen en tu cédula.',
      );
      return;
    }

    const cedulaDigits = cedula.replace(/\D/g, '');
    if (cedulaDigits.length < 6 || cedulaDigits.length > 10) {
      setError('Ingresa un número de Cédula de Ciudadanía válido (6 a 10 dígitos).');
      return;
    }

    const yesterdayIso = getYesterdayIsoDate();
    if (!cedulaIssueDate) {
      setError(
        'Ingresa la Fecha de Expedición de tu cédula (filtro obligatorio contra cédulas clonadas).',
      );
      return;
    }
    if (cedulaIssueDate > yesterdayIso) {
      setError(
        'La fecha de expedición de la cédula debe ser anterior al día de hoy.',
      );
      return;
    }

    if (telefono.replace(/\D/g, '').length < 7) {
      setError('Ingresa tu número de WhatsApp personal.');
      return;
    }

    if (residenceAddress.trim().length < 6) {
      setError('Ingresa tu dirección de residencia física en Cisneros o vereda.');
      return;
    }

    if (!email.includes('@')) {
      setError('Ingresa un correo electrónico válido.');
      return;
    }

    if (password.trim().length < MIN_PASSWORD_LENGTH) {
      setError(
        `Crea una contraseña de al menos ${MIN_PASSWORD_LENGTH} caracteres.`,
      );
      return;
    }

    if (referenceName.trim().length < 3) {
      setError(
        'Ingresa el nombre de un comercio afiliado a ATENNTO o líder veredal como referencia de honorabilidad.',
      );
      return;
    }

    if (referencePhone.replace(/\D/g, '').length < 7) {
      setError('Ingresa el teléfono de tu referencia de honorabilidad.');
      return;
    }

    if (needsMotorizedDocs) {
      const normalizedPlate = placa.trim().toUpperCase();
      const isTwoOrThreeWheeler =
        transportMode === 'moto' || transportMode === 'motocarro';
      const platePattern = isTwoOrThreeWheeler
        ? /^[A-Z]{3}-?\d{2}[A-Z]$/
        : /^[A-Z]{3}-?\d{3}$/;
      if (!platePattern.test(normalizedPlate)) {
        setError(
          isTwoOrThreeWheeler
            ? 'Ingresa una placa válida de moto o motocarro (formato ABC-12F).'
            : 'Ingresa una placa válida de campero o vehículo (formato ABC-123).',
        );
        return;
      }
      if (!soatExpiryDate) {
        setError('Ingresa la fecha de vencimiento del SOAT.');
        return;
      }
      if (!rtmExpiryDate) {
        setError('Ingresa la fecha de vencimiento de la Técnico-Mecánica.');
        return;
      }
    }

    if (selectedZones.length === 0) {
      setError('Elige al menos una zona o vereda de cobertura.');
      return;
    }

    if (!cedulaFrontPhoto || !selfieWithCedulaPhoto || !utilityBillPhoto) {
      setError(
        'Debes adjuntar los 3 soportes obligatorios: foto frontal de la cédula, selfie con cédula (prueba de vida) y recibo de servicios públicos.',
      );
      return;
    }

    if (!acceptedCourierLegal) {
      setError(
        'Debes marcar la declaración juramentada de documentos/SOAT vigentes y aceptar los Términos de Servicio y el Manual Ético de la Red «Aquí Fue» antes de enviar tu postulación.',
      );
      return;
    }

    const res = await onSubmitApplication({
      id: `courier-${Date.now()}`,
      nombre: trimmedName,
      telefono: telefono.trim(),
      email: email.trim().toLowerCase(),
      password: password.trim(),
      inService: false,
      transportMode,
      placa: needsMotorizedDocs ? placa.trim().toUpperCase() : undefined,
      coverageZones: selectedZones,
      status: 'pendiente_aprobacion',
      docsVerified: false,
      bankVerified: false,
      cedula: cedulaDigits,
      cedulaIssueDate,
      residenceAddress: residenceAddress.trim(),
      referenceType,
      referenceName: referenceName.trim(),
      referencePhone: referencePhone.trim(),
      soatExpiryDate: needsMotorizedDocs ? soatExpiryDate : undefined,
      rtmExpiryDate: needsMotorizedDocs ? rtmExpiryDate : undefined,
      cedulaFrontPhoto,
      selfieWithCedulaPhoto,
      utilityBillPhoto,
      trustLevel: 'novato',
      completedDeliveries: 0,
      reputationPoints: 0,
      appliedAt: Date.now(),
    });

    if (!res.ok) {
      setError(res.error || 'No se pudo enviar tu postulación.');
    }
  };

  const docSlots: Array<{
    key: DocSlotKey;
    title: string;
    hint: string;
    value: CourierDocumentCapture | null;
  }> = [
    {
      key: 'cedulaFront',
      title: '1. Foto frontal de la cédula *',
      hint: 'Legible y sin reflejos para validar nombres y número.',
      value: cedulaFrontPhoto,
    },
    {
      key: 'selfieWithCedula',
      title: '2. Selfie sosteniendo la cédula *',
      hint: 'Prueba de vida junto al rostro para evitar suplantación.',
      value: selfieWithCedulaPhoto,
    },
    {
      key: 'utilityBill',
      title: '3. Recibo de servicios públicos *',
      hint: 'Verifica tu domicilio físico en Cisneros o vereda.',
      value: utilityBillPhoto,
    },
  ];

  return (
    <form id={formId} onSubmit={handleSubmit} className="space-y-5" noValidate>
      <div className="rounded-xl bg-[#FAF6F0] border border-[#8C4A27]/25 px-4 py-3 text-xs text-slate-700 space-y-1">
        <p className="font-bold text-[#1D3557] inline-flex items-center gap-1.5">
          <ShieldCheck className="w-4 h-4 text-[#1B4332]" aria-hidden="true" />
          <span>Blindaje Antifraude · Red Aquí Fue Cisneros</span>
        </p>
        <p className="leading-relaxed">
          Al enviar tu postulación quedarás en estado{' '}
          <strong>pendiente de aprobación</strong> mientras el equipo de
          seguridad de ATENNTO valida tu cédula, antecedentes y referencia local.
        </p>
      </div>

      {error && (
        <p
          role="alert"
          className="text-xs sm:text-sm text-[#6B1724] bg-rose-50 border border-[#6B1724]/25 rounded-lg px-3.5 py-2.5 font-medium"
        >
          {error}
        </p>
      )}

      {/* 1. Identidad y filtro de cédula */}
      <fieldset className="space-y-3 border-t border-slate-200 pt-4">
        <legend className="text-xs font-bold text-[#1D3557] pr-2">
          1. Identidad y verificación de documento
        </legend>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="space-y-1 sm:col-span-2">
            <label className="block text-xs font-semibold text-[#1D3557]">
              Nombres y apellidos completos (tal como aparecen en la cédula) *
            </label>
            <input
              type="text"
              value={nombre}
              onChange={(e) => setNombre(e.target.value)}
              placeholder="Ej. Hernán Darío Velásquez Restrepo"
              className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#1D3557]/25 focus:border-[#1D3557]"
            />
          </div>

          <div className="space-y-1">
            <label className="block text-xs font-semibold text-[#1D3557]">
              Número de Cédula de Ciudadanía *
            </label>
            <input
              type="text"
              inputMode="numeric"
              maxLength={10}
              value={cedula}
              onChange={(e) => setCedula(e.target.value.replace(/\D/g, '').slice(0, 10))}
              placeholder="Ej. 1036942815"
              className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-[#1D3557]/25 focus:border-[#1D3557]"
            />
          </div>

          <div className="space-y-1">
            <label className="block text-xs font-semibold text-[#1D3557]">
              Fecha de Expedición de la cédula *
            </label>
            <input
              type="date"
              value={cedulaIssueDate}
              onChange={(e) => setCedulaIssueDate(e.target.value)}
              max={getYesterdayIsoDate()}
              className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-[#1D3557]/25 focus:border-[#1D3557]"
            />
          </div>

          <div className="space-y-1">
            <label className="block text-xs font-semibold text-[#1D3557]">
              WhatsApp personal *
            </label>
            <input
              type="tel"
              value={telefono}
              onChange={(e) => setTelefono(e.target.value)}
              placeholder="312 740 8815"
              className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-[#1D3557]/25 focus:border-[#1D3557]"
            />
          </div>

          <div className="space-y-1">
            <label className="block text-xs font-semibold text-[#1D3557]">
              Dirección de residencia física (Cisneros o vereda) *
            </label>
            <input
              type="text"
              value={residenceAddress}
              onChange={(e) => setResidenceAddress(e.target.value)}
              placeholder="Ej. Cra 20 # 15-12, Barrio La Estación"
              className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#1D3557]/25 focus:border-[#1D3557]"
            />
          </div>

          <div className="space-y-1">
            <label className="block text-xs font-semibold text-[#1D3557]">
              Correo electrónico de acceso *
            </label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="correo@ejemplo.com"
              className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#1D3557]/25 focus:border-[#1D3557]"
            />
          </div>

          <div className="space-y-1">
            <label className="block text-xs font-semibold text-[#1D3557]">
              Contraseña * (mínimo {MIN_PASSWORD_LENGTH} caracteres)
            </label>
            <input
              type="password"
              required
              minLength={MIN_PASSWORD_LENGTH}
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={`Mínimo ${MIN_PASSWORD_LENGTH} caracteres`}
              className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#1D3557]/25 focus:border-[#1D3557]"
            />
            {password.length > 0 && (() => {
              const st = evaluatePasswordStrength(password);
              return (
                <div className="space-y-1 pt-0.5">
                  <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                    <div
                      className={`h-full transition-all duration-200 ${st.barClass}`}
                      style={{ width: `${(st.score / 3) * 100}%` }}
                    />
                  </div>
                  <p className={`text-[11px] font-medium ${st.textClass}`}>
                    {st.label}
                  </p>
                </div>
              );
            })()}
          </div>
        </div>
      </fieldset>

      {/* 2. Referencia de honorabilidad */}
      <fieldset className="space-y-3 border-t border-slate-200 pt-4">
        <legend className="text-xs font-bold text-[#1D3557] pr-2">
          2. Referencia de honorabilidad local
        </legend>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => setReferenceType('comercio_afiliado')}
            className={`px-3 py-2 rounded-lg border text-xs font-semibold transition-colors ${
              referenceType === 'comercio_afiliado'
                ? 'bg-[#1D3557] text-white border-[#1D3557]'
                : 'bg-[#F8F9FA] text-slate-700 border-slate-200 hover:bg-slate-100'
            }`}
          >
            Comercio afiliado ATENNTO
          </button>
          <button
            type="button"
            onClick={() => setReferenceType('lider_veredal')}
            className={`px-3 py-2 rounded-lg border text-xs font-semibold transition-colors ${
              referenceType === 'lider_veredal'
                ? 'bg-[#1D3557] text-white border-[#1D3557]'
                : 'bg-[#F8F9FA] text-slate-700 border-slate-200 hover:bg-slate-100'
            }`}
          >
            Líder veredal / Junta JAC
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="space-y-1">
            <label className="block text-xs font-semibold text-[#1D3557]">
              {referenceType === 'comercio_afiliado'
                ? 'Nombre del comercio afiliado *'
                : 'Nombre del líder veredal *'}
            </label>
            <input
              type="text"
              list={referenceType === 'comercio_afiliado' ? datalistId : undefined}
              value={referenceName}
              onChange={(e) => setReferenceName(e.target.value)}
              placeholder={
                referenceType === 'comercio_afiliado'
                  ? 'Busca o escribe el comercio local'
                  : 'Ej. Presidente JAC Vereda El Chuscal'
              }
              className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#1D3557]/25 focus:border-[#1D3557]"
            />
            {referenceType === 'comercio_afiliado' && businesses.length > 0 && (
              <datalist id={datalistId}>
                {businesses.map((b) => (
                  <option key={b.id} value={b.nombre} />
                ))}
              </datalist>
            )}
          </div>

          <div className="space-y-1">
            <label className="block text-xs font-semibold text-[#1D3557]">
              Teléfono de la referencia *
            </label>
            <input
              type="tel"
              value={referencePhone}
              onChange={(e) => setReferencePhone(e.target.value)}
              placeholder="310 555 2040"
              className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-[#1D3557]/25 focus:border-[#1D3557]"
            />
          </div>
        </div>
      </fieldset>

      {/* 3. Medio de transporte y documentación del vehículo */}
      <fieldset className="space-y-3 border-t border-slate-200 pt-4">
        <legend className="text-xs font-bold text-[#1D3557] pr-2">
          3. Medio de transporte y documentos viales
        </legend>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {TRANSPORT_MODES.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => setTransportMode(m.id)}
              className={`text-left px-2.5 py-2 rounded-lg border text-xs font-semibold transition-colors ${
                transportMode === m.id
                  ? 'bg-[#1B4332] text-white border-[#1B4332]'
                  : 'bg-[#F8F9FA] text-[#1D3557] border-slate-200 hover:border-slate-300'
              }`}
            >
              <span className="mr-1" aria-hidden="true">
                {m.emoji}
              </span>
              <span>{m.label}</span>
            </button>
          ))}
        </div>

        {needsMotorizedDocs && (
          <div className="rounded-xl bg-[#F8F9FA] border border-slate-200 p-3.5 space-y-3">
            <p className="text-xs font-bold text-[#1D3557]">
              Documentación obligatoria para vehículo motorizado (verificación RUNT)
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="space-y-1">
                <label className="block text-xs font-semibold text-slate-700">
                  Placa del vehículo *
                </label>
                <input
                  type="text"
                  value={placa}
                  onChange={(e) => setPlaca(e.target.value.toUpperCase())}
                  placeholder={
                    transportMode === 'moto' || transportMode === 'motocarro'
                      ? 'Ej. ABC-12F'
                      : 'Ej. ABC-123'
                  }
                  maxLength={7}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm font-mono font-bold uppercase tabular-nums"
                />
              </div>
              <div className="space-y-1">
                <label className="block text-xs font-semibold text-slate-700">
                  Vencimiento SOAT *
                </label>
                <input
                  type="date"
                  value={soatExpiryDate}
                  onChange={(e) => setSoatExpiryDate(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm font-mono tabular-nums"
                />
              </div>
              <div className="space-y-1">
                <label className="block text-xs font-semibold text-slate-700">
                  Vencimiento Técnico-Mecánica *
                </label>
                <input
                  type="date"
                  value={rtmExpiryDate}
                  onChange={(e) => setRtmExpiryDate(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm font-mono tabular-nums"
                />
              </div>
            </div>
          </div>
        )}

        <div className="space-y-1.5">
          <label className="block text-xs font-semibold text-[#1D3557]">
            Rutas de cobertura (urbano y veredas) *
          </label>
          <div className="flex flex-wrap gap-1.5">
            {CISNEROS_DELIVERY_ZONES.map((z) => {
              const active = selectedZones.includes(z.label);
              return (
                <button
                  key={z.id}
                  type="button"
                  onClick={() => toggleZone(z.label)}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                    active
                      ? 'bg-[#1D3557] text-white border-[#1D3557]'
                      : 'bg-white text-slate-600 border-slate-200 hover:border-slate-300'
                  }`}
                >
                  {z.label}
                </button>
              );
            })}
          </div>
        </div>
      </fieldset>

      {/* 4. Carga documental y prueba de vida */}
      <fieldset className="space-y-3 border-t border-slate-200 pt-4">
        <legend className="text-xs font-bold text-[#1D3557] pr-2">
          4. Soportes fotográficos y prueba de vida
        </legend>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {docSlots.map((slot) => (
            <div
              key={slot.key}
              className="rounded-xl border border-slate-200 bg-[#F8F9FA] p-3 flex flex-col justify-between gap-2.5"
            >
              <div className="space-y-1">
                <p className="text-xs font-bold text-[#1D3557] leading-snug">
                  {slot.title}
                </p>
                <p className="text-[11px] text-slate-500 leading-snug">
                  {slot.hint}
                </p>
              </div>

              {slot.value ? (
                <div className="space-y-2">
                  <div className="relative rounded-lg overflow-hidden border border-[#1B4332]/30 bg-white aspect-[16/10]">
                    <img
                      src={slot.value.dataUrl}
                      alt={slot.title}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="inline-flex items-center gap-1 font-semibold text-[#1B4332] truncate">
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span className="truncate">{slot.value.fileName}</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => setDocForSlot(slot.key, null)}
                      className="text-[#6B1724] hover:underline font-semibold inline-flex items-center gap-0.5 shrink-0"
                    >
                      <Trash2 className="w-3 h-3" aria-hidden="true" />
                      <span>Quitar</span>
                    </button>
                  </div>
                </div>
              ) : (
                <div className="space-y-1.5">
                  <label className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-white hover:bg-slate-100 border border-slate-300 text-xs font-semibold text-[#1D3557] cursor-pointer transition-colors min-h-[38px]">
                    {slot.key === 'selfieWithCedula' ? (
                      <Camera className="w-3.5 h-3.5" aria-hidden="true" />
                    ) : (
                      <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                    )}
                    <span>Subir foto</span>
                    <input
                      type="file"
                      accept="image/*"
                      capture={slot.key === 'selfieWithCedula' ? 'user' : 'environment'}
                      onChange={(e) => handleFileChange(slot.key, e)}
                      className="sr-only"
                    />
                  </label>
                  {IS_DEV_SANDBOX && (
                    <button
                      type="button"
                      onClick={() => handleSimulateCapture(slot.key)}
                      className="w-full inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg border border-dashed border-slate-300 text-[11px] font-semibold text-slate-600 hover:text-[#1D3557] hover:border-[#1D3557]/40 transition-colors"
                    >
                      <Sparkles className="w-3 h-3" aria-hidden="true" />
                      <span>Simular captura</span>
                    </button>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      </fieldset>

      {/* Declaración juramentada y aceptación legal obligatoria */}
      <div
        className={`rounded-xl border p-3.5 transition-colors ${
          error && !acceptedCourierLegal
            ? 'bg-rose-50 border-[#6B1724] ring-1 ring-[#6B1724]/30'
            : 'bg-[#F9F8F6] border-[#8C4A27]/30'
        }`}
      >
        <label className="flex items-start gap-2.5 cursor-pointer">
          <input
            type="checkbox"
            required
            checked={acceptedCourierLegal}
            onChange={(e) => {
              setAcceptedCourierLegal(e.target.checked);
              if (e.target.checked && error) setError(null);
            }}
            className="mt-0.5 h-4 w-4 rounded border-slate-400 text-[#6B1724] focus:ring-[#6B1724] shrink-0"
          />
          <span className="text-xs text-slate-700 leading-relaxed">
            {needsMotorizedDocs
              ? 'Declaro bajo juramento que mis documentos de identidad, SOAT y Técnico-Mecánica están vigentes, autorizo expresamente a ATENNTO el tratamiento de mis datos personales, datos biométricos (selfie con cédula) y geolocalización GPS en servicio conforme a la Ley 1581 de 2012 (Habeas Data), y acepto los '
              : 'Declaro bajo juramento que mis documentos de identidad y domicilio son verídicos y vigentes, autorizo expresamente a ATENNTO el tratamiento de mis datos personales, datos biométricos (selfie con cédula) y geolocalización GPS en servicio conforme a la Ley 1581 de 2012 (Habeas Data), y acepto los '}
            <button
              type="button"
              onClick={() => window.abrirModalTerminos?.()}
              className="font-bold text-[#1D3557] underline hover:text-[#6B1724]"
            >
              Términos de Servicio
            </button>{' '}
            y el Manual Ético de la Red «Aquí Fue». *
          </span>
        </label>
      </div>

      {!hideInternalSubmit && (
        <button
          type="submit"
          className="w-full inline-flex items-center justify-center gap-2 py-3 px-5 rounded-lg bg-[#6B1724] hover:bg-[#58121D] text-white text-sm font-semibold transition-colors min-h-[46px]"
        >
          <FileCheck2 className="w-4 h-4" aria-hidden="true" />
          <span>{submitLabel}</span>
        </button>
      )}
    </form>
  );
}
