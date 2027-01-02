import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, test, vi } from 'vitest';
import { AssetFormModal } from './AssetFormModal';

// El sitio y el área son la ubicación oficial que usará la auditoría física: si el
// formulario permite guardar sin ellos, ese activo nunca aparecerá en un conteo.

describe('AssetFormModal — sitio y área', () => {
  test('un envío incompleto enfoca el primer error, asocia sus mensajes y conserva valores', async () => {
    const submit = vi.fn();
    render(<AssetFormModal isOpen title="Nuevo activo" submitLabel="Guardar" formData={{ tag: 'TAG-CONSERVADO' }}
      isSaving={false} canSubmit onClose={vi.fn()} onSubmit={submit} onChange={vi.fn()} sitios={[]} />);
    fireEvent.submit(screen.getByRole('dialog').querySelector('form')!);
    const serial = screen.getByLabelText('Serial');
    await waitFor(() => expect(document.activeElement).toBe(serial));
    expect(serial.getAttribute('aria-invalid')).toBe('true');
    expect(document.getElementById(serial.getAttribute('aria-describedby')!)?.textContent).toBe('Completa este campo.');
    expect((screen.getByLabelText('Tag del activo') as HTMLInputElement).value).toBe('TAG-CONSERVADO');
    expect(submit).not.toHaveBeenCalled();
  });
  test('ofrece los sitios activos y las áreas fijas, y el tag es opcional', () => {
    const onChange = vi.fn();
    render(
      <AssetFormModal
        isOpen
        title="Nuevo activo"
        submitLabel="Guardar"
        formData={{}}
        isSaving={false}
        canSubmit
        onClose={() => {}}
        onSubmit={(event) => event.preventDefault()}
        onChange={onChange}
        sitios={[
          { code: 'TJ01', name: 'Sucursal Estrella', activo: true },
          { code: 'CORP', name: 'Corporativo', activo: true },
          { code: 'OLD', name: 'Cerrada', activo: false },
        ]}
      />,
    );

    // El proyecto no usa jest-dom: se comprueban propiedades nativas del elemento.
    const tag = screen.getByLabelText('Tag del activo') as HTMLInputElement;
    expect(tag.required).toBe(false);

    const sitio = screen.getByLabelText('Sitio') as HTMLSelectElement;
    expect(sitio.required).toBe(true);
    expect(screen.getByRole('option', { name: 'CORP - Corporativo' })).toBeTruthy();
    expect(screen.queryByRole('option', { name: 'OLD - Cerrada' })).toBeNull();
    fireEvent.change(sitio, { target: { value: 'CORP' } });
    expect(onChange).toHaveBeenCalledWith({ sitio: 'CORP' });

    const area = screen.getByLabelText('Área') as HTMLSelectElement;
    expect(area.required).toBe(true);
    expect(screen.getByRole('option', { name: 'Site/Rack' })).toBeTruthy();
    fireEvent.change(area, { target: { value: 'Cajas' } });
    expect(onChange).toHaveBeenCalledWith({ area: 'Cajas' });
  });
});
