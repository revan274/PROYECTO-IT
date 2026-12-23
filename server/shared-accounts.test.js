// Cuentas compartidas: varias personas usan el mismo usuario, así que nadie debe poder
// cambiar la contraseña desde su propia sesión y dejar fuera a las demás.
import assert from 'node:assert/strict';
import { test, describe, before, beforeEach, after } from 'node:test';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import os from 'node:os';
import path from 'node:path';

// Credenciales generadas y descartadas en cada ejecución.
const secret = () => randomBytes(12).toString('hex');
const directory = mkdtempSync(path.join(os.tmpdir(), 'mesa-compartidas-'));
process.env.DB_FILE = path.join(directory, 'db.json');
process.env.DATABASE_URL = '';
process.env.DB_BACKUP_ENABLE = 'false';
process.env.NODE_ENV = 'test';
process.env.AUTH_RATE_LIMIT_MAX = '1000';
process.env.AUTH_LOGIN_MAX_ATTEMPTS = '3';
process.env.ATTACHMENTS_DIR = path.join(directory, 'attachments');
const roles = ['admin', 'consulta'];
writeFileSync(process.env.DB_FILE, JSON.stringify({
  meta: { nextId: 600, revision: 1 }, users: [], tickets: [], activos: [], insumos: [], auditoria: [],
  catalogos: {
    roles: roles.map((value) => ({ value, label: value, activo: true })), sucursales: [], cargos: ['IT'],
  },
}));
const store = await import('./store.js');
const { createApp } = await import('./index.js');
const { createAuthRuntime } = await import('./middleware/authRuntime.js');

const ADMIN_ID = 501;
const SHARED_ID = 502;
const PERSONAL_ID = 503;
const SHARED_ERROR = {
  code: 'SHARED_ACCOUNT',
  error: 'Esta cuenta es compartida. Pide a un administrador que cambie la contraseña.',
};
let server;
let base;
let password;
let afterThrottleCheck;

