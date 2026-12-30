import assert from 'node:assert/strict';
import { test, before, after } from 'node:test';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { randomBytes, randomUUID } from 'node:crypto';
import os from 'node:os';
import path from 'node:path';
import pg from 'pg';

const testUrl = process.env.ITAM_TEST_DATABASE_URL;
const schema = 'itam_test_' + randomUUID().replaceAll('-', '');
const tokens = {};
let root, directory, server, base, store, pool, migrate, restore;
let categoryId, departmentId, locationId, statusId, newAsset;
const roles = ['admin', 'tecnico', 'consulta', 'solicitante', 'gerente'];

async function call(route, method = 'GET', body, role = 'admin', headers = {}) {
  const response = await fetch(base + route, {
    method, headers: {
      ...(role ? { Authorization: 'Bearer ' + tokens[role] } : {}),
      ...(body ? { 'Content-Type': 'application/json' } : {}), ...headers,
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  return { status: response.status, etag: response.headers.get('etag'), body: response.status === 304 ? null : await response.json() };
}

const fields = (serial = 'SERIE-FICTICIA-001') => ({
  sitio: 'TJ03', tipo: 'IMPRESORA', marca: 'Marca de prueba', modelo: 'Modelo A', serial,
  ubicacion: 'Junto a recepción', categoryId, departmentId, locationId, statusId,
});

before(async () => {
  if (!testUrl) return;
  const url = new URL(testUrl);
  if (!['localhost', '127.0.0.1', '[::1]'].includes(url.hostname) || !/^\/mesa_it_itam_test\w*$/.test(url.pathname)) {
    throw new Error('Las pruebas ITAM requieren una base local dedicada mesa_it_itam_test.');
  }
  root = new pg.Client({ connectionString: url.href });
  await root.connect();
  await root.query('CREATE SCHEMA ' + schema);
  url.searchParams.set('options', '-c search_path=' + schema);
  directory = await mkdtemp(path.join(os.tmpdir(), 'mesa-it-itam-'));
  process.env.NODE_ENV = 'test';
  process.env.DATABASE_URL = url.href;
  process.env.DB_FILE = path.join(directory, 'db.json');
  process.env.ATTACHMENTS_DIR = path.join(directory, 'attachments');
  process.env.STATE_HISTORY_ENABLE = 'true';
  process.env.AUTH_RATE_LIMIT_MAX = '100';
  process.env.ITAM_ENABLED = '';
  store = await import('./store.js');
  const password = randomBytes(24).toString('hex');
  const usuarios = roles.map((rol, index) => ({
    id: 800 + index, username: 'prueba-' + rol, nombre: 'Cuenta ficticia ' + rol, rol,
    activo: true, passwordHash: store.createUserPasswordHash(password), authVersion: 0,
  }));
  const legacy = (id, suffix, sitio = 'TJ03') => ({
    id, tag: 'LEG-' + suffix, tipo: 'IMPRESORA', marca: 'Equipo ficticio', sitio, serial: 'LEG-SERIE-' + suffix, ubicacion: 'Área de prueba',
  });
  await writeFile(process.env.DB_FILE, JSON.stringify({
    meta: { nextId: 1000 }, users: usuarios, activos: [
      legacy(11, '01'), legacy(12, '02', ''), legacy(13, '03'), { ...legacy(14, '04'), serial: 'LEG-SERIE-03' },
    ], tickets: [], auditoria: [], insumos: [],
    catalogos: { sucursales: [{ code: 'TJ03', name: 'Sor Juana', activo: true }, { code: 'TJ01', name: 'Estrella', activo: true }, { code: 'TC01', name: 'Camargo', activo: false }] },
  }));
  pool = await store.getSharedPostgresPool();
  ({ migrateItam: migrate } = await import('./modules/itam-migrations.js'));
  ({ restoreStateVersion: restore } = await import('./modules/postgres-state.js'));
  const { createApp } = await import('./index.js');
  server = createApp().listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  base = 'http://127.0.0.1:' + server.address().port + '/api';
  for (const rol of roles) {
    const login = await call('/auth/login', 'POST', { username: 'prueba-' + rol, password }, null);
    assert.equal(login.status, 200);
    tokens[rol] = login.body.token;
  }
});

after(async () => {
  if (server) await new Promise((resolve) => server.close(resolve));
  await store?.closeStore();
  if (root) {
    await root.query('DROP SCHEMA IF EXISTS ' + schema + ' CASCADE');
    await root.end();
  }
  if (directory) await rm(directory, { recursive: true, force: true });
});

const scenario = (name, callback) => test(name, { skip: !testUrl && 'Define ITAM_TEST_DATABASE_URL para PostgreSQL local' }, callback);

scenario('flag, migración idempotente, ETag y RBAC usan PostgreSQL real', async () => {
  assert.equal((await call('/itam/assets', 'GET', undefined, null)).status, 401);
  assert.equal((await call('/itam/assets')).body.code, 'ITAM_DISABLED');
  const disabled = await call('/bootstrap');
  assert.equal(disabled.body.itamAvailable, false);
  process.env.ITAM_ENABLED = 'true';
  assert.equal((await call('/itam/assets')).body.code, 'ITAM_SCHEMA_REQUIRED');
  await Promise.all([migrate(pool), migrate(pool)]);
  const enabled = await call('/bootstrap', 'GET', undefined, 'admin', { 'If-None-Match': disabled.etag });
  assert.equal(enabled.status, 200);
  assert.equal(enabled.body.itamAvailable, true);
  assert.equal((await call('/itam/assets', 'GET', undefined, 'consulta')).body.canWrite, false);
  assert.equal((await call('/itam/assets', 'GET', undefined, 'tecnico')).body.canWrite, true);
  for (const role of ['solicitante', 'gerente']) {
    assert.equal((await call('/itam/assets', 'GET', undefined, role)).status, 403);
    assert.equal((await call('/bootstrap', 'GET', undefined, role)).body.itamAvailable, false);
  }
  assert.equal((await call('/itam/catalogs/category', 'PATCH', {}, 'tecnico')).status, 403);
  assert.equal((await call('/itam/assets', 'POST', {}, 'consulta')).status, 403);
});

scenario('catálogos administrables: jerarquía, sucursal activa y referencias', async () => {
  const create = async (kind, input) => {
    const result = await call('/itam/catalogs/' + kind, 'PATCH', { active: true, ...input });
    assert.equal(result.status, 200, JSON.stringify(result.body));
    return result.body.id;
  };
  const rootId = await create('category', { code: 'PERIFERICOS', name: 'Periféricos' });
  categoryId = await create('category', { code: 'IMPRESORAS', name: 'Impresoras', parentId: rootId });
  departmentId = await create('department', { site: 'TJ03', code: 'RECIBO', name: 'Recibo' });
  locationId = await create('location', { site: 'TJ03', code: 'MOSTRADOR', name: 'Mostrador' });
  assert.equal((await call('/itam/catalogs/location', 'PATCH', { site: 'TC01', code: 'PISO', name: 'Piso', active: true })).status, 400);
  assert.equal((await call('/itam/catalogs/category', 'PATCH', { code: 'PERIFERICOS', name: 'Periféricos', active: false })).status, 400);
  assert.equal((await call('/itam/catalogs/category', 'PATCH', { code: 'PERIFERICOS', name: 'Periféricos', active: true, parentId: categoryId })).status, 400);
  const result = await call('/itam/catalogs');
  statusId = result.body.entries.find((row) => row.code === 'OPERATIVO').id;
});

scenario('adopción confirmada, paginación, ambigüedad y nueva revisión al cambiar inventario', async () => {
  const first = await call('/itam/assets?adoption=pending&limit=2');
  assert.deepEqual(first.body.items.map((item) => item.id), [11, 12]);
  assert.equal(first.body.nextCursor, 12);
  assert.deepEqual(first.body.items[1].issues, ['Sucursal sin confirmar']);
  const following = await call('/itam/assets?adoption=pending&after=12');
  assert.deepEqual(following.body.items.map((item) => item.id), [13, 14]);
  assert.ok(following.body.items.every((item) => item.issues.includes('Serie repetida')));
  assert.equal((await call('/itam/assets/scan/LEG-SERIE-03')).body.code, 'ITAM_AMBIGUOUS');
  assert.equal((await call('/itam/assets/adopt', 'POST', { ids: [11], revision: first.body.revision - 1 })).status, 409);
  const request = { ids: [11, 12], revision: first.body.revision };
  const adopted = await call('/itam/assets/adopt', 'POST', request);
  assert.equal(adopted.status, 200, JSON.stringify(adopted.body));
  assert.match(adopted.body.items[0].code, /^SMLG-IT-\d{6}$/);
  assert.equal(adopted.body.items[1].code, null);
  const repeat = await call('/itam/assets/adopt', 'POST', request);
  assert.deepEqual(repeat.body.items, adopted.body.items);
  assert.equal((await call('/itam/assets/scan/LEG-01')).body.code, adopted.body.items[0].code);
});

scenario('altas paralelas y legado comparten secuencia; costo privado y edición sin cambiar código', async () => {
  const badSite = await call('/itam/assets', 'POST', { ...fields(), sitio: 'TJ01' });
  assert.equal(badSite.status, 400);
  const results = await Promise.all([
    call('/itam/assets', 'POST', { ...fields(), valorAdquisicion: '149.50', moneda: 'MXN', previousIdentifier: 'REF-ENTREGA-1' }, 'tecnico'),
    call('/itam/assets', 'POST', fields(''), 'tecnico'),
    call('/activos', 'POST', { tipo: 'IMPRESORA', marca: 'En legado', serial: 'SERIE-LEGADO-NUEVA', ubicacion: 'Bodega', sitio: 'TJ03' }),
  ]);
  for (const result of results) assert.equal(result.status, 201, JSON.stringify(result.body));
  newAsset = results[0].body;
  assert.equal(results[1].body.serial, '');
  assert.equal(results[1].body.fechaCompra, '');
  const old = await call('/itam/assets/' + results[2].body.id);
  assert.equal(new Set([newAsset.code, results[1].body.code, old.body.code]).size, 3);
  assert.match(old.body.code, /^SMLG-IT-\d{6}$/);
  const byCode = await call('/itam/assets/scan/' + newAsset.code);
  assert.equal(byCode.body.id, newAsset.id);
  const lookup = await call('/itam/assets/scan/ref-entrega-1', 'GET', undefined, 'consulta');
  assert.equal(lookup.body.id, newAsset.id);
  assert.equal(lookup.body.valorAdquisicion, undefined);
  const legacy = await call('/activos?search=SERIE-FICTICIA-001', 'GET', undefined, 'consulta');
  assert.equal(legacy.body[0].itam, undefined);
  assert.equal((await call('/itam/assets/' + newAsset.id, 'PATCH', { code: 'SMLG-IT-999999' })).status, 400);
  assert.equal((await call('/itam/assets/' + newAsset.id, 'PATCH', { modelo: 'Actualizado' })).status, 412);
  const blockedLegacy = await call('/activos/' + newAsset.id, 'PATCH', {
    tipo: 'IMPRESORA', marca: 'Marca de prueba', serial: newAsset.serial, ubicacion: 'Área', sitio: 'TJ01', departamento: 'RECIBO',
  });
  assert.equal(blockedLegacy.body.code, 'ITAM_SITE_CONFLICT');
  const current = await call('/itam/assets/' + newAsset.id);
  const patched = await call('/itam/assets/' + newAsset.id, 'PATCH', { modelo: 'Actualizado' }, 'admin', { 'If-Match': current.etag });
  assert.equal(patched.status, 200, JSON.stringify(patched.body));
  assert.equal(patched.body.modelo, 'Actualizado');
  assert.equal(patched.body.code, newAsset.code);
});

scenario('si falla la escritura del maestro, la identidad se revierte y la secuencia no retrocede', async () => {
  const { ensureIdentity } = await import('./modules/itam-inventory.js');
  let cancelled;
  await assert.rejects(store.updateDb(async (db, client) => {
    const asset = { id: store.nextId(db), tag: 'ROLLBACK-TEST', sitio: 'TJ01', itam: { locationId } };
    cancelled = await ensureIdentity(client, asset);
    db.activos.push(asset);
  }), { code: 'PIT04' });
  const { rowCount } = await pool.query('SELECT 1 FROM itam_asset_identity WHERE public_code = $1', [cancelled.public_code]);
  assert.equal(rowCount, 0);
  assert.equal((await store.readDb()).activos.some((asset) => asset.tag === 'ROLLBACK-TEST'), false);
  const created = await call('/itam/assets', 'POST', fields('SERIE-POST-ROLLBACK'));
  assert.equal(created.status, 201);
  assert.ok(created.body.code > cancelled.public_code);
});

scenario('importación recibe código; exclusión persistente con flag apagado y restauración parcial bloqueada', async () => {
  const imported = await call('/activos/import', 'POST', { items: [
    { tag: 'IMP-IMPORTADO', tipo: 'IMPRESORA', marca: 'Equipo', ubicacion: 'Bodega', serial: 'SERIE-IMPORTADA' },
  ] });
  assert.equal(imported.body.created, 1);
  const find = await call('/itam/assets/scan/IMP-IMPORTADO');
  assert.match(find.body.code, /^SMLG-IT-\d{6}$/);
  const qr = await call('/activos/11/qr-token');
  assert.equal((await call('/itam/assets/scan/' + qr.body.token)).body.id, 11);
  const legacy = await call('/activos/11', 'PATCH', { tag: 'TAG-NUEVO', tipo: 'IMPRESORA', marca: 'Equipo', ubicacion: 'Bodega', serial: 'LEG-SERIE-01', sitio: 'TJ03' });
  assert.equal(legacy.status, 200);
  assert.equal((await call('/itam/assets/scan/LEG-01')).body.id, 11);
  assert.equal((await call('/itam/assets/scan/TAG-NUEVO')).body.id, 11);
  process.env.ITAM_ENABLED = 'false';
  assert.equal((await call('/itam/assets')).body.code, 'ITAM_DISABLED');
  assert.equal((await call('/activos/' + newAsset.id, 'DELETE')).body.code, 'ITAM_ASSET_PROTECTED');
  assert.equal((await call('/activos', 'DELETE')).status, 409);
  await assert.rejects(pool.query('UPDATE itam_asset_identity SET public_code = $1 WHERE asset_id = $2', ['SMLG-IT-999999', newAsset.id]), { code: 'PIT01' });
  const { rows: [history] } = await pool.query('SELECT min(version) AS version FROM mesa_it_state_history');
  const client = await pool.connect();
  try { await assert.rejects(restore(client, history.version), /Hay identidades ITAM asignadas/); }
  finally { client.release(); }
  assert.equal((await store.readDb()).activos.some((asset) => asset.id === newAsset.id), true);
  assert.equal((await call('/activos/12', 'DELETE')).status, 200);
});
