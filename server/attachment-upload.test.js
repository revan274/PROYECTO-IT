import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import express from 'express';

test('la autorización previa no llama save; una pérdida de acceso concurrente se comprueba de nuevo y limpia el archivo', async (t) => {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'mesa-adjuntos-policy-'));
  const savedEnv = { DB_FILE: process.env.DB_FILE, DATABASE_URL: process.env.DATABASE_URL, DB_BACKUP_ENABLE: process.env.DB_BACKUP_ENABLE };
  process.env.DB_FILE = path.join(directory, 'db.json');
  process.env.DATABASE_URL = '';
  process.env.DB_BACKUP_ENABLE = 'false';
  const store = await import('./store.js');
  const helpers = await import('./utils/helpers.js');
  const { createTicketsRouter } = await import('./routes/tickets.js');
  const actor = { id: 12, nombre: 'Solicitante', username: 'solicitante', rol: 'solicitante' };
  await store.updateDb((db) => {
    db.users = [actor];
    db.tickets = [{ id: 100, estado: 'Abierto', solicitadoPorId: 11, historial: [], attachments: [] }];
  });
  const save = t.mock.fn(async () => {
    await store.updateDb((db) => { db.tickets[0].requesterUserId = 11; });
  });
  const remove = t.mock.fn(async () => {});
  const router = createTicketsRouter({
    ...helpers,
    requireAuth: (req, _res, next) => { req.authUser = actor; next(); },
    TICKET_ATTACHMENT_MAX_BYTES: 1024,
    TICKET_ATTACHMENT_MAX_COUNT: 10,
    toAbsoluteAttachmentPath: () => path.join(directory, 'evidencia.txt'),
    attachmentStore: { save, remove },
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
  const upload = (id) => fetch(`http://127.0.0.1:${server.address().port}/tickets/${id}/attachments`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ fileName: 'evidencia.txt', contentBase64: Buffer.from('Evidencia').toString('base64') }),
  });
  assert.equal((await upload(100)).status, 403);
  assert.equal((await upload(999)).status, 404);
  assert.equal(save.mock.callCount(), 0);
  assert.equal(remove.mock.callCount(), 0);
  await store.updateDb((db) => { db.tickets[0].requesterUserId = actor.id; });
  assert.equal((await upload(100)).status, 403);
  assert.equal(save.mock.callCount(), 1);
  assert.equal(remove.mock.callCount(), 1);
  assert.deepEqual((await store.readDb()).tickets[0].attachments, []);
});
