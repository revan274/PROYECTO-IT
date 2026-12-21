import { fireEvent, render, screen } from '@testing-library/react';
import { expect, test, vi } from 'vitest';
import { AppHeader } from './AppHeader';
import type { ComponentProps } from 'react';

function props(): ComponentProps<typeof AppHeader> {
  return { searchTerm: '', onSearchChange: vi.fn(), onOpenSidebar: vi.fn(), theme: 'light', onToggleTheme: vi.fn(),
    backendConnected: true, isSyncing: false, lastSync: '10:00', sessionUser: { rol: 'admin', nombre: 'Admin de prueba' },
    authorBrand: 'Autor', pushStatus: 'enabled', onTogglePushNotifications: vi.fn() };
}

test('usa un solo indicador de conexión y conserva búsqueda y acciones con objetivos táctiles de 44 px', () => {
  const p = props();
  render(<AppHeader {...p} />);
  expect(screen.getByText('Conectado')).toBeTruthy();
  expect(screen.getByText('(10:00)')).toBeTruthy();
  for (const name of ['Abrir menú', 'Cambiar a tema oscuro', 'Desactivar notificaciones push']) {
    const button = screen.getByRole('button', { name });
    expect(button.className).toContain('min-h-11 min-w-11');
    fireEvent.click(button);
  }
  expect(p.onOpenSidebar).toHaveBeenCalledOnce();
  expect(p.onToggleTheme).toHaveBeenCalledOnce();
  expect(p.onTogglePushNotifications).toHaveBeenCalledOnce();
  screen.getAllByPlaceholderText('Buscar...').forEach(input => fireEvent.change(input, { target: { value: 'POS' } }));
  expect(p.onSearchChange).toHaveBeenCalledTimes(2);
  expect(p.onSearchChange).toHaveBeenLastCalledWith('POS');
});

test('conserva sincronización, desconexión y bloqueo de notificaciones', () => {
  const p = props();
  render(<AppHeader {...p} backendConnected={false} isSyncing pushStatus="denied" theme="dark" />);
  expect(screen.getByText('Sin conexión')).toBeTruthy();
  expect(screen.getByText('Sincronizando...')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Las notificaciones no están disponibles en este navegador' }).getAttribute('disabled')).not.toBeNull();
  expect(screen.getByRole('button', { name: 'Cambiar a tema claro' })).toBeTruthy();
});


test.each(['light', 'dark'] as const)('identidad larga y sincronización conservan toda la información una sola vez en tema %s', (theme) => {
  const p = props();
  const nombre = 'Administración de demostración con un nombre de usuario muy largo para la prueba';
  render(<AppHeader {...p} theme={theme} isSyncing sessionUser={{ rol: 'admin', nombre }} />);
  expect(screen.getByText(nombre)).toBeTruthy();
  expect(screen.getByText('Autor')).toBeTruthy();
  expect(screen.getByText('admin')).toBeTruthy();
  expect(screen.getByText('Conectado')).toBeTruthy();
  expect(screen.getByText('Sincronizando...')).toBeTruthy();
  expect(screen.getByText('AD')).toBeTruthy();
  expect(screen.getAllByPlaceholderText('Buscar...')).toHaveLength(2);
});
