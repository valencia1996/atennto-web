import { Check, ArrowRight, Lock } from 'lucide-react';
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
  return (
    <section
      id="servicios"
      className="bg-[#F8F9FA] py-14 sm:py-20 border-b border-slate-200/80"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
        <div className="space-y-1.5 max-w-xl">
          <p className="text-xs font-semibold text-[#1B4332]">
            Servicios para Comerciantes
          </p>
          <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#1D3557] text-balance">
            Optimiza tu WhatsApp, mapa y ventas
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {ADVISORY_SERVICES.map((service) => (
            <article
              key={service.id}
              className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between space-y-4"
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-mono font-semibold text-[#6B1724] tabular-nums">
                    {service.index}
                  </span>
                  <span className="text-slate-500">{service.modality}</span>
                </div>

                <h3 className="font-display text-lg font-bold text-[#1D3557]">
                  {service.title}
                </h3>

                <p className="text-sm text-slate-600">
                  {service.description}
                </p>

                <ul className="space-y-2 pt-2.5 border-t border-slate-100">
                  {service.deliverables.map((item) => (
                    <li
                      key={item}
                      className="flex items-start gap-2 text-xs text-slate-700"
                    >
                      <Check
                        className="w-4 h-4 text-[#1B4332] shrink-0 mt-0.5"
                        aria-hidden="true"
                      />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </article>
          ))}
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Lock
              className="w-5 h-5 text-[#1B4332] shrink-0"
              aria-hidden="true"
            />
            <p className="text-sm text-[#1D3557] font-medium">
              Consulta tarifas preferenciales y solicita estos servicios en tu Panel de Comerciante.
            </p>
          </div>

          <button
            type="button"
            onClick={currentOwner ? onGoToPanelServices : onOpenOnboarding}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-[#1B4332] hover:bg-[#2D6A4F] text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0 min-h-[44px]"
          >
            <span>
              {currentOwner
                ? 'Ver tarifas en Mi Panel'
                : 'Entrar o registrarme'}
            </span>
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      </div>
    </section>
  );
}
