import { useState } from 'react';
import { Inbox, Menu } from 'lucide-react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { fireEvent, render, screen } from '@testing-library/react';
import { expect, test, vi } from 'vitest';
import { AppSidebar } from './AppSidebar';

function Harness({ logout }: { logout: () => void }) {
  const [open, setOpen] = useState(false);
  return <MemoryRouter initialEntries={['/dashboard']}>
    <button onClick={() => setOpen(true)} aria-label="Abrir menú"><Menu /></button>
    <AppSidebar navItems={[{ id: 'dashboard', label: 'Tablero', icon: Inbox }, { id: 'tickets', label: 'Tickets', icon: Inbox }]}
      sidebarOpen={open} getItemHref={(view) => '/' + view} onCloseSidebar={() => setOpen(false)} onLogout={logout} authorBrand="Autor de prueba" />
    <Routes><Route path="/dashboard" element={<h1>Inicio</h1>} /><Route path="/tickets" element={<h1>Lista de tickets</h1>} /></Routes>
  </MemoryRouter>;
}

test('cajón móvil conserva apertura, cierre por velo, NavLink activo y navegación', () => {
  render(<Harness logout={vi.fn()} />);
  const drawer = screen.getByRole('complementary');
  expect(drawer.className).toContain('-translate-x-full');
  fireEvent.click(screen.getByRole('button', { name: 'Abrir menú' }));
  expect(drawer.className).not.toContain('-translate-x-full');
  fireEvent.click(screen.getByRole('button', { name: 'Cerrar menu' }));
  expect(drawer.className).toContain('-translate-x-full');
  fireEvent.click(screen.getByRole('button', { name: 'Abrir menú' }));
  fireEvent.click(screen.getByRole('link', { name: 'Tickets' }));
  expect(screen.getByRole('heading', { name: 'Lista de tickets' })).toBeTruthy();
  expect(screen.getByRole('link', { name: 'Tickets' }).getAttribute('aria-current')).toBe('page');
  expect(drawer.className).toContain('-translate-x-full');
  expect(drawer.className).toContain('max-lg:bg-surface');
});

test('conserva la firma y Cerrar sesión', () => {
  const logout = vi.fn();
  render(<Harness logout={logout} />);
  expect(screen.getByText('Autor de prueba')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Cerrar sesión' }));
  expect(logout).toHaveBeenCalledOnce();
});
