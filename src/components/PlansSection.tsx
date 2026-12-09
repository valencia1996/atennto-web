import { useMemo, useState } from 'react';
import {
  Check,
  Info,
  ArrowRight,
  CreditCard,
  CheckCircle2,
  MessageCircle,
  Lock,
} from 'lucide-react';
import { MERCHANT_PLANS } from '../data/catalog';
import {
  PLAN_TIER_ORDER,
  isBusinessPubliclyActive,
  type BusinessPlan,
  type BusinessRecord,
  type OwnerRecord,
} from '../data/directory';
import { BRAND_CONFIG } from '../config/brand';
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
  // Solo comercios validados y públicamente activos (nunca mostrar pendiente_aprobacion en Planes públicos)
  const selectableBusinesses = useMemo(() => {
    const source = ownerBusinesses.length > 0 ? ownerBusinesses : businesses;
    return source.filter((b) => isBusinessPubliclyActive(b));
  }, [ownerBusinesses, businesses]);

  const [selectedBizId, setSelectedBizId] = useState<string>(
    () => selectableBusinesses[0]?.id ?? '',
  );

  const selectedBiz = useMemo(
    () =>
      selectableBusinesses.find((b) => b.id === selectedBizId) ??
      selectableBusinesses[0] ??
      null,
    [selectableBusinesses, selectedBizId],
  );

  const resolvedBizId = selectedBiz?.id ?? '';
  const currentPlan: BusinessPlan | null = selectedBiz?.plan ?? null;
  const currentPlanRank =
    currentPlan !== null ? PLAN_TIER_ORDER[currentPlan] : -1;

  const handleRequestPadrino = () => {
    const bizLabel = selectedBiz ? ` para "${selectedBiz.nombre}"` : '';
    const msg = `Hola ATENNTO, quiero activar el Plan Padrino${bizLabel} en Cisneros.`;
    window.open(
      `https://wa.me/${BRAND_CONFIG.whatsapp}?text=${encodeURIComponent(msg)}`,
      '_blank',
      'noopener,noreferrer',
    );
  };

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
            <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#0F172A] text-balance">
              Elige el nivel ideal para tu negocio
            </h2>
          </div>

          {onPayMerchantOffer && selectableBusinesses.length > 0 && (
            <div className="flex flex-col sm:flex-row sm:items-center gap-2 bg-[#F8FAFC] border border-slate-200 rounded-xl px-3.5 py-2.5">
              <label
                htmlFor="plans-wompi-biz-select"
                className="text-xs font-bold text-[#0F172A] whitespace-nowrap"
              >
                Comercio a gestionar:
              </label>
              <select
                id="plans-wompi-biz-select"
                value={resolvedBizId}
                onChange={(e) => setSelectedBizId(e.target.value)}
                className="w-full sm:w-auto sm:max-w-[260px] px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs sm:text-sm font-medium text-[#0F172A] min-h-[44px] sm:min-h-[40px]"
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

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5 items-stretch">
          {MERCHANT_PLANS.map((plan) => {
            const isEnterprise = plan.id === 'socio' || plan.id === 'padrino';
            const planRank = PLAN_TIER_ORDER[plan.id];
            const isCurrentPlan = currentPlan === plan.id;
            const isLowerThanCurrent =
              currentPlanRank >= 0 && planRank < currentPlanRank;
            const isHigherThanCurrent =
              currentPlanRank >= 0 && planRank > currentPlanRank;

            const wompiOfferId: MerchantWompiOffer['id'] | null =
              plan.id === 'parcero'
                ? 'plan_parcero'
                : plan.id === 'socio'
                  ? 'plan_socio'
                  : null;

            return (
              <article
                key={plan.id}
                className={`h-full rounded-xl p-5 flex flex-col justify-between gap-5 transition-colors ${
                  isCurrentPlan
                    ? 'bg-emerald-50/40 border-2 border-[#059669] shadow-xs'
                    : plan.highlighted
                      ? 'bg-[#F8F9FA] border-2 border-[#6B1724]'
                      : isEnterprise
                        ? 'bg-[#F8F9FA]/80 border border-[#1D3557]/30'
                        : 'bg-white border border-slate-200'
                }`}
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2 min-h-[22px] text-xs">
                    {isCurrentPlan ? (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#059669] text-white font-bold">
                        <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Plan actual</span>
                      </span>
                    ) : (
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
                    )}

                    {!isCurrentPlan && plan.highlighted && (
                      <span className="font-semibold text-[#1B4332]">
                        Más elegido
                      </span>
                    )}
                  </div>

                  <div className="space-y-1">
                    <h3 className="font-display text-xl font-bold text-[#1D3557]">
                      {plan.name}
                    </h3>
                    <div className="flex items-baseline gap-1">
                      <span className="font-mono text-lg sm:text-xl font-extrabold text-[#0F172A] tabular-nums">
                        {plan.privatePrice}
                      </span>
                      <span className="text-xs font-medium text-slate-500">
                        {plan.period}
                      </span>
                    </div>
                  </div>

                  <p className="text-sm text-slate-600 leading-relaxed">
                    {plan.summary}
                  </p>

                  <ul className="space-y-2 pt-3 border-t border-slate-200/80">
                    {plan.features.map((feat) => (
                      <li
                        key={feat}
                        className="flex items-start gap-2 text-xs text-slate-700 leading-snug"
                      >
                        <Check
                          className={`w-4 h-4 shrink-0 mt-0.5 ${
                            isCurrentPlan
                              ? 'text-[#059669]'
                              : isEnterprise
                                ? 'text-[#1D3557]'
                                : 'text-[#1B4332]'
                          }`}
                          aria-hidden="true"
                        />
                        <span>{feat}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                {/* CTA uniforme en los 4 planes con validación de plan actual y anti-downgrade */}
                <div className="pt-2">
                  {isCurrentPlan ? (
                    <button
                      type="button"
                      disabled={plan.id === 'vecino' || !currentOwner}
                      onClick={
                        currentOwner && plan.id !== 'vecino'
                          ? onGoToPanelMembership
                          : undefined
                      }
                      className={`w-full inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-lg text-xs font-bold min-h-[44px] transition-colors ${
                        currentOwner && plan.id !== 'vecino'
                          ? 'bg-[#059669] hover:bg-[#047857] text-white'
                          : 'bg-emerald-100 text-[#065F46] border border-[#059669]/30 cursor-default'
                      }`}
                    >
                      <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span>
                        {currentOwner && plan.id !== 'vecino'
                          ? 'Plan actual · Gestionar / Renovar'
                          : 'Plan actual activo'}
                      </span>
                    </button>
                  ) : isLowerThanCurrent ? (
                    <button
                      type="button"
                      disabled
                      className="w-full inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-lg bg-slate-100 text-slate-500 border border-slate-200 text-xs font-semibold min-h-[44px] cursor-not-allowed"
                    >
                      <Lock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span>Incluido en tu plan actual</span>
                    </button>
                  ) : plan.id === 'vecino' ? (
                    <button
                      type="button"
                      onClick={
                        currentOwner ? onGoToPanelMembership : onOpenOnboarding
                      }
                      className="w-full inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-lg bg-white hover:bg-slate-50 text-[#1D3557] border border-slate-300 text-xs font-bold transition-colors min-h-[44px]"
                    >
                      <span>
                        {currentOwner
                          ? 'Ver en Mi Panel'
                          : 'Empezar gratis'}
                      </span>
                      <ArrowRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    </button>
                  ) : plan.id === 'padrino' ? (
                    <button
                      type="button"
                      onClick={
                        currentOwner ? onGoToPanelMembership : handleRequestPadrino
                      }
                      className="w-full inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-lg bg-[#1D3557] hover:bg-[#152843] text-white text-xs font-bold transition-colors min-h-[44px]"
                    >
                      <MessageCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span>
                        {isHigherThanCurrent
                          ? 'Mejorar a Plan Padrino'
                          : 'Solicitar Plan Padrino'}
                      </span>
                    </button>
                  ) : onPayMerchantOffer && wompiOfferId && resolvedBizId ? (
                    <button
                      type="button"
                      onClick={() =>
                        onPayMerchantOffer(resolvedBizId, wompiOfferId)
                      }
                      className={`w-full inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-lg text-white text-xs font-bold transition-colors min-h-[44px] ${
                        plan.id === 'parcero'
                          ? 'bg-[#6B1724] hover:bg-[#58121D]'
                          : 'bg-[#1D3557] hover:bg-[#152843]'
                      }`}
                    >
                      <CreditCard className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span>
                        {isHigherThanCurrent && currentPlan !== 'vecino'
                          ? `Mejorar a ${plan.name}`
                          : `Activar ${plan.name}`}
                      </span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={onOpenOnboarding}
                      className={`w-full inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-lg text-white text-xs font-bold transition-colors min-h-[44px] ${
                        plan.id === 'parcero'
                          ? 'bg-[#6B1724] hover:bg-[#58121D]'
                          : 'bg-[#1D3557] hover:bg-[#152843]'
                      }`}
                    >
                      <span>Registrar negocio</span>
                      <ArrowRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>

        {/* Servicio independiente: Auditoría Express WhatsApp Business vía Wompi */}
        {onPayMerchantOffer && resolvedBizId && (
          <div className="bg-[#FAF6F0] border border-[#8C4A27]/30 rounded-xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <MessageCircle
                className="w-5 h-5 text-[#059669] shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <div className="space-y-0.5">
                <p className="text-sm font-bold text-[#0F172A]">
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
              className="w-full lg:w-auto inline-flex items-center justify-center gap-2 px-4 sm:px-5 py-2.5 rounded-lg bg-[#1B4332] hover:bg-[#143325] text-white text-xs sm:text-sm font-bold transition-colors text-center sm:whitespace-nowrap shrink-0 min-h-[44px]"
            >
              <CreditCard className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Auditoría WhatsApp · $60.000 COP</span>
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
