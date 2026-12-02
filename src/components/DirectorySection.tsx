import { useEffect, useState } from 'react';
import {
  MapPin,
  Phone,
  RotateCcw,
  MessageSquare,
  LayoutDashboard,
  Users,
  Shuffle,
  Megaphone,
  ChevronDown,
  Sparkles,
} from 'lucide-react';
import {
  DIRECTORY_TAGS,
  formatContactDisplay,
  type BusinessPlan,
  type BusinessRating,
  type BusinessRecord,
  type DirectoryTag,
  type MacroSector,
  type OwnerRecord,
} from '../data/directory';
import { ResilientImage } from './ResilientImage';
import { CocoRubberStamp, getBusinessAttentionStats } from './CocoStamp';
import { MerchantKybSeal } from './MerchantKybSeal';

const DIRECTORY_PAGE_SIZE = 24;

interface DirectorySectionProps {
  businesses: BusinessRecord[];
  featuredAds: BusinessRecord[];
  ratings: BusinessRating[];
  categories: string[];
  searchQuery: string;
  selectedSector: 'Todos' | MacroSector;
  selectedCategoria: string;
  selectedTag: 'Todos' | DirectoryTag;
  availableTags?: DirectoryTag[];
  todayTags?: DirectoryTag[];
  highlightedBusinessId: string | null;
  currentOwner: OwnerRecord | null;
  onSelectCategoria: (categoria: string) => void;
  onSelectTag: (tag: 'Todos' | DirectoryTag) => void;
  onResetFilters: () => void;
  onRotateParceros: () => void;
  onOpenOnboarding: () => void;
  onOpenDashboard: () => void;
  onEnterLocal: (businessId: string) => void;
  onOpenCoco: (prefill?: string) => void;
}

interface CompactTierStyle {
  cardClass: string;
  pinClass: string;
  phoneClass: string;
}

const COMPACT_TIER_STYLES: Record<BusinessPlan, CompactTierStyle> = {
  vecino: {
    cardClass:
      'bg-[#FFFDFC] border border-slate-200 border-l-[5px] border-l-[#6B1724] hover:border-[#6B1724]/60 hover:shadow-sm',
    pinClass: 'text-[#6B1724]',
    phoneClass: 'text-[#6B1724]',
  },
  parcero: {
    cardClass:
      'bg-white border border-slate-200 border-l-[5px] border-l-[#1B4332] hover:border-[#1B4332]/60 hover:shadow-sm',
    pinClass: 'text-[#2D6A4F]',
    phoneClass: 'text-[#1B4332]',
  },
  socio: {
    cardClass:
      'bg-white border border-slate-200 border-l-[5px] border-l-[#1D3557] hover:border-[#457B9D]/70 hover:shadow-sm',
    pinClass: 'text-[#457B9D]',
    phoneClass: 'text-[#1D3557]',
  },
  padrino: {
    cardClass:
      'bg-white border border-amber-100 ring-2 ring-amber-200 shadow-[0_8px_24px_-8px_rgba(29,53,87,0.18)] hover:ring-amber-300 hover:shadow-[0_12px_28px_-8px_rgba(29,53,87,0.24)]',
    pinClass: 'text-[#457B9D]',
    phoneClass: 'text-[#1D3557]',
  },
};

