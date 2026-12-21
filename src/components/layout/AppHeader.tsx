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

const ICON_BUTTON = 'min-h-11 min-w-11 bg-surface rounded-(--radius-control) text-text-muted transition-colors hover:bg-surface-hover hover:text-text';

interface SearchBoxProps {
  value: string;
  onChange: (value: string) => void;
  className: string;
}

function SearchBox({ value, onChange, className }: SearchBoxProps) {
  return (
    <div className={`relative w-full ${className}`}>
      <Search className="absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-text-subtle" />
      <Input
        variant="plain"
        type="text"
        placeholder="Buscar..."
        className="w-full rounded-(--radius-control) border border-border bg-surface-sunken py-3 pl-11 pr-4 text-sm font-medium text-text outline-none"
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
    <div className={`flex items-center gap-2 rounded-(--radius-control) border border-border px-3 py-2 text-xs font-medium ${tone}`}>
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
      <div className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-3">
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <Button variant="plain" size="bare" className={`shrink-0 lg:hidden ${ICON_BUTTON}`} onClick={onOpenSidebar} aria-label="Abrir menú">
              <Menu />
            </Button>
            <SearchBox value={searchTerm} onChange={onSearchChange} className="hidden max-w-md md:block" />
          </div>

          <div className="flex shrink-0 items-center gap-2 sm:gap-4">
            <Button
              size="icon"
              className={ICON_BUTTON}
              onClick={onToggleTheme}
              title={theme === 'dark' ? 'Cambiar a tema claro' : 'Cambiar a tema oscuro'}
            >
              {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
            </Button>
            <Button
              size="icon"
              className={`${ICON_BUTTON} ${pushEnabled ? 'text-brand-text hover:text-brand-strong' : ''}`}
              onClick={onTogglePushNotifications}
              disabled={pushStatus === 'loading' || pushBlocked}
              title={pushTitle}
              aria-label={pushTitle}
            >
              {pushEnabled ? <Bell size={16} /> : <BellOff size={16} />}
            </Button>
            <div className="absolute bottom-2 left-3 sm:static"><ConnectionPill connected={backendConnected} isSyncing={isSyncing} lastSync={lastSync} /></div>
            <div className="hidden text-right lg:block">
              <p className="text-xs font-medium text-text-subtle">{sessionUser?.rol || 'sin rol'}</p>
              <p className="text-sm font-semibold text-text">{sessionUser?.nombre || 'Invitado'}</p>
              <p className="text-xs font-medium text-text-subtle">{authorBrand}</p>
            </div>
            <div className="flex size-11 items-center justify-center rounded-full border border-border bg-brand-soft text-sm font-semibold text-brand-text sm:size-12">
              {sessionUser?.nombre?.slice(0, 2).toUpperCase() || 'IT'}
            </div>
          </div>
        </div>

        <SearchBox value={searchTerm} onChange={onSearchChange} className="md:hidden" />

        <div className="flex items-center justify-end gap-3 text-xs font-medium lg:hidden">
          <div className="min-w-0 text-right max-sm:max-w-[calc(100%_-_7.5rem)]">
            <p className="truncate text-text-subtle">{sessionUser?.rol || 'sin rol'}</p>
            <p className="truncate text-text">{sessionUser?.nombre || 'Invitado'}</p>
            <p className="text-text-subtle">{authorBrand}</p>
          </div>
        </div>
      </div>
    </header>
  );
}
