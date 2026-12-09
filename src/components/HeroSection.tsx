import { useEffect, useMemo, useState } from 'react';
import {
  Search,
  ArrowDownRight,
  Code2,
  X,
  MapPin,
  LayoutGrid,
  Utensils,
  BedDouble,
  ShoppingBag,
  TrainFront,
  Truck,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
} from 'lucide-react';
import { MACRO_SECTORS, type MacroSector } from '../data/directory';
import { AutoImageSlider } from './AutoImageSlider';
import heroRailroadImg from '../assets/images/hero_cisneros_railroad_1794938401763.jpg';
import {
  DEFAULT_SITE_MEDIA_SETTINGS,
  sanitizeClientBannerHref,
  sanitizeClientImageUrl,
  useSiteSettings,
} from '../utils/siteSettings';

interface HeroSectionProps {
  searchQuery: string;
  onSearchChange: (value: string) => void;
  selectedSector: 'Todos' | MacroSector;
  onSelectSector: (sector: 'Todos' | MacroSector) => void;
  matchCount: number;
}

const SECTOR_ICONS: Record<'Todos' | MacroSector, typeof LayoutGrid> = {
  Todos: LayoutGrid,
  Gastronomía: Utensils,
  Hospedaje: BedDouble,
  Comercio: ShoppingBag,
  'Turismo y Rieles': TrainFront,
  'Servicios y Envíos': Truck,
};

