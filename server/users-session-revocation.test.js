// Revocación de sesiones en `PATCH /api/users/:id`.
//
// `requireAuth` empareja cada sesión por `authVersion`: si el usuario guardado tiene otra
// versión que la de la sesión, la sesión muere. Subir `authVersion` es entonces lo que
// echa a quien tenga un token vivo. Si el bump se saltea al cambiar el password, un
// atacante con un token robado sigue dentro las 12 h del TTL aunque la víctima ya haya
// cambiado su clave. Por eso se verifica por la ruta real y no con una réplica de la condición.
//
// La condición (`shouldRevokeSessions`) es una variable local no exportada, así que se entra
// por la puerta: un router de Express real, montado sobre un servidor efímero y atacado con
// `fetch`, contra el store real apuntando a un DB_FILE temporal. Se eligió HTTP real y no un
// req/res falso porque así también corre el parseo JSON y la cadena de middlewares tal cual
// la ve un cliente; solo se sustituyen las dependencias que no son el objeto de la prueba
// (autenticación, permisos, auditoría, hash). DB_FILE se define ANTES del import porque
// store.js lo lee al cargarse (mismo patrón que next-id.test.js).

import assert from 'node:assert/strict';
import { test, describe, before, after, beforeEach } from 'node:test';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import express from 'express';

const dir = mkdtempSync(path.join(os.tmpdir(), 'mesa-it-revocacion-'));
const dbFile = path.join(dir, 'db.json');

const ACTOR_ID = 501;
const OBJETIVO_ID = 502;
const AUTH_VERSION_INICIAL = 3;
const PASSWORD_NUEVO = 'una-clave-larga-123';

const ACTOR = {
  id: ACTOR_ID, nombre: 'Admin IT', username: 'admin', passwordHash: 'x', rol: 'admin',
  departamento: 'IT', activo: true, authVersion: 0,
};
const OBJETIVO = {
  id: OBJETIVO_ID, nombre: 'Tomás Gil', username: 'tgil', passwordHash: 'x', rol: 'tecnico',
  departamento: 'IT', email: 'tgil@example.com', activo: true, authVersion: AUTH_VERSION_INICIAL,
};

let store;
let servidor;
let baseUrl;
let revocados;
let rolesDeshabilitados;

function semilla() {
  return {
    meta: { nextId: 600, revision: 1 },
    users: [ACTOR, OBJETIVO],
    activos: [],
    insumos: [],
    tickets: [],
    auditoria: [],
    travelAdjustments: [],
    catalogos: {
      sucursales: [], cargos: [], roles: [], areas: [], categorias: [],
    },
  };
}

async function montarServidor() {
  const { createUsersRouter } = await import('./routes/users.js');
  const helpers = await import('./utils/helpers.js');
  const { normalizeKnownUserRole } = await import('./domain/roles.js');
  const router = createUsersRouter({
    requireAuth: (req, _res, next) => { req.authUser = { ...ACTOR }; next(); },
    ensurePermission: () => true,
    createUserPasswordHash: (password) => `hash:${password}`,
    roleIsEnabledByCatalog: (_db, rol) => !rolesDeshabilitados.has(rol),
    getRequestActor: () => ({ usuario: 'Admin IT' }),
    pushAuditWithContext: () => undefined,
    asNonEmptyString: helpers.asNonEmptyString,
    normalizeUserRole: normalizeKnownUserRole,
    getCatalogsFromDb: () => ({ cargos: ['IT'] }),
    normalizeUserCargo: (valor) => String(valor).toUpperCase(),
    toInt: helpers.toInt,
    nextId: store.nextId,
    countActiveAdmins: helpers.countActiveAdmins,
    revokeSessionsByUserId: async (id) => { revocados.push(id); },
    isValidEmail: helpers.isValidEmail,
    normalizeTextKey: helpers.normalizeTextKey,
    CLOSED_STATES: new Set(['Cerrado', 'Resuelto']),
    canEditByRole: helpers.canEditByRole,
  });
  const app = express();
  app.use(express.json());
  app.use('/api/users', router);
  await new Promise((resolve) => { servidor = app.listen(0, '127.0.0.1', resolve); });
  baseUrl = `http://127.0.0.1:${servidor.address().port}`;
}

