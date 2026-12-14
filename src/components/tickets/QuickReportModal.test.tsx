import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { RETAIL_TICKET_AREAS, RETAIL_TICKET_CATEGORIES } from '../../../shared/ticket-classification.js';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { QuickReportModal, type QuickReportModalProps } from './QuickReportModal';
import { compressImage, PHOTO_PROCESSING_ERROR } from '../../utils/imageCompression';

vi.mock('../../utils/imageCompression', async (importOriginal) => ({
  ...await importOriginal<typeof import('../../utils/imageCompression')>(),
  compressImage: vi.fn(),
}));

const props = (): QuickReportModalProps => ({
  branches: [{ code: 'TJ01', name: 'Norte', activo: true }, { code: 'TC01', name: 'Camargo', activo: true }, { code: 'OLD', name: 'Inactiva', activo: false }],
  areas: [{ id: 'CAJAS', nombre: 'Cajas', activo: true }, { id: 'TIENDA', nombre: 'Tienda', activo: true }],
  categories: [{ id: 'POS', areaId: 'CAJAS', nombre: 'POS', activo: true }, { id: 'RED', areaId: 'TIENDA', nombre: 'Red', activo: true }, { id: 'OLD', areaId: 'CAJAS', nombre: 'Obsoleta', activo: false }],
  userBranch: 'TC01', isSending: false, onClose: vi.fn(), onUseFullForm: vi.fn(),
  onSubmit: vi.fn(async () => null), onComplete: vi.fn(),
});

beforeEach(() => { vi.mocked(compressImage).mockReset().mockResolvedValue(new Blob(['jpeg'], { type: 'image/jpeg' })); });
afterEach(() => { vi.unstubAllGlobals(); });

test('valida descripción recortada, área y categoría activa; cambiar área limpia la categoría', async () => {
  const config = props();
  render(<QuickReportModal {...config} />);
  fireEvent.click(screen.getByRole('button', { name: 'Enviar' }));
  expect(screen.getByText('Describe el problema con al menos 10 caracteres.')).toBeTruthy();
  expect(screen.getByText('Selecciona un área.')).toBeTruthy();
  expect(config.onSubmit).not.toHaveBeenCalled();
  fireEvent.change(screen.getByLabelText('¿Qué está pasando?'), { target: { value: '    corta    ' } });
  fireEvent.click(screen.getByRole('button', { name: 'Cajas' }));
  expect(screen.queryByRole('button', { name: 'Obsoleta' })).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'POS' }));
  fireEvent.click(screen.getByRole('button', { name: 'Enviar' }));
  expect(config.onSubmit).not.toHaveBeenCalled();
  fireEvent.change(screen.getByLabelText('¿Qué está pasando?'), { target: { value: '  No hay conexión en caja  ' } });
  fireEvent.click(screen.getByRole('button', { name: 'Tienda' }));
  fireEvent.click(screen.getByRole('button', { name: 'Enviar' }));
  expect(config.onSubmit).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: 'Red' }));
  fireEvent.click(screen.getByRole('button', { name: 'Enviar' }));
  await waitFor(() => expect(config.onSubmit).toHaveBeenCalledWith({
    descripcion: 'No hay conexión en caja', areaId: 'TIENDA', categoriaId: 'RED', sucursal: 'TC01',
  }, []));
});

test.each(['', 'OLD', 'NO_EXISTE'])('sin sucursal activa (%s) usa la primera activa y permite cambiarla', (userBranch) => {
  render(<QuickReportModal {...props()} userBranch={userBranch} />);
  const branch = screen.getByLabelText('Sucursal del ticket') as HTMLSelectElement;
  expect(branch.value).toBe('TJ01');
  expect(screen.queryByRole('option', { name: /Inactiva/ })).toBeNull();
  fireEvent.change(branch, { target: { value: 'TC01' } });
  expect(branch.value).toBe('TC01');
});

test('cámara y galería, máximo tres fotos, errores claros y liberación al quitar/cerrar', async () => {
  let nextUrl = 0;
  const revoke = vi.fn();
  vi.stubGlobal('URL', class extends URL {
    static createObjectURL = vi.fn(() => `blob:photo-${++nextUrl}`);
    static revokeObjectURL = revoke;
  });
  const view = render(<QuickReportModal {...props()} />);
  const camera = screen.getByLabelText('Foto desde la cámara');
  const gallery = screen.getByLabelText('Fotos desde la galería');
  expect(camera.getAttribute('accept')).toBe('image/*');
  expect(camera.getAttribute('capture')).toBe('environment');
  expect(gallery.getAttribute('capture')).toBeNull();
  expect(gallery.getAttribute('accept')).toBe('image/*');
  vi.mocked(compressImage).mockRejectedValueOnce(new Error('HEIC no soportado'));
  fireEvent.change(camera, { target: { files: [new File(['heic'], 'foto.heic')] } });
  await screen.findByText(PHOTO_PROCESSING_ERROR);
  expect(screen.queryByAltText('Foto 1')).toBeNull();
  fireEvent.change(gallery, { target: { files: [1, 2, 3, 4].map((number) => new File(['png'], `${number}.png`)) } });
  await screen.findByAltText('Foto 3');
  expect(screen.getByText('Puedes agregar hasta 3 fotos.')).toBeTruthy();
  expect(vi.mocked(compressImage)).toHaveBeenCalledTimes(4);
  fireEvent.click(screen.getByRole('button', { name: 'Quitar foto 1' }));
  expect(revoke).toHaveBeenCalledWith('blob:photo-1');
  view.unmount();
  expect(revoke.mock.calls.flat()).toEqual(['blob:photo-1', 'blob:photo-2', 'blob:photo-3']);
});

test('no crea una vista previa si la compresión termina después de cerrar', async () => {
  let finish!: (blob: Blob) => void;
  vi.mocked(compressImage).mockImplementationOnce(() => new Promise((resolve) => { finish = resolve; }));
  const create = vi.fn();
  vi.stubGlobal('URL', class extends URL { static createObjectURL = create; });
  const view = render(<QuickReportModal {...props()} />);
  fireEvent.change(screen.getByLabelText('Fotos desde la galería'), { target: { files: [new File(['png'], 'foto.png')] } });
  view.unmount();
  finish(new Blob(['jpeg']));
  await Promise.resolve();
  expect(create).not.toHaveBeenCalled();
});

test('las siete áreas y treinta categorías (retail más tres propias) se pueden seleccionar sin truncar opciones', () => {
  const areas = RETAIL_TICKET_AREAS.map((area) => ({ ...area }));
  const categories = [...RETAIL_TICKET_CATEGORIES, ...[1, 2, 3].map((number) => ({
    id: `CAT_PROPIA_${number}`, areaId: 'AREA_CAJAS', nombre: `Categoría propia ${number}`, activo: true,
  }))];
  render(<QuickReportModal {...props()} areas={areas} categories={categories} />);
  expect(within(screen.getByRole('group', { name: 'Área' })).getAllByRole('button')).toHaveLength(7);
  for (const area of areas) {
    fireEvent.click(screen.getByRole('button', { name: area.nombre }));
    const categoryGroup = within(screen.getByRole('group', { name: 'Categoría' }));
    const expected = categories.filter((category) => category.areaId === area.id);
    expect(categoryGroup.queryAllByRole('button')).toHaveLength(expected.length);
    for (const category of expected) {
      const button = categoryGroup.getByRole('button', { name: category.nombre });
      fireEvent.click(button);
      expect(button.getAttribute('aria-pressed')).toBe('true');
    }
  }
});
