import assert from 'node:assert/strict';
import test from 'node:test';
import { setTimeout as delay } from 'node:timers/promises';

import { getStateHistoryDiagnostics, mutatePostgresStateWithLock, normalizePostgresStateWithLock } from './modules/postgres-state.js';
import { runStateRestore } from './scripts/state-restore.js';

function cloneDb(db) {
  return JSON.parse(JSON.stringify(db));
}

function createSharedPostgresState({ failUpdate = false } = {}) {
  const shared = {
    data: { meta: { nextId: 10, revision: 1 }, counter: 0 },
    version: 1,
    history: new Map(),
    statements: [],
    locked: false,
    waiters: [],
  };

  function acquire() {
    if (!shared.locked) {
      shared.locked = true;
      return Promise.resolve();
    }
    return new Promise((resolve) => shared.waiters.push(resolve));
  }

  function release() {
    const next = shared.waiters.shift();
    if (next) next();
    else shared.locked = false;
  }

  function createClient() {
    let ownsLock = false;
    let pending;
    return {
      async query(sql, params = []) {
        const statement = String(sql).trim();
        shared.statements.push(statement);
        if (statement === 'BEGIN') return { rows: [] };
        if (statement.includes('FOR UPDATE')) {
          await acquire();
          ownsLock = true;
          pending = { data: cloneDb(shared.data), version: shared.version, history: new Map(shared.history) };
          return {
            rows: [{ data: cloneDb(shared.data), version: shared.version }],
          };
        }
        if (statement.startsWith('UPDATE mesa_it_state')) {
          if (failUpdate) throw new Error('error del driver con datos sensibles');
          pending.data = JSON.parse(params[0]);
          pending.version = Number(params[1]);
          return { rows: [] };
        }
        if (statement.startsWith('INSERT INTO mesa_it_state_history')) {
          const [version, data, bytes, origen] = params;
          if (!pending.history.has(version)) pending.history.set(version, { data: JSON.parse(data), bytes, origen });
          return { rows: [] };
        }
        if (statement.startsWith('DELETE FROM mesa_it_state_history')) {
          for (const version of pending.history.keys()) {
            if (version <= params[0]) pending.history.delete(version);
          }
          return { rows: [] };
        }
        if (statement.startsWith('SELECT data FROM mesa_it_state_history')) {
          const entry = pending.history.get(params[0]);
          return { rows: entry ? [{ data: cloneDb(entry.data) }] : [] };
        }
        if (statement.startsWith('SELECT state.version AS current_version')) {
          const entry = shared.history.get(params[0]);
          return { rows: [{
            current_version: shared.version, current_data: cloneDb(shared.data),
            version: entry ? params[0] : null, bytes: entry?.bytes,
          }] };
        }
        if (statement.startsWith('SELECT version, bytes, origen, created_at')) {
          return { rows: Array.from(shared.history.entries()).reverse().map(([version, { bytes, origen }]) => ({
            version, bytes, origen, created_at: new Date(0),
          })) };
        }
        if (statement.startsWith('SELECT count(*) AS count')) {
          const rows = Array.from(shared.history.entries()).reverse().map(([version, { bytes, origen }]) => ({
            version, bytes, origen, created_at: new Date(0).toISOString(),
          }));
          return { rows: [{
            count: String(rows.length), minVersion: rows.at(-1)?.version ?? null,
            maxVersion: rows[0]?.version ?? null,
            totalBytes: String(rows.reduce((total, row) => total + row.bytes, 0)),
            latest: rows.slice(0, 20),
          }] };
        }
        if (statement === 'COMMIT' && pending) {
          Object.assign(shared, pending);
        }
        if (statement === 'COMMIT' || statement === 'ROLLBACK') {
          if (ownsLock) {
            ownsLock = false;
            release();
          }
          return { rows: [] };
        }
        throw new Error(`Consulta inesperada: ${statement}`);
      },
      release() {},
    };
  }

  return { shared, createClient };
}

