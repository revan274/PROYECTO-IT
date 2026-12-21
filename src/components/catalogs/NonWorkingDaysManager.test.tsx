import { useState } from 'react';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { expect, test, vi } from 'vitest';
import { NonWorkingDaysManager } from './NonWorkingDaysManager';
import type { NonWorkingDay } from '../../../shared/non-working-days.js';
import { normalizeCatalogState } from '../../utils/assets';

function mount({ canManage = true, fail = false, days = [] as NonWorkingDay[] } = {}) {
  const save = vi.fn(async () => !fail);
  function Harness() {
    const [current, setCurrent] = useState(days);
    return <NonWorkingDaysManager days={current} today="2026-12-24" canManage={canManage} onSave={async (next) => {
      const ok = await save(); if (ok) setCurrent(next); return ok;
    }} />;
  }
  render(<Harness />);
  return save;
}

test('agrega y quita con confirmación, fecha legible sin desfase y agrupación ordenada', async () => {
  mount({ days: [{ fecha: '2026-01-01', nombre: 'Pasado' }] });
  fireEvent.change(screen.getByLabelText('Fecha'), { target: { value: '2026-12-25' } });
  fireEvent.change(screen.getByLabelText('Nombre'), { target: { value: 'Navidad' } });
  fireEvent.click(screen.getByRole('button', { name: 'Agregar día' }));
  const remove = await screen.findByRole('button', { name: 'Quitar 25 de diciembre de 2026, Navidad' });
  expect((screen.getByLabelText('Nombre') as HTMLInputElement).value).toBe('');
  expect(screen.getByRole('heading', { name: 'Pasados' })).toBeTruthy();
  expect(screen.getByRole('heading', { name: 'Próximos' })).toBeTruthy();
  fireEvent.click(remove);
  fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Cancelar' }));
  expect(screen.getByText('Navidad')).toBeTruthy();
  fireEvent.click(remove);
  fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Quitar' }));
  await waitFor(() => expect(screen.queryByText('Navidad')).toBeNull());
  expect(screen.getByText(/Aplica a los tickets nuevos, reabiertos o con cambio de prioridad/)).toBeTruthy();
});

test('sin permiso no muestra la sección; catálogo ausente normaliza a vacío', () => {
  mount({ canManage: false });
  expect(screen.queryByRole('heading', { name: 'Días no laborables' })).toBeNull();
  expect(normalizeCatalogState({}).diasNoLaborables).toEqual([]);
});

test('fallo al guardar conserva fecha y nombre y permite reintentar', async () => {
  const save = mount({ fail: true });
  expect(screen.getByText('No hay días no laborables')).toBeTruthy();
  fireEvent.change(screen.getByLabelText('Fecha'), { target: { value: '2026-12-25' } });
  fireEvent.change(screen.getByLabelText('Nombre'), { target: { value: 'Navidad' } });
  fireEvent.click(screen.getByRole('button', { name: 'Agregar día' }));
  await waitFor(() => expect(save).toHaveBeenCalledOnce());
  expect((screen.getByLabelText('Fecha') as HTMLInputElement).value).toBe('2026-12-25');
  expect((screen.getByLabelText('Nombre') as HTMLInputElement).value).toBe('Navidad');
});

test('fecha repetida no envía nada y mantiene los campos para corregirlos', () => {
  const save = mount({ days: [{ fecha: '2026-12-25', nombre: 'Navidad' }] });
  fireEvent.change(screen.getByLabelText('Fecha'), { target: { value: '2026-12-25' } });
  fireEvent.change(screen.getByLabelText('Nombre'), { target: { value: 'Duplicado' } });
  fireEvent.click(screen.getByRole('button', { name: 'Agregar día' }));
  expect(screen.getByRole('alert').textContent).toContain('repetida');
  expect(save).not.toHaveBeenCalled();
  expect((screen.getByLabelText('Nombre') as HTMLInputElement).value).toBe('Duplicado');
});
