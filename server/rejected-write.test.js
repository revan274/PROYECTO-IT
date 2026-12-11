// Una petición rechazada no debe escribir el documento de estado.
//
// El documento completo se reescribe bajo el lock global en cada mutación, y cada escritura
// sube `version`, lo que invalida el ETag de `/api/bootstrap` de todos los clientes
// conectados. Así que "no cambió nada" tiene que significar "no se escribe nada".
//
// Lo que fallaba: la foto previa se tomaba del documento CRUDO y la posterior del
// NORMALIZADO. Cualquier reparación de la normalización —una fecha desalineada, un campo
// ausente— era indistinguible de un cambio del mutador, y un 409 terminaba commiteando.
//
// Las pruebas existentes en `postgres-state.test.js` no lo detectaban porque usan
// `normalize = cloneDb`, un normalizador identidad. El caso real es el contrario: un
// normalizador que repara. Estas pruebas usan uno que repara a propósito.

import assert from 'node:assert/strict';
import { test, describe } from 'node:test';

import { mutatePostgresStateWithLock } from './modules/postgres-state.js';

function clonar(db) {
  return JSON.parse(JSON.stringify(db));
}

/**
 * Cliente falso que registra las sentencias y guarda el documento escrito.
 * `data` es el documento CRUDO en la base, tal como lo devolvería el SELECT.
 */
function crearCliente({ data, version = 1 }) {
  const sentencias = [];
  const escrituras = [];
  const estado = { data, version };
  const client = {
    async query(sql, params = []) {
      const sentencia = String(sql).trim();
      sentencias.push(sentencia);
      if (sentencia === 'BEGIN') return { rows: [] };
      if (sentencia.includes('FOR UPDATE')) {
        return { rows: [{ data: clonar(estado.data), version: estado.version }] };
      }
      if (sentencia.startsWith('INSERT INTO mesa_it_state_history') || sentencia.startsWith('DELETE FROM mesa_it_state_history')) {
        return { rows: [] };
      }
      if (sentencia.startsWith('UPDATE mesa_it_state')) {
        escrituras.push({ data: JSON.parse(params[0]), version: Number(params[1]) });
        estado.data = JSON.parse(params[0]);
        estado.version = Number(params[1]);
        return { rows: [] };
      }
      if (sentencia === 'COMMIT' || sentencia === 'ROLLBACK') return { rows: [] };
      throw new Error(`Consulta inesperada: ${sentencia}`);
    },
  };
  const huboEscritura = () => escrituras.length > 0;
  return { client, sentencias, escrituras, estado, huboEscritura };
}

/**
 * Normalizador que repara el invariante `fecha === fechaCreacion`, igual que
 * `domain/ticket-lifecycle.js`. Es la reparación que disparaba el fallo.
 */
function normalizarReparando(db) {
  const copia = clonar(db);
  copia.meta = copia.meta || { nextId: 1, revision: 1 };
  copia.tickets = (Array.isArray(copia.tickets) ? copia.tickets : []).map((ticket) => ({
    ...ticket,
    fecha: ticket.fechaCreacion ?? ticket.fecha,
  }));
  return copia;
}

/** Documento crudo con un ticket que viola el invariante, como el que llegaba a disco. */
function documentoConFechaDesalineada() {
  return {
    meta: { nextId: 3064, revision: 65 },
    tickets: [{
      id: 10,
      estado: 'Abierto',
      fecha: '2026-11-28T02:17:57.838Z',
      fechaCreacion: '2026-11-28T02:17:57.837Z',
    }],
  };
}