test('FOR UPDATE conserva ambas mutaciones concurrentes del documento JSONB', async () => {
  const runtime = createSharedPostgresState();
  const normalize = (db) => cloneDb(db);
  const increment = async (db) => {
    const current = db.counter;
    await delay(10);
    db.counter = current + 1;
  };

  await Promise.all([
    mutatePostgresStateWithLock(runtime.createClient(), normalize, increment),
    mutatePostgresStateWithLock(runtime.createClient(), normalize, increment),
  ]);

  assert.equal(runtime.shared.data.counter, 2);
  assert.equal(runtime.shared.version, 3);
  assert.equal(runtime.shared.data.meta.revision, 3);
  assert.deepEqual([...runtime.shared.history.keys()], [1, 2]);
  assert.equal(runtime.shared.history.get(2).data.counter, 1);
});

test('una mutación fallida ejecuta ROLLBACK y no escribe estado parcial', async () => {
  const statements = [];
  const client = {
    async query(sql) {
      const statement = String(sql).trim();
      statements.push(statement);
      if (statement.includes('FOR UPDATE')) {
        return {
          rows: [{
            data: { meta: { nextId: 10, revision: 4 }, counter: 1 },
            version: 4,
          }],
        };
      }
      return { rows: [] };
    },
  };

  await assert.rejects(
    mutatePostgresStateWithLock(client, cloneDb, async (db) => {
      db.counter = 99;
      throw new Error('fallo esperado');
    }),
    /fallo esperado/,
  );

  assert.equal(statements.includes('ROLLBACK'), true);
  assert.equal(statements.includes('COMMIT'), false);
  assert.equal(statements.some((statement) => statement.startsWith('UPDATE mesa_it_state')), false);
  assert.equal(statements.some((statement) => statement.startsWith('INSERT INTO mesa_it_state_history')), false);
});

test('guarda el documento crudo incluso si el normalizador lo modifica en el mismo objeto', async () => {
  const { shared, createClient } = createSharedPostgresState();
  const previous = cloneDb(shared.data);
  await mutatePostgresStateWithLock(createClient(), (db) => {
    db.normalizado = true;
    return db;
  }, (db) => { db.counter += 1; });

  assert.deepEqual([...shared.history], [[1, {
    data: previous, bytes: Buffer.byteLength(JSON.stringify(previous)), origen: 'mutacion',
  }]]);
});

test('el arranque respalda la versión cruda solo cuando la normalización cambia el documento', async () => {
  const { shared, createClient } = createSharedPostgresState();
  const previous = cloneDb(shared.data);
  const normalize = (db) => ({ ...db, normalizado: true });
  await normalizePostgresStateWithLock(createClient(), normalize);
  await normalizePostgresStateWithLock(createClient(), normalize);
  assert.equal(shared.version, 2);
  assert.equal(shared.history.size, 1);
  assert.equal(shared.history.get(1).origen, 'arranque');
  assert.deepEqual(shared.history.get(1).data, previous);
});

test('la normalización sola no genera historial ni UPDATE durante una mutación sin cambios', async () => {
  const { shared, createClient } = createSharedPostgresState();
  const result = await mutatePostgresStateWithLock(
    createClient(), (db) => ({ ...db, normalizado: true }), () => 'sin cambios',
  );
  assert.equal(result, 'sin cambios');
  assert.equal(shared.history.size, 0);
  assert.equal(shared.statements.some((statement) => /^(INSERT|UPDATE|DELETE)/.test(statement)), false);
});

test('un UPDATE fallido revierte también el snapshot y oculta el error crudo del driver', async () => {
  const { shared, createClient } = createSharedPostgresState({ failUpdate: true });
  await assert.rejects(mutatePostgresStateWithLock(createClient(), cloneDb, (db) => {
    db.counter += 1;
  }), { message: 'No se pudo escribir el estado de Mesa IT. Versión 2.' });
  assert.ok(shared.statements.some((statement) => statement.startsWith('INSERT INTO mesa_it_state_history')));
  assert.equal(shared.statements.at(-1), 'ROLLBACK');
  assert.equal(shared.history.size, 0);
  assert.equal(shared.version, 1);
});

