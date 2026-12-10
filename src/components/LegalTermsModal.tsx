import { useEffect, useState, type FormEvent } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  FileText,
  KeyRound,
  MapPin,
  Scale,
  Send,
  ShieldAlert,
  ShieldCheck,
  Store,
  Truck,
  X,
} from 'lucide-react';
import { ATENNTO_EMAIL } from '../data/directory';
import { apiSubmitPqrs, type PqrsTicketResponse } from '../utils/apiClient';

export type LegalModalTab = 'general' | 'afiliacion' | 'pqrs';

declare global {
  interface Window {
    abrirModalTerminos?: (pestana?: LegalModalTab) => void;
    cerrarModalTerminos?: () => void;
  }
}

interface LegalTermsModalProps {
  isOpen: boolean;
  activeTab: LegalModalTab;
  onChangeTab: (tab: LegalModalTab) => void;
  onClose: () => void;
}

const LEGAL_TABS: Array<{ id: LegalModalTab; label: string; short: string }> = [
  {
    id: 'general',
    label: '1. Términos Generales y Exoneración',
    short: 'Términos y Exoneración',
  },
  {
    id: 'afiliacion',
    label: '2. Afiliación Comercial',
    short: 'Afiliación Comercial',
  },
  {
    id: 'pqrs',
    label: '3. Habeas Data y PQRS',
    short: 'Habeas Data y PQRS',
  },
];

