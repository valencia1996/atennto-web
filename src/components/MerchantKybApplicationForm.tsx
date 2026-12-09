import { useMemo, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  Building2,
  Camera,
  CheckCircle2,
  FileCheck2,
  FileText,
  ShieldCheck,
  Sprout,
  Upload,
  UserCheck,
} from 'lucide-react';
import {
  KYB_PENDING_MAX_ITEM_PRICE_COP,
  MACRO_SECTORS,
  formatCop,
  type BusinessKybModality,
  type BusinessKybProfile,
  type BusinessRecord,
  type MacroSector,
  type MerchantDocumentCapture,
} from '../data/directory';
import {
  IS_DEV_SANDBOX,
  MIN_PASSWORD_LENGTH,
  evaluatePasswordStrength,
} from '../config/brand';

export interface MerchantKybRegistrationData {
  // Owner account fields (only populated when mode === 'onboarding')
  ownerName: string;
  ownerPhone: string;
  ownerEmail: string;
  ownerPassword: string;
  // Business fields
  businessName: string;
  businessSector: MacroSector;
  businessAddress: string;
  businessDescription?: string;
  // KYB verification profile
  kyb: BusinessKybProfile;
  // Ley 1581 consent
  legalConsentAccepted: boolean;
}

interface MerchantKybApplicationFormProps {
  mode: 'onboarding' | 'add_business';
  businesses?: BusinessRecord[];
  defaultOwnerName?: string;
  defaultOwnerPhone?: string;
  onSubmitApplication: (
    data: MerchantKybRegistrationData,
  ) =>
    | { ok: boolean; error?: string }
    | Promise<{ ok: boolean; error?: string }>;
  submitLabel?: string;
}

