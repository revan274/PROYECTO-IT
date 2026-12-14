import { fireEvent, render, screen, within } from '@testing-library/react';
import { expect, test, vi } from 'vitest';
import type { TicketItem } from '../../types/app';
import { MyTicketsView } from './MyTicketsView';

const base: TicketItem = {
  id: 1, descripcion: 'Necesito ayuda con mi terminal', activoTag: 'POS-01', estado: 'Abierto', prioridad: 'MEDIA',
  fecha: '2026-12-14', fechaCreacion: '2026-12-14T12:00:00Z', sucursal: 'TJ01',
};
const secret = 'NOTA-INTERNA-QUE-NUNCA-SE-MUESTRA';

function mount(tickets: TicketItem[]) {
  const report = vi.fn();
  const save = vi.fn();
  // El endpoint de detalle no calcula respuestaPendiente: llega en el resumen.
  const load = vi.fn(async (id: number) => ({ ...tickets.find((ticket) => ticket.id === id)!, respuestaPendiente: undefined }));
  render(<MyTicketsView tickets={tickets} onOpenTicketModal={report} onLoadTicketDetail={load}
    quickReport={{ branches: [{ code: 'TJ01', name: 'Tienda', activo: true }], areas: [], categories: [], isSending: false, onSubmit: vi.fn() }}
    formatTicketBranch={(code) => `${code} - Tienda`} ticketFormModal={null}
    detailProps={{
      sessionUser: { id: 1, username: 'solicitante', nombre: 'Solicitante', rol: 'solicitante' },
      canCreateTickets: true, canCreateComments: true, canEdit: false,
      ticketAttachmentLoadingId: null, ticketCommentDrafts: {}, ticketCommentResponseRequests: {}, ticketInternalNotes: {},
      formatDateTime: (date) => date || 'N/D', formatBytes: (bytes) => `${bytes} B`,
      onUploadAttachment: vi.fn(), onDownloadAttachment: vi.fn(), onDeleteAttachment: vi.fn(),
      onCommentDraftChange: vi.fn(), onCommentResponseRequestChange: vi.fn(), onInternalNoteChange: vi.fn(), onSaveComment: save,
    }} />);
  return { report, save, load };
}

test('separa estados, prioriza respuestas pendientes y limita cerrados con Ver más', () => {
  const closed = Array.from({ length: 12 }, (_, index) => ({ ...base, id: 100 + index, estado: 'Cerrado' as const }));
  mount([{ ...base, id: 2 }, { ...base, id: 1, fechaCreacion: '2026-01-01', respuestaPendiente: true }, ...closed]);
  const progress = within(screen.getByRole('region', { name: 'En curso' }));
  const cards = progress.getAllByRole('button');
  expect(cards[0].getAttribute('aria-label')).toContain('#1:');
  expect(within(cards[0]).getByText('Te pidieron una respuesta')).toBeTruthy();
  const closedRegion = within(screen.getByRole('region', { name: 'Cerrados' }));
  expect(closedRegion.getAllByRole('button', { name: /Ver detalle/ })).toHaveLength(10);
  fireEvent.click(closedRegion.getByRole('button', { name: 'Ver más' }));
  expect(closedRegion.getAllByRole('button', { name: /Ver detalle/ })).toHaveLength(12);
});

test('oculta notas internas en tarjeta y detalle incluso cuando llegan por error; reutiliza comentarios y adjuntos', async () => {
  const ticket = { ...base, ultimoComentario: secret, ultimoComentarioInterno: true, respuestaPendiente: true, historial: [
    { interna: true, fecha: '2026-12-14T15:00:00Z', accion: 'Nota interna', comentario: secret, usuario: 'IT', estado: 'Abierto' as const },
    { fecha: '2026-12-14T14:00:00Z', accion: 'Comentario', comentario: 'Comentario público visible', usuario: 'IT', estado: 'Abierto' as const },
  ] };
  const { save, load } = mount([ticket]);
  expect(screen.queryByText(secret, { exact: false })).toBeNull();
  expect(screen.getByText('Último comentario: Comentario público visible')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: /Ver detalle/ }));
  const dialog = await screen.findByRole('dialog', { name: 'Ticket #1' });
  await within(dialog).findByRole('heading', { name: 'Conversación' });
  expect(load).toHaveBeenCalledWith(1);
  expect(screen.queryByText(secret, { exact: false })).toBeNull();
  expect(within(dialog).getByPlaceholderText('Agregar comentario...')).toBeTruthy();
  expect(within(dialog).getByText('IT te hizo una pregunta. Respóndela aquí.')).toBeTruthy();
  expect(within(dialog).getByLabelText('Adjuntar archivo')).toBeTruthy();
  fireEvent.click(within(dialog).getByRole('button', { name: 'Enviar' }));
  expect(save).toHaveBeenCalledWith(1);
  fireEvent.click(within(dialog).getByRole('button', { name: 'Cerrar Ticket #1' }));
  expect(screen.queryByRole('dialog')).toBeNull();
});

test('el estado vacío permite reportar', () => {
  const { report } = mount([]);
  expect(screen.getByText('Aún no has reportado nada')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Reportar un problema' }));
  expect(screen.getByRole('dialog', { name: 'Reportar un problema' })).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Usar el formulario completo' }));
  expect(report).toHaveBeenCalledOnce();
});

test('un resumen marcado como interno sin historial oculta el texto', () => {
  mount([{ ...base, ultimoComentario: secret, ultimoComentarioInterno: true }]);
  expect(screen.queryByText(secret, { exact: false })).toBeNull();
});

test('un adjunto o cambio de estado posterior no reemplaza el comentario de la tarjeta', () => {
  mount([{ ...base, historial: [
    { tipo: 'adjunto', accion: 'Adjunto agregado', comentario: 'foto-1.jpg', usuario: 'IT', estado: 'Abierto', fecha: '2026-12-14T17:00:00Z' },
    { tipo: 'estado', accion: 'Ticket En Proceso', comentario: 'En atención', usuario: 'IT', estado: 'En Proceso', fecha: '2026-12-14T16:00:00Z' },
    { tipo: 'comentario', accion: 'Comentario', comentario: '¿Puedes probar de nuevo?', usuario: 'IT', estado: 'Abierto', fecha: '2026-12-14T15:00:00Z' },
  ] }]);
  expect(screen.getByText('Último comentario: ¿Puedes probar de nuevo?')).toBeTruthy();
  expect(screen.queryByText(/foto-1.jpg|En atención/)).toBeNull();
});

test('sin comentarios reales no hay Último comentario en la tarjeta', () => {
  mount([{ ...base, historial: [
    { tipo: 'creacion', accion: 'Ticket Creado', comentario: 'Registro inicial', usuario: 'IT', estado: 'Abierto', fecha: null },
  ] }]);
  expect(screen.queryByText(/Último comentario:/)).toBeNull();
});
