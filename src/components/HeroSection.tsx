import { Search, ArrowDownRight, Code2, X } from 'lucide-react';
import { MACRO_SECTORS, type MacroSector } from '../data/directory';
import { ResilientImage } from './ResilientImage';
import heroRailroadImg from '../assets/images/hero_cisneros_railroad_1794938401763.jpg';

interface HeroSectionProps {
  searchQuery: string;
  onSearchChange: (value: string) => void;
  selectedSector: 'Todos' | MacroSector;
  onSelectSector: (sector: 'Todos' | MacroSector) => void;
  matchCount: number;
}

export function HeroSection({
  searchQuery,
  onSearchChange,
  selectedSector,
  onSelectSector,
  matchCount,
}: HeroSectionProps) {
  const handleJumpToDirectory = () => {
    const el = document.getElementById('directorio');
    el?.scrollIntoView({ behavior: 'smooth' });
  };

  return (
    <section
      id="inicio"
      className="relative bg-white border-b border-slate-200/80 overflow-hidden"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
          <div className="lg:col-span-7 flex flex-col justify-between space-y-5">
            <div className="space-y-3">
              <p className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-[#1B4332]">
                <span>📍 Cisneros y Nordeste Antioqueño</span>
                <span aria-hidden="true" className="text-slate-300">
                  ·
                </span>
                <span className="text-[#1D3557]">atennto.co</span>
              </p>

              <h1 className="font-display text-[clamp(2rem,3.8vw,3.15rem)] font-extrabold leading-[1.1] tracking-tight text-[#1D3557] text-balance">
                Comercio y tecnología de nuestra región,{' '}
                <span className="text-[#6B1724]">en un solo lugar</span>
              </h1>

              <p className="text-sm sm:text-base text-slate-600 max-w-xl">
                Directorio local, asesoría digital y software a la medida sin enredos.
              </p>
            </div>

            <div className="bg-[#F8F9FA] border border-slate-200 rounded-xl p-4 space-y-3.5">
              <div className="relative flex items-center">
                <Search
                  className="w-5 h-5 text-[#1D3557] absolute left-3.5 pointer-events-none"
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
                  placeholder="¿Qué buscas en Cisneros? (ej. fonda, hotel, ferretería...)"
                  aria-label="Buscar comercios o servicios en Cisneros"
                  className="w-full pl-11 pr-24 py-3 bg-white border border-slate-300 rounded-lg text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#6B1724] focus:ring-2 focus:ring-[#6B1724]/15"
                />
                <div className="absolute right-2 flex items-center gap-1.5">
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => onSearchChange('')}
                      aria-label="Limpiar búsqueda"
                      className="p-1.5 rounded-md text-slate-500 hover:text-slate-800 hover:bg-slate-100"
                    >
                      <X className="w-4 h-4" aria-hidden="true" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleJumpToDirectory}
                    className="px-3 py-1.5 text-xs font-semibold text-white bg-[#1B4332] hover:bg-[#2D6A4F] rounded-md transition-colors whitespace-nowrap"
                  >
                    Ver ({matchCount})
                  </button>
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs text-slate-500">
                  <span className="font-semibold text-[#1D3557]">
                    Elige un sector
                  </span>
                  <span className="tabular-nums">
                    {matchCount} {matchCount === 1 ? 'local' : 'locales'}
                  </span>
                </div>

                <div
                  role="tablist"
                  aria-label="Filtrar por sector macro"
                  className="flex flex-wrap gap-2"
                >
                  {MACRO_SECTORS.map((sector) => {
                    const active = selectedSector === sector.id;
                    return (
                      <button
                        key={sector.id}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => onSelectSector(sector.id)}
                        className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs sm:text-sm font-medium transition-colors duration-150 whitespace-nowrap shrink-0 min-h-[40px] ${
                          active
                            ? 'bg-[#1B4332] text-white'
                            : 'bg-white text-slate-700 border border-slate-200 hover:border-[#1B4332]/50 hover:text-[#1B4332]'
                        }`}
                      >
                        {sector.emoji && (
                          <span aria-hidden="true">{sector.emoji}</span>
                        )}
                        <span>{sector.label}</span>
                      </button>
                    );
                  })}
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
                className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-lg bg-white hover:bg-[#F8F9FA] text-[#1D3557] border border-[#1D3557]/30 hover:border-[#1D3557] text-sm sm:text-base font-semibold transition-colors whitespace-nowrap min-h-[44px]"
              >
                <Code2 className="w-4 h-4 text-[#457B9D]" aria-hidden="true" />
                <span>Cotizar web o app</span>
              </a>
            </div>
          </div>

          <div className="lg:col-span-5 flex">
            <figure className="relative w-full rounded-xl overflow-hidden border border-slate-200 bg-[#1B4332] min-h-[250px] lg:h-full">
              <ResilientImage
                src={heroRailroadImg}
                alt="Antigua estación del Ferrocarril de Antioquia en Cisneros"
                className="w-full h-full object-cover min-h-[250px] lg:h-full"
                fallbackLabel="Cisneros · Comercio y Turismo"
              />
              <div
                aria-hidden="true"
                className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent"
              />
              <figcaption className="absolute bottom-0 inset-x-0 p-5 text-white space-y-1">
                <p className="text-xs font-medium text-emerald-200">
                  Corredor del río Nus · Cisneros
                </p>
                <p className="font-display text-base font-bold leading-snug">
                  Todo el comercio local a un clic.
                </p>
              </figcaption>
            </figure>
          </div>
        </div>
      </div>
    </section>
  );
}