function buildSimulatedMerchantDocSvg(
  docType: 'rut' | 'counter_selfie' | 'utility_bill',
  businessName: string,
  identifier: string,
): MerchantDocumentCapture {
  const cleanBiz = (businessName || 'Comercio Cisneros').slice(0, 26);
  const cleanId = (identifier || 'Sin número').slice(0, 22);
  const stamp = new Date().toLocaleDateString('es-CO');

  const meta =
    docType === 'rut'
      ? {
          title: 'COPIA RUT · DIAN COLOMBIA',
          subtitle: 'Documento tributario formal verificado',
          accent: '#1D3557',
          bg: '#EFF6FF',
          fileName: `rut-${cleanId.replace(/[^a-zA-Z0-9]/g, '') || 'empresa'}.svg`,
        }
      : docType === 'counter_selfie'
        ? {
            title: 'FOTO ARRAIGO · MOSTRADOR / LOCAL',
            subtitle: 'Comerciante visible en su espacio de trabajo',
            accent: '#1B4332',
            bg: '#ECFDF5',
            fileName: `arraigo-mostrador-${cleanId.replace(/\D/g, '') || 'local'}.svg`,
          }
        : {
            title: 'RECIBO SERVICIOS PÚBLICOS · EPM',
            subtitle: 'Comprobante físico de dirección en Cisneros',
            accent: '#6B1724',
            bg: '#FFF1F2',
            fileName: `recibo-servicios-${cleanId.replace(/\D/g, '') || 'cisneros'}.svg`,
          };

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="520" height="320" viewBox="0 0 520 320">
    <rect width="520" height="320" rx="14" fill="${meta.bg}" stroke="${meta.accent}" stroke-width="4"/>
    <rect x="0" y="0" width="520" height="58" rx="10" fill="${meta.accent}"/>
    <text x="24" y="34" fill="#FFFFFF" font-family="sans-serif" font-size="15" font-weight="700">${meta.title}</text>
    <text x="24" y="88" fill="#1E293B" font-family="sans-serif" font-size="13" font-weight="600">${meta.subtitle}</text>
    <rect x="24" y="108" width="472" height="126" rx="10" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="1.5"/>
    <text x="42" y="142" fill="#0F172A" font-family="sans-serif" font-size="16" font-weight="700">${cleanBiz}</text>
    <text x="42" y="172" fill="#334155" font-family="monospace" font-size="14">ID / NIT / C.C.: ${cleanId}</text>
    <text x="42" y="202" fill="#64748B" font-family="sans-serif" font-size="12">Captura registrada en ATENNTO Cisneros · ${stamp}</text>
    <rect x="24" y="252" width="210" height="36" rx="8" fill="${meta.accent}"/>
    <text x="40" y="275" fill="#FFFFFF" font-family="sans-serif" font-size="12" font-weight="700">CAPTURA KYB PENDIENTE AUDITORÍA</text>
  </svg>`;

  return {
    fileName: meta.fileName,
    dataUrl: `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`,
    mimeType: 'image/svg+xml',
    capturedAt: Date.now(),
    simulated: true,
  };
}

function readMerchantFileCapture(
  file: File,
  allowPdf: boolean,
  onDone: (capture: MerchantDocumentCapture) => void,
  onError: (msg: string) => void,
) {
  const isPdf = file.type === 'application/pdf' || /\.pdf$/i.test(file.name);
  const isImg = file.type.startsWith('image/');

  if (!isImg && !(allowPdf && isPdf)) {
    onError(
      allowPdf
        ? 'Selecciona un archivo PDF o una imagen (JPG/PNG).'
        : 'Selecciona una imagen válida (JPG, PNG o WebP).',
    );
    return;
  }

  if (file.size > 4 * 1024 * 1024) {
    onError('El archivo supera 4 MB. Usa una foto o PDF más liviano.');
    return;
  }

  const reader = new FileReader();
  reader.onerror = () => onError('No se pudo leer el archivo seleccionado.');
  reader.onload = () => {
    const rawResult = typeof reader.result === 'string' ? reader.result : '';
    if (!rawResult) {
      onError('Archivo vacío o dañado.');
      return;
    }

    if (isPdf) {
      onDone({
        fileName: file.name,
        dataUrl: rawResult,
        mimeType: 'application/pdf',
        capturedAt: Date.now(),
        simulated: false,
      });
      return;
    }

    // Comprimir imagen vía canvas para persistir en localStorage sin saturar cuota
    const img = new Image();
    img.onload = () => {
      const maxDim = 680;
      const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
      const w = Math.max(1, Math.round(img.width * scale));
      const h = Math.max(1, Math.round(img.height * scale));
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        onDone({
          fileName: file.name,
          dataUrl: rawResult,
          mimeType: file.type,
          capturedAt: Date.now(),
          simulated: false,
        });
        return;
      }
      ctx.drawImage(img, 0, 0, w, h);
      const compressed = canvas.toDataURL('image/jpeg', 0.72);
      onDone({
        fileName: file.name,
        dataUrl: compressed,
        mimeType: 'image/jpeg',
        capturedAt: Date.now(),
        simulated: false,
      });
    };
    img.onerror = () => {
      onDone({
        fileName: file.name,
        dataUrl: rawResult,
        mimeType: file.type,
        capturedAt: Date.now(),
        simulated: false,
      });
    };
    img.src = rawResult;
  };
  reader.readAsDataURL(file);
}

export function MerchantKybApplicationForm({
  mode,
  businesses = [],
  defaultOwnerName = '',
  defaultOwnerPhone = '',
  onSubmitApplication,
  submitLabel,
}: MerchantKybApplicationFormProps) {
  const [modality, setModality] = useState<BusinessKybModality>('formal');

  // Campos base del titular y cuenta
  const [ownerName, setOwnerName] = useState(defaultOwnerName);
  const [ownerPhone, setOwnerPhone] = useState(defaultOwnerPhone);
  const [ownerEmail, setOwnerEmail] = useState('');
  const [ownerPassword, setOwnerPassword] = useState('');

  // Campos base del comercio
  const [businessName, setBusinessName] = useState('');
  const [businessSector, setBusinessSector] =
    useState<MacroSector>('Gastronomía');
  const [businessAddress, setBusinessAddress] = useState('');
  const [businessDescription, setBusinessDescription] = useState('');

  // Opción A: Negocio Formal / Empresa Constituida
  const [legalName, setLegalName] = useState('');
  const [nit, setNit] = useState('');
  const [legalRepCedula, setLegalRepCedula] = useState('');
  const [mercantileRegistration, setMercantileRegistration] = useState('');
  const [rntNumber, setRntNumber] = useState('');
  const [rutDocument, setRutDocument] = useState<MerchantDocumentCapture | null>(
    null,
  );

  // Opción B: Comercio Tradicional / Economía Popular
  const [ownerCedula, setOwnerCedula] = useState('');
  const [ownerCedulaIssueDate, setOwnerCedulaIssueDate] = useState('');
  const [addressReference, setAddressReference] = useState('');
  const [communityReferenceType, setCommunityReferenceType] = useState<
    'comercio_atennto' | 'lider_veredal'
  >('comercio_atennto');
  const [communityReferenceName, setCommunityReferenceName] = useState('');
  const [communityReferencePhone, setCommunityReferencePhone] = useState('');
  const [counterSelfiePhoto, setCounterSelfiePhoto] =
    useState<MerchantDocumentCapture | null>(null);
  const [utilityBillPhoto, setUtilityBillPhoto] =
    useState<MerchantDocumentCapture | null>(null);
  const [acceptedMerchantHabeas, setAcceptedMerchantHabeas] = useState(false);

  const [error, setError] = useState<string | null>(null);

  const activeBusinessNames = useMemo(
    () =>
      businesses
        .filter((b) => b.publicStatus !== 'oculto' && b.publicStatus !== 'suspendido')
        .map((b) => b.nombre)
        .slice(0, 60),
    [businesses],
  );

  const requiresRnt = modality === 'formal' && businessSector === 'Hospedaje';

  const handleFileChange = (
    e: ChangeEvent<HTMLInputElement>,
    slot: 'rut' | 'counter_selfie' | 'utility_bill',
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    readMerchantFileCapture(
      file,
      slot === 'rut',
      (capture) => {
        if (slot === 'rut') setRutDocument(capture);
        else if (slot === 'counter_selfie') setCounterSelfiePhoto(capture);
        else setUtilityBillPhoto(capture);
      },
      (msg) => setError(msg),
    );
    e.target.value = '';
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    if (mode === 'onboarding') {
      if (ownerName.trim().length < 3) {
        setError(
          modality === 'formal'
            ? 'Ingresa el nombre completo del Representante Legal o titular.'
            : 'Ingresa el nombre completo del propietario o responsable.',
        );
        return;
      }
      if (ownerPhone.replace(/\D/g, '').length < 7) {
        setError('Ingresa un teléfono o WhatsApp válido (mínimo 7 dígitos).');
        return;
      }
      if (!ownerEmail.includes('@') || ownerPassword.trim().length < MIN_PASSWORD_LENGTH) {
        setError(
          `Ingresa un correo electrónico válido y una contraseña de al menos ${MIN_PASSWORD_LENGTH} caracteres.`,
        );
        return;
      }
    } else if (ownerPhone.replace(/\D/g, '').length < 7) {
      setError('Ingresa un WhatsApp válido para el comercio.');
      return;
    }

    if (businessName.trim().length < 2) {
      setError('Ingresa el nombre comercial del establecimiento.');
      return;
    }
    if (businessAddress.trim().length < 4) {
      setError('Ingresa la dirección física o vereda en Cisneros.');
      return;
    }

    let kyb: BusinessKybProfile;

    if (modality === 'formal') {
      if (legalName.trim().length < 3) {
        setError('Ingresa la Razón Social tal como figura en el RUT.');
        return;
      }
      const cleanNit = nit.trim();
      if (!/\d{6,11}\s*-\s*\d/.test(cleanNit)) {
        setError(
          'Ingresa el número de NIT con dígito de verificación (ej. 901234567-8).',
        );
        return;
      }
      if (legalRepCedula.replace(/\D/g, '').length < 6) {
        setError('Ingresa la Cédula de Ciudadanía del Representante Legal.');
        return;
      }
      if (mercantileRegistration.trim().length < 3) {
        setError(
          'Ingresa el número de Matrícula Mercantil de Cámara de Comercio.',
        );
        return;
      }
      if (requiresRnt && rntNumber.trim().length < 3) {
        setError(
          'Para establecimientos de Hospedaje / Turismo el número de RNT es obligatorio.',
        );
        return;
      }
      if (!rutDocument) {
        setError(
          'Adjunta la copia del RUT (PDF o foto nítida) para continuar con la verificación.',
        );
        return;
      }

      kyb = {
        modality: 'formal',
        submittedAt: Date.now(),
        legalName: legalName.trim(),
        nit: cleanNit,
        legalRepCedula: legalRepCedula.replace(/\D/g, ''),
        mercantileRegistration: mercantileRegistration.trim(),
        rntNumber: requiresRnt ? rntNumber.trim() : rntNumber.trim() || undefined,
        rutDocument,
      };
    } else {
      if (ownerName.trim().length < 3) {
        setError('Ingresa el nombre completo del propietario o responsable.');
        return;
      }
      if (ownerCedula.replace(/\D/g, '').length < 6) {
        setError('Ingresa un número de Cédula de Ciudadanía válido.');
        return;
      }
      if (!ownerCedulaIssueDate) {
        setError(
          'Selecciona la Fecha de Expedición de tu cédula (filtro contra suplantación).',
        );
        return;
      }
      if (addressReference.trim().length < 4) {
        setError(
          'Indica un punto de referencia exacto en Cisneros o tu vereda.',
        );
        return;
      }
      if (
        communityReferenceName.trim().length < 3 ||
        communityReferencePhone.replace(/\D/g, '').length < 7
      ) {
        setError(
          'Ingresa el nombre y teléfono de tu referencia comunitaria (comercio ATENNTO o líder veredal).',
        );
        return;
      }
      if (!counterSelfiePhoto) {
        setError(
          'Carga la foto de tu rostro en el mostrador, taller o cocina del negocio.',
        );
        return;
      }
      if (!utilityBillPhoto) {
        setError(
          'Carga la foto de un recibo de servicios públicos del local o vivienda donde operas.',
        );
        return;
      }

      kyb = {
        modality: 'tradicional',
        submittedAt: Date.now(),
        ownerFullName: ownerName.trim(),
        ownerCedula: ownerCedula.replace(/\D/g, ''),
        ownerCedulaIssueDate,
        addressReference: addressReference.trim(),
        communityReferenceType,
        communityReferenceName: communityReferenceName.trim(),
        communityReferencePhone: communityReferencePhone.trim(),
        counterSelfiePhoto,
        utilityBillPhoto,
      };
    }

    if (!acceptedMerchantHabeas) {
      setError(
        'Debes marcar la casilla obligatoria autorizando el tratamiento de datos personales (Ley 1581 de 2012) y los términos de afiliación comercial.',
      );
      return;
    }

    const res = await onSubmitApplication({
      ownerName: ownerName.trim(),
      ownerPhone: ownerPhone.trim(),
      ownerEmail: ownerEmail.trim().toLowerCase(),
      ownerPassword: ownerPassword.trim(),
      businessName: businessName.trim(),
      businessSector,
      businessAddress:
        modality === 'tradicional' && addressReference.trim()
          ? `${businessAddress.trim()} (${addressReference.trim()})`
          : businessAddress.trim(),
      businessDescription: businessDescription.trim() || undefined,
      kyb,
      legalConsentAccepted: true,
    });

    if (!res.ok && res.error) {
      setError(res.error);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4" noValidate>
      {/* Selector Dual KYB */}
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <p className="text-xs font-bold text-[#1D3557]">
            1. Modalidad de Verificación Comercial (KYB Dual) *
          </p>
          <span className="text-[11px] font-semibold text-slate-500">
            Elige el perfil de tu negocio
          </span>
        </div>

        <div
          role="radiogroup"
          aria-label="Selector de modalidad comercial"
          className="grid grid-cols-1 sm:grid-cols-2 gap-2.5"
        >
          <button
            type="button"
            role="radio"
            aria-checked={modality === 'formal'}
            onClick={() => {
              setModality('formal');
              setError(null);
            }}
            className={`p-3.5 rounded-xl border text-left transition-colors space-y-1.5 ${
              modality === 'formal'
                ? 'bg-[#1D3557] text-white border-[#1D3557]'
                : 'bg-[#F8F9FA] text-[#1D3557] border-slate-200 hover:border-[#1D3557]/50 hover:bg-white'
            }`}
          >
            <div className="flex items-center gap-2">
              <Building2
                className={`w-4 h-4 shrink-0 ${
                  modality === 'formal' ? 'text-amber-300' : 'text-[#1D3557]'
                }`}
                aria-hidden="true"
              />
              <span className="text-xs sm:text-sm font-bold leading-tight">
                Opción A: Negocio Formal / Empresa Constituida
              </span>
            </div>
            <p
              className={`text-[11px] leading-snug ${
                modality === 'formal' ? 'text-slate-200' : 'text-slate-600'
              }`}
            >
              SAS, LTDA, Persona Jurídica o Natural con Matrícula Mercantil y
              RUT. Opta al sello <strong>🛡️ Empresa Registrada</strong>.
            </p>
          </button>

          <button
            type="button"
            role="radio"
            aria-checked={modality === 'tradicional'}
            onClick={() => {
              setModality('tradicional');
              setError(null);
            }}
            className={`p-3.5 rounded-xl border text-left transition-colors space-y-1.5 ${
              modality === 'tradicional'
                ? 'bg-[#1B4332] text-white border-[#1B4332]'
                : 'bg-[#F8F9FA] text-[#1B4332] border-slate-200 hover:border-[#1B4332]/50 hover:bg-white'
            }`}
          >
            <div className="flex items-center gap-2">
              <Sprout
                className={`w-4 h-4 shrink-0 ${
                  modality === 'tradicional'
                    ? 'text-emerald-200'
                    : 'text-[#1B4332]'
                }`}
                aria-hidden="true"
              />
              <span className="text-xs sm:text-sm font-bold leading-tight">
                Opción B: Comercio Tradicional / Economía Popular
              </span>
            </div>
            <p
              className={`text-[11px] leading-snug ${
                modality === 'tradicional'
                  ? 'text-emerald-100'
                  : 'text-slate-600'
              }`}
            >
              Tienda de barrio, puesto gastronómico, modistería, agro. Filtro de
              arraigo local para sello <strong>🌿 Tradición de Cisneros</strong>.
            </p>
          </button>
        </div>
      </div>

      {error && (
        <p
          role="alert"
          className="text-xs sm:text-sm font-semibold text-red-700 bg-red-50 border border-red-300 rounded-lg px-3.5 py-2.5"
        >
          {error}
        </p>
      )}

      {/* Paso 2: Datos de acceso / contacto */}
      <div className="space-y-3 pt-1">
        <p className="text-xs font-bold text-[#1D3557] border-b border-slate-200 pb-1.5">
          2.{' '}
          {mode === 'onboarding'
            ? modality === 'formal'
              ? 'Representante Legal y Acceso a la Cuenta'
              : 'Datos del Propietario y Acceso a la Cuenta'
            : 'Datos Principales del Establecimiento'}
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {(mode === 'onboarding' || modality === 'tradicional') && (
            <div className="space-y-1">
              <label className="block text-xs font-semibold text-slate-700">
                {modality === 'formal'
                  ? 'Nombre del Representante Legal *'
                  : 'Nombre completo del propietario / responsable *'}
              </label>
              <input
                type="text"
                required
                value={ownerName}
                onChange={(e) => setOwnerName(e.target.value)}
                placeholder="Ej. Gloria Patricia Pérez Gómez"
                className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm"
              />
            </div>
          )}

          <div className="space-y-1">
            <label className="block text-xs font-semibold text-slate-700">
              Teléfono / WhatsApp del comercio *
            </label>
            <input
              type="tel"
              required
              value={ownerPhone}
              onChange={(e) => setOwnerPhone(e.target.value)}
              placeholder="Ej. 311 450 9821"
              className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm"
            />
          </div>

          {mode === 'onboarding' && (
            <>
              <div className="space-y-1">
                <label className="block text-xs font-semibold text-slate-700">
                  Correo electrónico de acceso *
                </label>
                <input
                  type="email"
                  required
                  value={ownerEmail}
                  onChange={(e) => setOwnerEmail(e.target.value)}
                  placeholder="comercio@cisneros.co"
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm"
                />
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-semibold text-slate-700">
                  Contraseña * (mínimo {MIN_PASSWORD_LENGTH} caracteres)
                </label>
                <input
                  type="password"
                  required
                  minLength={MIN_PASSWORD_LENGTH}
                  autoComplete="new-password"
                  value={ownerPassword}
                  onChange={(e) => setOwnerPassword(e.target.value)}
                  placeholder={`Mínimo ${MIN_PASSWORD_LENGTH} caracteres`}
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm"
                />
                {ownerPassword.length > 0 && (() => {
                  const st = evaluatePasswordStrength(ownerPassword);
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
            </>
          )}
        </div>
      </div>

      {/* Paso 3: Datos del comercio y campos condicionales KYB */}
      <div className="space-y-3 pt-1">
        <p className="text-xs font-bold text-[#6B1724] border-b border-slate-200 pb-1.5">
          3.{' '}
          {modality === 'formal'
            ? 'Documentación Legal · Negocio Formal'
            : 'Filtro de Arraigo · Comercio Tradicional'}
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="space-y-1">
            <label className="block text-xs font-semibold text-slate-700">
              Nombre comercial del establecimiento *
            </label>
            <input
              type="text"
              required
              value={businessName}
              onChange={(e) => setBusinessName(e.target.value)}
              placeholder={
                modality === 'formal'
                  ? 'Ej. Hotel Mirador del Nus'
                  : 'Ej. Arepería Doña Gloria'
              }
              className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm"
            />
          </div>

          <div className="space-y-1">
            <label className="block text-xs font-semibold text-slate-700">
              Categoría / Sector *
            </label>
            <select
              value={businessSector}
              onChange={(e) => setBusinessSector(e.target.value as MacroSector)}
              className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm bg-white"
            >
              {MACRO_SECTORS.filter((s) => s.id !== 'Todos').map((s) => (
                <option key={s.id} value={s.id}>
                  {s.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {modality === 'formal' ? (
          <div className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="block text-xs font-semibold text-slate-700">
                  Razón Social (según RUT) *
                </label>
                <input
                  type="text"
                  required
                  value={legalName}
                  onChange={(e) => setLegalName(e.target.value)}
                  placeholder="Ej. Inversiones del Nus S.A.S."
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm"
                />
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-semibold text-slate-700">
                  NIT con dígito de verificación *
                </label>
                <input
                  type="text"
                  required
                  value={nit}
                  onChange={(e) => setNit(e.target.value)}
                  placeholder="Ej. 901234567-8"
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm font-mono"
                />
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-semibold text-slate-700">
                  Cédula del Representante Legal *
                </label>
                <input
                  type="text"
                  required
                  value={legalRepCedula}
                  onChange={(e) => setLegalRepCedula(e.target.value)}
                  placeholder="Ej. 71234567"
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm font-mono"
                />
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-semibold text-slate-700">
                  Nº Matrícula Mercantil (Cámara de Comercio) *
                </label>
                <input
                  type="text"
                  required
                  value={mercantileRegistration}
                  onChange={(e) => setMercantileRegistration(e.target.value)}
                  placeholder="Ej. 21-458910-12"
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm font-mono"
                />
              </div>
            </div>

            {requiresRnt && (
              <div className="bg-amber-50 border border-amber-300 rounded-xl p-3 space-y-1.5">
                <label className="block text-xs font-bold text-amber-950">
                  Número de RNT (Registro Nacional de Turismo) — Obligatorio
                  para Hospedaje / Turismo *
                </label>
                <input
                  type="text"
                  required
                  value={rntNumber}
                  onChange={(e) => setRntNumber(e.target.value)}
                  placeholder="Ej. RNT-104829"
                  className="w-full px-3.5 py-2 rounded-lg border border-amber-400 bg-white text-sm font-mono"
                />
                <p className="text-[11px] text-amber-900">
                  El equipo de Torre de Control validará la vigencia del RNT en
                  el portal oficial de MinCIT.
                </p>
              </div>
            )}

            <div className="space-y-1">
              <label className="block text-xs font-semibold text-slate-700">
                Dirección física del establecimiento en Cisneros *
              </label>
              <input
                type="text"
                required
                value={businessAddress}
                onChange={(e) => setBusinessAddress(e.target.value)}
                placeholder="Ej. Calle 19 # 18-32, Parque Principal"
                className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm"
              />
            </div>

            {/* Carga de RUT (PDF / Imagen) */}
            <div className="bg-[#F8F9FA] border border-slate-200 rounded-xl p-3.5 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-bold text-[#1D3557]">
                    Copia del RUT (PDF o Imagen) *
                  </p>
                  <p className="text-[11px] text-slate-500">
                    Documento actualizado expedido por la DIAN.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#1D3557] hover:bg-[#162944] text-white text-xs font-semibold cursor-pointer min-h-[36px]">
                    <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Subir PDF / Foto</span>
                    <input
                      type="file"
                      accept="application/pdf,image/*"
                      capture="environment"
                      onChange={(e) => handleFileChange(e, 'rut')}
                      className="hidden"
                    />
                  </label>
                  {IS_DEV_SANDBOX && (
                    <button
                      type="button"
                      onClick={() =>
                        setRutDocument(
                          buildSimulatedMerchantDocSvg(
                            'rut',
                            legalName || businessName,
                            nit || legalRepCedula,
                          ),
                        )
                      }
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-[11px] font-semibold text-[#1D3557]"
                    >
                      <FileText className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Simular captura</span>
                    </button>
                  )}
                </div>
              </div>

              {rutDocument && (
                <div className="flex items-center gap-3 bg-white border border-emerald-300 rounded-lg p-2.5">
                  {rutDocument.mimeType === 'application/pdf' ? (
                    <div className="w-12 h-12 rounded-md bg-rose-50 border border-[#6B1724]/25 flex items-center justify-center text-[#6B1724] shrink-0">
                      <FileCheck2 className="w-6 h-6" aria-hidden="true" />
                    </div>
                  ) : (
                    <img
                      src={rutDocument.dataUrl}
                      alt="Vista previa RUT"
                      className="w-16 h-12 rounded-md object-cover border border-slate-200 shrink-0"
                    />
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-bold text-[#1B4332] truncate flex items-center gap-1">
                      <CheckCircle2
                        className="w-3.5 h-3.5 shrink-0"
                        aria-hidden="true"
                      />
                      <span className="truncate">{rutDocument.fileName}</span>
                    </p>
                    <p className="text-[11px] text-slate-500">
                      {rutDocument.simulated
                        ? 'Vista previa simulada lista para auditoría'
                        : 'Documento adjunto listo para revisión'}
                    </p>
                  </div>
                </div>
              )}
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            {/* Campos Opción B: Tradicional / Economía Popular */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="block text-xs font-semibold text-slate-700">
                  Cédula de Ciudadanía del propietario *
                </label>
                <input
                  type="text"
                  required
                  value={ownerCedula}
                  onChange={(e) => setOwnerCedula(e.target.value)}
                  placeholder="Ej. 43890123"
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm font-mono"
                />
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-semibold text-slate-700">
                  Fecha de Expedición de la cédula *
                </label>
                <input
                  type="date"
                  required
                  value={ownerCedulaIssueDate}
                  onChange={(e) => setOwnerCedulaIssueDate(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm font-mono"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="block text-xs font-semibold text-slate-700">
                  Dirección física o vereda en Cisneros *
                </label>
                <input
                  type="text"
                  required
                  value={businessAddress}
                  onChange={(e) => setBusinessAddress(e.target.value)}
                  placeholder="Ej. Barrio Obrero o Vereda El Limón"
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm"
                />
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-semibold text-slate-700">
                  Punto de referencia exacto *
                </label>
                <input
                  type="text"
                  required
                  value={addressReference}
                  onChange={(e) => setAddressReference(e.target.value)}
                  placeholder="Ej. Frente a la escuela, portón verde"
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm"
                />
              </div>
            </div>

            {/* Referencia comunitaria */}
            <div className="bg-[#F8F9FA] border border-slate-200 rounded-xl p-3.5 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold text-[#1B4332] inline-flex items-center gap-1.5">
                  <UserCheck className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Referencia comunitaria de arraigo *</span>
                </span>
                <div className="inline-flex rounded-lg border border-slate-300 bg-white p-0.5 text-[11px] font-semibold">
                  <button
                    type="button"
                    onClick={() =>
                      setCommunityReferenceType('comercio_atennto')
                    }
                    className={`px-2 py-1 rounded ${
                      communityReferenceType === 'comercio_atennto'
                        ? 'bg-[#1B4332] text-white'
                        : 'text-slate-600'
                    }`}
                  >
                    Comercio en ATENNTO
                  </button>
                  <button
                    type="button"
                    onClick={() => setCommunityReferenceType('lider_veredal')}
                    className={`px-2 py-1 rounded ${
                      communityReferenceType === 'lider_veredal'
                        ? 'bg-[#1B4332] text-white'
                        : 'text-slate-600'
                    }`}
                  >
                    Líder comunal / veredal
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div className="space-y-1">
                  <label className="block text-[11px] font-semibold text-slate-700">
                    {communityReferenceType === 'comercio_atennto'
                      ? 'Nombre del comercio activo que da fe *'
                      : 'Nombre del líder comunal o veredal *'}
                  </label>
                  <input
                    type="text"
                    required
                    list="atennto-active-businesses-ref"
                    value={communityReferenceName}
                    onChange={(e) => setCommunityReferenceName(e.target.value)}
                    placeholder={
                      communityReferenceType === 'comercio_atennto'
                        ? 'Ej. Fonda Café Estación'
                        : 'Ej. Don Hernán Restrepo (JAC)'
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm"
                  />
                  {communityReferenceType === 'comercio_atennto' && (
                    <datalist id="atennto-active-businesses-ref">
                      {activeBusinessNames.map((name) => (
                        <option key={name} value={name} />
                      ))}
                    </datalist>
                  )}
                </div>

                <div className="space-y-1">
                  <label className="block text-[11px] font-semibold text-slate-700">
                    Teléfono / WhatsApp de la referencia *
                  </label>
                  <input
                    type="tel"
                    required
                    value={communityReferencePhone}
                    onChange={(e) => setCommunityReferencePhone(e.target.value)}
                    placeholder="Ej. 312 640 8810"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm"
                  />
                </div>
              </div>
            </div>

            {/* Carga de 2 fotos de arraigo */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {/* Foto 1: Rostro en mostrador/taller/cocina */}
              <div className="bg-[#F8F9FA] border border-slate-200 rounded-xl p-3 space-y-2">
                <p className="text-xs font-bold text-[#1D3557]">
                  Foto en mostrador / taller / cocina *
                </p>
                <p className="text-[11px] text-slate-500">
                  Tu rostro visible dentro del espacio real de tu negocio.
                </p>
                <div className="flex flex-wrap gap-1.5">
                  <label className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#1B4332] hover:bg-[#143325] text-white text-[11px] font-semibold cursor-pointer min-h-[36px]">
                    <Camera className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Subir foto</span>
                    <input
                      type="file"
                      accept="image/*"
                      capture="user"
                      onChange={(e) => handleFileChange(e, 'counter_selfie')}
                      className="hidden"
                    />
                  </label>
                  {IS_DEV_SANDBOX && (
                    <button
                      type="button"
                      onClick={() =>
                        setCounterSelfiePhoto(
                          buildSimulatedMerchantDocSvg(
                            'counter_selfie',
                            businessName || ownerName,
                            ownerCedula,
                          ),
                        )
                      }
                      className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-[11px] font-semibold text-slate-700"
                    >
                      Simular captura
                    </button>
                  )}
                </div>
                {counterSelfiePhoto && (
                  <div className="space-y-1">
                    <img
                      src={counterSelfiePhoto.dataUrl}
                      alt="Foto en mostrador del comercio"
                      className="w-full h-24 object-cover rounded-lg border border-emerald-300"
                    />
                    <p className="text-[10px] font-semibold text-[#1B4332] truncate">
                      ✓ {counterSelfiePhoto.fileName}
                    </p>
                  </div>
                )}
              </div>

              {/* Foto 2: Recibo de servicios públicos */}
              <div className="bg-[#F8F9FA] border border-slate-200 rounded-xl p-3 space-y-2">
                <p className="text-xs font-bold text-[#1D3557]">
                  Recibo de servicios públicos *
                </p>
                <p className="text-[11px] text-slate-500">
                  Energía o acueducto del local o vivienda donde operas.
                </p>
                <div className="flex flex-wrap gap-1.5">
                  <label className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#1D3557] hover:bg-[#162944] text-white text-[11px] font-semibold cursor-pointer min-h-[36px]">
                    <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Subir recibo</span>
                    <input
                      type="file"
                      accept="image/*"
                      capture="environment"
                      onChange={(e) => handleFileChange(e, 'utility_bill')}
                      className="hidden"
                    />
                  </label>
                  {IS_DEV_SANDBOX && (
                    <button
                      type="button"
                      onClick={() =>
                        setUtilityBillPhoto(
                          buildSimulatedMerchantDocSvg(
                            'utility_bill',
                            businessName || businessAddress,
                            ownerCedula,
                          ),
                        )
                      }
                      className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-[11px] font-semibold text-slate-700"
                    >
                      Simular captura
                    </button>
                  )}
                </div>
                {utilityBillPhoto && (
                  <div className="space-y-1">
                    <img
                      src={utilityBillPhoto.dataUrl}
                      alt="Recibo de servicios públicos"
                      className="w-full h-24 object-cover rounded-lg border border-emerald-300"
                    />
                    <p className="text-[10px] font-semibold text-[#1B4332] truncate">
                      ✓ {utilityBillPhoto.fileName}
                    </p>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {mode === 'add_business' && (
          <div className="space-y-1">
            <label className="block text-xs font-semibold text-slate-700">
              Descripción corta (opcional)
            </label>
            <textarea
              rows={2}
              value={businessDescription}
              onChange={(e) => setBusinessDescription(e.target.value)}
              placeholder="¿Qué productos o servicios ofreces en Cisneros?"
              className="w-full px-3.5 py-2 rounded-lg border border-slate-300 text-sm"
            />
          </div>
        )}
      </div>

      {/* Aviso de estado pendiente y tope de $80.000 */}
      <div className="bg-amber-50 border border-amber-300 rounded-xl p-3 flex items-start gap-2.5 text-xs text-amber-950">
        <ShieldCheck
          className="w-4 h-4 text-amber-800 shrink-0 mt-0.5"
          aria-hidden="true"
        />
        <p className="leading-relaxed">
          Al registrarte, tu comercio ingresará en estado{' '}
          <strong>En proceso de verificación</strong>. Podrás configurar tu
          ficha y publicar productos de hasta{' '}
          <strong className="font-mono tabular-nums">
            {formatCop(KYB_PENDING_MAX_ITEM_PRICE_COP)}
          </strong>{' '}
          hasta que la Torre de Control ATENNTO apruebe tu sello oficial.
        </p>
      </div>

      {/* Casilla obligatoria NO pre-marcada (Ley 1581 de 2012) */}
      <label className="flex items-start gap-2.5 rounded-xl border border-slate-200 bg-[#F8F9FA] p-3 cursor-pointer text-xs text-slate-700">
        <input
          type="checkbox"
          required
          checked={acceptedMerchantHabeas}
          onChange={(e) => setAcceptedMerchantHabeas(e.target.checked)}
          className="mt-0.5 h-4 w-4 rounded border-slate-300 text-[#1D3557] focus:ring-[#1D3557] shrink-0"
        />
        <span className="leading-relaxed">
          Autorizo expresamente a <strong>ATENNTO</strong> el tratamiento de mis
          datos personales y documentación KYB conforme a la{' '}
          <strong>Ley 1581 de 2012 (Habeas Data)</strong> y acepto los{' '}
          <button
            type="button"
            onClick={() => window.abrirModalTerminos?.('afiliacion')}
            className="font-bold text-[#1D3557] underline hover:text-[#6B1724]"
          >
            Términos de Afiliación Comercial
          </button>{' '}
          y la{' '}
          <button
            type="button"
            onClick={() => window.abrirModalTerminos?.('pqrs')}
            className="font-bold text-[#1D3557] underline hover:text-[#6B1724]"
          >
            Política de Privacidad y PQRS
          </button>
          . *
        </span>
      </label>

      <button
        type="submit"
        className={`w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-lg text-white text-sm font-semibold transition-colors min-h-[44px] ${
          modality === 'formal'
            ? 'bg-[#1D3557] hover:bg-[#162944]'
            : 'bg-[#1B4332] hover:bg-[#143325]'
        }`}
      >
        <ShieldCheck className="w-4 h-4" aria-hidden="true" />
        <span>
          {submitLabel ||
            (mode === 'onboarding'
              ? 'Enviar solicitud KYB y entrar a Mi Panel'
              : 'Registrar comercio para verificación KYB')}
        </span>
      </button>
    </form>
  );
}
