// El contador de ids: avanza uno por id entregado, y nunca reparte uno que ya exista.
//
// `meta.nextId` guarda el ÚLTIMO id entregado, porque `nextId()` incrementa y devuelve el
// valor ya incrementado. La normalización lo leía como "próximo libre" y aplicaba
// `Math.max(nextId, maxExistingId + 1)`: tras entregar el id N quedaba maxExistingId ===
// meta.nextId === N, y ese `+ 1` dejaba N + 1. Cada normalización arrastraba un +1 que la
// escritura siguiente descargaba, así que el contador avanzaba de 2 en 2 por entrada de
// auditoría y su valor terminaba reflejando cuántas veces se normalizó el documento.
//
// `normalizeDbShape` es privada del módulo, así que estas pruebas entran por la puerta real
// —`readDb` y `updateDb` sobre un DB_FILE temporal— que es además donde el defecto se
// manifestaba. DB_FILE se define ANTES del import porque store.js lo lee al cargarse.

import assert from 'node:assert/strict';
import { test, describe, before, after } from 'node:test';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const dir = mkdtempSync(path.join(os.tmpdir(), 'mesa-it-nextid-'));
const dbFile = path.join(dir, 'db.json');

const USUARIO = {
  id: 501,
  nombre: 'Admin IT',
  username: 'admin',
  passwordHash: 'scrypt-v1$00$00',
  rol: 'admin',
  departamento: 'IT',
  activo: true,
  authVersion: 0,
};

function semilla(extra = {}) {
  return {
    meta: { nextId: 600, revision: 1 },
    users: [USUARIO],
    activos: [],
    insumos: [],
    tickets: [],
    auditoria: [],
    travelAdjustments: [],
    catalogos: {
      sucursales: [], cargos: [], roles: [], areas: [], categorias: [],
    },
    ...extra,
  };
}

let store;

before(async () => {
  process.env.DB_FILE = dbFile;
  process.env.DB_BACKUP_ENABLE = 'false';
  process.env.DATABASE_URL = '';
  writeFileSync(dbFile, JSON.stringify(semilla()), 'utf8');
  store = await import('./store.js');
  // Una lectura inicial deja que cualquier migración declarada se asiente, para medir
  // desde un punto fijo y no confundir una migración con la deriva del contador.
  await store.readDb();
});

after(() => {
  rmSync(dir, { recursive: true, force: true });
});

describe('nextId reparte ids estrictamente crecientes', () => {
  test('cada llamada devuelve el valor ya incrementado', () => {
    const db = { meta: { nextId: 10 } };
    assert.equal(store.nextId(db), 11);
    assert.equal(db.meta.nextId, 11, 'meta.nextId es el último id entregado');
    assert.equal(store.nextId(db), 12);
    assert.equal(store.nextId(db), 13);
    assert.equal(db.meta.nextId, 13);
  });
});

describe('el contador avanza uno por id entregado', () => {
  test('una entrada de auditoría consume exactamente un id', async () => {
    const antes = (await store.readDb()).meta.nextId;

    await store.updateDb((db) => {
      store.pushAudit(db, { accion: 'Prueba', item: 'X', modulo: 'otros' });
    });

    const despues = (await store.readDb()).meta.nextId;
    assert.equal(despues - antes, 1, `avanzó ${despues - antes} ids por una sola entrada`);
  });

  test('tres entradas consecutivas consumen tres ids, no seis', async () => {
    const antes = (await store.readDb()).meta.nextId;

    for (let i = 0; i < 3; i++) {
      // Una mutación por llamada: cada una normaliza y escribe, que es justo donde se
      // acumulaba el arrastre.
      await store.updateDb((db) => {
        store.pushAudit(db, { accion: `Prueba ${i}`, item: 'X', modulo: 'otros' });
      });
    }

    const despues = (await store.readDb()).meta.nextId;
    assert.equal(despues - antes, 3);
  });

  test('los ids entregados no se repiten ni se saltean', async () => {
    const ids = [];
    for (let i = 0; i < 4; i++) {
      const entrada = await store.updateDb((db) => store.pushAudit(db, {
        accion: `Secuencia ${i}`, item: 'X', modulo: 'otros',
      }));
      ids.push(entrada.id);
    }
    const esperados = Array.from({ length: 4 }, (_, i) => ids[0] + i);
    assert.deepEqual(ids, esperados, `ids con saltos: ${ids.join(',')}`);
  });
});

describe('una lectura o un mutador que no cambia nada no mueven el contador', () => {
  test('tres lecturas seguidas dejan nextId igual', async () => {
    const primera = (await store.readDb()).meta.nextId;
    await store.readDb();
    const tercera = (await store.readDb()).meta.nextId;
    assert.equal(tercera, primera, 'normalizar no debe consumir ids');
  });

  test('un mutador que no toca nada no mueve nextId ni la revisión', async () => {
    const antes = await store.readDb();
    await store.updateDb(() => ({ ok: false, code: 'RECHAZADO' }));
    const despues = await store.readDb();
    assert.equal(despues.meta.nextId, antes.meta.nextId);
    assert.equal(despues.meta.revision, antes.meta.revision, 'un rechazo no debe subir la revisión');
  });
});

describe('el piso de reconstrucción cubre toda colección con id', () => {
  test('un id que solo vive en un adjunto no se vuelve a repartir', async () => {
    // Los adjuntos toman id de `nextId` pero viven anidados en cada ticket, así que
    // `maxExistingId` no los veía: si había que reconstruir el contador, podía entregar
    // un id que ya era de un adjunto.
    const conAdjunto = semilla({
      meta: { nextId: 'corrupto', revision: 1 },
      tickets: [{
        id: 700,
        estado: 'Abierto',
        descripcion: 'con evidencia',
        fecha: '2026-11-01T10:00:00.000Z',
        fechaCreacion: '2026-11-01T10:00:00.000Z',
        attachments: [{
          id: 9001,
          fileName: 'foto.png',
          storagePath: 'uploads/foto.png',
          mimeType: 'image/png',
          size: 10,
          uploadedAt: '2026-11-01T10:00:00.000Z',
          uploadedBy: 'admin',
        }],
      }],
    });

    const dir2 = mkdtempSync(path.join(os.tmpdir(), 'mesa-it-nextid2-'));
    const archivo2 = path.join(dir2, 'db.json');
    writeFileSync(archivo2, JSON.stringify(conAdjunto), 'utf8');

    try {
      // Un proceso aparte: store.js fija su DB_FILE al cargarse.
      const { execFileSync } = await import('node:child_process');
      const guion = `
        const store = await import(${JSON.stringify(new URL('./store.js', import.meta.url).href)});
        const db = await store.readDb();
        const entrada = await store.updateDb((d) => store.pushAudit(d, { accion: 'A', item: 'X', modulo: 'otros' }));
        console.log(JSON.stringify({ nextId: db.meta.nextId, idEntregado: entrada.id }));
      `;
      const salida = execFileSync(process.execPath, ['--input-type=module', '--eval', guion], {
        env: { ...process.env, DB_FILE: archivo2, DB_BACKUP_ENABLE: 'false', DATABASE_URL: '' },
        encoding: 'utf8',
      });
      const { nextId, idEntregado } = JSON.parse(salida.trim().split('\n').at(-1));

      assert.ok(nextId >= 9001, `el piso debe cubrir el adjunto 9001, quedó en ${nextId}`);
      assert.ok(idEntregado > 9001, `entregó ${idEntregado}, que colisiona con el adjunto`);
    } finally {
      rmSync(dir2, { recursive: true, force: true });
    }
  });
});