export function DirectorySection({
  businesses,
  featuredAds,
  ratings,
  categories,
  searchQuery,
  selectedSector,
  selectedCategoria,
  selectedTag,
  availableTags = DIRECTORY_TAGS,
  todayTags = [],
  highlightedBusinessId,
  currentOwner,
  onSelectCategoria,
  onSelectTag,
  onResetFilters,
  onRotateParceros,
  onOpenOnboarding,
  onOpenDashboard,
  onEnterLocal,
  onOpenCoco,
}: DirectorySectionProps) {
  const [visibleCount, setVisibleCount] = useState(DIRECTORY_PAGE_SIZE);

  useEffect(() => {
    setVisibleCount(DIRECTORY_PAGE_SIZE);
  }, [searchQuery, selectedSector, selectedCategoria, selectedTag]);

  const visibleBusinesses = businesses.slice(0, visibleCount);
  const remainingCount = Math.max(0, businesses.length - visibleBusinesses.length);

  const hasActiveFilters =
    searchQuery.trim().length > 0 ||
    selectedSector !== 'Todos' ||
    selectedCategoria !== 'Todas' ||
    selectedTag !== 'Todos';

  return (
    <section
      id="directorio"
      className="bg-[#F8F9FA] py-12 sm:py-16 border-b border-slate-200/80"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6 sm:space-y-8">
        {/* Espacio Destacado ATENNTO (Socio & Padrino) */}
        {featuredAds.length > 0 && (
          <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-3.5">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-xs sm:text-sm font-bold text-[#1D3557]">
                <Megaphone
                  className="w-4 h-4 text-[#6B1724] shrink-0"
                  aria-hidden="true"
                />
                <span>Destacados · Padrinos y Socios</span>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {featuredAds.map((ad) => {
                const isPadrino = ad.plan === 'padrino';
                const adStats = getBusinessAttentionStats(ad.id, ratings);

                return (
                  <button
                    key={`ad-${ad.id}`}
                    type="button"
                    onClick={() => onEnterLocal(ad.id)}
                    className={`w-full text-left rounded-xl overflow-hidden flex items-center gap-3.5 p-2.5 sm:p-3 transition-shadow cursor-pointer ${
                      isPadrino
                        ? 'bg-white border border-amber-100 ring-2 ring-amber-200 shadow-[0_8px_22px_-6px_rgba(29,53,87,0.16)]'
                        : 'bg-[#F8F9FA] border border-slate-200 border-l-4 border-l-[#1D3557]'
                    }`}
                  >
                    <div className="w-20 h-20 rounded-lg shrink-0 bg-slate-200 overflow-hidden">
                      <ResilientImage
                        src={ad.foto}
                        alt={ad.nombre}
                        className="w-full h-full object-cover"
                        fallbackLabel={ad.nombre}
                      />
                    </div>
                    <div className="flex-1 min-w-0 space-y-1">
                      <p className="text-[11px] font-bold text-[#1D3557] truncate">
                        {isPadrino
                          ? 'Padrino Comunitario · 15% Social'
                          : 'Socio · Venta directa'}{' '}
                        · {ad.sector}
                      </p>
                      <h3 className="font-display text-sm sm:text-base font-bold text-[#1A1D20] truncate">
                        {ad.nombre}
                      </h3>
                      <MerchantKybSeal business={ad} variant="compact" />
                      <p className="text-xs text-slate-600 line-clamp-1">
                        {ad.adHeadline || ad.descripcion}
                      </p>
                    </div>
                    {adStats.averagePct !== null && adStats.stamp && (
                      <div
                        className="shrink-0 flex flex-col items-center justify-center gap-0.5 pl-1"
                        title={`Nivel de Atención: ${adStats.averagePct}% ${adStats.stamp.title}`}
                      >
                        <CocoRubberStamp
                          score={adStats.stamp.score}
                          displayPct={adStats.averagePct}
                          size="sm"
                        />
                        <span
                          className="text-[10px] font-extrabold leading-none tracking-tight whitespace-nowrap"
                          style={{ color: adStats.stamp.inkHex }}
                        >
                          {adStats.stamp.title}
                        </span>
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div className="space-y-1 max-w-xl">
            <p className="text-xs font-semibold text-[#6B1724]">
              Directorio de Cisneros
            </p>
            <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#1D3557] text-balance">
              Locales y servicios cerca de ti
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 text-xs sm:text-sm text-slate-600 shrink-0">
            {currentOwner && (
              <button
                type="button"
                onClick={onOpenDashboard}
                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-[#1B4332] hover:bg-[#2D6A4F] text-white text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap min-h-[40px]"
              >
                <LayoutDashboard className="w-4 h-4" aria-hidden="true" />
                <span>Mi Panel</span>
              </button>
            )}

            <button
              type="button"
              onClick={onRotateParceros}
              title="Rotación equitativa automática dentro de cada plan"
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white border border-slate-300 text-xs font-medium text-[#1D3557] hover:bg-slate-50 transition-colors min-h-[40px]"
            >
              <Shuffle className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Rotar posiciones</span>
            </button>

            <span className="tabular-nums font-medium text-[#1D3557]">
              {businesses.length}{' '}
              {businesses.length === 1 ? 'local' : 'locales'}
            </span>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={onResetFilters}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-slate-300 text-xs font-semibold text-[#6B1724] hover:bg-slate-50 transition-colors min-h-[36px]"
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Limpiar</span>
              </button>
            )}
          </div>
        </div>

        <div
          aria-label="Filtros por etiquetas y categoría"
          className="flex flex-wrap items-center gap-2 pb-1"
        >
          {categories.length > 0 && (
            <select
              aria-label="Filtrar por categoría"
              value={selectedCategoria}
              onChange={(e) => onSelectCategoria(e.target.value)}
              className="px-3 py-2 rounded-lg text-xs sm:text-sm font-medium bg-white text-[#1D3557] border border-slate-300 hover:border-[#1D3557]/60 focus:outline-none focus:border-[#1D3557] min-h-[40px] max-w-full sm:max-w-[260px]"
            >
              <option value="Todas">Todas las categorías ({categories.length})</option>
              {categories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          )}

          <button
            type="button"
            onClick={() => onSelectTag('Todos')}
            className={`px-3 py-2 rounded-lg text-xs sm:text-sm font-medium transition-colors duration-150 whitespace-nowrap min-h-[40px] ${
              selectedTag === 'Todos'
                ? 'bg-[#1D3557] text-white'
                : 'bg-white text-slate-700 border border-slate-200 hover:border-[#1D3557]/50 hover:text-[#1D3557]'
            }`}
          >
            Todas las etiquetas
          </button>

          {availableTags.map((tag) => {
            const active = selectedTag === tag;
            const isTodayTag = todayTags.includes(tag);
            return (
              <button
                key={tag}
                type="button"
                onClick={() => onSelectTag(active ? 'Todos' : tag)}
                className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs sm:text-sm font-medium transition-colors duration-150 whitespace-nowrap min-h-[40px] ${
                  active
                    ? 'bg-[#6B1724] text-white'
                    : isTodayTag
                      ? 'bg-rose-50/70 text-[#6B1724] border border-[#6B1724]/40 hover:bg-rose-50'
                      : 'bg-white text-slate-700 border border-slate-200 hover:border-[#6B1724]/50 hover:text-[#6B1724]'
                }`}
              >
                {isTodayTag && (
                  <Sparkles
                    className={`w-3.5 h-3.5 shrink-0 ${
                      active ? 'text-amber-200' : 'text-[#6B1724]'
                    }`}
                    aria-hidden="true"
                  />
                )}
                <span>{tag}</span>
              </button>
            );
          })}
        </div>

        {businesses.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-xl p-8 sm:p-10 text-center space-y-4">
            <h3 className="font-display text-lg font-bold text-[#1D3557]">
              Sin resultados para estos filtros
            </h3>
            <div className="flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={onResetFilters}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#1D3557] text-white text-sm font-semibold hover:bg-[#162944] transition-colors min-h-[44px]"
              >
                <RotateCcw className="w-4 h-4" aria-hidden="true" />
                <span>Ver todos</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  onOpenCoco(
                    searchQuery
                      ? `¿Hay algún lugar relacionado con "${searchQuery}" en Cisneros?`
                      : '¿Qué comercios recomiendas en Cisneros?',
                  )
                }
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#1B4332] text-white text-sm font-semibold hover:bg-[#2D6A4F] transition-colors min-h-[44px]"
              >
                <MessageSquare className="w-4 h-4" aria-hidden="true" />
                <span>Preguntar a COCO</span>
              </button>
            </div>
          </div>
        ) : (
          /* Tarjetas horizontales compactas (104px - 122px de alto, 80x80px izquierda, datos centro, botón derecha) */
          <div className="space-y-5">
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5 sm:gap-4">
              {visibleBusinesses.map((business) => {
                const style = COMPACT_TIER_STYLES[business.plan];
                const isHighlighted = highlightedBusinessId === business.id;
                const stats = getBusinessAttentionStats(business.id, ratings);

                return (
                  <article
                    key={business.id}
                    id={`comercio-${business.id}`}
                    className={`group rounded-xl overflow-hidden transition-all duration-150 ${
                      style.cardClass
                    } ${
                      isHighlighted ? 'ring-2 ring-offset-1 ring-[#6B1724]' : ''
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => onEnterLocal(business.id)}
                      aria-label={`Entrar al local ${business.nombre}`}
                      className="w-full text-left p-2.5 sm:p-3 flex items-center gap-3 h-[112px] sm:h-auto sm:min-h-[112px] sm:max-h-[124px] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#1D3557]"
                    >
                      {/* Lado izquierdo: Foto designada por el propietario */}
                      <div className="w-20 h-20 sm:w-[84px] sm:h-[84px] rounded-lg overflow-hidden shrink-0 self-center bg-slate-100 border border-slate-200/80">
                        <ResilientImage
                          src={business.foto}
                          alt={business.nombre}
                          className="w-full h-full object-cover"
                          fallbackLabel={business.nombre}
                        />
                      </div>

                      {/* Centro + Gancho superior junto al nombre */}
                      <div className="flex-1 min-w-0 flex items-center justify-between gap-2">
                        <div className="min-w-0 flex-1 space-y-0.5">
                          <h3 className="font-display text-sm sm:text-base font-bold text-[#1A1D20] leading-snug line-clamp-1 group-hover:text-[#6B1724] transition-colors">
                            {business.nombre}
                          </h3>

                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                            <MerchantKybSeal
                              business={business}
                              variant="compact"
                            />
                            {business.plan === 'padrino' && (
                              <span className="text-[10px] font-bold text-amber-800 leading-tight truncate">
                                · Padrino 15%
                              </span>
                            )}
                          </div>

                          {stats.averagePct !== null && stats.stamp && (
                            <p
                              className="text-[11px] font-extrabold leading-none tracking-tight truncate tabular-nums"
                              style={{ color: stats.stamp.inkHex }}
                            >
                              {stats.averagePct}% · {stats.stamp.title}
                            </p>
                          )}

                          <p className="flex items-center gap-1.5 text-xs text-slate-600 truncate pt-0.5">
                            <MapPin
                              className={`w-3.5 h-3.5 shrink-0 ${style.pinClass}`}
                              aria-hidden="true"
                            />
                            <span className="truncate">{business.direccion}</span>
                          </p>

                          <p className="flex items-center gap-1.5 text-xs font-mono font-medium text-slate-700 tabular-nums truncate">
                            <Phone
                              className={`w-3.5 h-3.5 shrink-0 ${style.phoneClass}`}
                              aria-hidden="true"
                            />
                            <span className="truncate">
                              {formatContactDisplay(business.telefono)}
                            </span>
                          </p>
                        </div>

                        {/* Sello de caucho desgastado de COCO posicionado justo al lado del nombre */}
                        {stats.averagePct !== null && stats.stamp ? (
                          <div
                            className="shrink-0 -mr-0.5 pt-0.5 group-hover:scale-105 transition-transform"
                            title={`${stats.averagePct}% ${stats.stamp.title} (${stats.count} ${stats.count === 1 ? 'sello' : 'sellos'})`}
                          >
                            <CocoRubberStamp
                              score={stats.stamp.score}
                              displayPct={stats.averagePct}
                              size="sm"
                            />
                          </div>
                        ) : (
                          <div className="shrink-0 pt-0.5">
                            <div className="w-[48px] h-[72px] rounded-md border-2 border-dashed border-slate-300 bg-[#FAF6F0]/80 -rotate-3 flex flex-col items-center justify-center px-1 text-center">
                              <span className="text-[9px] font-extrabold text-[#1D3557] leading-tight">
                                NUEVO
                              </span>
                              <span className="text-[8px] font-bold text-slate-500 uppercase tracking-tight">
                                ATENNTO
                              </span>
                            </div>
                          </div>
                        )}
                      </div>
                    </button>
                  </article>
                );
              })}
            </div>

            {remainingCount > 0 && (
              <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={() =>
                    setVisibleCount((prev) => prev + DIRECTORY_PAGE_SIZE)
                  }
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-white border border-slate-300 hover:border-[#1D3557] text-sm font-semibold text-[#1D3557] transition-colors min-h-[44px]"
                >
                  <ChevronDown className="w-4 h-4" aria-hidden="true" />
                  <span>
                    Ver más locales ({remainingCount} disponibles)
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setVisibleCount(businesses.length)}
                  className="inline-flex items-center px-4 py-2.5 rounded-lg bg-[#1D3557]/10 hover:bg-[#1D3557]/15 text-xs sm:text-sm font-semibold text-[#1D3557] transition-colors min-h-[44px]"
                >
                  Mostrar todos ({businesses.length})
                </button>
              </div>
            )}
          </div>
        )}

        <div className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1">
            <p className="text-xs font-semibold text-[#1B4332]">
              ¿Tienes negocio en Cisneros o el Nordeste?
            </p>
            <h3 className="font-display text-lg font-bold text-[#1D3557]">
              Crea tu Local Virtual gratis en segundos
            </h3>
          </div>
          {currentOwner ? (
            <button
              type="button"
              onClick={onOpenDashboard}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-[#1B4332] hover:bg-[#2D6A4F] text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0 min-h-[44px]"
            >
              <LayoutDashboard className="w-4 h-4" aria-hidden="true" />
              <span>Ir a Mi Panel</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onOpenOnboarding}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-[#6B1724] hover:bg-[#58121D] text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0 min-h-[44px]"
            >
              <Users className="w-4 h-4" aria-hidden="true" />
              <span>Hazte vecino ATENNTO</span>
            </button>
          )}
        </div>
      </div>
    </section>
  );
}
