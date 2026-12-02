import { MessageSquare } from 'lucide-react';
import { AQUIFUE_STAGES } from '../data/catalog';
import { COCO_CISNEROS_SCENE } from '../data/cocoAvatars';
import { ResilientImage } from './ResilientImage';

interface AquiFueSectionProps {
  onAskCocoAboutVision?: () => void;
}

export function AquiFueSection({
  onAskCocoAboutVision,
}: AquiFueSectionProps) {
  return (
    <section
      id="aquifue"
      className="bg-white py-14 sm:py-20 border-b border-slate-200/80"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
          <div className="lg:col-span-7 space-y-8">
            <div className="space-y-2 max-w-xl">
              <p className="text-xs font-semibold text-[#6B1724]">
                Visión Regional · 3 Fases
              </p>
              <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#1D3557] text-balance">
                Ecosistema <span className="text-[#6B1724]">“Aquí Fue”</span>
              </h2>
              <p className="text-sm text-slate-600">
                Del parque de Cisneros hasta cada vereda del Nordeste.
              </p>
            </div>

            <div className="divide-y divide-slate-200 border-t border-b border-slate-200">
              {AQUIFUE_STAGES.map((stage, idx) => (
                <div
                  key={stage.step}
                  className="py-4 flex gap-4 sm:gap-5"
                >
                  <div
                    className={`font-display text-sm font-bold whitespace-nowrap pt-0.5 shrink-0 ${
                      idx === 0
                        ? 'text-[#1B4332]'
                        : idx === 1
                          ? 'text-[#6B1724]'
                          : 'text-[#1D3557]'
                    }`}
                  >
                    {stage.step}
                  </div>
                  <div className="space-y-1">
                    <p className="text-xs font-semibold text-slate-500">
                      {stage.status}
                    </p>
                    <h3 className="font-display text-base sm:text-lg font-bold text-[#1A1D20]">
                      {stage.title}
                    </h3>
                    <p className="text-sm text-slate-600">
                      {stage.description}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="lg:col-span-5 flex">
            <figure className="relative w-full rounded-xl overflow-hidden border border-slate-200 bg-[#F8F9FA] min-h-[290px] lg:h-full">
              <ResilientImage
                src={COCO_CISNEROS_SCENE.src}
                alt={COCO_CISNEROS_SCENE.alt}
                className="w-full h-full object-cover object-top min-h-[290px] lg:h-full"
                fallbackLabel="COCO en Cisneros · Aquí Fue"
              />
              <div
                aria-hidden="true"
                className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/25 to-transparent"
              />
              <figcaption className="absolute bottom-0 inset-x-0 p-5 text-white space-y-3">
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
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-white/95 hover:bg-white text-[#1D3557] text-xs font-bold transition-colors min-h-[40px]"
                  >
                    <MessageSquare className="w-3.5 h-3.5 text-[#6B1724]" aria-hidden="true" />
                    <span>Pregúntale a COCO</span>
                  </button>
                )}
              </figcaption>
            </figure>
          </div>
        </div>
      </div>
    </section>
  );
}
