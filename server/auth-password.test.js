import assert from 'node:assert/strict';
import { test, before, beforeEach, after } from 'node:test';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import os from 'node:os';
import path from 'node:path';

// All credentials are generated, isolated and discarded; no real secrets in fixtures.
const secret = (length = 24) => randomBytes(length).toString('hex').slice(0, length);
const directory = mkdtempSync(path.join(os.tmpdir(), 'mesa-password-'));
process.env.DB_FILE = path.join(directory, 'db.json');
process.env.DATABASE_URL = '';
process.env.DB_BACKUP_ENABLE = 'false';
process.env.NODE_ENV = 'test';
process.env.AUTH_RATE_LIMIT_MAX = '1000';
process.env.AUTH_LOGIN_MAX_ATTEMPTS = '3';
process.env.ATTACHMENTS_DIR = path.join(directory, 'attachments');
const roles = ['admin', 'tecnico', 'consulta', 'solicitante', 'gerente'];
const initial = { meta: { nextId: 600, revision: 1 }, users: [], tickets: [], activos: [], insumos: [], auditoria: [],
  catalogos: { roles: roles.map((value) => ({ value, label: value, activo: true })), sucursales: [], cargos: [] } };
writeFileSync(process.env.DB_FILE, JSON.stringify(initial));
const store = await import('./store.js');
const { createApp } = await import('./index.js');
const { createAuthRuntime } = await import('./middleware/authRuntime.js');
let server, base, runtime, current, failSession, failCleanup;
const json = async (route, method = 'GET', body, token) => {
  const response = await fetch(base + '/api' + route, { method, headers: {
    'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}),
  }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
  return { status: response.status, body: await response.json() };
};
const login = (password = current, username = 'actor') => json('/auth/login', 'POST', { username, password });
const change = (token, newPassword = secret(), currentPassword = current, extra = {}) =>
  json('/auth/password', 'PATCH', { currentPassword, newPassword, ...extra }, token);
before(async () => {
  runtime = createAuthRuntime();
  const app = createApp({ ...runtime,
    registerSession: (user) => failSession ? Promise.reject(new Error('synthetic failure')) : runtime.registerSession(user),
    revokeSessionsByUserId: (id) => failCleanup ? Promise.reject(new Error('synthetic failure')) : runtime.revokeSessionsByUserId(id),
  });
  server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  base = 'http://127.0.0.1:' + server.address().port;
});
beforeEach(async () => {
  failSession = false; failCleanup = false; current = secret();
  await store.updateDb((db) => {
    db.users = [
      { id: 501, username: 'actor', nombre: 'Persona ficticia', rol: 'admin', activo: true, authVersion: 3, passwordHash: store.createUserPasswordHash(current) },
      { id: 502, username: 'other', nombre: 'Otra persona ficticia', rol: 'consulta', activo: true, authVersion: 2, passwordHash: store.createUserPasswordHash(secret()) },
    ]; db.auditoria = [];
  });
  writeFileSync(path.join(directory, 'auth-runtime.json'), JSON.stringify({ sessions: {}, loginAttempts: {} }));
});
after(async () => { await new Promise((resolve) => server.close(resolve)); await store.closeStore(); rmSync(directory, { recursive: true, force: true }); });

for (const rol of roles) test('cambio propio y rotación de sesiones: ' + rol, async () => {
  await store.updateDb((db) => { db.users[0].rol = rol; });
  const first = await login(), second = await login(), next = secret();
  assert.equal(first.status, 200);
  const changed = await change(first.body.token, next);
  assert.equal(changed.status, 200); assert.ok(changed.body.token);
  assert.equal((await json('/auth/me', 'GET', undefined, changed.body.token)).status, 200);
  for (const token of [first.body.token, second.body.token]) assert.equal((await json('/auth/me', 'GET', undefined, token)).status, 401);
  assert.equal((await login(next)).status, 200); assert.equal((await login()).status, 401);
  const db = await store.readDb();
  assert.equal(db.users[0].authVersion, 4);
  assert.ok(db.auditoria.some((event) => event.accion === 'Cambio de Contraseña'));
  const audit = JSON.stringify(db.auditoria);
  for (const value of [current, next, db.users[0].passwordHash, changed.body.token]) assert.ok(!audit.includes(value));
});
test('actual incorrecta conserva credencial y sesión; throttle separado del login', async () => {
  const auth = await login(), before = (await store.readDb()).users[0];
  const wrong = await change(auth.body.token, secret(), secret());
  assert.equal(wrong.status, 400); assert.equal(wrong.body.code, 'INVALID_CURRENT_PASSWORD');
  const after = (await store.readDb()).users[0];
  assert.equal(after.passwordHash, before.passwordHash); assert.equal(after.authVersion, before.authVersion);
  assert.equal((await json('/auth/me', 'GET', undefined, auth.body.token)).status, 200);
  await change(auth.body.token, secret(), secret());
  const blocked = await change(auth.body.token, secret(), secret());
  assert.equal(blocked.status, 429); assert.ok(blocked.body.retryAfterSec > 0);
  assert.equal((await change(auth.body.token)).status, 429);
  assert.equal((await login()).status, 200);
});
test('ignora id y username del cuerpo', async () => {
  const before = (await store.readDb()).users[1];
  const auth = await login();
  assert.equal((await change(auth.body.token, secret(), current, { id: 502, username: 'other' })).status, 200);
  const after = (await store.readDb()).users[1];
  assert.deepEqual(after, before);
});
for (const length of [11, 12, 128, 129]) test('longitud ' + length, async () => {
  const auth = await login(); assert.equal((await change(auth.body.token, secret(length))).status, length === 12 || length === 128 ? 200 : 400);
});
test('rechaza igualdad y valores no texto sin cambiar la cuenta', async () => {
  const auth = await login(), token = auth.body.token;
  for (const body of [ { currentPassword: current, newPassword: current },
    { currentPassword: 123, newPassword: secret() }, { currentPassword: current, newPassword: null },
    { currentPassword: current, newPassword: {} }, { currentPassword: [], newPassword: secret() } ]) {
    assert.equal((await json('/auth/password', 'PATCH', body, token)).status, 400);
  }
  const username = secret(16);
  await store.updateDb((db) => { db.users[0].username = username; });
  const fresh = await login(current, username);
  assert.equal((await change(fresh.body.token, username)).status, 400);
});
test('recorta espacios de ambas contraseñas igual que el login', async () => {
  const auth = await login(), next = secret();
  assert.equal((await change(auth.body.token, '  ' + next + '  ', '  ' + current + '  ')).status, 200);
  assert.equal((await login(' ' + next + ' ')).status, 200);
});
test('dos cambios concurrentes: solo uno gana', async () => {
  const auth = await login();
  const results = await Promise.all([change(auth.body.token), change(auth.body.token)]);
  assert.equal(results.filter((result) => result.status === 200).length, 1);
  assert.ok(results.some((result) => [401, 409].includes(result.status)));
  assert.equal((await store.readDb()).users[0].authVersion, 4);
});
test('fallo de sesión devuelve éxito sin token; fallo de limpieza sigue invalidando tokens', async () => {
  const auth = await login(), next = secret(); failSession = true; failCleanup = true;
  const result = await change(auth.body.token, next);
  assert.equal(result.status, 200); assert.deepEqual(result.body, { passwordChanged: true, token: null });
  assert.ok(store.verifyUserPassword((await store.readDb()).users[0], next));
  failSession = false;
  assert.equal((await json('/auth/me', 'GET', undefined, auth.body.token)).status, 401);
  assert.equal((await login(next)).status, 200);
});
test('sin sesión no cambia contraseñas', async () => { assert.equal((await change(undefined)).status, 401); });


test('el límite por IP no consume el login y devuelve espera con auditoría', async () => {
  process.env.AUTH_RATE_LIMIT_MAX = '10';
  const isolated = createApp(runtime).listen(0, '127.0.0.1');
  process.env.AUTH_RATE_LIMIT_MAX = '1000';
  await new Promise((resolve) => isolated.once('listening', resolve));
  const auth = await login();
  try {
    const url = 'http://127.0.0.1:' + isolated.address().port;
    for (let attempt = 0; attempt < 11; attempt += 1) {
      const result = await fetch(url + '/api/auth/password', { method: 'PATCH',
        headers: { Authorization: 'Bearer ' + auth.body.token, 'Content-Type': 'application/json' },
        body: JSON.stringify({ currentPassword: current, newPassword: secret(11) }),
      });
      assert.equal(result.status, attempt < 10 ? 400 : 429);
      const body = await result.json();
      if (attempt === 10) assert.ok(body.retryAfterSec > 0);
    }
    assert.equal((await login()).status, 200);
    const result = await fetch(url + '/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'actor', password: current }) });
    assert.equal(result.status, 200); await result.json();
    assert.ok((await store.readDb()).auditoria.some((event) => event.motivo === 'PASSWORD_CHANGE_IP_LIMIT'));
  } finally { await new Promise((resolve) => isolated.close(resolve)); }
});
