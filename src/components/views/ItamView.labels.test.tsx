import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, expect, test, vi } from 'vitest';
import ItamView from './ItamView';
import * as api from '../../api/itam';
import type { ItamCatalogs, ItamDetail, ItamRow } from '../../api/itam';

vi.mock('../../api/itam', async (original) => ({
  ...await original<typeof import('../../api/itam')>(),
  loadItamPage: vi.fn(), loadItamCatalogs: vi.fn(), loadItamAsset: vi.fn(), loadItamLabelHistory: vi.fn(),
}));
const assets = [
  { id: 11, tipo: 'MONITOR', marca: 'HP', sitio: 'TJ03', tag: 'C02', code: 'SMLG-IT-000011', estado: 'Operativo' },
  { id: 12, tipo: 'MONITOR', marca: 'HP', sitio: 'TJ03', tag: 'C03', code: 'SMLG-IT-000012', estado: 'Operativo' },
] as ItamRow[];

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(api.loadItamCatalogs).mockResolvedValue({ entries: [], branches: [] } as ItamCatalogs);
  vi.mocked(api.loadItamLabelHistory).mockResolvedValue({ items: [] });
  vi.mocked(api.loadItamAsset).mockResolvedValue({ ...assets[0], revision: 7, previousIdentifiers: [] } as unknown as ItamDetail);
});

test.each([false, true])('los controles de lote siguen la capacidad del servidor (%s)', async (enabled) => {
  vi.mocked(api.loadItamPage).mockResolvedValue({ items: assets, revision: 7, nextCursor: null, canManage: false, canWrite: enabled, labelsAvailable: true, canIssueLabels: enabled });
  render(<ItamView onInventoryChanged={vi.fn()} />);
  await screen.findByText('SMLG-IT-000011 · TJ03');
  if (enabled) {
    fireEvent.click(screen.getByLabelText('Seleccionar C02'));
    fireEvent.click(screen.getByLabelText('Seleccionar C03'));
    fireEvent.click(screen.getByRole('button', { name: 'Etiquetar seleccionados (2)' }));
    const modal = within(await screen.findByRole('dialog', { name: 'Etiquetado de activos' }));
    expect(modal.getAllByLabelText('Identificador principal')).toHaveLength(2);
  } else {
    expect(screen.queryByRole('button', { name: /Etiquetar seleccionados/ })).toBeNull();
    expect(screen.queryByRole('checkbox')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Ver ficha C02' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Historial de etiquetas' }));
    await waitFor(() => expect(api.loadItamLabelHistory).toHaveBeenCalledWith(11));
    expect(screen.queryByRole('button', { name: 'Confirmar código y generar PDF' })).toBeNull();
  }
});
