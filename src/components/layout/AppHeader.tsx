import { Bell, BellOff, Menu, Moon, Search, Sun } from 'lucide-react';
import { Button } from '../ui/Button';
import { Input } from '../ui/Input';
import { panelSkin } from '../ui/panelSkin';
import type { PushNotificationStatus } from '../../hooks/usePushNotifications';

type ThemeMode = 'light' | 'dark';

interface SessionUserLike {
  rol?: string;
  nombre?: string;
}

interface AppHeaderProps {
  searchTerm: string;
  onSearchChange: (value: string) => void;
  onOpenSidebar: () => void;
  sidebarOpen?: boolean;
  theme: ThemeMode;
  onToggleTheme: () => void;
  backendConnected: boolean;
  isSyncing: boolean;
  lastSync: string | null;
  sessionUser: SessionUserLike | null;
  authorBrand: string;
  pushStatus: PushNotificationStatus;
  onTogglePushNotifications: () => void;
}

const ICON_BUTTON = 'min-h-11 min-w-11';

interface SearchBoxProps {
  value: string;
  onChange: (value: string) => void;
  className: string;
}

function SearchBox({ value, onChange, className }: SearchBoxProps) {
  return (
    <div className={`relative w-full ${className}`}>
      <Search aria-hidden="true" className="absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-text-subtle" />
      <Input
        variant="filter"
        type="text"
        aria-label="Buscar en la vista actual"
        placeholder="Buscar..."
        className="w-full bg-surface-sunken py-3 pl-11 pr-4 font-medium"
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
    </div>
  );
}

interface ConnectionPillProps {
  connected: boolean;
  isSyncing: boolean;
  lastSync: string | null;
}

function ConnectionPill({ connected, isSyncing, lastSync }: ConnectionPillProps) {
  const tone = connected ? 'bg-ok-soft text-ok' : 'bg-warning-soft text-warning';
  return (
    <div
      className={`flex max-w-full flex-wrap items-center gap-2 rounded-(--radius-control) border border-border px-3 py-2 text-xs font-medium ${tone}`}
    >
      <span>{connected ? 'Conectado' : 'Sin conexión'}</span>
      {isSyncing && <span className="text-text-subtle">Sincronizando...</span>}
      {!isSyncing && lastSync && connected && <span className="hidden text-text-subtle sm:inline">({lastSync})</span>}
    </div>
  );
}

export function AppHeader({
  searchTerm,
  onSearchChange,
  onOpenSidebar,
  sidebarOpen = false,
  theme,
  onToggleTheme,
  backendConnected,
  isSyncing,
  lastSync,
  sessionUser,
  authorBrand,
  pushStatus,
  onTogglePushNotifications,
}: AppHeaderProps) {
  const pushEnabled = pushStatus === 'enabled';
  const pushBlocked = pushStatus === 'denied' || pushStatus === 'unsupported';
  const pushTitle = pushEnabled
    ? 'Desactivar notificaciones push'
    : pushBlocked
      ? 'Las notificaciones no están disponibles en este navegador'
      : 'Activar notificaciones push';
  return (
    <header className={`${panelSkin.glass} relative z-20 m-3 mb-0 shrink-0 px-3 py-2 sm:m-4 sm:mb-0 sm:px-4`}>
      <div className="grid min-w-0 grid-cols-[auto_minmax(0,1fr)_auto_auto_auto] items-center gap-x-2 gap-y-3 sm:gap-x-4 lg:grid-cols-[minmax(6rem,1fr)_auto_auto_minmax(0,auto)_auto]">
        <Button
          size="icon"
          className={`col-start-1 row-start-1 lg:hidden ${ICON_BUTTON}`}
          onClick={onOpenSidebar}
          aria-label="Abrir menú"
          aria-expanded={sidebarOpen}
          aria-haspopup="dialog"
          aria-controls={sidebarOpen ? 'primary-navigation' : undefined}
        >
          <Menu aria-hidden="true" />
        </Button>
        <SearchBox
          value={searchTerm}
          onChange={onSearchChange}
          className="col-start-2 row-start-1 hidden max-w-md md:block lg:col-start-1"
        />
        <Button
          size="icon"
          className={`col-start-3 row-start-1 lg:col-start-2 ${ICON_BUTTON}`}
          onClick={onToggleTheme}
          title={theme === 'dark' ? 'Cambiar a tema claro' : 'Cambiar a tema oscuro'}
          aria-label={theme === 'dark' ? 'Cambiar a tema claro' : 'Cambiar a tema oscuro'}
        >
          {theme === 'dark' ? <Sun size={16} aria-hidden="true" /> : <Moon size={16} aria-hidden="true" />}
        </Button>
        <Button
          size="icon"
          className={`col-start-4 row-start-1 lg:col-start-3 ${ICON_BUTTON} ${pushEnabled ? 'text-brand-text hover:text-brand-strong' : ''}`}
          onClick={onTogglePushNotifications}
          disabled={pushStatus === 'loading' || pushBlocked}
          title={pushTitle}
          aria-label={pushTitle}
        >
          {pushEnabled ? <Bell size={16} aria-hidden="true" /> : <BellOff size={16} aria-hidden="true" />}
        </Button>
        <div className="col-span-full row-start-3 flex min-w-0 flex-wrap items-center justify-between gap-3 md:row-start-2 lg:col-span-1 lg:col-start-4 lg:row-start-1 lg:justify-end">
          <ConnectionPill connected={backendConnected} isSyncing={isSyncing} lastSync={lastSync} />
          <div className="ml-auto min-w-0 max-w-full text-right wrap-anywhere sm:max-w-64">
            <p className="text-xs font-medium text-text-subtle">{sessionUser?.rol || 'sin rol'}</p>
            <p className="text-sm font-semibold text-text">{sessionUser?.nombre || 'Invitado'}</p>
            <p className="text-xs font-medium text-text-subtle">{authorBrand}</p>
          </div>
        </div>
        <div className="col-start-5 row-start-1 flex size-11 shrink-0 items-center justify-center rounded-full border border-border bg-brand-soft text-sm font-semibold text-brand-text sm:size-12">
          {sessionUser?.nombre?.slice(0, 2).toUpperCase() || 'IT'}
        </div>
        <SearchBox value={searchTerm} onChange={onSearchChange} className="col-span-full row-start-2 md:hidden" />
      </div>
    </header>
  );
}
