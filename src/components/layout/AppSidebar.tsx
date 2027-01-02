import { KeyRound, LogOut, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { ComponentType } from 'react';
import { NavLink, resolvePath, useLocation, useResolvedPath } from 'react-router-dom';
import { LogoGigantes } from '../brand/LogoGigantes';
import { Button } from '../ui/Button';
import { panelSkin } from '../ui/panelSkin';
import { ModalDialog } from '../ui/ModalDialog';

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
  const [mobile, setMobile] = useState(() => window.matchMedia('(max-width: 1023px)').matches);
  useEffect(() => {
    const media = window.matchMedia('(max-width: 1023px)');
    const update = () => {
      setMobile(media.matches);
      if (!media.matches) onCloseSidebar();
    };
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, [onCloseSidebar]);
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
  const content = (
    <aside
      className={`h-full min-h-0 w-full flex flex-col overflow-y-auto lg:overflow-hidden max-lg:rounded-none max-lg:border-0 max-lg:border-r max-lg:border-border max-lg:bg-surface max-lg:shadow-none lg:w-72 lg:shrink-0 lg:m-4 lg:h-[calc(100dvh-2rem)] ${panelSkin.glass}`}
    >
      <div className="relative shrink-0 px-6 py-6 sm:px-8 sm:py-8 flex flex-col items-start gap-2">
        <LogoGigantes className="block w-44 sm:w-48 max-w-full h-auto" />
        <p className="text-xs font-medium tracking-wide text-text-subtle">Mesa IT</p>
        {mobile && (
          <Button size="icon" className="absolute right-3 top-3" aria-label="Cerrar menú" onClick={onCloseSidebar}>
            <X size={20} aria-hidden="true" />
          </Button>
        )}
      </div>
      <nav
        id="primary-navigation"
        aria-label="Navegación principal"
        className="min-h-0 flex-none lg:flex-1 lg:overflow-y-auto px-4 sm:px-6 pb-4"
      >
        <div className="relative isolate flex flex-col gap-[8px]">
          <div
            aria-hidden="true"
            className="nav-active-indicator pointer-events-none absolute inset-x-0 top-0 h-[44px] rounded-(--radius-control) border border-brand/25 bg-brand-soft"
            style={{ transform: `translateY(${indicatorOffset}px)`, opacity: activeIndex < 0 ? 0 : 1 }}
          />
          {navItems.map((item, index) => (
            <NavLink
              key={item.id}
              to={getItemHref(item.id)}
              onClick={onCloseSidebar}
              data-autofocus={mobile && index === activeIndex ? true : undefined}
              className={({ isActive }) =>
                `relative z-10 h-[44px] w-full min-w-0 shrink-0 flex items-center gap-4 px-4 sm:px-5 rounded-(--radius-control) text-sm font-medium transition-colors ${
                  isActive
                    ? 'text-brand-text before:absolute before:inset-y-2 before:left-0 before:w-[3px] before:rounded-full before:bg-brand'
                    : 'text-text-muted hover:bg-surface-hover'
                }`
              }
            >
              <item.icon aria-hidden="true" className="w-5 h-5 shrink-0" />
              <span className="min-w-0 truncate">{item.label}</span>
            </NavLink>
          ))}
        </div>
      </nav>
      <div className="shrink-0 px-6 py-6 sm:p-8 border-t border-border">
        <p className="mb-4 text-xs font-medium text-text-subtle break-words">{authorBrand}</p>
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
  );
  return mobile ? (
    <ModalDialog
      open={sidebarOpen}
      onClose={onCloseSidebar}
      aria-label="Menú principal"
      overlayClassName="!p-0 !items-stretch !justify-start"
      className="!max-h-dvh h-dvh w-[86vw] max-w-72"
    >
      {content}
    </ModalDialog>
  ) : (
    content
  );
}
