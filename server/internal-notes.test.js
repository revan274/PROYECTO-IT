import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import express from 'express';

test('las notas se filtran sin usuario y se guardan sin iniciar correo ni push', async (t) => {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'mesa-notas-internas-'));
  const savedEnv = { DB_FILE: process.env.DB_FILE, DATABASE_URL: process.env.DATABASE_URL, DB_BACKUP_ENABLE: process.env.DB_BACKUP_ENABLE };
  process.env.DB_FILE = path.join(directory, 'db.json');
  process.env.DATABASE_URL = '';
  process.env.DB_BACKUP_ENABLE = 'false';
  const store = await import('./store.js');
  const helpers = await import('./utils/helpers.js');
  const { createTicketsRouter } = await import('./routes/tickets.js');
  const actor = { id: 11, nombre: 'Técnico', rol: 'tecnico', email: 'tecnico@example.test' };
  await store.updateDb((db) => {
    db.users = [actor];
    db.tickets = [{ id: 100, estado: 'Abierto', historial: [] }];
  });
  let notifications = 0;
  const router = createTicketsRouter({
    ...helpers,
    requireAuth: (req, _res, next) => { req.authUser = actor; next(); },
    notificationLedger: { iniciar: async () => { notifications += 1; return { acquired: false }; } },
    notifyTicketCreated: async () => { notifications += 1; },
    notifyTicketAssigned: async () => { notifications += 1; },
  });
  const app = express();
  app.use(express.json());
  app.use('/tickets', router);
  const server = app.listen(0, '127.0.0.1');
  t.after(async () => {
    await new Promise((resolve) => server.close(resolve));
    await store.closeStore();
    await rm(directory, { recursive: true, force: true });
    for (const [key, value] of Object.entries(savedEnv)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });
  await new Promise((resolve) => server.once('listening', resolve));
  const response = await fetch(`http://127.0.0.1:${server.address().port}/tickets/100/comments`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ comentario: 'Solo IT debe ver esto', interna: true }),
  });
  assert.equal(response.status, 201);
  assert.equal(notifications, 0);
  const ticket = (await store.readDb()).tickets[0];
  const snapshot = JSON.stringify(ticket);
  assert.equal(ticket.historial[0].interna, true);
  assert.deepEqual(helpers.serializeTicket(ticket).historial, []);
  assert.equal(helpers.serializeTicketSummary(ticket).historialCount, 0);
  assert.equal(helpers.serializeTicketSummary(ticket).ultimoComentario, '');
  assert.equal(helpers.serializeTicketSummary(ticket).ultimoComentarioInterno, false);
  for (const rol of ['tecnico', 'admin']) {
    assert.equal(helpers.serializeTicketSummary(ticket, { rol }).ultimoComentarioInterno, true);
  }
  const mixedTicket = {
    ...ticket,
    historial: [...ticket.historial, { accion: 'Comentario', comentario: 'Comentario público anterior' }],
  };
  for (const rol of ['solicitante', 'consulta']) {
    const summary = helpers.serializeTicketSummary(mixedTicket, { rol });
    assert.equal(summary.ultimoComentarioInterno, false);
    assert.equal(summary.ultimoComentario, 'Comentario público anterior');
    assert.equal(summary.historialCount, 1);
  }
  assert.equal(helpers.serializeTicketSummary({
    ...mixedTicket,
    historial: [{ accion: 'Comentario', comentario: 'Comentario público más reciente' }, ...ticket.historial],
  }, actor).ultimoComentarioInterno, false);
  assert.equal(helpers.serializeTicket(ticket, actor).historial.length, 1);
  assert.equal(JSON.stringify(ticket), snapshot);
});