async function parchar(cambios, id = OBJETIVO_ID) {
  const res = await fetch(`${baseUrl}/api/users/${id}`, {
    method: 'PATCH',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(cambios),
  });
  return { status: res.status, cuerpo: await res.json() };
}

async function authVersionDelObjetivo() {
  const db = await store.readDb();
  return db.users.find((u) => u.id === OBJETIVO_ID).authVersion;
}

before(async () => {
  process.env.DB_FILE = dbFile;
  process.env.DB_BACKUP_ENABLE = 'false';
  process.env.DATABASE_URL = '';
  writeFileSync(dbFile, JSON.stringify(semilla()), 'utf8');
  store = await import('./store.js');
  await store.readDb();
  await montarServidor();
});

beforeEach(async () => {
  revocados = [];
  rolesDeshabilitados = new Set();
  // Cada prueba parte del mismo usuario, con authVersion conocido y distinto de cero para
  // que "sube en uno" no se confunda con "se normalizó desde cero".
  await store.updateDb((db) => {
    db.users = [{ ...ACTOR }, { ...OBJETIVO }];
  });
});

after(async () => {
  await new Promise((resolve) => { servidor.close(resolve); });
  rmSync(dir, { recursive: true, force: true });
});

describe('PATCH /api/users/:id sube authVersion (revoca las sesiones vivas)', () => {
  test('al cambiar el password', async () => {
    const { status } = await parchar({ password: PASSWORD_NUEVO });
    assert.equal(status, 200);
    // Este es el caso crítico: el cambio de clave tiene que echar al token robado.
    assert.equal(await authVersionDelObjetivo(), AUTH_VERSION_INICIAL + 1);
    assert.deepEqual(revocados, [OBJETIVO_ID]);
  });

  test('al cambiar el username', async () => {
    const { status } = await parchar({ username: 'tomas.gil' });
    assert.equal(status, 200);
    // requireAuth también empareja por username: la sesión vieja ya no debe valer.
    assert.equal(await authVersionDelObjetivo(), AUTH_VERSION_INICIAL + 1);
    assert.deepEqual(revocados, [OBJETIVO_ID]);
  });

  test('al cambiar el rol', async () => {
    const { status } = await parchar({ rol: 'consulta' });
    assert.equal(status, 200);
    // Una sesión emitida con privilegios anteriores no puede sobrevivir a la degradación.
    assert.equal(await authVersionDelObjetivo(), AUTH_VERSION_INICIAL + 1);
    assert.deepEqual(revocados, [OBJETIVO_ID]);
  });

  test('al desactivar al usuario', async () => {
    const { status } = await parchar({ activo: false });
    assert.equal(status, 200);
    assert.equal(await authVersionDelObjetivo(), AUTH_VERSION_INICIAL + 1);
    assert.deepEqual(revocados, [OBJETIVO_ID]);
  });

  test('con varios cambios a la vez sube una sola vez, no una por cambio', async () => {
    await parchar({ password: PASSWORD_NUEVO, username: 'otro.usuario', rol: 'consulta' });
    assert.equal(await authVersionDelObjetivo(), AUTH_VERSION_INICIAL + 1);
  });

  test('el password nuevo se guarda hasheado, no en claro', async () => {
    await parchar({ password: PASSWORD_NUEVO });
    const db = await store.readDb();
    const guardado = db.users.find((u) => u.id === OBJETIVO_ID).passwordHash;
    assert.equal(guardado, `hash:${PASSWORD_NUEVO}`);
  });
});