async function request(route, method = 'GET', body, token) {
  const response = await fetch(`${base}/api${route}`, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  return { status: response.status, body: await response.json() };
}
const login = (username, value = password) => request('/auth/login', 'POST', { username, password: value });
const tokenOf = async (username) => (await login(username)).body.token;
const changeOwn = (token, currentPassword = password, newPassword = secret()) => (
  request('/auth/password', 'PATCH', { currentPassword, newPassword }, token)
);
const storedUser = async (id) => (await store.readDb()).users.find((user) => user.id === id);

before(async () => {
  const runtime = createAuthRuntime();
  const app = createApp({
    ...runtime,
    // Punto entre la autenticación de la petición y la mutación: permite simular la carrera.
    getLoginThrottle: async (...args) => {
      const result = await runtime.getLoginThrottle(...args);
      await afterThrottleCheck?.();
      return result;
    },
  });
  server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  base = `http://127.0.0.1:${server.address().port}`;
});

beforeEach(async () => {
  afterThrottleCheck = undefined;
  password = secret();
  const passwordHash = store.createUserPasswordHash(password);
  const user = (id, username, rol, extra = {}) => ({
    id, username, nombre: 'Persona ficticia', rol, departamento: 'IT', activo: true, authVersion: 3, passwordHash, ...extra,
  });
  await store.updateDb((db) => {
    db.users = [
      user(ADMIN_ID, 'admin.ficticio', 'admin'),
      user(SHARED_ID, 'caja.compartida', 'consulta', { cuentaCompartida: true }),
      user(PERSONAL_ID, 'personal', 'consulta'),
    ];
    db.auditoria = [];
  });
  writeFileSync(path.join(directory, 'auth-runtime.json'), JSON.stringify({ sessions: {}, loginAttempts: {} }));
});

after(async () => {
  await new Promise((resolve) => server.close(resolve));
  await store.closeStore();
  rmSync(directory, { recursive: true, force: true });
});

describe('PATCH /api/auth/password en una cuenta compartida', () => {
  test('responde lo mismo con la contraseña actual correcta o incorrecta', async () => {
    const token = await tokenOf('caja.compartida');
    const before = await storedUser(SHARED_ID);
    // Más intentos que el límite: si contaran como fallos, los últimos serían 429.
    for (const current of [password, secret(), secret(), secret(), secret()]) {
      const result = await changeOwn(token, current);
      assert.equal(result.status, 403);
      assert.deepEqual(result.body, SHARED_ERROR);
    }
    const after = await storedUser(SHARED_ID);
    assert.equal(after.passwordHash, before.passwordHash);
    assert.equal(after.authVersion, before.authVersion);
    assert.equal((await request('/auth/me', 'GET', undefined, token)).status, 200);
  });

  test('queda en auditoría sin contraseñas', async () => {
    const next = secret();
    await changeOwn(await tokenOf('caja.compartida'), password, next);
    const { auditoria } = await store.readDb();
    const event = auditoria.find((entry) => entry.motivo === 'SHARED_ACCOUNT');
    assert.equal(event?.accion, 'Cambio de Contraseña Fallido');
    assert.equal(event.resultado, 'error');
    for (const value of [password, next]) assert.ok(!JSON.stringify(auditoria).includes(value));
  });

  test('si se marca mientras se procesa el cambio, lo rechaza sin modificar nada', async () => {
    const token = await tokenOf('personal');
    const before = await storedUser(PERSONAL_ID);
    afterThrottleCheck = () => store.updateDb((db) => {
      db.users.find((user) => user.id === PERSONAL_ID).cuentaCompartida = true;
    });
    const result = await changeOwn(token);
    assert.equal(result.status, 403);
    assert.deepEqual(result.body, SHARED_ERROR);
    const after = await storedUser(PERSONAL_ID);
    assert.equal(after.passwordHash, before.passwordHash);
    assert.equal(after.authVersion, before.authVersion);
  });

  test('un administrador sí puede cambiarla y eso cierra las sesiones anteriores', async () => {
    const sharedToken = await tokenOf('caja.compartida');
    const next = secret();
    const edited = await request(`/users/${SHARED_ID}`, 'PATCH', { password: next }, await tokenOf('admin.ficticio'));
    assert.equal(edited.status, 200);
    assert.equal(edited.body.cuentaCompartida, true);
    assert.equal((await request('/auth/me', 'GET', undefined, sharedToken)).status, 401);
    assert.equal((await login('caja.compartida')).status, 401);
    assert.equal((await login('caja.compartida', next)).status, 200);
  });
});

describe('marcar una cuenta como compartida', () => {
  test('un usuario guardado sin el campo es personal y puede cambiar su contraseña', async () => {
    const auth = await login('personal');
    assert.equal(auth.body.user.cuentaCompartida, false);
    assert.equal((await changeOwn(auth.body.token)).status, 200);
  });

  test('un valor guardado que no es true se lee como false', async () => {
    await store.updateDb((db) => { db.users.find((user) => user.id === PERSONAL_ID).cuentaCompartida = 'si'; });
    assert.equal((await storedUser(PERSONAL_ID)).cuentaCompartida, false);
  });

  test('el alta la guarda y por defecto es false', async () => {
    const token = await tokenOf('admin.ficticio');
    const create = (username, extra) => request('/users', 'POST', {
      nombre: 'Cuenta nueva', username, password: secret(), cargo: 'IT', rol: 'consulta', ...extra,
    }, token);
    const personal = await create('nueva.personal', {});
    assert.equal(personal.status, 201);
    assert.equal(personal.body.cuentaCompartida, false);
    const shared = await create('nueva.compartida', { cuentaCompartida: true });
    assert.equal(shared.status, 201);
    assert.equal(shared.body.cuentaCompartida, true);
    assert.equal((await storedUser(shared.body.id)).cuentaCompartida, true);
  });

  test('la edición la cambia por sí sola, sin cerrar sesiones, y queda en auditoría', async () => {
    const token = await tokenOf('admin.ficticio');
    const personalToken = await tokenOf('personal');
    const marked = await request(`/users/${PERSONAL_ID}`, 'PATCH', { cuentaCompartida: true }, token);
    assert.equal(marked.status, 200);
    assert.equal(marked.body.cuentaCompartida, true);
    assert.equal((await storedUser(PERSONAL_ID)).authVersion, 3);
    const me = await request('/auth/me', 'GET', undefined, personalToken);
    assert.equal(me.status, 200);
    assert.equal(me.body.user.cuentaCompartida, true);
    const event = (await store.readDb()).auditoria.find((entry) => entry.accion === 'Edición Usuario');
    assert.equal(event.before.cuentaCompartida, false);
    assert.equal(event.after.cuentaCompartida, true);

    const unmarked = await request(`/users/${PERSONAL_ID}`, 'PATCH', { cuentaCompartida: false }, token);
    assert.equal(unmarked.body.cuentaCompartida, false);
  });

  test('editar otro dato la conserva', async () => {
    const token = await tokenOf('admin.ficticio');
    const result = await request(`/users/${SHARED_ID}`, 'PATCH', { nombre: 'Caja principal' }, token);
    assert.equal(result.status, 200);
    assert.equal(result.body.cuentaCompartida, true);
  });

  test('rechaza valores que no son booleanos', async () => {
    const token = await tokenOf('admin.ficticio');
    const error = 'El valor de cuenta compartida debe ser booleano.';
    for (const cuentaCompartida of ['true', 1, null, {}]) {
      const edited = await request(`/users/${PERSONAL_ID}`, 'PATCH', { cuentaCompartida }, token);
      assert.equal(edited.status, 400);
      assert.equal(edited.body.error, error);
      const created = await request('/users', 'POST', {
        nombre: 'Cuenta nueva', username: 'nueva', password: secret(), cargo: 'IT', rol: 'consulta', cuentaCompartida,
      }, token);
      assert.equal(created.status, 400);
      assert.equal(created.body.error, error);
    }
    assert.equal((await storedUser(PERSONAL_ID)).cuentaCompartida, false);
  });

  test('sin permiso para gestionar usuarios no se puede desmarcar', async () => {
    const token = await tokenOf('caja.compartida');
    const result = await request(`/users/${SHARED_ID}`, 'PATCH', { cuentaCompartida: false }, token);
    assert.equal(result.status, 403);
    assert.equal((await storedUser(SHARED_ID)).cuentaCompartida, true);
  });

  test('el bootstrap la envía al administrador y no a los demás roles', async () => {
    const admin = await request('/bootstrap', 'GET', undefined, await tokenOf('admin.ficticio'));
    assert.equal(admin.body.users.find((user) => user.id === SHARED_ID).cuentaCompartida, true);
    const other = await request('/bootstrap', 'GET', undefined, await tokenOf('personal'));
    assert.equal(other.status, 200);
    assert.ok(other.body.users.length > 0);
    assert.ok(other.body.users.every((user) => !('cuentaCompartida' in user)));
  });
});