export function LegalTermsModal({
  isOpen,
  activeTab,
  onChangeTab,
  onClose,
}: LegalTermsModalProps) {
  const [pqrsName, setPqrsName] = useState('');
  const [pqrsEmail, setPqrsEmail] = useState('');
  const [pqrsPhone, setPqrsPhone] = useState('');
  const [pqrsDocumentId, setPqrsDocumentId] = useState('');
  const [pqrsType, setPqrsType] = useState<
    'Petición' | 'Queja' | 'Reclamo' | 'Sugerencia'
  >('Petición');
  const [pqrsSubject, setPqrsSubject] = useState('');
  const [pqrsDescription, setPqrsDescription] = useState('');
  const [pqrsSubmitting, setPqrsSubmitting] = useState(false);
  const [pqrsError, setPqrsError] = useState<string | null>(null);
  const [pqrsResult, setPqrsResult] = useState<PqrsTicketResponse | null>(null);
  const [copiedRadicado, setCopiedRadicado] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleSubmitPqrs = async (e: FormEvent) => {
    e.preventDefault();
    setPqrsError(null);

    if (pqrsName.trim().length < 3) {
      setPqrsError('Ingresa tu nombre completo (mínimo 3 caracteres).');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(pqrsEmail.trim())) {
      setPqrsError('Ingresa un correo electrónico válido para recibir respuesta.');
      return;
    }
    if (pqrsPhone.replace(/\D/g, '').length < 7) {
      setPqrsError('Ingresa un teléfono o WhatsApp válido (mínimo 7 dígitos).');
      return;
    }
    if (pqrsDocumentId.trim().length < 5) {
      setPqrsError('Ingresa tu documento de identidad (C.C., C.E. o NIT).');
      return;
    }
    if (pqrsSubject.trim().length < 4) {
      setPqrsError('Ingresa un asunto claro (mínimo 4 caracteres).');
      return;
    }
    if (pqrsDescription.trim().length < 10) {
      setPqrsError('Describe detalladamente tu solicitud (mínimo 10 caracteres).');
      return;
    }

    setPqrsSubmitting(true);
    try {
      const res = await apiSubmitPqrs({
        full_name: pqrsName.trim(),
        email: pqrsEmail.trim().toLowerCase(),
        phone: pqrsPhone.trim(),
        document_id: pqrsDocumentId.trim(),
        type: pqrsType,
        subject: pqrsSubject.trim(),
        description: pqrsDescription.trim(),
      });
      if (!res.ok || !res.radicado || !res.ticket) {
        setPqrsError(
          res.error ||
            'No fue posible radicar tu solicitud en este momento. Intenta de nuevo.',
        );
        return;
      }
      setPqrsResult(res.ticket);
      setPqrsSubject('');
      setPqrsDescription('');
    } catch {
      setPqrsError('Error de conexión al radicar la PQRS. Intenta nuevamente.');
    } finally {
      setPqrsSubmitting(false);
    }
  };

  const formatUtcDateCo = (iso: string) => {
    try {
      return new Date(iso).toLocaleDateString('es-CO', {
        year: 'numeric',
        month: 'long',
        day: 'numeric',
      });
    } catch {
      return iso.slice(0, 10);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="legal-terms-modal-title"
      className="fixed inset-0 z-[110] flex items-end sm:items-center justify-center p-0 sm:p-4 overflow-y-auto bg-black/55 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        className="w-full sm:w-[94vw] max-w-2xl max-h-[92dvh] sm:max-h-[86dvh] flex flex-col overflow-hidden rounded-t-2xl sm:rounded-2xl sm:my-auto bg-[#F9F8F6] border border-[#8C4A27]/30 shadow-2xl pb-[env(safe-area-inset-bottom,0px)] sm:pb-0"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sm:hidden w-10 h-1 bg-slate-300 rounded-full mx-auto mt-2.5 shrink-0" aria-hidden="true" />
        {/* Cabecera fija + Selector de 3 Pestañas Legales */}
        <header className="shrink-0 bg-[#F9F8F6] border-b border-[#8C4A27]/20 px-4 pt-3.5 pb-3 sm:px-6 sm:pt-5 sm:pb-3.5 space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-1 min-w-0">
              <p className="text-[11px] font-bold uppercase tracking-wide text-[#1B4332] break-words">
                Cumplimiento Legal ATENNTO · Leyes 1480/2011, 1581/2012 y 124/1994
              </p>
              <h2
                id="legal-terms-modal-title"
                className="font-display text-base sm:text-xl font-bold text-[#0F172A] leading-snug break-words flex items-center gap-2"
              >
                <Scale className="w-5 h-5 text-[#6B1724] shrink-0" aria-hidden="true" />
                <span>Términos de Servicio, Exoneración de Transporte y Habeas Data</span>
              </h2>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Cerrar términos legales"
              className="inline-flex items-center justify-center min-w-[44px] min-h-[44px] rounded-lg border border-slate-300 bg-white text-slate-600 hover:bg-slate-100 hover:text-[#6B1724] transition-colors shrink-0"
            >
              <X className="w-5 h-5" aria-hidden="true" />
            </button>
          </div>

          <div
            role="tablist"
            aria-label="Secciones del marco legal ATENNTO"
            className="grid grid-cols-1 sm:grid-cols-3 gap-1.5 p-1 rounded-xl bg-white border border-slate-200"
          >
            {LEGAL_TABS.map((tab) => {
              const selected = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => onChangeTab(tab.id)}
                  className={`px-3 py-2.5 rounded-lg text-xs font-bold transition-colors text-left sm:text-center min-h-[44px] sm:min-h-[40px] ${
                    selected
                      ? 'bg-[#6B1724] text-white shadow-xs'
                      : 'text-[#1D3557] hover:bg-[#F9F8F6]'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </header>

        {/* Cuerpo con scroll suave */}
        <div className="flex-1 overflow-y-auto overscroll-contain scroll-smooth px-4 py-4 sm:px-6 sm:py-5 space-y-4 text-xs sm:text-sm text-slate-700 leading-relaxed">
          {activeTab === 'general' && (
            <>
              <div className="rounded-xl bg-white border border-slate-200 p-4 space-y-2">
                <h3 className="font-display text-sm sm:text-base font-bold text-[#1D3557] flex items-center gap-2">
                  <FileText
                    className="w-4 h-4 text-[#6B1724] shrink-0"
                    aria-hidden="true"
                  />
                  <span>Vitrina Tecnológica e Intermediación Digital</span>
                </h3>
                <p>
                  <strong>ATENNTO (atennto.co)</strong> opera exclusivamente como
                  directorio comercial digital, vitrina tecnológica de locales
                  virtuales y canal de contacto y enrutamiento de pedidos en
                  Cisneros y el Nordeste antioqueño.
                </p>
                <p>
                  ATENNTO <strong>no es una empresa transportadora</strong>, no
                  es operador postal ni empleador directo de los comerciantes ni
                  de los mandaderos registrados. Las operaciones de compraventa
                  y traslado se perfeccionan directamente entre el usuario
                  consumidor, el comercio local y el mandadero independiente.
                </p>
              </div>

              <div className="rounded-xl bg-white border border-slate-200 p-4 space-y-2.5">
                <h3 className="font-display text-sm sm:text-base font-bold text-[#1D3557] flex items-center gap-2">
                  <Truck
                    className="w-4 h-4 text-[#1B4332] shrink-0"
                    aria-hidden="true"
                  />
                  <span>
                    Manual Ético y Deslinde Laboral — Red Logística «Aquí Fue»
                  </span>
                </h3>
                <p>
                  Los mandaderos vinculados a la Red Logística{' '}
                  <strong>«Aquí Fue»</strong> actúan como prestadores
                  independientes de servicios de mensajería y mandados, bajo un
                  vínculo estrictamente civil y comercial{' '}
                  <strong>
                    sin subordinación laboral, contrato de trabajo, horario
                    impuesto ni relación salarial
                  </strong>{' '}
                  con ATENNTO (Código Sustantivo del Trabajo, Art. 23). Al
                  operar en la red se rigen por las siguientes cláusulas
                  integrales del <strong>Manual Ético de «Aquí Fue»</strong>:
                </p>
                <ul className="list-disc pl-5 space-y-1.5 text-slate-700">
                  <li>
                    <strong>1. Autonomía operativa y técnica:</strong> el
                    mandadero organiza de manera libre sus medios de transporte,
                    rutas, tiempos y forma de ejecución de cada encargo urbano o
                    veredal, asumiendo por su cuenta combustible, mantenimiento
                    y herramientas propias.
                  </li>
                  <li>
                    <strong>2. Libertad de desconexión sin sanción:</strong>{' '}
                    todo mandadero tiene derecho absoluto a conectarse,
                    desconectarse, tomar descansos o rechazar encargos en
                    cualquier momento sin que ello genere multas, bloqueos
                    automáticos, pérdida de categoría ni penalización alguna por
                    inactividad.
                  </li>
                  <li>
                    <strong>3. No exclusividad:</strong> la vinculación a «Aquí
                    Fue» no exige exclusividad. El mandadero conserva plena
                    libertad para prestar servicios en otras aplicaciones,
                    establecimientos o actividades independientes de manera
                    simultánea.
                  </li>
                  <li>
                    <strong>
                      4. Pago independiente de seguridad social (PILA):
                    </strong>{' '}
                    en su calidad de trabajador independiente, cada mandadero es
                    el único responsable de afiliarse y realizar oportunamente
                    sus aportes al Sistema General de Seguridad Social Integral
                    (salud, pensión y riesgos laborales ARL) mediante planilla{' '}
                    <strong>PILA</strong>, conforme a la normativa colombiana
                    vigente.
                  </li>
                  <li>
                    <strong>
                      5. Conducta ética, respeto e integridad de encargos:
                    </strong>{' '}
                    el mandadero se compromete a brindar trato respetuoso a
                    vecinos y comerciantes, respetar la inviolabilidad de los
                    empaques sellados, liquidar con transparencia el efectivo
                    recaudado y validar siempre la entrega mediante el código{' '}
                    <strong>PIN OTP</strong> dictado por el cliente.
                  </li>
                </ul>
              </div>

              <div className="rounded-xl bg-rose-50/75 border border-[#6B1724]/25 p-4 space-y-2">
                <h3 className="font-display text-sm sm:text-base font-bold text-[#6B1724] flex items-center gap-2">
                  <ShieldAlert
                    className="w-4 h-4 text-[#6B1724] shrink-0"
                    aria-hidden="true"
                  />
                  <span>Exoneración Total por Siniestros Viales y Tránsito</span>
                </h3>
                <p>
                  Cada mandadero o conductor es el{' '}
                  <strong>único y exclusivo responsable</strong> por mantener
                  vigentes su licencia de conducción, <strong>SOAT</strong>,
                  revisión <strong>técnico-mecánica</strong> y acatar el Código
                  Nacional de Tránsito. ATENNTO queda{' '}
                  <strong>
                    totalmente exonerado de responsabilidad civil, penal o
                    administrativa
                  </strong>{' '}
                  derivada de comparendos, daños a terceros, fallas mecánicas o
                  siniestros viales ocurridos durante el traslado de cualquier
                  pedido urbano o veredal.
                </p>
              </div>

              <div className="rounded-xl bg-emerald-50/65 border border-[#1B4332]/25 p-4 space-y-2">
                <h3 className="font-display text-sm sm:text-base font-bold text-[#1B4332] flex items-center gap-2">
                  <KeyRound
                    className="w-4 h-4 text-[#1B4332] shrink-0"
                    aria-hidden="true"
                  />
                  <span>Custodia y Validación de Entrega con PIN OTP</span>
                </h3>
                <p>
                  Para proteger al comprador, al comercio y al mandadero, cada
                  despacho cuenta con un{' '}
                  <strong>código PIN OTP único de 4 dígitos</strong>. El
                  comprador debe verificar la integridad del empaque antes de
                  dictar el PIN OTP al mandadero; una vez validado el PIN en la
                  plataforma, la entrega se considera formalmente recibida a
                  satisfacción y se liquida el flete correspondiente.
                </p>
              </div>
            </>
          )}

          {activeTab === 'afiliacion' && (
            <>
              <div className="rounded-xl bg-white border border-slate-200 p-4 space-y-2.5">
                <h3 className="font-display text-sm sm:text-base font-bold text-[#1D3557] flex items-center gap-2">
                  <Store
                    className="w-4 h-4 text-[#6B1724] shrink-0"
                    aria-hidden="true"
                  />
                  <span>
                    Responsabilidad Exclusiva del Comercio Afiliado (Ley 1480 de
                    2011)
                  </span>
                </h3>
                <p>
                  Cada negocio afiliado al directorio y vitrina de ATENNTO es el{' '}
                  <strong>único responsable legal y sanitario</strong> frente al
                  consumidor final y las autoridades competentes por:
                </p>
                <ul className="list-disc pl-5 space-y-1.5 text-slate-700">
                  <li>
                    <strong>Salubridad, calidad e idoneidad:</strong> manipulación
                    higiénica de alimentos, cadena de frío, registros sanitarios
                    INVIMA y estado óptimo de cada artículo ofertado.
                  </li>
                  <li>
                    <strong>Fechas de vencimiento y garantías:</strong>{' '}
                    cumplimiento estricto de vigencia, rotulado, devoluciones y
                    garantías legales establecidas en el Estatuto del Consumidor
                    (Ley 1480 de 2011).
                  </li>
                  <li>
                    <strong>Precios públicos y transparencia:</strong> veracidad
                    y actualización de precios, porciones y promociones
                    publicadas en su catálogo virtual.
                  </li>
                  <li>
                    <strong>Entrega en empaque sellado:</strong> todo pedido
                    entregado a un mandadero de «Aquí Fue» debe ir debidamente
                    empacado, rotulado y sellado por el comercio para preservar
                    higiene e inviolabilidad durante el recorrido.
                  </li>
                </ul>
              </div>

              <div className="rounded-xl bg-amber-50/75 border border-amber-300 p-4 space-y-2">
                <h3 className="font-display text-sm sm:text-base font-bold text-amber-950 flex items-center gap-2">
                  <Scale
                    className="w-4 h-4 text-amber-800 shrink-0"
                    aria-hidden="true"
                  />
                  <span>Facturación Tributaria y Alcance de Membresías ATENNTO</span>
                </h3>
                <p className="text-amber-950/90">
                  Cada establecimiento afiliado es{' '}
                  <strong>
                    directa y exclusivamente responsable de su propia facturación
                    tributaria
                  </strong>{' '}
                  (factura electrónica, documento equivalente POS o soporte de
                  venta), así como de la declaración y pago de sus impuestos
                  nacionales y municipales (IVA, impoconsumo, ICA, renta).
                </p>
                <p className="text-amber-950/90">
                  <strong>ATENNTO únicamente factura sus membresías publicitarias</strong>{' '}
                  y servicios de posicionamiento/software contratados por el
                  comercio (<strong>Plan Parcero</strong>,{' '}
                  <strong>Plan Socio</strong>, <strong>Plan Padrino</strong> o
                  servicios digitales adicionales).
                </p>
              </div>

              <div className="rounded-xl bg-white border border-slate-200 p-4 space-y-2">
                <h3 className="font-display text-sm sm:text-base font-bold text-[#1D3557] flex items-center gap-2">
                  <ShieldCheck
                    className="w-4 h-4 text-[#1B4332] shrink-0"
                    aria-hidden="true"
                  />
                  <span>
                    Validación Antifraude y Control de Publicación (Ley 124 de
                    1994)
                  </span>
                </h3>
                <p>
                  Toda solicitud de registro comercial ingresada desde la web
                  permanece inicialmente en estado{' '}
                  <strong>«Pendiente de aprobación»</strong> y no se publica en
                  el directorio general hasta la verificación gerencial en la
                  Torre de Control, evitando suplantación de identidad o desvíos
                  de WhatsApp. Los comercios que expendan licores o tabaco deben
                  cumplir estrictamente la{' '}
                  <strong>Ley 124 de 1994</strong> (prohibición absoluta de
                  venta a menores de 18 años).
                </p>
              </div>
            </>
          )}

          {activeTab === 'pqrs' && (
            <>
              <div className="rounded-xl bg-emerald-50/65 border border-[#1B4332]/25 p-4 space-y-2.5">
                <h3 className="font-display text-sm sm:text-base font-bold text-[#1B4332] flex items-center gap-2">
                  <ShieldCheck
                    className="w-4 h-4 text-[#1B4332] shrink-0"
                    aria-hidden="true"
                  />
                  <span>Política de Habeas Data (Ley 1581 de 2012)</span>
                </h3>
                <p>
                  En cumplimiento de la{' '}
                  <strong>Ley Estatutaria 1581 de 2012</strong>, los datos
                  personales recolectados (identificación, WhatsApp, correo
                  electrónico, dirección, ubicación GPS y documentos de
                  validación) se tratan únicamente para enrutar pedidos, validar
                  entregas con PIN OTP, prevenir fraude y brindar soporte local.
                </p>
                <p className="font-semibold text-[#1B4332]">
                  ATENNTO NO vende, alquila ni comercializa bases de datos
                  personales con terceros bajo ninguna circunstancia.
                </p>
              </div>

              <div className="rounded-xl bg-white border border-slate-200 p-4 space-y-2.5">
                <h3 className="font-display text-sm sm:text-base font-bold text-[#1D3557] flex items-center gap-2">
                  <Scale
                    className="w-4 h-4 text-[#6B1724] shrink-0"
                    aria-hidden="true"
                  />
                  <span>
                    Procedimiento Formal de PQRS y Reversión de Pagos en Línea
                    (Decreto 587 de 2016)
                  </span>
                </h3>
                <p>
                  Los usuarios consumidores pueden radicar{' '}
                  <strong>
                    Peticiones, Quejas, Reclamos, Sugerencias (PQRS)
                  </strong>{' '}
                  y solicitudes de{' '}
                  <strong>Reversión de Pagos electrónicos</strong> conforme al
                  Artículo 51 de la Ley 1480 de 2011 y el{' '}
                  <strong>Decreto 587 de 2016</strong> (en casos de fraude,
                  operación no solicitada, producto no recibido, producto
                  defectuoso o que no corresponda a lo solicitado).
                </p>
                <ul className="list-disc pl-5 space-y-1 text-slate-700">
                  <li>
                    <strong>Plazo para solicitar reversión de pago en línea:</strong>{' '}
                    dentro de los cinco (5) días hábiles siguientes a la fecha
                    en que el consumidor tuvo noticia de la operación
                    fraudulenta o debió recibir el producto.
                  </li>
                  <li>
                    <strong>Datos mínimos de radicación:</strong> nombre
                    completo, documento de identidad, código de orden o
                    referencia Wompi, causal invocada y soportes fotográficos.
                  </li>
                  <li>
                    <strong>Tiempo máximo de respuesta formal:</strong>{' '}
                    <strong>quince (15) días hábiles</strong> contados a partir
                    del día siguiente a la recepción completa de la solicitud.
                  </li>
                </ul>
              </div>

              <div className="rounded-xl bg-white border border-[#1D3557]/25 p-4 sm:p-5 space-y-3.5">
                <div className="space-y-1">
                  <h3 className="font-display text-sm sm:text-base font-bold text-[#1D3557] flex items-center gap-2">
                    <FileText
                      className="w-4 h-4 text-[#6B1724] shrink-0"
                      aria-hidden="true"
                    />
                    <span>Radicar PQRS o Reversión en Línea (Con Radicado Oficial)</span>
                  </h3>
                  <p className="text-xs text-slate-600">
                    Completa este formulario para generar tu número de radicado{' '}
                    <strong className="font-mono">PQRS-YYYY-NNNN</strong> con
                    plazo legal de respuesta de <strong>15 días hábiles</strong>.
                  </p>
                </div>

                {pqrsResult ? (
                  <div className="rounded-xl bg-emerald-50 border border-[#1B4332]/30 p-4 space-y-3">
                    <div className="flex items-start gap-2.5">
                      <CheckCircle2
                        className="w-5 h-5 text-[#1B4332] shrink-0 mt-0.5"
                        aria-hidden="true"
                      />
                      <div className="space-y-1 min-w-0">
                        <p className="text-sm font-bold text-[#1B4332]">
                          Solicitud PQRS radicada correctamente
                        </p>
                        <p className="text-xs text-slate-700">
                          Conserva tu número de radicado oficial para seguimiento:
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-white border border-[#1B4332]/25 px-3.5 py-2.5">
                      <div>
                        <span className="block text-[10px] font-bold uppercase tracking-wide text-slate-500">
                          Número de radicado oficial
                        </span>
                        <span className="font-mono text-base sm:text-lg font-extrabold text-[#1D3557] tabular-nums">
                          {pqrsResult.radicado}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          if (typeof navigator !== 'undefined' && navigator.clipboard) {
                            void navigator.clipboard.writeText(pqrsResult.radicado).catch(() => {});
                          }
                          setCopiedRadicado(true);
                          window.setTimeout(() => setCopiedRadicado(false), 2500);
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#1D3557] hover:bg-[#162944] text-white text-xs font-semibold min-h-[36px]"
                      >
                        {copiedRadicado ? (
                          <>
                            <Check className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Copiado</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Copiar radicado</span>
                          </>
                        )}
                      </button>
                    </div>

                    <p className="text-xs text-slate-700">
                      <strong>Tipo:</strong> {pqrsResult.type} ·{' '}
                      <strong>Estado:</strong> {pqrsResult.status} ·{' '}
                      <strong>Fecha límite de respuesta (15 días hábiles):</strong>{' '}
                      <span className="font-semibold text-[#1D3557]">
                        {formatUtcDateCo(pqrsResult.due_date_utc)}
                      </span>
                    </p>

                    <button
                      type="button"
                      onClick={() => setPqrsResult(null)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white border border-slate-300 text-xs font-semibold text-[#1D3557] hover:bg-slate-50"
                    >
                      Radicar otra PQRS
                    </button>
                  </div>
                ) : (
                  <form onSubmit={handleSubmitPqrs} className="space-y-3" noValidate>
                    {pqrsError && (
                      <p
                        role="alert"
                        className="text-xs text-[#6B1724] bg-rose-50 border border-[#6B1724]/25 rounded-lg px-3 py-2 font-medium"
                      >
                        {pqrsError}
                      </p>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="space-y-1">
                        <label
                          htmlFor="pqrs-full-name"
                          className="block text-[11px] font-semibold text-[#1D3557]"
                        >
                          Nombre completo *
                        </label>
                        <input
                          id="pqrs-full-name"
                          type="text"
                          required
                          value={pqrsName}
                          onChange={(e) => setPqrsName(e.target.value)}
                          placeholder="Tu nombre y apellidos"
                          className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs sm:text-sm bg-white"
                        />
                      </div>

                      <div className="space-y-1">
                        <label
                          htmlFor="pqrs-doc-id"
                          className="block text-[11px] font-semibold text-[#1D3557]"
                        >
                          Cédula / NIT *
                        </label>
                        <input
                          id="pqrs-doc-id"
                          type="text"
                          required
                          value={pqrsDocumentId}
                          onChange={(e) => setPqrsDocumentId(e.target.value)}
                          placeholder="Ej. 1035420198"
                          className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs sm:text-sm bg-white"
                        />
                      </div>

                      <div className="space-y-1">
                        <label
                          htmlFor="pqrs-email"
                          className="block text-[11px] font-semibold text-[#1D3557]"
                        >
                          Correo electrónico *
                        </label>
                        <input
                          id="pqrs-email"
                          type="email"
                          required
                          value={pqrsEmail}
                          onChange={(e) => setPqrsEmail(e.target.value)}
                          placeholder="tu@correo.co"
                          className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs sm:text-sm bg-white"
                        />
                      </div>

                      <div className="space-y-1">
                        <label
                          htmlFor="pqrs-phone"
                          className="block text-[11px] font-semibold text-[#1D3557]"
                        >
                          Teléfono / WhatsApp *
                        </label>
                        <input
                          id="pqrs-phone"
                          type="tel"
                          required
                          value={pqrsPhone}
                          onChange={(e) => setPqrsPhone(e.target.value)}
                          placeholder="Ej. 312 456 7890"
                          className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs sm:text-sm bg-white"
                        />
                      </div>

                      <div className="space-y-1">
                        <label
                          htmlFor="pqrs-type"
                          className="block text-[11px] font-semibold text-[#1D3557]"
                        >
                          Tipo de solicitud *
                        </label>
                        <select
                          id="pqrs-type"
                          value={pqrsType}
                          onChange={(e) =>
                            setPqrsType(
                              e.target.value as
                                | 'Petición'
                                | 'Queja'
                                | 'Reclamo'
                                | 'Sugerencia',
                            )
                          }
                          className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs sm:text-sm bg-white"
                        >
                          <option value="Petición">Petición</option>
                          <option value="Queja">Queja</option>
                          <option value="Reclamo">Reclamo</option>
                          <option value="Sugerencia">Sugerencia</option>
                        </select>
                      </div>

                      <div className="space-y-1">
                        <label
                          htmlFor="pqrs-subject"
                          className="block text-[11px] font-semibold text-[#1D3557]"
                        >
                          Asunto *
                        </label>
                        <input
                          id="pqrs-subject"
                          type="text"
                          required
                          value={pqrsSubject}
                          onChange={(e) => setPqrsSubject(e.target.value)}
                          placeholder="Ej. Reversión pago / Consulta Habeas Data"
                          className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs sm:text-sm bg-white"
                        />
                      </div>
                    </div>

                    <div className="space-y-1">
                      <label
                        htmlFor="pqrs-description"
                        className="block text-[11px] font-semibold text-[#1D3557]"
                      >
                        Descripción detallada *
                      </label>
                      <textarea
                        id="pqrs-description"
                        rows={3}
                        required
                        value={pqrsDescription}
                        onChange={(e) => setPqrsDescription(e.target.value)}
                        placeholder="Indica los hechos, código de orden o referencia Wompi si aplica, y tu solicitud concreta."
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs sm:text-sm bg-white"
                      />
                    </div>

                    <button
                      type="submit"
                      disabled={pqrsSubmitting}
                      className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-[#6B1724] hover:bg-[#58121D] disabled:opacity-60 text-white text-xs sm:text-sm font-bold transition-colors min-h-[42px]"
                    >
                      <Send className="w-4 h-4" aria-hidden="true" />
                      <span>
                        {pqrsSubmitting
                          ? 'Generando radicado...'
                          : 'Radicar PQRS Oficial'}
                      </span>
                    </button>
                  </form>
                )}

                <p className="flex items-center gap-2 text-xs text-slate-600 pt-2 border-t border-slate-100">
                  <MapPin
                    className="w-4 h-4 text-[#1B4332] shrink-0"
                    aria-hidden="true"
                  />
                  <span>
                    Atención presencial:{' '}
                    <strong>Cra. Bolívar, Cisneros, Antioquia</strong> (Oficina
                    de Atención ATENNTO · {ATENNTO_EMAIL}).
                  </span>
                </p>
              </div>
            </>
          )}
        </div>

        {/* Pie fijo */}
        <footer className="shrink-0 bg-white border-t border-[#8C4A27]/20 p-4 sm:px-6 sm:py-4 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5">
          <span className="text-[11px] text-slate-500 font-medium">
            {ATENNTO_EMAIL} · Cra. Bolívar, Cisneros, Antioquia · Respuesta PQRS
            máx. 15 días hábiles
          </span>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center justify-center gap-1.5 px-5 py-2.5 rounded-lg bg-[#1D3557] hover:bg-[#162944] text-white text-xs sm:text-sm font-bold transition-colors min-h-[42px]"
          >
            <X className="w-4 h-4" aria-hidden="true" />
            <span>Entendido y cerrar</span>
          </button>
        </footer>
      </div>
    </div>
  );
}
