import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, expect, test, vi } from 'vitest';
import { ItamLabelsDialog } from './ItamLabelsDialog';
import * as api from '../../api/itam';
import type { ItamLabelIssue, ItamRow } from '../../api/itam';

vi.mock('../../api/itam', () => ({
  loadItamLabelHistory: vi.fn(), previewItamLabels: vi.fn(), issueItamLabels: vi.fn(),
  loadItamLabelPdf: vi.fn(), confirmItamLabelPrint: vi.fn(),
}));

const asset = { id: 11, tipo: 'MONITOR', marca: 'HP', sitio: 'TJ03', tag: 'C02', code: 'SMLG-IT-000011', labelCode: null } as ItamRow;
const batch = { id: 'test-batch', createdAt: '2026-01-01T12:00:00Z', actorName: 'Técnico', copies: 1, reason: 'Primera emisión', confirmedAt: null } as ItamLabelIssue;

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(api.loadItamLabelHistory).mockResolvedValue({ items: [] });
  vi.mocked(api.previewItamLabels).mockResolvedValue(new Blob(['pdf'], { type: 'application/pdf' }));
  vi.mocked(api.issueItamLabels).mockResolvedValue(batch);
  vi.mocked(api.loadItamLabelPdf).mockResolvedValue(new Blob(['pdf'], { type: 'application/pdf' }));
});

test('vista previa no emite: conserva el código aprobado, referencia anterior y dimensiones', async () => {
  render(<ItamLabelsDialog assets={[asset]} revision={7} canIssue onClose={vi.fn()} onChanged={vi.fn()} />);
  fireEvent.change(screen.getByLabelText('Identificador principal'), { target: { value: 'tj03-mon-c02' } });
  fireEvent.click(screen.getByRole('button', { name: 'Vista previa PDF' }));
  await waitFor(() => expect(api.previewItamLabels).toHaveBeenCalledWith({ items: [{ assetId: 11, code: 'TJ03-MON-C02', previousReference: 'C02' }], revision: 7, copies: 1, reason: 'Primera emisión' }));
  expect(api.issueItamLabels).not.toHaveBeenCalled();
  expect(await screen.findByRole('link', { name: 'Abrir vista previa PDF' })).toBeTruthy();
  expect(screen.getByText(/papel de 60 × 40 mm/)).toBeTruthy();
});

test('fallo conserva borrador y clave; PDF generado no confirma impresión automáticamente', async () => {
  const changed = vi.fn();
  vi.mocked(api.issueItamLabels).mockRejectedValueOnce(new Error('Sin conexión'));
  render(<ItamLabelsDialog assets={[asset]} revision={7} canIssue onClose={vi.fn()} onChanged={changed} />);
  fireEvent.change(screen.getByLabelText('Identificador principal'), { target: { value: 'TJ03-MON-C02' } });
  const generate = screen.getByRole('button', { name: 'Confirmar código y generar PDF' });
  fireEvent.click(generate);
  expect(await screen.findByRole('alert')).toHaveProperty('textContent', 'Sin conexión');
  expect((screen.getByLabelText('Identificador principal') as HTMLInputElement).value).toBe('TJ03-MON-C02');
  fireEvent.click(generate);
  expect(await screen.findByRole('button', { name: 'Confirmar impresión física' })).toBeTruthy();
  expect(api.issueItamLabels).toHaveBeenCalledTimes(2);
  expect(vi.mocked(api.issueItamLabels).mock.calls[0][1]).toBe(vi.mocked(api.issueItamLabels).mock.calls[1][1]);
  expect(api.confirmItamLabelPrint).not.toHaveBeenCalled();
  vi.mocked(api.confirmItamLabelPrint).mockResolvedValue({ ...batch, confirmedAt: '2026-01-02T00:00:00Z' });
  fireEvent.click(screen.getByRole('button', { name: 'Confirmar impresión física' }));
  await waitFor(() => expect(api.confirmItamLabelPrint).toHaveBeenCalledWith(batch.id));
  await waitFor(() => expect(screen.queryByRole('button', { name: 'Confirmar impresión física' })).toBeNull());
  expect(changed).toHaveBeenCalledTimes(2);
});

test('consulta lee historial y descarga sin controles de escritura; código existente es solo lectura', async () => {
  vi.mocked(api.loadItamLabelHistory).mockResolvedValue({ items: [{ ...batch, reprint: true, snapshot: { code: 'TJ03-MON-C02', equipment: 'MONITOR HP', site: 'TJ03', previousReference: 'C02' } }] });
  const view = render(<ItamLabelsDialog assets={[{ ...asset, labelCode: 'TJ03-MON-C02' }]} revision={7} canIssue={false} onClose={vi.fn()} onChanged={vi.fn()} />);
  const history = within(await screen.findByRole('region', { name: 'Historial de etiquetas' }));
  expect(await history.findByText(/Reimpresión/)).toBeTruthy();
  expect(screen.queryByLabelText('Identificador principal')).toBeNull();
  expect(screen.queryByRole('button', { name: 'Confirmar impresión física' })).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Descargar emisión anterior' }));
  await waitFor(() => expect(api.loadItamLabelPdf).toHaveBeenCalledWith(batch.id));
  view.unmount();
  render(<ItamLabelsDialog assets={[{ ...asset, labelCode: 'TJ03-MON-C02' }]} revision={7} canIssue onClose={vi.fn()} onChanged={vi.fn()} />);
  expect((screen.getByLabelText('Identificador principal') as HTMLInputElement).readOnly).toBe(true);
});

test('el lote conserva los ids y copias de todos los activos seleccionados', async () => {
  render(<ItamLabelsDialog assets={[{ ...asset, labelCode: 'TJ03-MON-C02' }, { ...asset, id: 12, tag: 'C03', labelCode: 'TJ03-MON-C03' }]} revision={8} canIssue onClose={vi.fn()} onChanged={vi.fn()} />);
  fireEvent.change(screen.getByLabelText('Copias por activo'), { target: { value: '2' } });
  fireEvent.click(screen.getByRole('button', { name: 'Confirmar código y generar PDF' }));
  await waitFor(() => expect(api.issueItamLabels).toHaveBeenCalledWith({ revision: 8, copies: 2, reason: 'Primera emisión', items: [
    { assetId: 11, code: 'TJ03-MON-C02', previousReference: 'C02' }, { assetId: 12, code: 'TJ03-MON-C03', previousReference: 'C03' },
  ] }, expect.any(String)));
});
