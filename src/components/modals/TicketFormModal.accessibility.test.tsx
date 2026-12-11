import { render, screen } from '@testing-library/react';
import { expect, test, vi } from 'vitest';
import type { UserRole } from '../../types/app';
import { TicketFormModal } from './TicketFormModal';

function renderTicketForm(rol: UserRole) {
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
    />,
  );
}

test('todos los controles del formulario de ticket tienen nombre accesible', () => {
  const { container } = renderTicketForm('admin');

  const unnamed = Array.from(container.querySelectorAll('input, select, textarea, button'))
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