test('la retención conserva las últimas 10 de 15 versiones y false omite inserción y poda', async (t) => {
  const initialSettings = { STATE_HISTORY_ENABLE: process.env.STATE_HISTORY_ENABLE, STATE_HISTORY_KEEP: process.env.STATE_HISTORY_KEEP };
  t.after(() => {
    for (const [key, value] of Object.entries(initialSettings)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });
  process.env.STATE_HISTORY_ENABLE = 'true';
  process.env.STATE_HISTORY_KEEP = '10';
  const { shared, createClient } = createSharedPostgresState();
  const increment = (db) => { db.counter += 1; };
  for (let index = 0; index < 15; index += 1) {
    await mutatePostgresStateWithLock(createClient(), cloneDb, increment);
  }
  assert.deepEqual([...shared.history.keys()], [6, 7, 8, 9, 10, 11, 12, 13, 14, 15]);

  process.env.STATE_HISTORY_ENABLE = 'false';
  shared.statements.length = 0;
  await mutatePostgresStateWithLock(createClient(), cloneDb, increment);
  assert.equal(shared.version, 17);
  assert.equal(shared.history.size, 10);
  assert.equal(shared.statements.some((statement) => /^(INSERT|DELETE)/.test(statement)), false);
});

test('el diagnóstico devuelve solo metadatos y limita el listado a 20 versiones', async () => {
  const { shared, createClient } = createSharedPostgresState();
  for (let version = 1; version <= 21; version += 1) {
    shared.history.set(version, { bytes: 50, origen: 'mutacion', data: { privado: true } });
  }
  const diagnostics = await getStateHistoryDiagnostics(createClient());
  assert.equal(diagnostics.count, 21);
  assert.equal(diagnostics.minVersion, 1);
  assert.equal(diagnostics.maxVersion, 21);
  assert.equal(diagnostics.totalBytes, 1050);
  assert.deepEqual(diagnostics.latest.map(({ version }) => version), Array.from({ length: 20 }, (_, i) => 21 - i));
  assert.equal(diagnostics.latest.some((row) => Object.hasOwn(row, 'data')), false);
});

test('la CLI lista y simula sin escribir, y restaura como una versión nueva sin podar', async () => {
  const { shared, createClient } = createSharedPostgresState();
  const target = cloneDb(shared.data);
  const increment = (db) => { db.counter += 1; };
  await mutatePostgresStateWithLock(createClient(), cloneDb, increment);
  await mutatePostgresStateWithLock(createClient(), cloneDb, increment);
  const current = cloneDb(shared.data);
  shared.statements.length = 0;

  const output = [];
  let closed = 0;
  const options = {
    env: { DATABASE_URL: 'postgres://test' },
    openPool: () => ({ ...createClient(), connect: async () => createClient(), end: async () => { closed += 1; } }),
    log: (line) => output.push(line),
    error: (line) => output.push(line),
  };
  assert.equal(await runStateRestore(['--version', '1'], options), 1);
  assert.match(output.pop(), /Uso:/);
  assert.equal(await runStateRestore(['--list'], options), 0);
  assert.equal(await runStateRestore(['--version', '1', '--dry-run'], options), 0);
  assert.match(output.at(-2), /Versión actual 3 \(\d+ bytes\)/);
  assert.match(output.at(-1), /Versión seleccionada 1 \(\d+ bytes\)/);
  assert.equal(shared.statements.length, 2);
  assert.ok(shared.statements.every((statement) => statement.startsWith('SELECT')));
  assert.equal(shared.version, 3);
  assert.deepEqual([...shared.history.keys()], [1, 2]);

  shared.statements.length = 0;
  assert.equal(await runStateRestore(['--version', '1', '--confirm'], options), 0);
  assert.equal(shared.version, 4);
  assert.deepEqual(shared.data, { ...target, meta: { ...target.meta, revision: 4 } });
  assert.deepEqual(shared.history.get(3), {
    data: current, bytes: Buffer.byteLength(JSON.stringify(current)), origen: 'restauracion',
  });
  assert.deepEqual([...shared.history.keys()], [1, 2, 3]);
  assert.equal(shared.statements.some((statement) => statement.startsWith('DELETE')), false);
  assert.equal(closed, 3);
});
