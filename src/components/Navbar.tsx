import { useEffect, useState } from 'react';
import {
  Menu,
  X,
  LayoutDashboard,
  ArrowLeft,
  PackageCheck,
  Truck,
  Store,
  Compass,
  Briefcase,
  Code2,
  Award,
  ChevronRight,
  Shield,
  LogIn,
  UserCheck,
  LogOut,
  Map as MapIcon,
  MessageCircle,
  ShoppingBag,
} from 'lucide-react';
import type {
  BuyerRecord,
  CourierRecord,
  OwnerRecord,
} from '../data/directory';
import { AtenntoLogo } from './AtenntoLogo';
import { PWAInstallButton } from './PWAInstallButton';

const NAV_ITEMS = [
  { href: '#directorio', label: 'Directorio', icon: Store },
  { href: '#aquifue', label: 'Aquí Fue', icon: Compass },
  { href: '#servicios', label: 'Servicios', icon: Briefcase },
  { href: '#desarrollo', label: 'Desarrollo', icon: Code2 },
  { href: '#planes', label: 'Planes', icon: Award },
];

interface NavbarProps {
  currentOwner: OwnerRecord | null;
  currentCourier: CourierRecord | null;
  currentBuyer: BuyerRecord | null;
  isSuperadmin: boolean;
  hasActiveSession: boolean;
  activeSessionLabel?: string;
  currentView:
    | 'gateway_bienvenida'
    | 'directorio'
    | 'mapa_publico'
    | 'local'
    | 'panel'
    | 'seguimiento'
    | 'mi_cuenta'
    | 'mandadero'
    | 'superadmin_dashboard';
  activeOrderCode?: string;
  onOpenActiveOrder?: () => void;
  onOpenPublicMap: () => void;
  onNavigateAnchor: (href: string) => void;
  onOpenUniversalLogin: () => void;
  onOpenOnboarding: () => void;
  onOpenDashboard: () => void;
  onOpenCourierPortal: () => void;
  onOpenSuperadmin: () => void;
  onOpenBuyerAccount: () => void;
  onLogoutBuyer: () => void;
  onGlobalLogout: () => void;
  onBackToPublic: () => void;
  onMenuOpenChange?: (open: boolean) => void;
  onOpenCoco?: () => void;
  onOpenCarriel?: () => void;
  carrielCount?: number;
}

