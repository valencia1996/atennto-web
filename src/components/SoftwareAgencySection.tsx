import { ArrowUpRight, Check, Landmark, ShieldCheck } from 'lucide-react';
import {
  COMMERCIAL_CONDITIONS,
  SOFTWARE_TIERS,
  type SoftwareTier,
} from '../data/catalog';
import { AutoImageSlider } from './AutoImageSlider';
import softwareRuralTechImg from '../assets/images/software_ruraltech_1794938401960.jpg';
import { useSiteSettings } from '../utils/siteSettings';

interface SoftwareAgencySectionProps {
  onRequestCustomQuote: (subject?: string) => void;
}

export function SoftwareAgencySection({
  onRequestCustomQuote,
}: SoftwareAgencySectionProps) {
  const siteSettings = useSiteSettings();
  const ruraltechGallery = siteSettings.homeGalleries?.ruraltech;
  return (
    <section
      id="desarrollo"
      className="bg-[#1D3557] text-white py-12 sm:py-20 border-b border-[#457B9D]/30"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
          <div className="lg:col-span-7 flex flex-col justify-between space-y-5">
            <div className="space-y-2.5">
              <p className="text-xs font-semibold text-sky-200 tracking-[0.01em]">
                Agencia de Software · ATENNTO
              </p>
              <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-white text-balance">
                Desarrollo web y RuralTech a la medida
              </h2>
              <p className="text-sm sm:text-base text-slate-200 max-w-xl leading-relaxed">
                Aplicaciones rápidas para negocios, alcaldías y gremios del Nordeste.
              </p>
            </div>

            <div className="bg-[#162944] border border-[#457B9D]/40 rounded-xl p-5 space-y-3.5">
              <div className="flex items-start gap-3">
                <Landmark
                  className="w-5 h-5 text-sky-300 shrink-0 mt-0.5"
                  aria-hidden="true"
                />
                <div className="space-y-1">
                  <h3 className="font-display text-base sm:text-lg font-bold text-white">
                    RuralTech para Alcaldías y Gremios
                  </h3>
                  <p className="text-xs sm:text-sm text-slate-200 leading-relaxed">
                    Portales institucionales, censos comerciales y tableros con mapa.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() =>
                  onRequestCustomQuote('Desarrollo Público y RuralTech')
                }
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#457B9D] hover:bg-[#3a6a88] text-white text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap min-h-[44px]"
              >
                <span>Solicitar cotización personalizada</span>
                <ArrowUpRight className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          </div>

          <div className="lg:col-span-5 flex">
            <figure className="relative w-full rounded-xl overflow-hidden border border-[#457B9D]/40 bg-[#162944] min-h-[240px] lg:h-full">
              <AutoImageSlider
                images={ruraltechGallery?.images}
                fallbackSrc={softwareRuralTechImg}
                alt="Desarrollo de software regional ATENNTO"
                fallbackLabel="ATENNTO Software · RuralTech"
                intervalSeconds={ruraltechGallery?.intervalSeconds ?? 5}
                autoPlay={ruraltechGallery?.autoPlay ?? true}
                className="min-h-[240px] lg:h-full"
              >
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 z-10 bg-gradient-to-t from-[#0F1E33]/85 via-[#0F1E33]/25 to-transparent"
                />
                <figcaption className="absolute bottom-0 inset-x-0 z-10 p-5">
                  <p className="font-display text-base font-bold text-white">
                    Ingeniería local con soporte directo en Cisneros.
                  </p>
                </figcaption>
              </AutoImageSlider>
            </figure>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5 items-stretch">
          {SOFTWARE_TIERS.map((tier: SoftwareTier) => (
            <article
              key={tier.id}
              className={`h-full rounded-xl p-5 flex flex-col justify-between gap-5 border ${
                tier.featured
                  ? 'bg-white text-[#0F172A] border-white'
                  : 'bg-[#162944] text-white border-[#457B9D]/40'
              }`}
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span
                    className={`font-mono font-semibold tabular-nums ${
                      tier.featured ? 'text-[#6B1724]' : 'text-sky-200'
                    }`}
                  >
                    {tier.index}
                  </span>
                  <span
                    className={`tabular-nums ${
                      tier.featured ? 'text-slate-500' : 'text-slate-300'
                    }`}
                  >
                    {tier.deliveryWindow}
                  </span>
                </div>

                <div className="space-y-1">
                  <h3
                    className={`font-display text-lg font-bold ${
                      tier.featured ? 'text-[#0F172A]' : 'text-white'
                    }`}
                  >
                    {tier.title}
                  </h3>
                  <p
                    className={`font-mono text-sm font-bold tabular-nums ${
                      tier.featured ? 'text-[#6B1724]' : 'text-emerald-300'
                    }`}
                  >
                    {tier.privatePrice}
                  </p>
                </div>

                <p
                  className={`text-xs sm:text-sm leading-relaxed ${
                    tier.featured ? 'text-slate-600' : 'text-slate-200'
                  }`}
                >
                  {tier.description}
                </p>

                <ul
                  className={`space-y-2 pt-3 border-t text-xs ${
                    tier.featured
                      ? 'border-slate-100 text-slate-700'
                      : 'border-[#457B9D]/30 text-slate-200'
                  }`}
                >
                  {tier.highlights.map((item) => (
                    <li key={item} className="flex items-start gap-2">
                      <Check
                        className={`w-3.5 h-3.5 shrink-0 mt-0.5 ${
                          tier.featured ? 'text-[#059669]' : 'text-emerald-300'
                        }`}
                        aria-hidden="true"
                      />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <button
                type="button"
                onClick={() => onRequestCustomQuote(tier.title)}
                className={`w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap min-h-[44px] ${
                  tier.featured
                    ? 'bg-[#6B1724] hover:bg-[#58121D] text-white'
                    : 'bg-white/10 hover:bg-white/20 text-white border border-white/20'
                }`}
              >
                <span>Solicitar cotización</span>
                <ArrowUpRight className="w-4 h-4 shrink-0" aria-hidden="true" />
              </button>
            </article>
          ))}
        </div>

        <div className="bg-[#162944] border border-[#457B9D]/40 rounded-xl px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-2 text-xs sm:text-sm font-semibold text-sky-200 shrink-0">
            <ShieldCheck className="w-4 h-4 text-emerald-300" aria-hidden="true" />
            <span>Garantía ATENNTO</span>
          </div>
          <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-slate-200">
            {COMMERCIAL_CONDITIONS.map((cond) => (
              <span key={cond.label}>
                <strong className="text-white">{cond.label}:</strong> {cond.value}
              </span>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