export function HeroSection({
  searchQuery,
  onSearchChange,
  selectedSector,
  onSelectSector,
  matchCount,
}: HeroSectionProps) {
  const siteSettings = useSiteSettings();
  const [bannerIndex, setBannerIndex] = useState(0);

  const heroGallery = siteSettings.homeGalleries?.hero;
  const heroSingleFallback =
    sanitizeClientImageUrl(siteSettings.heroBackgroundUrl) || heroRailroadImg;
  const heroSlides =
    heroGallery && heroGallery.images.length > 0
      ? heroGallery.images
      : [heroSingleFallback];
  const heroCaption =
    siteSettings.heroCaption || DEFAULT_SITE_MEDIA_SETTINGS.heroCaption;
  const heroHeadline =
    siteSettings.heroHeadline || DEFAULT_SITE_MEDIA_SETTINGS.heroHeadline;
  const institutionalShieldSrc = sanitizeClientImageUrl(
    siteSettings.institutionalShieldUrl,
  );

  const activeBanners = useMemo(
    () =>
      (siteSettings.promoBanners || []).filter(
        (b) => b.active && (b.title.trim().length > 0 || b.imageUrl.trim().length > 0),
      ),
    [siteSettings.promoBanners],
  );

  useEffect(() => {
    setBannerIndex(0);
  }, [activeBanners.length]);

  useEffect(() => {
    if (activeBanners.length <= 1) return;
    const timer = window.setInterval(() => {
      setBannerIndex((prev) => (prev + 1) % activeBanners.length);
    }, 6500);
    return () => window.clearInterval(timer);
  }, [activeBanners.length]);

  const handleJumpToDirectory = () => {
    const el = document.getElementById('directorio');
    el?.scrollIntoView({ behavior: 'smooth' });
  };

  const currentBanner =
    activeBanners.length > 0
      ? activeBanners[bannerIndex % activeBanners.length]
      : null;

  return (
    <section
      id="inicio"
      className="relative bg-white border-b border-slate-200/80 overflow-hidden"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-11 space-y-6">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 lg:gap-8 items-stretch">
          <div className="lg:col-span-7 flex flex-col justify-between space-y-5">
            <div className="space-y-3">
              <div className="inline-flex items-center gap-2 text-xs sm:text-sm font-semibold text-[#1B4332]">
                {institutionalShieldSrc ? (
                  <img
                    src={institutionalShieldSrc}
                    alt="Escudo institucional de Cisneros"
                    className="w-6 h-6 rounded object-contain shrink-0"
                  />
                ) : (
                  <MapPin
                    className="w-3.5 h-3.5 text-[#059669] shrink-0"
                    aria-hidden="true"
                  />
                )}
                <span>Cisneros y Nordeste Antioqueño</span>
                <span aria-hidden="true" className="text-slate-300">
                  ·
                </span>
                <span className="text-[#1D3557]">atennto.co</span>
              </div>

              <h1 className="font-display text-[clamp(1.85rem,3.8vw,3.15rem)] font-extrabold leading-[1.1] tracking-tight text-[#0F172A] text-balance">
                Comercio y tecnología de nuestra región,{' '}
                <span className="text-[#6B1724]">en un solo lugar</span>
              </h1>

              <p className="text-sm sm:text-base text-slate-600 max-w-xl leading-relaxed">
                Directorio local verificado, asesoría digital y software a la medida sin enredos.
              </p>
            </div>

            <div className="bg-[#F8FAFC] border border-slate-200 rounded-xl p-3.5 sm:p-4 space-y-3.5">
              <div className="relative flex items-center">
                <Search
                  className="w-4 h-4 sm:w-5 sm:h-5 text-[#1D3557] absolute left-3.5 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => onSearchChange(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      handleJumpToDirectory();
                    }
                  }}
                  placeholder="¿Qué buscas en Cisneros? (fonda, hotel, ferretería...)"
                  aria-label="Buscar comercios o servicios en Cisneros"
                  className="w-full pl-10 sm:pl-11 pr-24 py-3 bg-white border border-slate-300 rounded-lg text-sm text-[#0F172A] placeholder:text-slate-400 focus:outline-none focus:border-[#6B1724] focus:ring-2 focus:ring-[#6B1724]/15 min-h-[44px]"
                />
                <div className="absolute right-1.5 flex items-center gap-1">
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => onSearchChange('')}
                      aria-label="Limpiar búsqueda"
                      className="p-2 rounded-md text-slate-500 hover:text-[#0F172A] hover:bg-slate-100 transition-colors"
                    >
                      <X className="w-4 h-4" aria-hidden="true" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleJumpToDirectory}
                    className="px-3 py-2 text-xs font-semibold text-white bg-[#1B4332] hover:bg-[#2D6A4F] rounded-md transition-colors whitespace-nowrap tabular-nums min-h-[36px]"
                  >
                    Ver ({matchCount})
                  </button>
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs text-slate-500">
                  <span className="font-semibold text-[#0F172A]">
                    Elige un sector
                  </span>
                  <span className="tabular-nums font-medium">
                    {matchCount} {matchCount === 1 ? 'local' : 'locales'}
                  </span>
                </div>

                <div className="relative">
                  <div
                    role="tablist"
                    aria-label="Filtrar por sector macro"
                    className="flex items-center gap-2 overflow-x-auto sm:flex-wrap no-scrollbar pr-8 sm:pr-0 pb-0.5"
                  >
                    {MACRO_SECTORS.map((sector) => {
                      const active = selectedSector === sector.id;
                      const SectorIcon = SECTOR_ICONS[sector.id];
                      const sectorThumb =
                        sector.id !== 'Todos'
                          ? sanitizeClientImageUrl(
                              siteSettings.sectorThumbnails?.[sector.id],
                            )
                          : '';
                      return (
                        <button
                          key={sector.id}
                          type="button"
                          role="tab"
                          aria-selected={active}
                          onClick={() => onSelectSector(sector.id)}
                          className={`inline-flex items-center gap-2 px-3 py-2 rounded-lg text-xs sm:text-sm font-medium transition-colors duration-150 whitespace-nowrap shrink-0 min-h-[44px] sm:min-h-[40px] ${
                            active
                              ? 'bg-[#1B4332] text-white'
                              : 'bg-white text-slate-700 border border-slate-200 hover:border-[#1B4332]/50 hover:text-[#1B4332]'
                          }`}
                        >
                          {sectorThumb ? (
                            <img
                              src={sectorThumb}
                              alt=""
                              aria-hidden="true"
                              className="w-5 h-5 rounded object-cover shrink-0 border border-white/30"
                            />
                          ) : (
                            <SectorIcon
                              className={`w-3.5 h-3.5 shrink-0 ${
                                active ? 'text-emerald-200' : 'text-[#1D3557]/75'
                              }`}
                              aria-hidden="true"
                            />
                          )}
                          <span>{sector.label}</span>
                        </button>
                      );
                    })}
                  </div>
                  <div
                    aria-hidden="true"
                    className="sm:hidden pointer-events-none absolute inset-y-0 right-0 w-10 bg-gradient-to-l from-[#F8FAFC] via-[#F8FAFC]/80 to-transparent"
                  />
                </div>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
              <a
                href="#directorio"
                className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-lg bg-[#6B1724] hover:bg-[#58121D] text-white text-sm sm:text-base font-semibold transition-colors whitespace-nowrap min-h-[44px]"
              >
                <span>Explorar locales</span>
                <ArrowDownRight className="w-4 h-4" aria-hidden="true" />
              </a>

              <a
                href="#desarrollo"
                className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-lg bg-white hover:bg-[#F8FAFC] text-[#1D3557] border border-[#1D3557]/30 hover:border-[#1D3557] text-sm sm:text-base font-semibold transition-colors whitespace-nowrap min-h-[44px]"
              >
                <Code2 className="w-4 h-4 text-[#457B9D]" aria-hidden="true" />
                <span>Cotizar web o app</span>
              </a>
            </div>
          </div>

          <div className="lg:col-span-5 flex">
            <figure className="relative w-full rounded-xl overflow-hidden border border-slate-200 bg-[#1B4332] min-h-[220px] sm:min-h-[260px] lg:h-full">
              <AutoImageSlider
                images={heroSlides}
                fallbackSrc={heroRailroadImg}
                alt={heroHeadline || 'Antigua estación del Ferrocarril de Antioquia en Cisneros'}
                fallbackLabel="Cisneros · Comercio y Turismo"
                intervalSeconds={heroGallery?.intervalSeconds ?? 5}
                autoPlay={heroGallery?.autoPlay ?? true}
                className="min-h-[220px] sm:min-h-[260px] lg:h-full"
              >
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 z-10 bg-gradient-to-t from-black/80 via-black/25 to-transparent"
                />
                <figcaption className="absolute bottom-0 inset-x-0 z-10 p-5 text-white space-y-1">
                  <p className="text-xs font-medium text-emerald-200">
                    {heroCaption}
                  </p>
                  <p className="font-display text-base font-bold leading-snug">
                    {heroHeadline}
                  </p>
                </figcaption>
              </AutoImageSlider>
            </figure>
          </div>
        </div>

        {/* Banners Promocionales / Turísticos Rotativos (gestionados desde Torre de Control) */}
        {currentBanner && (
          <div className="relative rounded-xl overflow-hidden border border-slate-200 bg-[#162944]">
            {(() => {
              const safeHref = sanitizeClientBannerHref(currentBanner.linkUrl);
              const isExternal = /^https?:\/\//i.test(safeHref);
              const bannerImg = sanitizeClientImageUrl(currentBanner.imageUrl);
              return (
                <div className="relative min-h-[120px] sm:min-h-[140px] flex flex-col sm:flex-row items-stretch justify-between">
                  {bannerImg && (
                    <img
                      src={bannerImg}
                      alt={currentBanner.title || 'Banner promocional ATENNTO'}
                      className="absolute inset-0 w-full h-full object-cover opacity-45"
                    />
                  )}
                  <div
                    aria-hidden="true"
                    className="absolute inset-0 bg-gradient-to-r from-[#162944]/95 via-[#162944]/75 to-[#162944]/40"
                  />
                  <div className="relative z-10 flex-1 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="space-y-1 max-w-2xl">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-300">
                        Destacado Cisneros
                      </p>
                      <h2 className="font-display text-base sm:text-lg font-bold text-white leading-snug">
                        {currentBanner.title}
                      </h2>
                      {currentBanner.subtitle && (
                        <p className="text-xs sm:text-sm text-slate-200 line-clamp-2">
                          {currentBanner.subtitle}
                        </p>
                      )}
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <a
                        href={safeHref}
                        target={isExternal ? '_blank' : undefined}
                        rel={isExternal ? 'noopener noreferrer' : undefined}
                        className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-[#6B1724] hover:bg-[#58121D] text-white text-xs sm:text-sm font-bold transition-colors min-h-[44px]"
                      >
                        <span>Ver más</span>
                        <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                      </a>

                      {activeBanners.length > 1 && (
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() =>
                              setBannerIndex(
                                (prev) =>
                                  (prev - 1 + activeBanners.length) %
                                  activeBanners.length,
                              )
                            }
                            aria-label="Banner anterior"
                            className="w-10 h-10 rounded-lg bg-white/15 hover:bg-white/25 text-white inline-flex items-center justify-center transition-colors"
                          >
                            <ChevronLeft className="w-4 h-4" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setBannerIndex(
                                (prev) => (prev + 1) % activeBanners.length,
                              )
                            }
                            aria-label="Siguiente banner"
                            className="w-10 h-10 rounded-lg bg-white/15 hover:bg-white/25 text-white inline-flex items-center justify-center transition-colors"
                          >
                            <ChevronRight className="w-4 h-4" aria-hidden="true" />
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              );
            })()}
          </div>
        )}
      </div>
    </section>
  );
}
