import { MessageSquare, CheckCircle2, Clock } from 'lucide-react';
import { AQUIFUE_STAGES } from '../data/catalog';
import { COCO_CISNEROS_SCENE } from '../data/cocoAvatars';
import { AutoImageSlider } from './AutoImageSlider';
import { useSiteSettings } from '../utils/siteSettings';

interface AquiFueSectionProps {
  onAskCocoAboutVision?: () => void;
}

export function AquiFueSection({
  onAskCocoAboutVision,
}: AquiFueSectionProps) {
  const siteSettings = useSiteSettings();
  const aquifueGallery = siteSettings.homeGalleries?.aquifue;
  const hasCustomSlides = Boolean(aquifueGallery && aquifueGallery.images.length > 0);
  return (
    <section
      id="aquifue"
      className="bg-white py-12 sm:py-20 border-b border-slate-200/80"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-stretch">
          <div className="lg:col-span-7 space-y-7">
            <div className="space-y-2 max-w-xl">
              <p className="text-xs font-semibold text-[#6B1724]">
                Visión Regional · 3 Fases
              </p>
              <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#0F172A] text-balance">
                Ecosistema <span className="text-[#6B1724]">“Aquí Fue”</span>
              </h2>
              <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
                Del parque de Cisneros hasta cada vereda del Nordeste.
              </p>
            </div>

            <div className="divide-y divide-slate-200 border-t border-b border-slate-200">
              {AQUIFUE_STAGES.map((stage, idx) => {
                const isActive = idx < 2;
                return (
                  <div
                    key={stage.step}
                    className="py-4 flex gap-4 sm:gap-5 items-start"
                  >
                    <div
                      className={`font-display text-sm font-bold whitespace-nowrap pt-0.5 shrink-0 tabular-nums ${
                        isActive ? 'text-[#6B1724]' : 'text-slate-500'
                      }`}
                    >
                      {stage.step}
                    </div>
                    <div className="space-y-1 min-w-0">
                      <p
                        className={`inline-flex items-center gap-1.5 text-xs font-semibold ${
                          isActive ? 'text-[#059669]' : 'text-slate-500'
                        }`}
                      >
                        {isActive ? (
                          <CheckCircle2
                            className="w-3.5 h-3.5 text-[#059669] shrink-0"
                            aria-hidden="true"
                          />
                        ) : (
                          <Clock
                            className="w-3.5 h-3.5 text-slate-400 shrink-0"
                            aria-hidden="true"
                          />
                        )}
                        <span>{stage.status}</span>
                      </p>
                      <h3 className="font-display text-base sm:text-lg font-bold text-[#0F172A]">
                        {stage.title}
                      </h3>
                      <p className="text-sm text-slate-600 leading-relaxed">
                        {stage.description}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="lg:col-span-5 flex">
            <figure className="relative w-full rounded-xl overflow-hidden border border-slate-200 bg-[#F8FAFC] min-h-[270px] sm:min-h-[300px] lg:h-full">
              <AutoImageSlider
                images={aquifueGallery?.images}
                fallbackSrc={COCO_CISNEROS_SCENE.src}
                alt={COCO_CISNEROS_SCENE.alt}
                fallbackLabel="COCO en Cisneros · Aquí Fue"
                intervalSeconds={aquifueGallery?.intervalSeconds ?? 5}
                autoPlay={aquifueGallery?.autoPlay ?? true}
                className="min-h-[270px] sm:min-h-[300px] lg:h-full"
                imageClassName={hasCustomSlides ? '' : 'object-top'}
              >
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 z-10 bg-gradient-to-t from-black/80 via-black/25 to-transparent"
                />
                <figcaption className="absolute bottom-0 inset-x-0 z-10 p-5 text-white space-y-3">
                  <div className="space-y-0.5">
                    <p className="text-xs font-medium text-emerald-200">
                      COCO en Cisneros
                    </p>
                    <p className="font-display text-base font-bold leading-snug">
                      Visibilidad local, pedidos directos y entregas veredales.
                    </p>
                  </div>
                  {onAskCocoAboutVision && (
                    <button
                      type="button"
                      onClick={onAskCocoAboutVision}
                      className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-white/95 hover:bg-white text-[#0F172A] text-xs sm:text-sm font-bold transition-colors whitespace-nowrap min-h-[44px]"
                    >
                      <MessageSquare className="w-4 h-4 text-[#6B1724]" aria-hidden="true" />
                      <span>Pregúntale a COCO</span>
                    </button>
                  )}
                </figcaption>
              </AutoImageSlider>
            </figure>
          </div>
        </div>
      </div>
    </section>
  );
}
