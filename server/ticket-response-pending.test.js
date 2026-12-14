import assert from 'node:assert/strict';
import test from 'node:test';
import { serializeTicketSummary } from './utils/helpers.js';

const requested = { tipo: 'comentario', accion: 'Comentario', actorId: 2, comentario: '¿Puedes enviarnos una foto?', requiereRespuesta: true };
const reply = { tipo: 'comentario', accion: 'Comentario', actorId: 1, comentario: 'Aquí está la información.', requiereRespuesta: false };
const note = { ...requested, tipo: 'nota-interna', accion: 'Nota interna', interna: true, comentario: 'SOLO-IT' };

for (const [name, history, expected] of [
  ['sin comentarios', [], false],
  ['IT pide respuesta', [requested], true],
  ['el solicitante ya respondió', [reply, requested], false],
  ['el último comentario de IT no pide respuesta', [{ ...requested, requiereRespuesta: false }, requested], false],
  ['nota interna posterior a la petición', [note, requested], true],
  ['nota interna posterior a la respuesta', [note, reply, requested], false],
  ['solo una nota interna', [note], false],
  ['el solicitante pide respuesta a IT', [{ ...reply, requiereRespuesta: true }], false],
  ['actor desconocido', [{ ...requested, actorId: null }], false],
  ['un cambio de estado no es una respuesta', [{ tipo: 'estado', accion: 'En Proceso', comentario: 'En atención' }, requested], true],
]) {
  test(`respuestaPendiente: ${name}`, () => {
    const ticket = { id: 10, requesterUserId: 1, solicitadoPorId: 1, historial: history };
    const before = JSON.stringify(ticket);
    for (const user of [undefined, { rol: 'solicitante' }, { rol: 'consulta' }, { rol: 'tecnico' }]) {
      assert.equal(serializeTicketSummary(ticket, user).respuestaPendiente, expected);
    }
    assert.equal(JSON.stringify(ticket), before);
  });
}

test('respuestaPendiente exige identidad del solicitante y admite el alias legacy', () => {
  assert.equal(serializeTicketSummary({ id: 10, historial: [requested] }).respuestaPendiente, false);
  assert.equal(serializeTicketSummary({ id: 10, solicitadoPorId: 1, historial: [requested] }).respuestaPendiente, true);
});
