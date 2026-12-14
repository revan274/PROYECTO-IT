import { fireEvent, render, screen, within } from '@testing-library/react';
import { expect, test, vi } from 'vitest';
import type { TicketHistoryEntry, TicketItem } from '../../types/app';
import { formatDateTime } from '../../utils/format';
import { RequesterTicketDetail, type RequesterTicketDetailProps } from './RequesterTicketDetail';

const date = '2026-12-14T19:54:46.560Z';
const entry = (patch: Partial<TicketHistoryEntry>): TicketHistoryEntry => ({
  fecha: date, usuario: 'Equipo IT', actorId: 502, accion: 'Comentario', tipo: 'comentario', estado: 'Abierto', ...patch,
});
const ticket: TicketItem = {
  id: 42, descripcion: 'La impresora de caja no responde', activoTag: '', estado: 'Resuelto', prioridad: 'MEDIA',
  sucursal: 'TC01', fecha: date, fechaCreacion: date, fechaResolucion: date,
  solucionAplicada: 'Reemplazamos el cable de la impresora', diagnostico: 'DIAGNOSTICO-TECNICO-OCULTO',
  respuestaPendiente: true,
  ciclos: [{ id: '1', numero: 1, fechaInicio: date, fechaPrimeraAtencion: date, estado: 'Resuelto', prioridad: 'MEDIA' }],
  attachments: [{ id: 7, fileName: 'foto-1.jpg', size: 1234, uploadedAt: date }],
  historial: [
    entry({ tipo: 'nota-interna', accion: 'Nota interna', interna: true, comentario: 'NOTA-INTERNA-SECRETA' }),
    entry({ tipo: 'solucion', accion: 'Ticket Resuelto', estado: 'Resuelto', comentario: 'La impresión quedó funcionando', before: { estado: 'Abierto' }, after: { estado: 'Resuelto' } }),
    entry({ tipo: 'asignacion', accion: 'Ticket Asignado', comentario: 'ASIGNACION-TECNICA-OCULTA' }),
    entry({ tipo: 'adjunto', accion: 'Adjunto agregado', after: { fileName: 'foto-1.jpg', attachmentId: 7 } }),
    entry({ usuario: 'Cajera', actorId: 1, nombreMostrado: 'Ana de cajas', comentario: 'Ya revisé la conexión', fecha: '2026-12-14T19:00:00Z' }),
    entry({ usuario: 'tecnico', nombreMostrado: 'Luis de IT', comentario: '¿Puedes revisar el cable?', fecha: '2026-12-14T18:00:00Z' }),
    entry({ tipo: 'creacion', accion: 'Ticket Creado', comentario: 'Registro inicial', fecha: '2026-12-14T17:00:00Z' }),
  ],
};

function props(overrides: Partial<TicketItem> = {}): RequesterTicketDetailProps {
  return {
    ticket: { ...ticket, ...overrides }, sessionUser: { id: 1, nombre: 'Ana de cajas', username: 'ana', rol: 'solicitante' },
    canCreateTickets: true, canCreateComments: true, ticketAttachmentLoadingId: null, ticketCommentDrafts: {},
    formatDateTime, formatBytes: (bytes) => `${bytes} B`, formatTicketBranch: (code) => `${code} - Camargo`,
    onUploadAttachment: vi.fn(), onDownloadAttachment: vi.fn(), onCommentDraftChange: vi.fn(), onSaveComment: vi.fn(),
  };
}

test('presenta resumen y conversación pública sin datos técnicos, diagnóstico ni notas internas', () => {
  const view = render(<RequesterTicketDetail {...props()} />);
  const summary = within(screen.getByRole('region', { name: 'Resumen' }));
  expect(summary.getByText('Resuelto')).toBeTruthy();
  expect(summary.getByText('TC01 - Camargo')).toBeTruthy();
  expect(summary.getByText('Solución aplicada')).toBeTruthy();
  expect(summary.getByText('Reemplazamos el cable de la impresora')).toBeTruthy();
  expect(view.container.textContent).not.toMatch(/Actor|2026-12-14T|Antes|Después|Ciclos de atención|SLA|DIAGNOSTICO|NOTA-INTERNA|ASIGNACION|Registro inicial|nota-interna|creacion|solucion|adjunto/);
  expect(screen.queryByRole('checkbox')).toBeNull();
  expect(screen.queryByText(/requiere respuesta|nota interna/i)).toBeNull();
  expect(screen.getAllByText(formatDateTime(date)).length).toBeGreaterThan(0);
  expect(screen.getAllByRole('region').map((region) => region.getAttribute('aria-label'))).toEqual(['Resumen', 'Conversación', 'Adjuntos', 'Responder']);
});

