import {
  Home,
  Map as MapIcon,
  ShoppingBag,
  MessageCircle,
  User,
} from 'lucide-react';

export type MobileTabId = 'inicio' | 'mapa' | 'carriel' | 'coco' | 'cuenta';

interface MobileBottomTabBarProps {
  activeTab: MobileTabId;
  carrielCount: number;
  hasActiveSession: boolean;
  onSelectInicio: () => void;
  onSelectMapa: () => void;
  onSelectCarriel: () => void;
  onSelectCoco: () => void;
  onSelectCuenta: () => void;
}

export function MobileBottomTabBar({
  activeTab,
  carrielCount,
  hasActiveSession,
  onSelectInicio,
  onSelectMapa,
  onSelectCarriel,
  onSelectCoco,
  onSelectCuenta,
}: MobileBottomTabBarProps) {
  const items: Array<{
    id: MobileTabId;
    label: string;
    icon: typeof Home;
    badge?: number;
    accentDot?: boolean;
    onClick: () => void;
  }> = [
    {
      id: 'inicio',
      label: 'Inicio',
      icon: Home,
      onClick: onSelectInicio,
    },
    {
      id: 'mapa',
      label: 'Mapa',
      icon: MapIcon,
      onClick: onSelectMapa,
    },
    {
      id: 'carriel',
      label: 'Carriel',
      icon: ShoppingBag,
      badge: carrielCount,
      onClick: onSelectCarriel,
    },
    {
      id: 'coco',
      label: 'COCO',
      icon: MessageCircle,
      onClick: onSelectCoco,
    },
    {
      id: 'cuenta',
      label: hasActiveSession ? 'Mi cuenta' : 'Cuenta',
      icon: User,
      accentDot: hasActiveSession,
      onClick: onSelectCuenta,
    },
  ];

  return (
    <nav
      aria-label="Navegación principal móvil"
      className="md:hidden fixed bottom-0 inset-x-0 z-50 bg-white/95 backdrop-blur-md border-t border-slate-200/90 shadow-[0_-2px_12px_rgba(15,23,42,0.06)] pb-[env(safe-area-inset-bottom)]"
    >
      <div className="grid grid-cols-5 h-16 max-w-lg mx-auto">
        {items.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={item.onClick}
              aria-current={isActive ? 'page' : undefined}
              className={`relative flex flex-col items-center justify-center gap-0.5 px-1 min-h-[56px] transition-colors focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#6B1724] ${
                isActive
                  ? 'text-[#6B1724]'
                  : 'text-slate-500 hover:text-[#1D3557]'
              }`}
            >
              {isActive && (
                <span
                  aria-hidden="true"
                  className="absolute top-0 inset-x-3 h-0.5 rounded-b-full bg-[#6B1724]"
                />
              )}
              <span className="relative inline-flex items-center justify-center">
                <Icon
                  className={`w-5 h-5 ${isActive ? 'stroke-[2.25]' : 'stroke-[1.9]'}`}
                  aria-hidden="true"
                />
                {typeof item.badge === 'number' && item.badge > 0 && (
                  <span
                    aria-label={`${item.badge} artículos en el Carriel`}
                    className="absolute -top-1.5 -right-2.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[#6B1724] text-white text-[10px] font-mono font-bold tabular-nums inline-flex items-center justify-center shadow-xs"
                  >
                    {item.badge > 99 ? '99+' : item.badge}
                  </span>
                )}
                {item.accentDot && (
                  <span
                    aria-hidden="true"
                    className="absolute -top-0.5 -right-1 w-2 h-2 rounded-full bg-[#059669] ring-2 ring-white"
                  />
                )}
              </span>
              <span className="text-[11px] font-semibold leading-none tracking-tight truncate max-w-full">
                {item.label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
