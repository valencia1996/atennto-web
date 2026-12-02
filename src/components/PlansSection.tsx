import { useState } from 'react';
import { Check, Info, ArrowRight, CreditCard, Sparkles } from 'lucide-react';
import { MERCHANT_PLANS } from '../data/catalog';
import type { BusinessRecord, OwnerRecord } from '../data/directory';
import type { MerchantWompiOffer } from '../utils/wompiGateway';

interface PlansSectionProps {
  currentOwner: OwnerRecord | null;
  businesses?: BusinessRecord[];
  ownerBusinesses?: BusinessRecord[];
  onGoToPanelMembership: () => void;
  onOpenOnboarding: () => void;
  onPayMerchantOffer?: (
    businessId: string,
    offerId: MerchantWompiOffer['id'],
  ) => void;
}

export function PlansSection({
  currentOwner,
  businesses = [],
  ownerBusinesses = [],
  onGoToPanelMembership,
  onOpenOnboarding,
  onPayMerchantOffer,
}: PlansSectionProps) {
  const selectableBusinesses =
    ownerBusinesses.length > 0 ? ownerBusinesses : businesses;
  const [selectedBizId, setSelectedBizId] = useState<string>(
    () => selectableBusinesses[0]?.id ?? '',
  );
  const resolvedBizId =
    selectableBusinesses.find((b) => b.id === selectedBizId)?.id ??
    selectableBusinesses[0]?.id ??
    '';

  return (
    <section
      id="planes"
      className="bg-white py-14 sm:py-20 border-b border-slate-200/80"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div className="space-y-1.5 max-w-xl">
            <p className="text-xs font-semibold text-[#6B1724]">
              Planes para Comerciantes
            </p>
            <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#1D3557] text-balance">
              Elige el nivel ideal para tu negocio
            </h2>
          </div>

          {onPayMerchantOffer && selectableBusinesses.length > 0 && (
            <div className="flex flex-col sm:flex-row sm:items-center gap-2 bg-[#F8F9FA] border border-slate-200 rounded-xl px-3.5 py-2.5">
              <label
                htmlFor="plans-wompi-biz-select"
                className="text-xs font-bold text-[#1D3557] whitespace-nowrap"
              >
                Comercio a activar:
              </label>
              <select
                id="plans-wompi-biz-select"
                value={resolvedBizId}
                onChange={(e) => setSelectedBizId(e.target.value)}
                className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs sm:text-sm font-medium text-[#1A1D20] max-w-[260px]"
              >
                {selectableBusinesses.map((biz) => (
                  <option key={biz.id} value={biz.id}>
                    {biz.nombre} ({biz.plan})
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
          {MERCHANT_PLANS.map((plan) => {
            const isEnterprise = plan.id === 'socio' || plan.id === 'padrino';
            const wompiOfferId: MerchantWompiOffer['id'] | null =
              plan.id === 'parcero'
                ? 'plan_parcero'
                : plan.id === 'socio'
                  ? 'plan_socio'
                  : null;
            const wompiButtonLabel =
              plan.id === 'parcero'
                ? 'Activar Plan Parcero - $40.000/mes'
                : plan.id === 'socio'
                  ? 'Plan Socio - $90.000/mes'
                  : null;

            return (
              <article
                key={plan.id}
                className={`rounded-xl p-5 flex flex-col justify-between space-y-4 ${
                  plan.highlighted
                    ? 'bg-[#F8F9FA] border-2 border-[#6B1724]'
                    : isEnterprise
                      ? 'bg-[#F8F9FA]/80 border border-[#1D3557]/30'
                      : 'bg-white border border-slate-200'
                }`}
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span
                      className={`font-semibold ${
                        plan.highlighted
                          ? 'text-[#6B1724]'
                          : isEnterprise
                            ? 'text-[#1D3557]'
                            : 'text-[#1B4332]'
                      }`}
                    >
                      {plan.status}
                    </span>
                    {plan.highlighted && (
                      <span className="font-semibold text-[#1B4332]">
                        Más elegido
                      </span>
                    )}
                  </div>

                  <h3 className="font-display text-xl font-bold text-[#1D3557]">
                    {plan.name}
                  </h3>

                  <p className="text-sm text-slate-600">{plan.summary}</p>

                  <ul className="space-y-2 pt-2.5 border-t border-slate-200/80">
                    {plan.features.map((feat) => (
                      <li
                        key={feat}
                        className="flex items-start gap-2 text-xs text-slate-700"
                      >
                        <Check
                          className={`w-4 h-4 shrink-0 mt-0.5 ${
                            isEnterprise ? 'text-[#1D3557]' : 'text-[#1B4332]'
                          }`}
                          aria-hidden="true"
                        />
                        <span>{feat}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                {onPayMerchantOffer &&
                  wompiOfferId &&
                  wompiButtonLabel &&
                  resolvedBizId && (
                    <button
                      type="button"
                      onClick={() =>
                        onPayMerchantOffer(resolvedBizId, wompiOfferId)
                      }
                      className={`w-full inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-lg text-white text-xs font-bold transition-colors min-h-[42px] ${
                        plan.id === 'parcero'
                          ? 'bg-[#6B1724] hover:bg-[#58121D]'
                          : 'bg-[#1D3557] hover:bg-[#152843]'
                      }`}
                    >
                      <CreditCard className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span>{wompiButtonLabel}</span>
                    </button>
                  )}
              </article>
            );
          })}
        </div>

        {/* Servicio independiente: Auditoría Express WhatsApp Business vía Wompi */}
        {onPayMerchantOffer && resolvedBizId && (
          <div className="bg-[#FAF6F0] border border-[#8C4A27]/30 rounded-xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <Sparkles
                className="w-5 h-5 text-[#1B4332] shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <div className="space-y-0.5">
                <p className="text-sm font-bold text-[#1D3557]">
                  Auditoría Express WhatsApp Business · Servicio Independiente
                </p>
                <p className="text-xs text-slate-600">
                  Optimizamos tu catálogo, mensajes de bienvenida y respuestas
                  rápidas sin modificar tu plan mensual actual. Pago único en
                  línea con Wompi.
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() =>
                onPayMerchantOffer(resolvedBizId, 'auditoria_whatsapp')
              }
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-[#1B4332] hover:bg-[#143325] text-white text-xs sm:text-sm font-bold transition-colors whitespace-nowrap shrink-0 min-h-[44px]"
            >
              <CreditCard className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Auditoría Express WhatsApp Business - $60.000 COP</span>
            </button>
          </div>
        )}

        <div className="bg-[#F8F9FA] border border-slate-200 rounded-xl p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Info
              className="w-5 h-5 text-[#6B1724] shrink-0"
              aria-hidden="true"
            />
            <p className="text-sm text-[#1D3557] font-medium">
              Activa o mejora tu plan directamente desde tu Panel de Comerciante
              o págalo al instante con Wompi (Nequi, PSE o Tarjetas).
            </p>
          </div>

          <button
            type="button"
            onClick={currentOwner ? onGoToPanelMembership : onOpenOnboarding}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-[#6B1724] hover:bg-[#58121D] text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0 min-h-[44px]"
          >
            <span>
              {currentOwner
                ? 'Administrar mi plan'
                : 'Hazte vecino ATENNTO'}
            </span>
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      </div>
    </section>
  );
}