test('los comentarios se ordenan de antiguos a recientes y distinguen al solicitante de IT', () => {
  render(<RequesterTicketDetail {...props()} />);
  const own = screen.getByRole('article', { name: 'Comentario de Ana de cajas' });
  const it = screen.getByRole('article', { name: 'Comentario de Luis de IT' });
  expect(within(own).getByText('Ana de cajas (tú)')).toBeTruthy();
  expect(within(it).getByText('Luis de IT')).toBeTruthy();
  expect(own.className).toContain('bg-brand-soft');
  expect(it.className).toContain('bg-surface-sunken');
  expect(own.closest('li')?.className).toContain('justify-end');
  expect(it.closest('li')?.className).toContain('justify-start');
  const messages = within(screen.getByRole('region', { name: 'Conversación' })).getAllByRole('listitem');
  expect(messages[0].textContent).toContain('Reportaste el problema');
  expect(messages[1].textContent).toContain('¿Puedes revisar el cable?');
  expect(messages[2].textContent).toContain('Ya revisé la conexión');
  expect(screen.getByText('Equipo IT adjuntó foto-1.jpg')).toBeTruthy();
  expect(screen.getByText('El ticket pasó a Resuelto')).toBeTruthy();
  expect(screen.getByText('La impresión quedó funcionando')).toBeTruthy();
});

test.each([true, false, undefined])('avisa que IT espera respuesta solo cuando respuestaPendiente es true (%s)', (respuestaPendiente) => {
  render(<RequesterTicketDetail {...props({ respuestaPendiente })} />);
  expect(Boolean(screen.queryByText('IT te hizo una pregunta. Respóndela aquí.'))).toBe(respuestaPendiente === true);
});

test('reutiliza los handlers de borrador, comentario, descarga y subida', () => {
  const config = props();
  render(<RequesterTicketDetail {...config} />);
  fireEvent.change(screen.getByLabelText('Tu respuesta'), { target: { value: 'Ya funciona, gracias' } });
  expect(config.onCommentDraftChange).toHaveBeenCalledWith(42, 'Ya funciona, gracias');
  fireEvent.click(screen.getByRole('button', { name: 'Enviar' }));
  expect(config.onSaveComment).toHaveBeenCalledOnce();
  expect(config.onSaveComment).toHaveBeenCalledWith(42);
  fireEvent.click(screen.getByRole('button', { name: 'Descargar' }));
  expect(config.onDownloadAttachment).toHaveBeenCalledWith(42, ticket.attachments![0]);
  const files = [new File(['foto'], 'otra.jpg', { type: 'image/jpeg' })];
  fireEvent.change(screen.getByLabelText('Adjuntar archivo'), { target: { files } });
  expect(config.onUploadAttachment).toHaveBeenCalledWith(42, files);
});

test('registros legacy usan usuario y fecha desconocida legible, sin inventar actores ni hitos', () => {
  render(<RequesterTicketDetail {...props({ fechaResolucion: null, historial: [
    entry({ tipo: undefined, actorId: null, usuario: 'Ana de cajas', comentario: 'Comentario anterior', fecha: null, fechaLegacy: 'FECHA-CRUDA-LEGACY' }),
    entry({ tipo: undefined, accion: 'Ticket Creado', fecha: null }),
    entry({ tipo: undefined, accion: 'Ticket En Proceso', estado: 'En Proceso', fecha: null }),
    entry({ tipo: 'prioridad', accion: 'Prioridad Ticket', comentario: 'PRIORIDAD-OCULTA' }),
  ] })} />);
  expect(screen.getByRole('article', { name: 'Comentario de Ana de cajas' }).className).toContain('bg-brand-soft');
  expect(screen.getByText('Reportaste el problema')).toBeTruthy();
  expect(screen.getByText('El ticket pasó a En Proceso')).toBeTruthy();
  expect(screen.queryByText(/FECHA-CRUDA|PRIORIDAD-OCULTA/)).toBeNull();
});
