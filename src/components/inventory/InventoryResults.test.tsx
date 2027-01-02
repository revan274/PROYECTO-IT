import { fireEvent, render, screen, within } from '@testing-library/react';
import { expect, test, vi } from 'vitest';
import type { ComponentProps } from 'react';
import type { Activo } from '../../types/app';
import { InventoryResults } from './InventoryResults';

const assets: Activo[] = Array.from({ length: 25 }, (_, index) => ({
  id: index + 1,
  tag: `EQ-${String(index + 1).padStart(3, '0')}`,
  tipo: 'POS',
  marca: 'Marca',
  serial: `SER-${index + 1}`,
  ubicacion: 'Caja 1',
  estado: 'Operativo',
  aniosVida: '0',
  fechaCompra: '2027-01-01',
}));

function props(
  overrides: Partial<ComponentProps<typeof InventoryResults>> = {},
): ComponentProps<typeof InventoryResults> {
  return {
    assets,
    totalAssets: assets.length,
    filterKey: 'todos',
    hasActiveFilters: false,
    canEdit: true,
    sortField: 'tag',
    sortDirection: 'asc',
    onSort: vi.fn(),
    onView: vi.fn(),
    onDelete: vi.fn().mockResolvedValue(true),
    onReset: vi.fn(),
    ...overrides,
  };
}

test('tabla y tarjetas recorren los mismos resultados sin perder activos entre páginas', () => {
  render(<InventoryResults {...props()} />);
  expect(within(screen.getByRole('table')).getAllByRole('row')).toHaveLength(21);
  expect(within(screen.getByRole('list', { name: 'Activos del inventario' })).getAllByRole('listitem')).toHaveLength(
    20,
  );
  expect(screen.getByRole('status').textContent).toContain('Mostrando 1–20 de 25');
  fireEvent.click(screen.getByRole('button', { name: 'Siguiente' }));
  const table = within(screen.getByRole('table'));
  expect(table.getAllByRole('row')).toHaveLength(6);
  expect(table.queryByText('EQ-020')).toBeNull();
  expect(table.getByText('EQ-021')).toBeTruthy();
  expect(table.getByText('EQ-025')).toBeTruthy();
  expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Siguiente' }).disabled).toBe(true);
  expect(screen.getByRole('status').textContent).toContain('Mostrando 21–25 de 25');
});

test('cambiar criterios o tamaño vuelve a la primera página y el listado completo se conserva', () => {
  const base = props();
  const { rerender } = render(<InventoryResults {...base} />);
  fireEvent.click(screen.getByRole('button', { name: 'Siguiente' }));
  rerender(<InventoryResults {...base} filterKey="estado-falla" />);
  expect(screen.getByRole('status').textContent).toContain('Mostrando 1–20 de 25');
  rerender(<InventoryResults {...base} />);
  expect(screen.getByRole('status').textContent).toContain('Mostrando 1–20 de 25');
  fireEvent.change(screen.getByLabelText('Activos por página'), { target: { value: '50' } });
  expect(within(screen.getByRole('table')).getAllByRole('row')).toHaveLength(26);
  expect(base.assets).toHaveLength(25);
});

test('una reducción de datos ajusta la página y la ordenación anuncia campo y sentido', () => {
  const base = props();
  const { rerender } = render(<InventoryResults {...base} />);
  fireEvent.click(screen.getByRole('button', { name: 'Siguiente' }));
  rerender(<InventoryResults {...base} assets={assets.slice(0, 3)} sortField="aniosVida" sortDirection="desc" />);
  expect(screen.getByRole('status').textContent).toContain('Mostrando 1–3 de 3');
  expect(
    screen.getByRole('button', { name: 'Ordenar por Vida útil (años)' }).closest('th')?.getAttribute('aria-sort'),
  ).toBe('descending');
  fireEvent.click(screen.getByRole('button', { name: 'Ordenar por Estado' }));
  expect(base.onSort).toHaveBeenCalledWith('estado');
  // Cero años es un dato válido y no debe mostrarse como N/D.
  expect(within(screen.getByRole('table')).getAllByText('0')).toHaveLength(3);
});

test('la acción explícita abre el detalle y eliminar no lo abre también', () => {
  const base = props({ assets: assets.slice(0, 1) });
  render(<InventoryResults {...base} />);
  const table = within(screen.getByRole('table'));
  fireEvent.click(table.getByRole('button', { name: 'Ver detalle de EQ-001' }));
  expect(base.onView).toHaveBeenCalledExactlyOnceWith(assets[0]);
  fireEvent.click(table.getByRole('button', { name: 'Eliminar activo EQ-001' }));
  expect(base.onDelete).toHaveBeenCalledWith(1, expect.anything());
  expect(base.onView).toHaveBeenCalledTimes(1);
});

test('consulta mantiene el detalle disponible y el borrado deshabilitado en ambos diseños', () => {
  render(<InventoryResults {...props({ assets: assets.slice(0, 1), canEdit: false })} />);
  for (const control of screen.getAllByRole<HTMLButtonElement>('button', { name: 'Eliminar activo EQ-001' }))
    expect(control.disabled).toBe(true);
  for (const control of screen.getAllByRole<HTMLButtonElement>('button', { name: 'Ver detalle de EQ-001' }))
    expect(control.disabled).toBe(false);
});

test('una búsqueda sin resultados ofrece recuperación y se distingue de inventario vacío', () => {
  const base = props({ assets: [], hasActiveFilters: true });
  const { rerender } = render(<InventoryResults {...base} />);
  expect(screen.getByText('Sin coincidencias')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Limpiar búsqueda y filtros' }));
  expect(base.onReset).toHaveBeenCalledOnce();
  rerender(<InventoryResults {...base} totalAssets={0} hasActiveFilters={false} />);
  expect(screen.getByText('Aún no hay activos')).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Limpiar búsqueda y filtros' })).toBeNull();
});
