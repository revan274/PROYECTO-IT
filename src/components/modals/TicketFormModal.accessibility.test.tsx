import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { useState } from 'react';
import type { ComponentProps } from 'react';
import { expect, test, vi } from 'vitest';
import type { FormDataState, UserRole } from '../../types/app';
import { TicketFormModal } from './TicketFormModal';

function renderTicketForm(rol: UserRole, overrides: Partial<ComponentProps<typeof TicketFormModal>> = {}) {
  return render(
    <TicketFormModal
      isOpen
      title="Nuevo ticket"
      submitLabel="Guardar ticket"
      formData={{ sucursal: 'TJ01', areaId: 'AREA_CAJA', categoriaId: 'CAT_POS', prioridad: 'CRITICA' }}
      isSaving={false}
      canSubmit
      canEdit={rol === 'admin' || rol === 'tecnico'}
      activeTicketBranches={[{ code: 'TJ01', name: 'Tijuana', activo: true }]}
      ticketAreas={[{ id: 'AREA_CAJA', nombre: 'Caja', activo: true }]}
      ticketCategories={[{ id: 'CAT_POS', areaId: 'AREA_CAJA', nombre: 'POS', activo: true }]}
      ticketAssetOptions={[{ tag: 'POS-001', label: 'Caja 1' }]}
      selectedIssueArea="AREA_CAJA"
      issueOptionsForSelectedArea={['No enciende']}
      selectedTicketAssetContext={null}
      users={[{ id: 1, nombre: 'Admin', rol: 'admin', activo: true }]}
      sessionUser={{ id: 1, nombre: 'Usuario de prueba', username: 'usuario', rol }}
      onClose={vi.fn()}
      onSubmit={vi.fn()}
      onChange={vi.fn()}
      formatTicketBranchFromCatalog={(value) => value || ''}
      formatCargoFromCatalog={(value) => value || ''}
      normalizeTicketAttentionType={(value) => value === 'REMOTO' ? 'REMOTO' : null}
      formatTicketAttentionType={(value) => String(value)}
      {...overrides}
    />,
  );
}

test('todos los controles del formulario de ticket tienen nombre accesible', () => {
  renderTicketForm('admin');

  const unnamed = Array.from(screen.getByRole('dialog').querySelectorAll('input, select, textarea, button'))
    .filter((element) => {
      const control = element as HTMLInputElement;
      const labels = 'labels' in control ? control.labels : null;
      const text = element.textContent?.trim();
      return !labels?.length
        && !element.getAttribute('aria-label')
        && !element.getAttribute('aria-labelledby')
        && !text;
    });

  expect(unnamed).toEqual([]);
});

test('un envío inválido enfoca el resumen y enlaza los errores sin perder datos', async () => {
  const onSubmit = vi.fn();
  renderTicketForm('admin', {
    onSubmit,
    formData: { sucursal: 'TJ01', descripcion: 'La caja no responde' },
  });
  fireEvent.submit(screen.getByRole('dialog').querySelector('form')!);

  const summary = screen.getByRole('alert');
  await waitFor(() => expect(document.activeElement).toBe(summary));
  expect(onSubmit).not.toHaveBeenCalled();
  expect(screen.getByRole<HTMLTextAreaElement>('textbox', { name: 'Descripción de la falla' }).value).toBe('La caja no responde');
  const area = screen.getByLabelText('Área afectada');
  expect(area.getAttribute('aria-invalid')).toBe('true');
  expect(document.getElementById(area.getAttribute('aria-describedby')!)?.textContent).toBeTruthy();
  fireEvent.click(screen.getByRole('link', { name: /Área afectada:/ }));
  expect(document.activeElement).toBe(area);
});

