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

test('conserva cambios sin guardar y bloquea aplicar retail hasta guardarlos', () => {
  render(<TicketClassificationCatalogManager {...legacy()} onSave={vi.fn()} onApplyRetail={vi.fn()} />);
  fireEvent.change(screen.getByLabelText('Nombre del área Recibos'), { target: { value: 'Recibo de mi tienda' } });
  expect((screen.getByRole('button', { name: 'Agregar catálogo retail sugerido' }) as HTMLButtonElement).disabled).toBe(true);
  expect(screen.getByText('Termina y guarda tus cambios antes de agregar el catálogo sugerido.')).toBeTruthy();
  expect((screen.getByLabelText('Nombre del área Recibo de mi tienda') as HTMLInputElement).value).toBe('Recibo de mi tienda');
  expect(screen.queryByRole('dialog')).toBeNull();
});