describe('PATCH /api/users/:id NO sube authVersion (no echa sesiones sin motivo)', () => {
  test('al cambiar solo el nombre', async () => {
    const { status } = await parchar({ nombre: 'Tomás A. Gil' });
    assert.equal(status, 200);
    // Renombrar a alguien no es motivo para cerrarle la sesión.
    assert.equal(await authVersionDelObjetivo(), AUTH_VERSION_INICIAL);
    assert.deepEqual(revocados, []);
  });

  test('al cambiar solo el email', async () => {
    const { status } = await parchar({ email: 'nuevo@example.com' });
    assert.equal(status, 200);
    assert.equal(await authVersionDelObjetivo(), AUTH_VERSION_INICIAL);
    assert.deepEqual(revocados, []);
  });

  test('con un username igual al que ya tenía', async () => {
    const { status } = await parchar({ username: 'tgil' });
    assert.equal(status, 200);
    // La condición compara contra el valor previo: reenviar el mismo username no es un cambio.
    assert.equal(await authVersionDelObjetivo(), AUTH_VERSION_INICIAL);
    assert.deepEqual(revocados, []);
  });

  test('con el mismo username en otras mayúsculas (se normaliza a minúsculas)', async () => {
    const { status } = await parchar({ username: 'TGIL' });
    assert.equal(status, 200);
    assert.equal(await authVersionDelObjetivo(), AUTH_VERSION_INICIAL);
  });

  test('con un rol igual al que ya tenía', async () => {
    const { status } = await parchar({ rol: 'tecnico' });
    assert.equal(status, 200);
    assert.equal(await authVersionDelObjetivo(), AUTH_VERSION_INICIAL);
  });

  test('al activar a un usuario que ya estaba activo', async () => {
    const { status } = await parchar({ activo: true });
    assert.equal(status, 200);
    assert.equal(await authVersionDelObjetivo(), AUTH_VERSION_INICIAL);
  });
});

describe('PATCH /api/users/:id: el bump no se filtra cuando la petición se rechaza', () => {
  test('un password demasiado corto se rechaza y no toca authVersion', async () => {
    const { status } = await parchar({ password: 'corta' });
    assert.equal(status, 400);
    assert.equal(await authVersionDelObjetivo(), AUTH_VERSION_INICIAL);
    assert.deepEqual(revocados, []);
  });

  test('un username duplicado devuelve 409 y no revoca nada', async () => {
    const { status } = await parchar({ username: 'admin' });
    assert.equal(status, 409);
    assert.equal(await authVersionDelObjetivo(), AUTH_VERSION_INICIAL);
    assert.deepEqual(revocados, []);
  });
});

describe('PATCH /api/users/:id respeta los roles deshabilitados del catálogo', () => {
  test('permite guardar el correo cuando se reenvía el mismo rol deshabilitado', async () => {
    rolesDeshabilitados.add('tecnico');
    const email = 'nuevo@example.com';
    const { status } = await parchar({ rol: 'tecnico', email });
    assert.equal(status, 200);
    const db = await store.readDb();
    const usuario = db.users.find((u) => u.id === OBJETIVO_ID);
    assert.equal(usuario.rol, 'tecnico');
    assert.equal(usuario.email, email);
    assert.deepEqual(revocados, []);
  });

  test('rechaza asignar un rol diferente deshabilitado', async () => {
    rolesDeshabilitados.add('consulta');
    const { status, cuerpo } = await parchar({ rol: 'consulta', email: 'nuevo@example.com' });
    assert.equal(status, 400);
    assert.equal(cuerpo.error, 'Rol deshabilitado en catálogo.');
    const db = await store.readDb();
    const usuario = db.users.find((u) => u.id === OBJETIVO_ID);
    assert.equal(usuario.rol, OBJETIVO.rol);
    assert.equal(usuario.email, OBJETIVO.email);
    assert.deepEqual(revocados, []);
  });
});

describe('PATCH /api/users/:id: caracterización', () => {
  test('desactivar a quien ya estaba inactivo vuelve a subir authVersion', async () => {
    // CARACTERIZACIÓN, no necesariamente lo deseable: la condición es `activo === false`
    // sin comparar con el estado previo, así que reenviar `activo: false` sobre un usuario
    // ya inactivo hace otro bump. Es inocuo (solo invalida sesiones, que ya no existían).
    await store.updateDb((db) => {
      db.users.find((u) => u.id === OBJETIVO_ID).activo = false;
    });
    const { status } = await parchar({ activo: false });
    assert.equal(status, 200);
    assert.equal(await authVersionDelObjetivo(), AUTH_VERSION_INICIAL + 1);
  });
});
