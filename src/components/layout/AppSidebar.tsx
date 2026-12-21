import { LogOut } from 'lucide-react';
import type { ComponentType } from 'react';
import { NavLink } from 'react-router-dom';
import { LogoGigantes } from '../brand/LogoGigantes';
import { Button } from '../ui/Button';
import { panelSkin } from '../ui/panelSkin';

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
  authorBrand: string;
}

export function AppSidebar<TView extends string>({
  navItems,
  sidebarOpen,
  getItemHref,
  onCloseSidebar,
  onLogout,
  authorBrand,
}: AppSidebarProps<TView>) {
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
        <nav className="min-h-0 flex-1 overflow-y-auto px-4 sm:px-6 pb-4 space-y-2">
          {navItems.map((item) => (
            <NavLink
              key={item.id}
              to={getItemHref(item.id)}
              onClick={onCloseSidebar}
              className={({ isActive }) =>
                `relative w-full min-w-0 flex items-center gap-4 px-4 py-3 sm:px-5 rounded-(--radius-control) text-sm font-medium transition-colors ${
                  isActive
                    ? 'bg-brand-soft text-brand-text before:absolute before:inset-y-2 before:left-0 before:w-[3px] before:rounded-full before:bg-brand'
                    : 'text-text-muted hover:bg-surface-hover'
                }`
              }
            >
              <item.icon className="w-5 h-5 shrink-0" />
              <span className="min-w-0 truncate">{item.label}</span>
            </NavLink>
          ))}
        </nav>
        <div className="px-6 py-6 sm:p-8 border-t border-border">
          <p className="mb-4 text-xs font-medium text-text-subtle break-words">
            {authorBrand}
          </p>
          <Button variant="plain" size="bare" onClick={onLogout} className="flex items-center gap-2 text-sm font-medium text-text-muted hover:text-critical">
            <LogOut size={14} /> Cerrar sesión
          </Button>
        </div>
      </aside>
    </>
  );
}