export function Navbar({
  currentOwner,
  currentCourier,
  currentBuyer,
  isSuperadmin,
  hasActiveSession,
  activeSessionLabel,
  currentView,
  activeOrderCode,
  onOpenActiveOrder,
  onOpenPublicMap,
  onNavigateAnchor,
  onOpenUniversalLogin,
  onOpenOnboarding,
  onOpenDashboard,
  onOpenCourierPortal,
  onOpenSuperadmin,
  onOpenBuyerAccount,
  onLogoutBuyer,
  onGlobalLogout,
  onBackToPublic,
  onMenuOpenChange,
  onOpenCoco,
  onOpenCarriel,
  carrielCount = 0,
}: NavbarProps) {
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    onMenuOpenChange?.(menuOpen);
  }, [menuOpen, onMenuOpenChange]);

  useEffect(() => {
    if (!menuOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMenuOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [menuOpen]);

  const handleAnchorClick = (href: string) => {
    setMenuOpen(false);
    onNavigateAnchor(href);
  };

  return (
    <>
      <header className="sticky top-0 z-40 w-full max-w-full bg-white/95 backdrop-blur-md border-b border-slate-200/80">
        <div className="w-full max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-2 min-w-0">
          {/* Izquierda: Botón hamburguesa Menú + Logo */}
          <div className="flex items-center gap-2 sm:gap-3.5 min-w-0 shrink-0">
            <button
              type="button"
              onClick={() => setMenuOpen(true)}
              aria-expanded={menuOpen}
              aria-controls="atennto-left-sidebar"
              aria-label="Abrir menú lateral"
              className="inline-flex items-center justify-center gap-2 px-2.5 sm:px-3 h-10 rounded-lg border border-slate-200 bg-[#F8F9FA] hover:bg-slate-100 text-[#1D3557] text-xs sm:text-sm font-semibold transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1D3557] shrink-0"
            >
              <Menu className="w-5 h-5 shrink-0" aria-hidden="true" />
              <span className="hidden sm:inline">Menú</span>
            </button>

            <a
              href="#inicio"
              onClick={(e) => {
                e.preventDefault();
                handleAnchorClick('#inicio');
              }}
              aria-label="ATENNTO — Ir al inicio"
              className="inline-flex items-center whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#6B1724] rounded"
            >
              <AtenntoLogo className="h-11 sm:h-12 w-auto" />
            </a>

            <button
              type="button"
              onClick={() => {
                setMenuOpen(false);
                onOpenPublicMap();
              }}
              aria-current={currentView === 'mapa_publico' ? 'page' : undefined}
              className={`hidden sm:inline-flex items-center justify-center gap-1.5 px-3 h-10 rounded-lg border text-xs sm:text-sm font-semibold transition-colors duration-150 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1B4332] ${
                currentView === 'mapa_publico'
                  ? 'bg-[#1B4332] text-white border-[#1B4332]'
                  : 'bg-[#F8F9FA] hover:bg-emerald-50 text-[#1D3557] hover:text-[#1B4332] border-slate-200 hover:border-[#1B4332]/30'
              }`}
            >
              <MapIcon className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Mapa</span>
            </button>
          </div>

          {/* Derecha: Tu Carriel en escritorio + Acceso Universal o Panel Activo */}
          <div className="flex items-center gap-1.5 sm:gap-2.5 min-w-0 shrink-0">
            {onOpenCarriel &&
              currentView !== 'panel' &&
              currentView !== 'mandadero' &&
              currentView !== 'superadmin_dashboard' && (
                <button
                  type="button"
                  onClick={onOpenCarriel}
                  aria-label={`Abrir Tu Carriel (${carrielCount} artículos)`}
                  className="hidden md:inline-flex items-center gap-2 px-3 py-2 text-xs sm:text-sm font-semibold text-[#6B1724] bg-[#FAF6F0] hover:bg-[#F3E9DC] border border-[#8C4A27]/30 rounded-lg transition-colors whitespace-nowrap min-h-[40px]"
                >
                  <ShoppingBag className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>Tu Carriel</span>
                  <span
                    className={`min-w-[20px] h-5 px-1.5 rounded-full text-[11px] font-mono font-bold tabular-nums inline-flex items-center justify-center ${
                      carrielCount > 0
                        ? 'bg-[#6B1724] text-white'
                        : 'bg-slate-200 text-slate-700'
                    }`}
                  >
                    {carrielCount}
                  </span>
                </button>
              )}

            {activeOrderCode &&
              onOpenActiveOrder &&
              currentView !== 'seguimiento' &&
              currentView !== 'superadmin_dashboard' && (
                <button
                  type="button"
                  onClick={onOpenActiveOrder}
                  className="hidden sm:inline-flex items-center gap-1.5 px-3 py-2 text-xs font-mono font-bold text-[#1B4332] bg-emerald-50 hover:bg-emerald-100 border border-[#1B4332]/30 rounded-lg transition-colors whitespace-nowrap min-h-[40px]"
                >
                  <PackageCheck className="w-4 h-4" aria-hidden="true" />
                  <span>Pedido {activeOrderCode}</span>
                </button>
              )}

            {isSuperadmin ? (
              currentView === 'superadmin_dashboard' ? (
                <button
                  type="button"
                  onClick={onBackToPublic}
                  className="inline-flex items-center justify-center gap-1.5 px-3 sm:px-4 py-2 text-xs sm:text-sm font-semibold text-[#1D3557] bg-[#F8F9FA] hover:bg-slate-200/70 border border-slate-300 rounded-lg transition-colors duration-150 whitespace-nowrap shrink-0 min-h-[40px]"
                >
                  <ArrowLeft className="w-4 h-4" aria-hidden="true" />
                  <span>Directorio Público</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onOpenSuperadmin}
                  className="inline-flex items-center justify-center gap-1.5 px-3 sm:px-4 py-2 text-xs sm:text-sm font-bold text-white bg-[#1D3557] hover:bg-[#162944] rounded-lg transition-colors duration-150 whitespace-nowrap shrink-0 min-h-[40px]"
                >
                  <Shield className="w-4 h-4" aria-hidden="true" />
                  <span className="hidden md:inline">
                    🛡️ Modo Director General / Superadmin ATENNTO
                  </span>
                  <span className="md:hidden">🛡️ Superadmin</span>
                </button>
              )
            ) : currentOwner ? (
              currentView === 'panel' ? (
                <button
                  type="button"
                  onClick={onBackToPublic}
                  className="inline-flex items-center justify-center gap-1.5 px-3 sm:px-4 py-2 text-xs sm:text-sm font-semibold text-[#1D3557] bg-[#F8F9FA] hover:bg-slate-200/70 border border-slate-300 rounded-lg transition-colors duration-150 whitespace-nowrap shrink-0 min-h-[40px]"
                >
                  <ArrowLeft className="w-4 h-4" aria-hidden="true" />
                  <span>Portal Público</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onOpenDashboard}
                  className="inline-flex items-center justify-center gap-1.5 px-3 sm:px-4 py-2 text-xs sm:text-sm font-semibold text-white bg-[#1B4332] hover:bg-[#2D6A4F] rounded-lg transition-colors duration-150 whitespace-nowrap shrink-0 min-h-[40px]"
                >
                  <LayoutDashboard className="w-4 h-4" aria-hidden="true" />
                  <span>Mi Panel</span>
                </button>
              )
            ) : currentCourier ? (
              currentView === 'mandadero' ? (
                <button
                  type="button"
                  onClick={onBackToPublic}
                  className="inline-flex items-center justify-center gap-1.5 px-3 sm:px-4 py-2 text-xs sm:text-sm font-semibold text-[#1D3557] bg-[#F8F9FA] hover:bg-slate-200/70 border border-slate-300 rounded-lg transition-colors duration-150 whitespace-nowrap shrink-0 min-h-[40px]"
                >
                  <ArrowLeft className="w-4 h-4" aria-hidden="true" />
                  <span>Portal Público</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onOpenCourierPortal}
                  className="inline-flex items-center justify-center gap-1.5 px-3 sm:px-4 py-2 text-xs sm:text-sm font-semibold text-white bg-[#1B4332] hover:bg-[#2D6A4F] rounded-lg transition-colors duration-150 whitespace-nowrap shrink-0 min-h-[40px]"
                >
                  <Truck className="w-4 h-4" aria-hidden="true" />
                  <span>Panel Mandadero</span>
                </button>
              )
            ) : currentBuyer ? (
              currentView === 'mi_cuenta' ? (
                <button
                  type="button"
                  onClick={onBackToPublic}
                  className="inline-flex items-center justify-center gap-1.5 px-3 sm:px-4 py-2 text-xs sm:text-sm font-semibold text-[#1D3557] bg-[#F8F9FA] hover:bg-slate-200/70 border border-slate-300 rounded-lg transition-colors duration-150 whitespace-nowrap shrink-0 min-h-[40px]"
                >
                  <ArrowLeft className="w-4 h-4" aria-hidden="true" />
                  <span>Portal Público</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onOpenBuyerAccount}
                  className="inline-flex items-center justify-center gap-1.5 px-3 sm:px-4 py-2 text-xs sm:text-sm font-semibold text-white bg-[#1D3557] hover:bg-[#162944] rounded-lg transition-colors duration-150 whitespace-nowrap shrink-0 min-h-[40px]"
                >
                  <UserCheck className="w-4 h-4" aria-hidden="true" />
                  <span>Mi Cuenta · {currentBuyer.nombre.split(' ')[0]}</span>
                </button>
              )
            ) : (
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={onOpenOnboarding}
                  className="hidden md:inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs sm:text-sm font-semibold text-[#1B4332] bg-emerald-50 hover:bg-emerald-100 border border-[#1B4332]/25 rounded-lg transition-colors duration-150 whitespace-nowrap shrink-0 min-h-[40px]"
                >
                  <Store className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>Hazte vecino ATENNTO</span>
                </button>
                <button
                  type="button"
                  onClick={onOpenUniversalLogin}
                  className="inline-flex items-center justify-center gap-2 px-3 sm:px-4 py-2 text-xs sm:text-sm font-semibold text-white bg-[#6B1724] hover:bg-[#58121D] rounded-lg transition-colors duration-150 whitespace-nowrap shrink-0 min-h-[40px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#6B1724]"
                >
                  <LogIn className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span className="hidden sm:inline">Iniciar Sesión / Mi Cuenta</span>
                  <span className="sm:hidden">Ingresar</span>
                </button>
              </div>
            )}

            {hasActiveSession && (
              <button
                type="button"
                onClick={onGlobalLogout}
                title="Cerrar sesión y volver a la selección de perfil"
                className="inline-flex items-center justify-center gap-1.5 px-2.5 sm:px-3.5 py-2 text-xs sm:text-sm font-semibold text-[#6B1724] bg-white hover:bg-rose-50 border border-slate-300 rounded-lg transition-colors duration-150 whitespace-nowrap shrink-0 min-h-[40px]"
              >
                <LogOut className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span className="hidden md:inline">Cerrar Sesión</span>
                <span className="md:hidden">Salir</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Sidebar lateral slide-over oculto por defecto en todos los dispositivos */}
      <div
        id="atennto-left-sidebar"
        role="dialog"
        aria-modal="true"
        aria-hidden={!menuOpen}
        aria-label="Menú lateral de navegación"
        className={`fixed inset-0 z-50 flex transition-opacity duration-200 ${
          menuOpen
            ? 'opacity-100 pointer-events-auto'
            : 'opacity-0 pointer-events-none'
        }`}
      >
        <aside
          className={`relative z-10 w-72 sm:w-80 max-w-[85vw] h-full bg-white border-r border-slate-200 shadow-2xl flex flex-col transform transition-transform duration-300 ease-out ${
            menuOpen ? 'translate-x-0' : '-translate-x-full'
          }`}
        >
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
            <div>
              <AtenntoLogo className="h-11 w-auto" />
              <p className="text-[11px] font-medium text-slate-500 mt-1">
                Cisneros y Nordeste · Ecosistema ATENNTO
              </p>
            </div>
            <button
              type="button"
              onClick={() => setMenuOpen(false)}
              tabIndex={menuOpen ? 0 : -1}
              aria-label="Cerrar menú lateral"
              className="inline-flex items-center justify-center w-9 h-9 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100 transition-colors"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>

          <nav
            aria-label="Secciones del portal"
            className="flex-1 overflow-y-auto px-3.5 py-4 space-y-1.5"
          >
            <p className="px-3 pb-1 text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Secciones
            </p>

            <button
              type="button"
              tabIndex={menuOpen ? 0 : -1}
              onClick={() => {
                setMenuOpen(false);
                onOpenPublicMap();
              }}
              className={`w-full group flex items-center justify-between px-3 py-2.5 rounded-xl text-sm font-semibold transition-colors min-h-[44px] ${
                currentView === 'mapa_publico'
                  ? 'bg-[#1B4332] text-white'
                  : 'text-[#1D3557] hover:bg-[#F8F9FA] hover:text-[#1B4332]'
              }`}
            >
              <span className="inline-flex items-center gap-3">
                <span
                  className={`w-8 h-8 rounded-lg inline-flex items-center justify-center transition-colors ${
                    currentView === 'mapa_publico'
                      ? 'bg-white/15 text-white'
                      : 'bg-emerald-50 text-[#1B4332] group-hover:bg-[#1B4332]/15'
                  }`}
                >
                  <MapIcon className="w-4 h-4" aria-hidden="true" />
                </span>
                <span>Mapa de Cisneros</span>
              </span>
              <ChevronRight
                className={`w-4 h-4 transition-colors ${
                  currentView === 'mapa_publico'
                    ? 'text-white/80'
                    : 'text-slate-300 group-hover:text-[#1B4332]'
                }`}
                aria-hidden="true"
              />
            </button>

            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              return (
                <a
                  key={item.href}
                  href={item.href}
                  tabIndex={menuOpen ? 0 : -1}
                  onClick={(e) => {
                    e.preventDefault();
                    handleAnchorClick(item.href);
                  }}
                  className="group flex items-center justify-between px-3 py-2.5 rounded-xl text-sm font-semibold text-[#1D3557] hover:bg-[#F8F9FA] hover:text-[#6B1724] transition-colors min-h-[44px]"
                >
                  <span className="inline-flex items-center gap-3">
                    <span className="w-8 h-8 rounded-lg bg-slate-100 group-hover:bg-[#6B1724]/10 text-[#1D3557] group-hover:text-[#6B1724] inline-flex items-center justify-center transition-colors">
                      <Icon className="w-4 h-4" aria-hidden="true" />
                    </span>
                    <span>{item.label}</span>
                  </span>
                  <ChevronRight
                    className="w-4 h-4 text-slate-300 group-hover:text-[#6B1724] transition-colors"
                    aria-hidden="true"
                  />
                </a>
              );
            })}

            <div className="pt-4 mt-3 border-t border-slate-100 space-y-2">
              <p className="px-3 pb-0.5 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Pedidos y Accesos
              </p>

              {currentCourier && (
                <button
                  type="button"
                  tabIndex={menuOpen ? 0 : -1}
                  onClick={() => {
                    setMenuOpen(false);
                    onOpenCourierPortal();
                  }}
                  className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl text-left text-sm font-semibold border transition-colors min-h-[46px] ${
                    currentView === 'mandadero'
                      ? 'bg-[#1B4332] text-white border-[#1B4332]'
                      : 'bg-emerald-50/70 text-[#1B4332] border-[#1B4332]/25 hover:bg-emerald-100/70'
                  }`}
                >
                  <span className="inline-flex items-center gap-2.5 min-w-0">
                    <Truck className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span className="leading-snug">
                      Mi Panel Mandadero · Aquí Fue
                    </span>
                  </span>
                  <ChevronRight className="w-4 h-4 shrink-0" aria-hidden="true" />
                </button>
              )}

              {activeOrderCode &&
                onOpenActiveOrder &&
                currentView !== 'seguimiento' && (
                  <button
                    type="button"
                    tabIndex={menuOpen ? 0 : -1}
                    onClick={() => {
                      setMenuOpen(false);
                      onOpenActiveOrder();
                    }}
                    className="w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl text-sm font-mono font-bold text-[#1D3557] bg-[#F8F9FA] hover:bg-slate-100 border border-slate-200 transition-colors min-h-[44px]"
                  >
                    <span className="inline-flex items-center gap-2.5">
                      <PackageCheck
                        className="w-4 h-4 text-[#1B4332]"
                        aria-hidden="true"
                      />
                      <span>Seguir pedido {activeOrderCode}</span>
                    </span>
                    <ChevronRight
                      className="w-4 h-4 text-slate-400"
                      aria-hidden="true"
                    />
                  </button>
                )}

              {onOpenCarriel && (
                <button
                  type="button"
                  tabIndex={menuOpen ? 0 : -1}
                  onClick={() => {
                    setMenuOpen(false);
                    onOpenCarriel();
                  }}
                  className="w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl text-left text-sm font-semibold text-[#6B1724] bg-[#FAF6F0] hover:bg-[#F3E9DC] border border-[#8C4A27]/30 transition-colors min-h-[44px]"
                >
                  <span className="inline-flex items-center gap-2.5 min-w-0">
                    <ShoppingBag className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>Abrir Tu Carriel Montañero</span>
                  </span>
                  <ChevronRight className="w-4 h-4 shrink-0" aria-hidden="true" />
                </button>
              )}

              {onOpenCoco && (
                <button
                  type="button"
                  tabIndex={menuOpen ? 0 : -1}
                  onClick={() => {
                    setMenuOpen(false);
                    onOpenCoco();
                  }}
                  className="w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl text-left text-sm font-semibold text-[#1D3557] bg-[#F8F9FA] hover:bg-slate-100 border border-slate-200 transition-colors min-h-[44px]"
                >
                  <span className="inline-flex items-center gap-2.5 min-w-0">
                    <MessageCircle
                      className="w-4 h-4 text-[#6B1724] shrink-0"
                      aria-hidden="true"
                    />
                    <span>Preguntar a COCO · Guía Local</span>
                  </span>
                  <ChevronRight className="w-4 h-4 shrink-0" aria-hidden="true" />
                </button>
              )}
            </div>
          </nav>

          <div className="p-4 border-t border-slate-200 bg-[#F8F9FA] space-y-2">
            {isSuperadmin ? (
              <button
                type="button"
                tabIndex={menuOpen ? 0 : -1}
                onClick={() => {
                  setMenuOpen(false);
                  onOpenSuperadmin();
                }}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs sm:text-sm font-bold text-white bg-[#1D3557] hover:bg-[#162944] rounded-lg min-h-[44px]"
              >
                <Shield className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Torre de Control Superadmin</span>
              </button>
            ) : currentOwner ? (
              currentView === 'panel' ? (
                <button
                  type="button"
                  tabIndex={menuOpen ? 0 : -1}
                  onClick={() => {
                    setMenuOpen(false);
                    onBackToPublic();
                  }}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-[#1D3557] bg-white hover:bg-slate-100 border border-slate-300 rounded-lg min-h-[44px]"
                >
                  <ArrowLeft className="w-4 h-4" aria-hidden="true" />
                  <span>Volver al Portal Público</span>
                </button>
              ) : (
                <button
                  type="button"
                  tabIndex={menuOpen ? 0 : -1}
                  onClick={() => {
                    setMenuOpen(false);
                    onOpenDashboard();
                  }}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-[#1B4332] hover:bg-[#2D6A4F] rounded-lg min-h-[44px]"
                >
                  <LayoutDashboard className="w-4 h-4" aria-hidden="true" />
                  <span>Mi Panel de Comerciante</span>
                </button>
              )
            ) : currentBuyer ? (
              <div className="space-y-2">
                {currentView === 'mi_cuenta' ? (
                  <button
                    type="button"
                    tabIndex={menuOpen ? 0 : -1}
                    onClick={() => {
                      setMenuOpen(false);
                      onBackToPublic();
                    }}
                    className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-[#1D3557] bg-[#F8F9FA] border border-slate-300 rounded-lg min-h-[44px]"
                  >
                    <ArrowLeft className="w-4 h-4" aria-hidden="true" />
                    <span>Volver al Portal Público</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    tabIndex={menuOpen ? 0 : -1}
                    onClick={() => {
                      setMenuOpen(false);
                      onOpenBuyerAccount();
                    }}
                    className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-[#1D3557] hover:bg-[#162944] rounded-lg min-h-[44px]"
                  >
                    <UserCheck className="w-4 h-4" aria-hidden="true" />
                    <span>Mi Cuenta · {currentBuyer.nombre.split(' ')[0]}</span>
                  </button>
                )}
              </div>
            ) : (
              <>
                <button
                  type="button"
                  tabIndex={menuOpen ? 0 : -1}
                  onClick={() => {
                    setMenuOpen(false);
                    onOpenUniversalLogin();
                  }}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-[#6B1724] hover:bg-[#58121D] rounded-lg transition-colors min-h-[44px]"
                >
                  <LogIn className="w-4 h-4" aria-hidden="true" />
                  <span>Iniciar Sesión / Mi Cuenta</span>
                </button>
                <button
                  type="button"
                  tabIndex={menuOpen ? 0 : -1}
                  onClick={() => {
                    setMenuOpen(false);
                    onOpenOnboarding();
                  }}
                  className="w-full inline-flex items-center justify-center px-4 py-2 text-xs font-semibold text-[#1D3557] bg-white hover:bg-slate-100 border border-slate-300 rounded-lg transition-colors min-h-[38px]"
                >
                  Registrar mi comercio gratis
                </button>
              </>
            )}

            <PWAInstallButton
              variant="sidebar"
              onActionComplete={() => setMenuOpen(false)}
            />

            {hasActiveSession && (
              <div className="pt-2 border-t border-slate-200/80 space-y-1.5">
                {activeSessionLabel && (
                  <p className="text-[11px] font-medium text-slate-500 text-center truncate px-1">
                    Perfil activo: {activeSessionLabel}
                  </p>
                )}
                <button
                  type="button"
                  tabIndex={menuOpen ? 0 : -1}
                  onClick={() => {
                    setMenuOpen(false);
                    onGlobalLogout();
                    if (currentBuyer) {
                      onLogoutBuyer();
                    }
                  }}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold text-[#6B1724] bg-white hover:bg-rose-50 border border-slate-300 rounded-lg transition-colors min-h-[40px]"
                >
                  <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Cerrar Sesión (Cambiar perfil)</span>
                </button>
              </div>
            )}
          </div>
        </aside>

        {/* Backdrop que oscurece el fondo y cierra el sidebar al hacer clic */}
        <div
          className="flex-1 bg-black/40 backdrop-blur-[1px]"
          onClick={() => setMenuOpen(false)}
          aria-hidden="true"
        />
      </div>
    </>
  );
}
