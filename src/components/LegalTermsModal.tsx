import { useEffect } from 'react';
import {
  FileText,
  KeyRound,
  Mail,
  MapPin,
  Scale,
  ShieldAlert,
  ShieldCheck,
  Store,
  Truck,
  X,
} from 'lucide-react';
import { ATENNTO_EMAIL } from '../data/directory';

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

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="legal-terms-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 overflow-y-auto bg-black/55 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        className="w-[94vw] max-w-2xl max-h-[85dvh] flex flex-col overflow-hidden rounded-2xl my-auto bg-[#F9F8F6] border border-[#8C4A27]/30 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Cabecera fija + Selector de 3 Pestañas Legales */}
        <header className="shrink-0 bg-[#F9F8F6] border-b border-[#8C4A27]/20 px-4 pt-4 pb-3 sm:px-6 sm:pt-5 sm:pb-3.5 space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-1 min-w-0">
              <p className="text-[11px] font-bold uppercase tracking-wide text-[#1B4332] break-words">
                Cumplimiento Legal ATENNTO · Leyes 1480/2011, 1581/2012 y 124/1994
              </p>
              <h2
                id="legal-terms-modal-title"
                className="font-display text-base sm:text-xl font-bold text-[#1D3557] leading-snug break-words"
              >
                📜 Términos de Servicio, Exoneración de Transporte y Habeas Data
              </h2>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Cerrar términos legales"
              className="inline-flex items-center justify-center w-9 h-9 rounded-lg border border-slate-300 bg-white text-slate-600 hover:bg-slate-100 hover:text-[#6B1724] transition-colors shrink-0 font-bold text-base"
            >
              <span aria-hidden="true">✕</span>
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
                  className={`px-3 py-2 rounded-lg text-xs font-bold transition-colors text-left sm:text-center ${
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

              <div className="rounded-xl bg-white border border-slate-200 p-4 space-y-2">
                <h3 className="font-display text-sm sm:text-base font-bold text-[#1D3557] flex items-center gap-2">
                  <Truck
                    className="w-4 h-4 text-[#1B4332] shrink-0"
                    aria-hidden="true"
                  />
                  <span>Autonomía de Mandaderos de la Red «Aquí Fue»</span>
                </h3>
                <p>
                  Los mandaderos vinculados a la Red Logística{' '}
                  <strong>«Aquí Fue»</strong> prestan servicios comerciales
                  independientes con plena autonomía técnica, de horarios, rutas
                  y aceptación de encargos,{' '}
                  <strong>
                    sin subordinación laboral, contrato de trabajo ni vínculo
                    salarial
                  </strong>{' '}
                  con ATENNTO.
                </p>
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

              <div className="rounded-xl bg-white border border-[#1D3557]/25 p-4 space-y-2">
                <p className="font-bold text-[#1D3557]">
                  Canales Oficiales de Radicación (ARCO, PQRS y Reversión):
                </p>
                <p className="flex items-center gap-2 text-slate-700">
                  <Mail
                    className="w-4 h-4 text-[#1D3557] shrink-0"
                    aria-hidden="true"
                  />
                  <span>
                    Correo electrónico:{' '}
                    <a
                      href={`mailto:${ATENNTO_EMAIL}`}
                      className="font-bold text-[#1D3557] underline hover:text-[#6B1724]"
                    >
                      {ATENNTO_EMAIL}
                    </a>
                  </span>
                </p>
                <p className="flex items-center gap-2 text-slate-700">
                  <MapPin
                    className="w-4 h-4 text-[#1B4332] shrink-0"
                    aria-hidden="true"
                  />
                  <span>
                    Atención presencial:{' '}
                    <strong>Cra. Bolívar, Cisneros, Antioquia</strong> (Oficina
                    de Atención ATENNTO).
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
