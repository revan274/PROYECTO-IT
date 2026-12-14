import assert from 'node:assert/strict';
import test from 'node:test';
import { isCommentHistoryEntry } from '../shared/ticket-history.js';
import { serializeTicketSummary } from './utils/helpers.js';

const comment = { tipo: 'comentario', accion: 'Comentario', comentario: 'Comentario real', actorId: 2 };
const note = { tipo: 'nota-interna', accion: 'Nota interna', interna: true, comentario: 'SECRETO-IT' };
const nonComments = [
  { tipo: 'adjunto', accion: 'Adjunto agregado', comentario: 'foto-1.jpg' },
  { tipo: 'estado', accion: 'Ticket En Proceso', comentario: 'Se inició la atención' },
  { tipo: 'creacion', accion: 'Ticket Creado', comentario: 'Registro inicial' },
  { tipo: 'asignacion', accion: 'Ticket Asignado', comentario: 'Técnico asignado' },
  { tipo: 'solucion', accion: 'Ticket Resuelto', comentario: 'Se cambió el cable' },
];

test('la regla compartida acepta solo comentarios, notas y comentarios legacy sin tipo', () => {
  for (const entry of [comment, note, { accion: 'Comentario' }, { tipo: '', accion: 'Comentario' }]) assert.equal(isCommentHistoryEntry(entry), true);
  for (const entry of [null, undefined, {}, ...nonComments, { tipo: 'adjunto', accion: 'Comentario' }, { comentario: 'Texto suelto' }]) {
    assert.equal(isCommentHistoryEntry(entry), false);
  }
});

test('los hitos posteriores no reemplazan un comentario real ni marcan el resumen como interno', () => {
  const ticket = { id: 1, historial: [...nonComments, comment] };
  const before = JSON.stringify(ticket);
  for (const rol of ['admin', 'tecnico', 'consulta', 'solicitante']) {
    const summary = serializeTicketSummary(ticket, { rol });
    assert.equal(summary.ultimoComentario, 'Comentario real');
    assert.equal(summary.ultimoComentarioInterno, false);
    assert.equal(summary.historialCount, 6);
  }
  assert.equal(JSON.stringify(ticket), before);
});

test('sin comentarios el resumen queda vacío, incluso con textos de creación y adjuntos', () => {
  for (const historial of [[], nonComments]) {
    const summary = serializeTicketSummary({ id: 1, historial }, { rol: 'tecnico' });
    assert.equal(summary.ultimoComentario, '');
    assert.equal(summary.ultimoComentarioInterno, false);
  }
});

test('las notas siguen filtradas antes de elegir el comentario, para solicitante, consulta y sin usuario', () => {
  const ticket = { id: 1, historial: [...nonComments, note, comment] };
  for (const user of [undefined, { rol: 'consulta' }, { rol: 'solicitante' }]) {
    const summary = serializeTicketSummary(ticket, user);
    assert.equal(summary.ultimoComentario, 'Comentario real');
    assert.equal(summary.ultimoComentarioInterno, false);
    assert.equal(JSON.stringify(summary).includes('SECRETO-IT'), false);
  }
  for (const rol of ['admin', 'tecnico']) {
    const summary = serializeTicketSummary(ticket, { rol });
    assert.equal(summary.ultimoComentario, 'SECRETO-IT');
    assert.equal(summary.ultimoComentarioInterno, true);
  }
});

test('un comentario legacy con acción Comentario sigue apareciendo', () => {
  assert.equal(serializeTicketSummary({ id: 1, historial: [
    nonComments[0], { accion: 'Comentario', comentario: 'Respuesta anterior' },
  ] }).ultimoComentario, 'Respuesta anterior');
});
