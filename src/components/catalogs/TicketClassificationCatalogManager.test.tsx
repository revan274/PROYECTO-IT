import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { expect, test, vi } from 'vitest';
import { RETAIL_TICKET_AREAS, RETAIL_TICKET_CATEGORIES } from '../../../shared/ticket-classification.js';
import { TicketClassificationCatalogManager } from './TicketClassificationCatalogManager';

const legacy = () => ({
  areas: RETAIL_TICKET_AREAS.slice(0, 5).map((area) => ({ ...area })),
  categorias: RETAIL_TICKET_CATEGORIES.slice(0, 10).map((category) => ({ ...category })),
});

test('confirma los faltantes calculados y permite cancelar antes de aplicar', async () => {
  const apply = vi.fn(async () => true);
  render(<TicketClassificationCatalogManager {...legacy()} onSave={vi.fn()} onApplyRetail={apply} />);
  fireEvent.click(screen.getByRole('button', { name: 'Agregar catálogo retail sugerido' }));
  const dialog = within(screen.getByRole('dialog', { name: 'Agregar catálogo retail sugerido' }));
  expect(dialog.getByText(/Se agregarán 2 áreas y 17 categorías/)).toBeTruthy();
  expect(dialog.getByText(/No se cambiarán los nombres ni el estado activo de lo existente/)).toBeTruthy();
  const newAreas = within(dialog.getByRole('region', { name: 'Áreas nuevas' }));
  expect(newAreas.getByText('Perecederos')).toBeTruthy();
  expect(newAreas.getByText('CEDIS y almacén')).toBeTruthy();
  expect(newAreas.queryByText('Recibos')).toBeNull();
  const cajas = within(dialog.getByRole('region', { name: 'Categorías de Línea de cajas' }));
  expect(cajas.getByText('Terminal bancaria')).toBeTruthy();
  expect(cajas.getByText('Impresora de tickets')).toBeTruthy();
  expect(cajas.queryByText('Punto de venta')).toBeNull();
  const perecederos = within(dialog.getByRole('region', { name: 'Categorías de Perecederos' }));
  expect(perecederos.getByText('Báscula etiquetadora')).toBeTruthy();
  expect(perecederos.getByText('Sensor de temperatura')).toBeTruthy();
  expect(dialog.getByRole('region', { name: 'Elementos del catálogo que se agregarán' })).toBeTruthy();
  expect(dialog.getByText('Si eliminaste antes alguna de estas categorías, se volverá a agregar; puedes desactivarla después.')).toBeTruthy();
  expect(apply).not.toHaveBeenCalled();
  fireEvent.click(dialog.getByRole('button', { name: 'Cancelar' }));
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(apply).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: 'Agregar catálogo retail sugerido' }));
  fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Agregar' }));
  await waitFor(() => expect(apply).toHaveBeenCalledOnce());
});

test('un catálogo completo por ids sigue completo aunque tenga nombres y activos personalizados', () => {
  render(<TicketClassificationCatalogManager
    areas={RETAIL_TICKET_AREAS.map((area) => ({ ...area, nombre: `Personalizada ${area.nombre}`, activo: false }))}
    categorias={RETAIL_TICKET_CATEGORIES.map((category) => ({ ...category, activo: false }))}
    onSave={vi.fn()} onApplyRetail={vi.fn()} />);
  expect((screen.getByRole('button', { name: 'Catálogo retail completo' }) as HTMLButtonElement).disabled).toBe(true);
});

test('si solo falta una categoría lista su nombre bajo el área personalizada sin anunciar áreas nuevas', () => {
  render(<TicketClassificationCatalogManager
    areas={RETAIL_TICKET_AREAS.map((area) => ({ ...area, nombre: area.id === 'AREA_CAJAS' ? 'Cajas de la tienda' : area.nombre }))}
    categorias={RETAIL_TICKET_CATEGORIES.filter((category) => category.id !== 'CAT_ESCANER').map((category) => ({ ...category }))}
    onSave={vi.fn()} onApplyRetail={vi.fn()} />);
  fireEvent.click(screen.getByRole('button', { name: 'Agregar catálogo retail sugerido' }));
  const dialog = within(screen.getByRole('dialog', { name: 'Agregar catálogo retail sugerido' }));
  expect(dialog.getByText(/Se agregarán 0 áreas y 1 categorías/)).toBeTruthy();
  expect(dialog.getByText('No faltan áreas.')).toBeTruthy();
  const categories = within(dialog.getByRole('region', { name: 'Categorías de Cajas de la tienda' }));
  expect(categories.getByText('Escáner de caja')).toBeTruthy();
  expect(dialog.getAllByRole('listitem')).toHaveLength(1);
});

test('conserva cambios sin guardar y bloquea aplicar retail hasta guardarlos', () => {
  render(<TicketClassificationCatalogManager {...legacy()} onSave={vi.fn()} onApplyRetail={vi.fn()} />);
  fireEvent.change(screen.getByLabelText('Nombre del área Recibos'), { target: { value: 'Recibo de mi tienda' } });
  expect((screen.getByRole('button', { name: 'Agregar catálogo retail sugerido' }) as HTMLButtonElement).disabled).toBe(true);
  expect(screen.getByText('Termina y guarda tus cambios antes de agregar el catálogo sugerido.')).toBeTruthy();
  expect((screen.getByLabelText('Nombre del área Recibo de mi tienda') as HTMLInputElement).value).toBe('Recibo de mi tienda');
  expect(screen.queryByRole('dialog')).toBeNull();
});