test('los errores desaparecen al corregirlos y un servicio se envía sin activo', async () => {
  const onSubmit = vi.fn((event) => event.preventDefault());
  function StatefulForm() {
    const [formData, setFormData] = useState<FormDataState>({
      tipoSolicitud: 'SOLICITUD_SERVICIO', sucursal: 'TJ01', areaId: 'AREA_CAJA', categoriaId: 'CAT_POS', descripcion: '',
    });
    return <TicketFormModal {...baseProps} formData={formData} onChange={(updates) => setFormData((current) => ({ ...current, ...updates }))} />;
  }
  const baseProps = {
    isOpen: true, title: 'Nuevo ticket', submitLabel: 'Guardar ticket', isSaving: false, canSubmit: true, canEdit: false,
    activeTicketBranches: [{ code: 'TJ01', name: 'Tijuana', activo: true }],
    ticketAreas: [{ id: 'AREA_CAJA', nombre: 'Caja', activo: true }],
    ticketCategories: [{ id: 'CAT_POS', areaId: 'AREA_CAJA', nombre: 'POS', activo: true }],
    ticketAssetOptions: [], selectedIssueArea: 'AREA_CAJA', issueOptionsForSelectedArea: [], selectedTicketAssetContext: null,
    users: [], sessionUser: { id: 1, nombre: 'Solicitante', username: 'solicitante', rol: 'solicitante' as const },
    onClose: vi.fn(), onSubmit, formatTicketBranchFromCatalog: (v?: string) => v || '', formatCargoFromCatalog: (v?: string) => v || '',
    normalizeTicketAttentionType: () => null, formatTicketAttentionType: String,
  };
  render(<StatefulForm />);
  fireEvent.submit(screen.getByRole('dialog').querySelector('form')!);
  expect(screen.getByRole('alert')).toBeTruthy();
  const description = screen.getByLabelText('Descripción de la falla');
  fireEvent.change(description, { target: { value: 'Necesito acceso al sistema' } });
  await waitFor(() => expect(screen.queryByRole('alert')).toBeNull());
  expect(description.getAttribute('aria-invalid')).toBeNull();
  expect(document.getElementById(description.getAttribute('aria-describedby')!)?.textContent).toContain('Indica qué');
  fireEvent.submit(screen.getByRole('dialog').querySelector('form')!);
  expect(onSubmit).toHaveBeenCalledTimes(1);
});

test('el guardado bloquea envío y cierre y anuncia su estado', () => {
  const onSubmit = vi.fn();
  renderTicketForm('admin', { isSaving: true, onSubmit });
  expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Guardando…' }).disabled).toBe(true);
  expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Cancelar' }).disabled).toBe(true);
  expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Cerrar Nuevo ticket' }).disabled).toBe(true);
  expect(screen.getByRole('status').textContent).toBe('Guardando…');
  expect(screen.getByRole('dialog').querySelector('form')?.getAttribute('aria-busy')).toBe('true');
});

test.each(['tecnico', 'solicitante', 'consulta'] as const)('el rol %s no recibe registro retroactivo', (rol) => {
  renderTicketForm(rol);
  expect(screen.queryByLabelText(/Ticket pasado/)).toBeNull();
  if (rol === 'solicitante') {
    expect(screen.queryByLabelText('Técnico responsable')).toBeNull();
    expect(screen.queryByLabelText('Tipo de atención')).toBeNull();
  }
});

test('el solicitante ve el SLA de MEDIA aunque el formulario conserve otra prioridad', () => {
  renderTicketForm('solicitante');

  expect(screen.queryByLabelText('Prioridad')).toBeNull();
  expect(screen.getByText('IT asignará la prioridad al revisar tu reporte.')).toBeTruthy();
  expect(screen.getByText('SLA estimado: 24 horas hábiles')).toBeTruthy();
});

test('el técnico conserva el selector y el SLA de la prioridad elegida', () => {
  renderTicketForm('tecnico');

  expect(screen.getByRole<HTMLSelectElement>('combobox', { name: 'Prioridad' }).value).toBe('CRITICA');
  expect(screen.getByText('SLA estimado: 2 horas hábiles')).toBeTruthy();
});