describe('un mutador que no cambia nada no escribe', () => {
  test('con un documento que la normalización repara, el rechazo no commitea', async () => {
    // Este es el 409 exacto: el mutador devuelve un código de error sin tocar el documento.
    const h = crearCliente({ data: documentoConFechaDesalineada(), version: 65 });

    const resultado = await mutatePostgresStateWithLock(
      h.client,
      normalizarReparando,
      async () => ({ ok: false, code: 'STOCK_INSUFICIENTE' }),
    );

    assert.deepEqual(resultado, { ok: false, code: 'STOCK_INSUFICIENTE' });
    assert.equal(h.huboEscritura(), false, 'una petición rechazada no debe escribir');
    assert.equal(h.estado.version, 65, 'la versión no debe subir: invalida el ETag de todos');
    assert.equal(h.estado.data.meta.nextId, 3064, 'nextId no debe avanzar');
  });

  test('un mutador que devuelve un valor sin mutar tampoco escribe', async () => {
    const h = crearCliente({ data: documentoConFechaDesalineada(), version: 65 });
    await mutatePostgresStateWithLock(h.client, normalizarReparando, async (db) => db.tickets[0].id);
    assert.equal(h.huboEscritura(), false);
    assert.equal(h.estado.version, 65);
  });

  test('la asignación de meta.revision no cuenta como cambio', async () => {
    // mutatePostgresStateWithLock escribe `db.meta.revision = currentVersion` antes de
    // llamar al mutador. Si la revisión del documento crudo discrepa de la columna version
    // —y discrepan con normalidad— esa asignación no debe disparar una escritura.
    const data = documentoConFechaDesalineada();
    data.meta.revision = 1; // desalineada respecto de version
    const h = crearCliente({ data, version: 65 });

    await mutatePostgresStateWithLock(h.client, normalizarReparando, async () => ({ ok: false }));

    assert.equal(h.huboEscritura(), false);
  });

  test('un normalizador no determinista no provoca escrituras fantasma', async () => {
    // `normalizeDbShape` genera un hash aleatorio para los usuarios sin passwordHash, así
    // que no es determinista. Comparando crudo contra normalizado, eso bastaba para que
    // CADA petición escribiera. La foto previa sale del mismo objeto normalizado, así que
    // la aleatoriedad ya no entra en la comparación.
    const h = crearCliente({ data: { meta: { nextId: 1, revision: 1 }, users: [{ id: 1 }] }, version: 1 });

    const normalizarConAleatorio = (db) => {
      const copia = clonar(db);
      copia.users = copia.users.map((u) => ({ ...u, passwordHash: `hash-${Math.random()}` }));
      return copia;
    };

    await mutatePostgresStateWithLock(h.client, normalizarConAleatorio, async () => ({ ok: false }));

    assert.equal(h.huboEscritura(), false, 'un normalizador aleatorio no debe forzar escritura');
  });
});

describe('un mutador que sí cambia algo escribe una vez', () => {
  test('la escritura ocurre y la versión sube exactamente uno', async () => {
    const h = crearCliente({ data: documentoConFechaDesalineada(), version: 65 });

    await mutatePostgresStateWithLock(h.client, normalizarReparando, async (db) => {
      db.tickets[0].estado = 'Cerrado';
      return { ok: true };
    });

    assert.equal(h.escrituras.length, 1);
    assert.equal(h.estado.version, 66);
    assert.equal(h.estado.data.meta.revision, 66, 'revision y version deben ir juntas');
    assert.equal(h.estado.data.tickets[0].estado, 'Cerrado');
  });

  test('la reparación de la normalización se persiste junto al cambio real', async () => {
    // No se pierde: cuando hay una mutación de verdad, el documento que se escribe es el
    // normalizado, así que la fecha desalineada queda corregida en disco de paso.
    const h = crearCliente({ data: documentoConFechaDesalineada(), version: 65 });

    await mutatePostgresStateWithLock(h.client, normalizarReparando, async (db) => {
      db.tickets[0].estado = 'Cerrado';
    });

    const escrito = h.escrituras[0].data.tickets[0];
    assert.equal(escrito.fecha, escrito.fechaCreacion, 'el invariante queda reparado en disco');
  });

  test('agregar una entrada de auditoría es un cambio y escribe', async () => {
    const h = crearCliente({ data: { meta: { nextId: 5, revision: 2 }, auditoria: [] }, version: 2 });

    await mutatePostgresStateWithLock(h.client, normalizarReparando, async (db) => {
      db.auditoria = [{ id: 6, accion: 'Alta Ticket' }];
      db.meta.nextId = 6;
    });

    assert.equal(h.escrituras.length, 1);
    assert.equal(h.estado.data.auditoria.length, 1);
  });
});

describe('el rechazo sigue liberando el lock', () => {
  test('un rechazo sin escritura commitea la transacción, no la deja abierta', async () => {
    const h = crearCliente({ data: documentoConFechaDesalineada(), version: 65 });

    await mutatePostgresStateWithLock(h.client, normalizarReparando, async () => ({ ok: false }));

    assert.ok(h.sentencias.includes('BEGIN'));
    assert.ok(h.sentencias.includes('COMMIT'), 'sin COMMIT el lock FOR UPDATE queda tomado');
    assert.equal(h.sentencias.includes('ROLLBACK'), false);
  });

  test('un mutador que lanza sigue haciendo ROLLBACK', async () => {
    const h = crearCliente({ data: documentoConFechaDesalineada(), version: 65 });

    await assert.rejects(
      mutatePostgresStateWithLock(h.client, normalizarReparando, async () => {
        throw new Error('fallo esperado');
      }),
      /fallo esperado/,
    );

    assert.ok(h.sentencias.includes('ROLLBACK'));
    assert.equal(h.huboEscritura(), false);
  });
});
