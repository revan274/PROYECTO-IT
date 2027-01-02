import { useState } from 'react';
import { Inbox, Menu } from 'lucide-react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { fireEvent, render, screen } from '@testing-library/react';
import { expect, test, vi } from 'vitest';
import { AppSidebar } from './AppSidebar';

function Harness({ logout, changePassword }: { logout: () => void; changePassword?: () => void }) {
  const [open, setOpen] = useState(false);
  return <MemoryRouter initialEntries={['/dashboard']}>
    <button onClick={() => setOpen(true)} aria-label="Abrir menú"><Menu /></button>
    <AppSidebar navItems={[{ id: 'dashboard', label: 'Tablero', icon: Inbox }, { id: 'tickets', label: 'Tickets', icon: Inbox }]}
      sidebarOpen={open} getItemHref={(view) => '/' + view} onCloseSidebar={() => setOpen(false)} onLogout={logout} onChangePassword={changePassword} authorBrand="Autor de prueba" />
    <Routes><Route path="/dashboard" element={<h1>Inicio</h1>} /><Route path="/tickets" element={<h1>Lista de tickets</h1>} /></Routes>
  </MemoryRouter>;
}

test('cajón móvil conserva apertura, cierre por velo, NavLink activo y navegación', () => {
  const previousMedia = window.matchMedia;
  window.matchMedia = vi.fn().mockReturnValue({ matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn() } as unknown as MediaQueryList);
  render(<Harness logout={vi.fn()} />);
  expect(screen.queryByRole('navigation')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Abrir menú' }));
  expect(screen.getByRole('dialog', { name: 'Menú principal' })).toBeTruthy();
  expect(document.activeElement).toBe(screen.getByRole('link', { name: 'Tablero' }));
  fireEvent.click(screen.getByRole('button', { name: 'Cerrar diálogo al seleccionar el fondo' }));
  expect(screen.queryByRole('navigation')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Abrir menú' }));
  fireEvent.click(screen.getByRole('link', { name: 'Tickets' }));
  expect(screen.getByRole('heading', { name: 'Lista de tickets' })).toBeTruthy();
  expect(screen.queryByRole('navigation')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Abrir menú' }));
  expect(screen.getByRole('link', { name: 'Tickets' }).getAttribute('aria-current')).toBe('page');
  fireEvent.keyDown(document, { key: 'Escape' });
  expect(screen.queryByRole('dialog')).toBeNull();
  window.matchMedia = previousMedia;
});

test('conserva la firma y Cerrar sesión', () => {
  const logout = vi.fn();
  render(<Harness logout={logout} />);
  expect(screen.getByText('Autor de prueba')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Cerrar sesión' }));
  expect(logout).toHaveBeenCalledOnce();
});


function mountIndicator(path: string, trailingSlash = false) {
  return render(<MemoryRouter initialEntries={[path]}>
    <AppSidebar navItems={[{id:'home',label:'Inicio',icon:Inbox},{id:'tickets',label:'Tickets',icon:Inbox},{id:'users',label:'Usuarios',icon:Inbox}]}
      sidebarOpen={false} getItemHref={id=>id==='home'?'/':'/'+id+(trailingSlash?'/':'')}
      onCloseSidebar={vi.fn()} onLogout={vi.fn()} authorBrand="Autor" />
  </MemoryRouter>);
}

test.each([['/', 0], ['/tickets', 1], ['/TICKETS/42', 1], ['/tickets/', 1], ['/users', 2]])('indicador corresponde a NavLink para %s', (path, index) => {
  const {container} = mountIndicator(path as string);
  const marker = container.querySelector<HTMLElement>('.nav-active-indicator')!;
  expect(marker.style.transform).toBe('translateY(' + Number(index)*52 + 'px)');
  expect(marker.style.opacity).toBe('1');
  expect(marker.getAttribute('aria-hidden')).toBe('true');
  expect(screen.getAllByRole('link')[Number(index)].getAttribute('aria-current')).toBe('page');
});

test.each(['/otra', '/tickets-extra'])('oculta el único indicador si ninguna ruta coincide: %s', path => {
  const {container} = mountIndicator(path);
  expect(container.querySelectorAll('.nav-active-indicator')).toHaveLength(1);
  expect(container.querySelector<HTMLElement>('.nav-active-indicator')!.style.opacity).toBe('0');
  expect(screen.getAllByRole('link').every(link=>!link.hasAttribute('aria-current'))).toBe(true);
});

test('al navegar mueve el mismo indicador y conserva aria-current', () => {
  const {container} = mountIndicator('/tickets');
  const marker = container.querySelector<HTMLElement>('.nav-active-indicator')!;
  fireEvent.click(screen.getByRole('link', {name:'Usuarios'}));
  expect(container.querySelector('.nav-active-indicator')).toBe(marker);
  expect(marker.style.transform).toBe('translateY(104px)');
  expect(screen.getByRole('link', {name:'Usuarios'}).getAttribute('aria-current')).toBe('page');
  expect(screen.getByRole('link', {name:'Tickets'}).hasAttribute('aria-current')).toBe(false);
});

test('respeta también la coincidencia de NavLink cuando el destino termina en barra', () => {
  const {container} = mountIndicator('/tickets', true);
  expect(container.querySelector<HTMLElement>('.nav-active-indicator')!.style.opacity).toBe('0');
  expect(screen.getByRole('link', {name:'Tickets'}).hasAttribute('aria-current')).toBe(false);
});


test('acciones de cuenta comparten alineación, texto y área táctil con iconos de 14 px', () => {
  render(<Harness logout={vi.fn()} changePassword={vi.fn()} />);
  const password = screen.getByRole('button', { name: 'Cambiar contraseña' });
  const logout = screen.getByRole('button', { name: 'Cerrar sesión' });
  expect(password.className).toBe(logout.className);
  for (const button of [password, logout]) {
    expect(button.className).toContain('min-h-11');
    expect(button.className).toContain('justify-start');
    expect(button.className).toContain('text-sm');
    expect(button.className).toContain('text-text-muted');
    const icon = button.querySelector('svg')!;
    expect(icon.getAttribute('width')).toBe('14');
    expect(icon.getAttribute('height')).toBe('14');
    expect(icon.getAttribute('aria-hidden')).toBe('true');
  }
  expect(password.querySelector('svg')?.classList.contains('lucide-key-round')).toBe(true);
});

test('sin acción de contraseña no muestra el botón y conserva Cerrar sesión', () => {
  render(<Harness logout={vi.fn()} />);
  expect(screen.queryByRole('button', { name: 'Cambiar contraseña' })).toBeNull();
  expect(screen.getByRole('button', { name: 'Cerrar sesión' })).toBeTruthy();
});
