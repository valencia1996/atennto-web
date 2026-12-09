import { Check, ArrowRight, ShieldCheck } from 'lucide-react';
import { ADVISORY_SERVICES } from '../data/catalog';
import type { OwnerRecord } from '../data/directory';

interface AdvisorySectionProps {
  currentOwner: OwnerRecord | null;
  onGoToPanelServices: () => void;
  onOpenOnboarding: () => void;
}

export function AdvisorySection({
  currentOwner,
  onGoToPanelServices,
  onOpenOnboarding,
}: AdvisorySectionProps) {
  const handleAction = currentOwner ? onGoToPanelServices : onOpenOnboarding;

  return (
    <section
      id="servicios"
      className="bg-[#F8FAFC] py-12 sm:py-20 border-b border-slate-200/80"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
        <div className="space-y-1.5 max-w-xl">
          <p className="text-xs font-semibold text-[#1B4332]">
            Servicios para Comerciantes
          </p>
          <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#0F172A] text-balance">
            Optimiza tu WhatsApp, mapa y ventas
          </h2>
          <p className="text-sm text-slate-600">
            Acompañamiento presencial y digital en Cisneros con tarifas claras desde el inicio.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5 items-stretch">
          {ADVISORY_SERVICES.map((service) => (
            <article
              key={service.id}
              className="h-full bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between gap-5 hover:border-[#1D3557]/40 transition-colors"
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-mono font-semibold text-[#6B1724] tabular-nums">
                    {service.index}
                  </span>
                  <span className="text-slate-500">{service.modality}</span>
                </div>

                <div className="space-y-1">
                  <h3 className="font-display text-lg font-bold text-[#0F172A]">
                    {service.title}
                  </h3>
                  <p className="font-mono text-sm font-bold text-[#1B4332] tabular-nums">
                    {service.privatePrice}
                  </p>
                </div>

                <p className="text-sm text-slate-600 leading-relaxed">
                  {service.description}
                </p>

                <ul className="space-y-2 pt-3 border-t border-slate-100">
                  {service.deliverables.map((item) => (
                    <li
                      key={item}
                      className="flex items-start gap-2 text-xs text-slate-700"
                    >
                      <Check
                        className="w-4 h-4 text-[#059669] shrink-0 mt-0.5"
                        aria-hidden="true"
                      />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <button
                type="button"
                onClick={handleAction}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#F8FAFC] hover:bg-[#1B4332] text-[#0F172A] hover:text-white border border-slate-200 hover:border-[#1B4332] text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap min-h-[44px]"
              >
                <span>
                  {currentOwner ? 'Solicitar en Mi Panel' : 'Solicitar asesoría'}
                </span>
                <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
              </button>
            </article>
          ))}
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start sm:items-center gap-3">
            <ShieldCheck
              className="w-5 h-5 text-[#059669] shrink-0 mt-0.5 sm:mt-0"
              aria-hidden="true"
            />
            <p className="text-sm text-[#0F172A] font-medium">
              Los comercios con cuenta activa en ATENNTO acceden a agenda prioritaria y seguimiento directo desde su Panel.
            </p>
          </div>

          <button
            type="button"
            onClick={handleAction}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-[#1B4332] hover:bg-[#2D6A4F] text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0 min-h-[44px]"
          >
            <span>
              {currentOwner
                ? 'Ir a Mi Panel'
                : 'Entrar o registrarme'}
            </span>
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      </div>
    </section>
  );
}
