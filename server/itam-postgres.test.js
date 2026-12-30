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
  await migrate(pool, { targetVersion: 1 });
  const { itamSchemaReady } = await import('./modules/itam-migrations.js');
  assert.equal(await itamSchemaReady(pool), true);
  assert.equal(await itamSchemaReady(pool, 2), false);
  assert.equal((await call('/itam/assets')).status, 200);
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

scenario('etiquetas: flag independiente, vista previa sin escrituras, permisos y validaciones', async () => {
  process.env.ITAM_ENABLED = 'true';
  process.env.ITAM_LABELS_ENABLED = 'false';
  assert.equal((await call('/itam/assets')).body.labelsAvailable, false);
  assert.equal((await call('/itam/assets/11/labels')).status, 404);
  process.env.ITAM_LABELS_ENABLED = 'true';
  const page = await call('/itam/assets');
  assert.equal(page.body.canIssueLabels, true);
  assert.equal((await call('/itam/assets', 'GET', undefined, 'consulta')).body.canIssueLabels, false);
  const body = { revision: page.body.revision, items: [{ assetId: 11, code: 'TJ03-IMP-C02', previousReference: 'C02' }], copies: 1, reason: 'Prueba ficticia' };
  const preview = await fetch(base + '/itam/labels/preview', { method: 'POST', headers: { Authorization: 'Bearer ' + tokens.tecnico, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  assert.equal(preview.status, 200);
  assert.match(preview.headers.get('content-type'), /application\/pdf/);
  assert.equal(Buffer.from(await preview.arrayBuffer()).subarray(0, 5).toString(), '%PDF-');
  assert.equal((await call('/itam/assets')).body.revision, body.revision);
  assert.equal((await pool.query('SELECT count(*)::integer AS n FROM itam_asset_label_code')).rows[0].n, 0);
  for (const role of ['consulta', 'solicitante', 'gerente']) {
    assert.equal((await call('/itam/labels/preview', 'POST', body, role)).status, 403);
    assert.equal((await call('/itam/labels/batches', 'POST', body, role, { 'Idempotency-Key': randomUUID() })).status, 403);
  }
  for (const bad of [
    { copies: 11 }, { reason: '' }, { items: [] }, { revision: body.revision - 1 },
    { items: [{ assetId: 11, code: 'ABC-ABCDEFGHIJKLMNOPQRSTUVWXYZ' }] },
    { items: [{ assetId: 11, code: '<script>' }] },
  ]) assert.ok([400, 412].includes((await call('/itam/labels/batches', 'POST', { ...body, ...bad }, 'admin', { 'Idempotency-Key': randomUUID() })).status));
  assert.equal((await call('/itam/labels/batches', 'POST', body)).status, 400);
});

scenario('emisión concurrente idempotente: código principal único, búsquedas e historial sin renumerar', async () => {
  const page = await call('/itam/assets');
  const body = { revision: page.body.revision, items: [{ assetId: 11, code: 'TJ03-IMP-C02', previousReference: 'C02' }], copies: 2, reason: 'Primera emisión de prueba' };
  const key = randomUUID();
  const send = () => call('/itam/labels/batches', 'POST', body, 'tecnico', { 'Idempotency-Key': key });
  const results = await Promise.all([send(), send()]);
  assert.deepEqual(results.map((row) => row.status).sort(), [200, 201]);
  assert.equal(results[0].body.id, results[1].body.id);
  const batch = results[0].body;
  assert.equal(batch.confirmedAt, null);
  assert.equal(batch.items[0].reprint, false);
  assert.equal((await pool.query('SELECT count(*)::integer AS n FROM itam_label_batch')).rows[0].n, 1);
  assert.equal((await call('/itam/labels/batches', 'POST', { ...body, copies: 3 }, 'tecnico', { 'Idempotency-Key': key })).status, 409);
  const asset = await call('/itam/assets/11');
  assert.equal(asset.body.labelCode, 'TJ03-IMP-C02');
  assert.match(asset.body.code, /^SMLG-IT-/);
  assert.equal((await call('/itam/assets/scan/tj03-imp-c02')).body.id, 11);
  assert.equal((await call('/itam/assets?q=IMP-C02')).body.items[0].id, 11);
  const history = await call('/itam/assets/11/labels', 'GET', undefined, 'consulta');
  assert.equal(history.body.items[0].id, batch.id);
  assert.equal(history.body.items[0].copies, 2);
  assert.equal((await store.readDb()).activos.find((row) => row.id === 11).etiquetaImpresa, false);
  await assert.rejects(pool.query("UPDATE itam_asset_label_code SET code='OTRO-01' WHERE asset_id=11"), { code: 'PIT01' });
  await assert.rejects(pool.query('DELETE FROM itam_label_batch WHERE id=$1', [batch.id]), { code: 'PIT01' });
  const changedCode = await call('/itam/labels/batches', 'POST', { ...body, revision: asset.body.revision, items: [{ assetId: 11, code: 'OTRO-01' }] }, 'tecnico', { 'Idempotency-Key': randomUUID() });
  assert.equal(changedCode.status, 409);
});

scenario('reimpresión: PDF histórico privado, confirmación explícita y persistencia al mover el activo', async () => {
  let asset = await call('/itam/assets/11');
  const body = { revision: asset.body.revision, items: [{ assetId: 11, code: asset.body.labelCode, previousReference: 'C02' }], copies: 1, reason: 'Etiqueta deteriorada' };
  const batch = await call('/itam/labels/batches', 'POST', body, 'tecnico', { 'Idempotency-Key': randomUUID() });
  assert.equal(batch.status, 201);
  assert.equal(batch.body.items[0].reprint, true);
  const pdfPath = '/itam/labels/batches/' + batch.body.id + '/pdf';
  const pdf = await fetch(base + pdfPath, { headers: { Authorization: 'Bearer ' + tokens.consulta } });
  const savedPdf = Buffer.from(await pdf.arrayBuffer());
  assert.equal(pdf.status, 200);
  assert.equal(savedPdf.subarray(0, 5).toString(), '%PDF-');
  assert.match(pdf.headers.get('cache-control'), /no-store/);
  assert.equal((await call(pdfPath, 'GET', undefined, null)).status, 401);
  assert.equal((await call(pdfPath, 'GET', undefined, 'solicitante')).status, 403);
  assert.equal((await call('/itam/labels/batches/' + randomUUID() + '/pdf')).status, 404);
  assert.equal((await call('/itam/labels/batches/' + batch.body.id + '/confirm', 'POST', undefined, 'consulta')).status, 403);
  const confirmed = await call('/itam/labels/batches/' + batch.body.id + '/confirm', 'POST', undefined, 'tecnico');
  assert.equal(confirmed.status, 200);
  assert.ok(confirmed.body.confirmedAt);
  const revision = (await call('/itam/assets')).body.revision;
  assert.equal((await call('/itam/labels/batches/' + batch.body.id + '/confirm', 'POST')).status, 200);
  assert.equal((await call('/itam/assets')).body.revision, revision);
  assert.equal((await store.readDb()).activos.find((row) => row.id === 11).etiquetaImpresa, true);
  asset = await call('/itam/assets/11');
  const moved = await call('/itam/assets/11', 'PATCH', { sitio: 'TJ01' }, 'admin', { 'If-Match': asset.etag });
  assert.equal(moved.status, 200);
  assert.equal(moved.body.labelCode, body.items[0].code);
  assert.equal((await store.readDb()).activos.find((row) => row.id === 11).etiquetaImpresa, false);
  const history = await call('/itam/assets/11/labels');
  assert.ok(history.body.items.every((row) => row.snapshot.site === 'TJ03'));
  const identical = await fetch(base + pdfPath, { headers: { Authorization: 'Bearer ' + tokens.admin } });
  assert.deepEqual(Buffer.from(await identical.arrayBuffer()), savedPdf);
  const previous = history.body.items.find((row) => !row.confirmedAt);
  assert.equal((await call('/itam/labels/batches/' + previous.id + '/confirm', 'POST')).status, 409);
  const other = await call('/itam/assets/' + newAsset.id);
  const duplicate = await call('/itam/labels/batches', 'POST', { ...body, revision: other.body.revision, items: [{ assetId: newAsset.id, code: body.items[0].code }] }, 'admin', { 'Idempotency-Key': randomUUID() });
  assert.equal(duplicate.status, 409);
  const { itamSchemaReady } = await import('./modules/itam-migrations.js');
  assert.equal(await itamSchemaReady(pool, 1), true);
  assert.equal(await itamSchemaReady(pool, 2), true);
  assert.equal(await itamSchemaReady(pool, 3), false);
  await Promise.all([migrate(pool), migrate(pool)]);
});

scenario('un conflicto revierte todo el lote y dos asignaciones concurrentes no comparten código', async () => {
  const page = await call('/itam/assets');
  const candidates = page.body.items.filter((asset) => asset.code && !asset.labelCode && asset.sitio === 'TJ03').slice(0, 2);
  assert.equal(candidates.length, 2);
  const before = (await pool.query('SELECT count(*)::integer AS n FROM itam_label_batch')).rows[0].n;
  const input = { revision: page.body.revision, copies: 1, reason: 'Lote ficticio con conflicto', items: [
    { assetId: candidates[0].id, code: 'TJ03-TST-A1' },
    { assetId: candidates[1].id, code: 'LEG-01' },
  ] };
  const failed = await call('/itam/labels/batches', 'POST', input, 'admin', { 'Idempotency-Key': randomUUID() });
  assert.equal(failed.status, 409);
  assert.equal((await pool.query("SELECT 1 FROM itam_asset_label_code WHERE code='TJ03-TST-A1'")).rowCount, 0);
  assert.equal((await pool.query('SELECT count(*)::integer AS n FROM itam_label_batch')).rows[0].n, before);
  assert.equal((await call('/itam/assets')).body.revision, page.body.revision);
  const concurrent = await Promise.all(candidates.map((asset) => call('/itam/labels/batches', 'POST', {
    ...input, items: [{ assetId: asset.id, code: 'TJ03-TST-A1' }],
  }, 'tecnico', { 'Idempotency-Key': randomUUID() })));
  assert.deepEqual(concurrent.map((result) => result.status).sort(), [201, 412]);
  assert.equal((await pool.query("SELECT 1 FROM itam_asset_label_code WHERE code='TJ03-TST-A1'")).rowCount, 1);
});
