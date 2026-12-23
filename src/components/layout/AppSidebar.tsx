import { KeyRound, LogOut } from 'lucide-react';
import type { ComponentType } from 'react';
import { NavLink, resolvePath, useLocation, useResolvedPath } from 'react-router-dom';
import { LogoGigantes } from '../brand/LogoGigantes';
import { Button } from '../ui/Button';
import { panelSkin } from '../ui/panelSkin';

const FOOTER_ACTION_CLASS = 'min-h-11 w-full justify-start gap-2 text-sm text-text-muted hover:text-critical';

interface NavItem<TView extends string> {
  id: TView;
  icon: ComponentType<{ className?: string }>;
  label: string;
}

interface AppSidebarProps<TView extends string> {
  navItems: NavItem<TView>[];
  sidebarOpen: boolean;
  getItemHref: (view: TView) => string;
  onCloseSidebar: () => void;
  onLogout: () => void;
  onChangePassword?: () => void;
  authorBrand: string;
}

export function AppSidebar<TView extends string>({
  navItems,
  sidebarOpen,
  getItemHref,
  onCloseSidebar,
  onLogout,
  onChangePassword,
  authorBrand,
}: AppSidebarProps<TView>) {
  const { pathname } = useLocation();
  const routeBase = useResolvedPath('.');
  const currentPath = pathname.toLowerCase();
  const activeIndex = navItems.findIndex((item) => {
    const target = resolvePath(getItemHref(item.id), routeBase.pathname).pathname.toLowerCase();
    // NavLink sin end: coincidencia exacta o prefijo con frontera de segmento, sin distinguir mayúsculas.
    const boundary = target !== '/' && target.endsWith('/') ? target.length - 1 : target.length;
    return currentPath === target || (currentPath.startsWith(target) && currentPath.charAt(boundary) === '/');
  });
  // Cada enlace mide 44 px y cada separación 8 px; no se mide el DOM.
  const indicatorOffset = Math.max(0, activeIndex) * 52;
  return (
    <>
      <Button
        variant="plain"
        size="bare"
        type="button"
        aria-label="Cerrar menu"
        onClick={onCloseSidebar}
        className={`fixed inset-0 z-30 bg-scrim/70 backdrop-blur-sm transition-opacity lg:hidden ${
          sidebarOpen ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
        }`}
      />
      <aside className={`fixed inset-y-0 left-0 z-40 w-[86vw] max-w-72 flex flex-col max-lg:rounded-none max-lg:border-0 max-lg:border-r max-lg:border-border max-lg:bg-surface max-lg:shadow-none transform transition-transform duration-300 lg:translate-x-0 lg:static lg:w-72 lg:shrink-0 lg:m-4 lg:h-[calc(100dvh-2rem)] ${panelSkin.glass} ${sidebarOpen ? 'translate-x-0' : '-translate-x-full'}`}>
        <div className="px-6 py-6 sm:px-8 sm:py-8 flex flex-col items-start gap-2">
          <LogoGigantes className="block w-44 sm:w-48 max-w-full h-auto" />
          <p className="text-xs font-medium tracking-wide text-text-subtle">Mesa IT</p>
        </div>
        <nav className="min-h-0 flex-1 overflow-y-auto px-4 sm:px-6 pb-4">
          <div className="relative isolate flex flex-col gap-[8px]">
            <div
              aria-hidden="true"
              className="nav-active-indicator pointer-events-none absolute inset-x-0 top-0 h-[44px] rounded-(--radius-control) border border-brand/25 bg-brand-soft"
              style={{ transform: `translateY(${indicatorOffset}px)`, opacity: activeIndex < 0 ? 0 : 1 }}
            />
            {navItems.map((item) => (
              <NavLink
                key={item.id}
                to={getItemHref(item.id)}
                onClick={onCloseSidebar}
                className={({ isActive }) =>
                  `relative z-10 h-[44px] w-full min-w-0 shrink-0 flex items-center gap-4 px-4 sm:px-5 rounded-(--radius-control) text-sm font-medium transition-colors ${
                    isActive
                      ? 'text-brand-text before:absolute before:inset-y-2 before:left-0 before:w-[3px] before:rounded-full before:bg-brand'
                      : 'text-text-muted hover:bg-surface-hover'
                  }`
                }
              >
                <item.icon className="w-5 h-5 shrink-0" />
                <span className="min-w-0 truncate">{item.label}</span>
              </NavLink>
            ))}
          </div>
        </nav>
        <div className="px-6 py-6 sm:p-8 border-t border-border">
          <p className="mb-4 text-xs font-medium text-text-subtle break-words">
            {authorBrand}
          </p>
          <div className="flex flex-col gap-1">
            {onChangePassword && (
              <Button variant="plain" size="bare" onClick={onChangePassword} className={FOOTER_ACTION_CLASS}>
                <KeyRound size={14} aria-hidden="true" /> Cambiar contraseña
              </Button>
            )}
            <Button variant="plain" size="bare" onClick={onLogout} className={FOOTER_ACTION_CLASS}>
              <LogOut size={14} aria-hidden="true" /> Cerrar sesión
            </Button>
          </div>
        </div>
      </aside>
    </>
  );
}
