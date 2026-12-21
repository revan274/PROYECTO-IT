import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, readFile, readdir, rm, stat, writeFile } from 'node:fs/promises';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { after, before, test } from 'node:test';
import { setTimeout as delay } from 'node:timers/promises';

import { createUserPasswordHash } from './store.js';
import { addBusinessHours } from '../shared/business-calendar.js';
import { RETAIL_TICKET_AREAS, RETAIL_TICKET_CATEGORIES } from '../shared/ticket-classification.js';

const ADMIN_PASSWORD = 'Admin.Integration.123';
const REQUESTER_PASSWORD = 'Solicitante.Integration.123';
const TECH_PASSWORD = 'Tecnico.Integration.123';
const READONLY_PASSWORD = 'Consulta.Integration.123';

const ROLE_CATALOG = [
  { value: 'admin', label: 'Administrador', permissions: 'Acceso total', activo: true },
  { value: 'tecnico', label: 'Técnico', permissions: 'Operación IT + tickets', activo: true },
  { value: 'consulta', label: 'Consulta', permissions: 'Solo consulta', activo: true },
  { value: 'solicitante', label: 'Solicitante', permissions: 'Crear y dar seguimiento a tickets', activo: true },
];

const BRANCH_CATALOG = [
  { code: 'TJ01', name: 'Sucursal Norte', activo: true },
];

const CARGO_CATALOG = ['Coordinador de Sistemas', 'Auxiliar de Sistemas'];

const ADMIN_USER = {
  id: 501,
  nombre: 'Admin Integracion',
  username: 'admin.integration',
  passwordHash: createUserPasswordHash(ADMIN_PASSWORD),
  rol: 'admin',
  departamento: 'IT',
  activo: true,
};

const TECH_USER = {
  id: 502,
  nombre: 'Técnico Integración',
  username: 'tecnico.integration',
  passwordHash: createUserPasswordHash(TECH_PASSWORD),
  rol: 'tecnico',
  departamento: 'IT',
  activo: true,
};

const REQUESTER_USER = {
  id: 601,
  nombre: 'Solicitante Integracion',
  username: 'solicitante.integration',
  passwordHash: createUserPasswordHash(REQUESTER_PASSWORD),
  rol: 'solicitante',
  departamento: 'VENTAS',
  activo: true,
};

const READONLY_USER = {
  id: 701,
  nombre: 'Consulta Integracion',
  username: 'consulta.integration',
  passwordHash: createUserPasswordHash(READONLY_PASSWORD),
  rol: 'consulta',
  departamento: 'IT',
  activo: true,
};

function createTicket({
  id,
  activoTag,
  descripcion,
  prioridad,
  estado,
  atencionTipo,
  trasladoRequerido,
  fecha,
  fechaCreacion,
  fechaLimite,
  sucursal,
  solicitadoPor,
  solicitadoPorId,
  solicitadoPorUsername,
  departamento,
  asignadoA = '',
  activoId,
  areaId = 'AREA_CAJAS',
  areaNombre = 'Línea de cajas',
  categoriaId = 'CAT_POS',
  categoriaNombre = 'Punto de venta',
}) {
  return {
    id,
    activoTag,
    descripcion,
    prioridad,
    estado,
    atencionTipo,
    ...(trasladoRequerido !== undefined ? { trasladoRequerido } : {}),
    fecha,
    fechaCreacion,
    fechaLimite,
    sucursal,
    solicitadoPor,
    solicitadoPorId,
    solicitadoPorUsername,
    departamento,
    asignadoA,
    activoId,
    areaId,
    areaNombre,
    categoriaId,
    categoriaNombre,
    attachments: [],
    historial: [
      {
        fecha,
        usuario: solicitadoPor,
        accion: 'Ticket Creado',
        estado,
        comentario: 'Generado para prueba de integracion',
      },
    ],
  };
}

function buildFixtureDb() {
  return {
    meta: { nextId: 900 },
    catalogos: {
      sucursales: BRANCH_CATALOG,
      cargos: CARGO_CATALOG,
      roles: ROLE_CATALOG,
      // Producción conserva un catálogo guardado de cinco áreas y diez categorías.
      areas: RETAIL_TICKET_AREAS.slice(0, 5),
      categorias: RETAIL_TICKET_CATEGORIES.slice(0, 10),
    },
    users: [ADMIN_USER, TECH_USER, REQUESTER_USER, READONLY_USER],
    activos: [
      {
        id: 1,
        tag: 'POS-001',
        tipo: 'POS',
        marca: 'IBM',
        ubicacion: 'Caja 1',
        departamento: 'TJ01',
        estado: 'Operativo',
        serial: 'POS-001-SN',
        fechaCompra: '2025-01-10',
        passwordRemota: 'Secreto.Legacy.123',
      },
      {
        id: 2,
        tag: 'BAS-010',
        tipo: 'Báscula',
        marca: 'Datalogic',
        ubicacion: 'Frutas',
        departamento: 'TJ01',
        estado: 'Falla',
        serial: 'BAS-010-SN',
        fechaCompra: '2024-08-14',
      },
    ],
    insumos: [
      {
        id: 11,
        nombre: 'Cable Ethernet Cat6',
        unidad: 'Piezas',
        stock: 25,
        min: 10,
        categoria: 'REDES',
        activo: true,
      },
    ],
    travelAdjustments: [],
    tickets: [
      createTicket({
        id: 701,
        activoId: 1,
        activoTag: 'POS-001',
        descripcion: 'La terminal no sincroniza ventas.',
        prioridad: 'MEDIA',
        estado: 'Abierto',
        atencionTipo: 'REMOTO',
        fecha: '2026-03-29 09:00',
        fechaCreacion: '2026-03-29T09:00:00.000Z',
        fechaLimite: '2026-03-30T09:00:00.000Z',
        sucursal: 'TJ01',
        solicitadoPor: REQUESTER_USER.nombre,
        solicitadoPorId: REQUESTER_USER.id,
        solicitadoPorUsername: REQUESTER_USER.username,
        departamento: REQUESTER_USER.departamento,
      }),
      createTicket({
        id: 702,
        activoId: 2,
        activoTag: 'BAS-010',
        descripcion: 'Báscula sin comunicación con caja.',
        prioridad: 'ALTA',
        estado: 'En Proceso',
        atencionTipo: 'PRESENCIAL',
        trasladoRequerido: true,
        fecha: '2026-03-30 12:00',
        fechaCreacion: '2026-03-30T12:00:00.000Z',
        fechaLimite: '2026-03-30T20:00:00.000Z',
        sucursal: 'TJ01',
        solicitadoPor: ADMIN_USER.nombre,
        solicitadoPorId: ADMIN_USER.id,
        solicitadoPorUsername: ADMIN_USER.username,
        departamento: ADMIN_USER.departamento,
        asignadoA: TECH_USER.nombre,
        categoriaId: 'CAT_PERIFERICOS',
        categoriaNombre: 'Periféricos de caja',
      }),
    ],
    auditoria: [],
  };
}

function reservePort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.unref();
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const address = server.address();
      if (!address || typeof address === 'string') {
        server.close(() => reject(new Error('No se pudo obtener un puerto libre para pruebas.')));
        return;
      }
      server.close((error) => {
        if (error) reject(error);
        else resolve(address.port);
      });
    });
  });
}

async function waitForServer(baseUrl, child, getLogs) {
  const deadline = Date.now() + 10_000;

  while (Date.now() < deadline) {
    if (child.exitCode !== null) {
      throw new Error(`El servidor de integracion termino antes de responder.\n${getLogs()}`);
    }

    try {
      const response = await fetch(`${baseUrl}/api/health`);
      if (response.ok) return;
    } catch {
      // Seguir reintentando hasta que el servidor quede listo.
    }

    await delay(150);
  }

  throw new Error(`El servidor de integracion no estuvo listo a tiempo.\n${getLogs()}`);
}

async function startTestServer(dbFile, attachmentsDir, { execArgv = [], extraEnv = {} } = {}) {
  const port = await reservePort();
  let logs = '';
  const child = spawn(process.execPath, [...execArgv, 'server/main.js'], {
    cwd: process.cwd(),
    env: {
      ...process.env,
      NODE_ENV: 'test',
      PORT: String(port),
      DB_FILE: dbFile,
      // Las pruebas de integración siempre usan su JSON efímero aunque exista un
      // DATABASE_URL en el .env local del desarrollador.
      DATABASE_URL: '',
      // Deliberadamente FUERA del árbol de DB_FILE: es la configuración de producción
      // recomendada (volumen persistente) y la que rompía la resolución de rutas.
      ATTACHMENTS_DIR: attachmentsDir,
      DB_BACKUP_ENABLE: 'false',
      AUTH_RATE_LIMIT_MAX: '10000',
      // La suite completa envía ráfagas de peticiones; el límite de producción no cambia.
      RATE_LIMIT_MAX: '10000',
      AUTH_DISALLOW_DEMO_PASSWORDS: 'false',
      ...extraEnv,
    },
    stdio: ['ignore', 'pipe', 'pipe', 'ipc'],
  });

  const appendLogs = (chunk) => {
    logs += chunk.toString();
  };

  child.stdout?.on('data', appendLogs);
  child.stderr?.on('data', appendLogs);

  const baseUrl = `http://127.0.0.1:${port}`;
  await waitForServer(baseUrl, child, () => logs);

  return {
    baseUrl,
    child,
    getLogs() {
      return logs;
    },
  };
}

async function stopTestServer(child) {
  if (!child || child.exitCode !== null) return;

  if (child.connected) child.send({ type: 'shutdown' });
  else child.kill();
  const exitedCleanly = await Promise.race([
    once(child, 'exit').then(() => true),
    delay(3_000).then(() => false),
  ]);

  if (exitedCleanly || child.exitCode !== null) return;

  child.kill('SIGKILL');
  await once(child, 'exit');
}

let tempDir = '';
let dbFilePath = '';
let attachmentsDirPath = '';
let serverRuntime = null;

before(async () => {
  tempDir = await mkdtemp(path.join(os.tmpdir(), 'mesa-it-integration-'));
  dbFilePath = path.join(tempDir, 'db.json');
  attachmentsDirPath = path.join(tempDir, 'volumen-adjuntos');
  await writeFile(dbFilePath, JSON.stringify(buildFixtureDb(), null, 2), 'utf8');
  serverRuntime = await startTestServer(dbFilePath, attachmentsDirPath);
});

after(async () => {
  await stopTestServer(serverRuntime?.child);
  if (tempDir) {
    await rm(tempDir, { recursive: true, force: true });
  }
});

async function requestJson(urlPath, {
  method = 'GET',
  token,
  body,
  headers: extraHeaders = {},
} = {}) {
  assert.ok(serverRuntime?.baseUrl, 'El servidor de integracion no fue inicializado.');

  // La clasificación es parte del contrato mínimo de creación. Los casos históricos
  // de esta suite heredan una clasificación válida para que cada prueba siga enfocada
  // en su propia regla; las pruebas de clasificación envían valores explícitos.
  const isTicketCreation = method === 'POST' && (urlPath === '/api/tickets' || urlPath === '/api/tickets/historical');
  const effectiveBody = isTicketCreation && body && typeof body === 'object'
    ? {
        ...body,
        ...(!Object.hasOwn(body, 'areaId') ? { areaId: 'AREA_CAJAS' } : {}),
        ...(!Object.hasOwn(body, 'categoriaId') ? { categoriaId: 'CAT_POS' } : {}),
      }
    : body;

  const headers = {
    Accept: 'application/json',
    ...extraHeaders,
  };

  if (token) headers.Authorization = `Bearer ${token}`;
  if (effectiveBody !== undefined) headers['Content-Type'] = 'application/json';

  const response = await fetch(`${serverRuntime.baseUrl}${urlPath}`, {
    method,
    headers,
    body: effectiveBody === undefined ? undefined : JSON.stringify(effectiveBody),
  });

  const raw = await response.text();
  const data = raw ? JSON.parse(raw) : null;
  return { response, data };
}

async function login(username, password) {
  const { response, data } = await requestJson('/api/auth/login', {
    method: 'POST',
    body: { username, password },
  });

  assert.equal(
    response.status,
    200,
    `El login de pruebas fallo con ${response.status}: ${JSON.stringify(data)}\n${serverRuntime?.getLogs?.() || ''}`,
  );

  return data;
}

async function readPersistedDb() {
  return JSON.parse(await readFile(dbFilePath, 'utf8'));
}

test('POST /api/auth/login emite token y sanea el usuario', async () => {
  const data = await login(ADMIN_USER.username, ADMIN_PASSWORD);

  assert.equal(typeof data.token, 'string');
  assert.ok(data.token.length > 20);
  assert.equal(data.user.username, ADMIN_USER.username);
  assert.equal(data.user.rol, ADMIN_USER.rol);
  assert.equal(data.user.departamento, ADMIN_USER.departamento);
  assert.equal(Object.hasOwn(data.user, 'password'), false);
  assert.equal(Object.hasOwn(data.user, 'passwordHash'), false);
  assert.equal(typeof data.loggedAt, 'string');
});

test('GET /api/health expone backend de almacenamiento activo', async () => {
  const { response, data } = await requestJson('/api/health');

  assert.equal(response.status, 200);
  assert.equal(data.status, 'ok');
  assert.equal(typeof data.timestamp, 'string');
  assert.equal(data.storageBackend, 'file');
});

test('push: guarda la suscripción en el usuario autenticado y permite retirarla', async () => {
  const session = await login(ADMIN_USER.username, ADMIN_PASSWORD);
  const config = await requestJson('/api/push/config', { token: session.token });
  assert.equal(config.response.status, 200);
  assert.equal(typeof config.data.enabled, 'boolean');
  assert.equal(Object.hasOwn(config.data, 'privateKey'), false);
  assert.match(config.response.headers.get('cache-control') || '', /no-store/i);

  const subscription = {
    endpoint: 'https://fcm.googleapis.com/subscription/integration',
    keys: { p256dh: 'a'.repeat(88), auth: 'b'.repeat(24) },
  };
  const created = await requestJson('/api/push/subscriptions', {
    method: 'POST',
    token: session.token,
    body: subscription,
  });
  assert.equal(created.response.status, 201, JSON.stringify(created.data));

  const persisted = await readPersistedDb();
  assert.equal(persisted.pushSubscriptions.length, 1);
  assert.equal(persisted.pushSubscriptions[0].userId, ADMIN_USER.id);
  assert.equal(persisted.pushSubscriptions[0].username, ADMIN_USER.username);

  const removed = await requestJson('/api/push/subscriptions', {
    method: 'DELETE',
    token: session.token,
    body: { endpoint: subscription.endpoint },
  });
  assert.equal(removed.response.status, 200);
  assert.deepEqual((await readPersistedDb()).pushSubscriptions, []);
});

test('GET /api/bootstrap limita el payload para solicitantes', async () => {
  const session = await login(REQUESTER_USER.username, REQUESTER_PASSWORD);
  const { response, data } = await requestJson('/api/bootstrap', {
    token: session.token,
  });

  assert.equal(response.status, 200);
  assert.deepEqual(data.activos, [
    { id: 1, tag: 'POS-001', tipo: 'POS', ubicacion: 'Caja 1', departamento: 'TJ01' },
    { id: 2, tag: 'BAS-010', tipo: 'BÁSCULA', ubicacion: 'Frutas', departamento: 'TJ01' },
  ]);
  assert.deepEqual(data.insumos, []);
  assert.deepEqual(data.users, []);
  assert.deepEqual(data.auditoria, []);
  assert.equal(Array.isArray(data.tickets), true);
  assert.equal(data.tickets.length, 1);
  assert.equal(data.tickets[0].id, 701);
  assert.equal(data.tickets[0].solicitadoPorUsername, REQUESTER_USER.username);
  assert.equal(Object.hasOwn(data.tickets[0], 'historial'), false);
  assert.equal(Object.hasOwn(data.tickets[0], 'attachments'), false);
  assert.equal(data.tickets[0].historialCount, 1);
  assert.equal(data.tickets[0].attachmentCount, 0);
  assert.equal(data.tickets[0].ultimoComentario, '');
  assert.equal(data.riskSummary, undefined);
  assert.equal(Array.isArray(data.ticketStates), true);
  assert.equal(typeof data.meta.generatedAt, 'string');
});

test('GET /api/bootstrap responde 304 cuando la revisión no cambió', async () => {
  const session = await login(ADMIN_USER.username, ADMIN_PASSWORD);
  const first = await requestJson('/api/bootstrap', {
    token: session.token,
  });

  assert.equal(first.response.status, 200, JSON.stringify(first.data));
  const etag = first.response.headers.get('etag');
  assert.equal(typeof etag, 'string');
  assert.ok(etag?.startsWith('W/"mesa-it-bootstrap-v3-'));
  assert.equal(Number.isFinite(Number(first.data?.meta?.revision)), true);
  assert.match(first.response.headers.get('vary') || '', /Authorization/i);

  const unchanged = await requestJson('/api/bootstrap', {
    token: session.token,
    headers: { 'If-None-Match': etag },
  });

  assert.equal(unchanged.response.status, 304);
  assert.equal(unchanged.data, null);
  assert.equal(unchanged.response.headers.get('etag'), etag);
});

test('GET /api/tickets pagina y ordena tickets para administradores', async () => {
  const session = await login(ADMIN_USER.username, ADMIN_PASSWORD);
  const { response, data } = await requestJson('/api/tickets?page=1&pageSize=1', {
    token: session.token,
  });

  assert.equal(response.status, 200);
  assert.equal(data.pagination.page, 1);
  assert.equal(data.pagination.pageSize, 1);
  assert.equal(data.pagination.total, 2);
  assert.equal(data.pagination.totalPages, 2);
  assert.equal(Array.isArray(data.items), true);
  assert.equal(data.items.length, 1);
  assert.equal(data.items[0].id, 702);
  assert.equal(data.items[0].activoTag, 'BAS-010');
  assert.equal(Object.hasOwn(data.items[0], 'historial'), false);
  assert.equal(Object.hasOwn(data.items[0], 'attachments'), false);
  assert.equal(data.items[0].historialCount, 1);
  assert.equal(data.items[0].attachmentCount, 0);
  assert.equal(typeof data.items[0].slaVencido, 'boolean');
  assert.equal(typeof data.items[0].slaRestanteMin, 'number');
});

test('GET /api/tickets/:id carga el expediente completo bajo demanda y respeta el alcance', async () => {
  const admin = await login(ADMIN_USER.username, ADMIN_PASSWORD);
  const detail = await requestJson('/api/tickets/702', { token: admin.token });

  assert.equal(detail.response.status, 200, JSON.stringify(detail.data));
  assert.equal(detail.data.id, 702);
  assert.equal(Array.isArray(detail.data.historial), true);
  assert.equal(detail.data.historial.length, 1);
  assert.equal(Array.isArray(detail.data.attachments), true);
  assert.match(detail.response.headers.get('cache-control') || '', /no-store/i);

  const requester = await login(REQUESTER_USER.username, REQUESTER_PASSWORD);
  const ownDetail = await requestJson('/api/tickets/701', { token: requester.token });
  assert.equal(ownDetail.response.status, 200, JSON.stringify(ownDetail.data));
  assert.equal(ownDetail.data.id, 701);

  const foreignDetail = await requestJson('/api/tickets/702', { token: requester.token });
  assert.equal(foreignDetail.response.status, 404);
});

test('GET /api/tickets usa el contrato compartido de búsqueda con múltiples términos', async () => {
  const session = await login(ADMIN_USER.username, ADMIN_PASSWORD);
  const cases = [
    ['701 solicitante terminal norte punto', 701],
    ['702 tecnico bascula datalogic perifer', 702],
    ['sincroniza pos-001', 701],
  ];

  for (const [query, expectedId] of cases) {
    const { response, data } = await requestJson(`/api/tickets?search=${encodeURIComponent(query)}`, {
      token: session.token,
    });
    assert.equal(response.status, 200, JSON.stringify(data));
    assert.deepEqual(data.map((ticket) => ticket.id), [expectedId]);
  }

  const noMatch = await requestJson('/api/tickets?search=701%20termino-inexistente', {
    token: session.token,
  });
  assert.equal(noMatch.response.status, 200);
  assert.deepEqual(noMatch.data, []);
});

test('GET /api/bootstrap sanea credenciales remotas legacy en API y runtime DB', async () => {
  const session = await login(ADMIN_USER.username, ADMIN_PASSWORD);
  const { response, data } = await requestJson('/api/bootstrap', {
    token: session.token,
  });

  assert.equal(response.status, 200);
  assert.equal(Array.isArray(data.activos), true);
  assert.equal(data.activos.length >= 1, true);
  assert.equal(Object.hasOwn(data.activos[0], 'passwordRemota'), false);
  assert.equal(Object.hasOwn(data.activos[0], 'pass'), false);

  const persisted = JSON.parse(await readFile(dbFilePath, 'utf8'));
  assert.equal(Array.isArray(persisted.activos), true);
  assert.equal(Object.hasOwn(persisted.activos[0], 'passwordRemota'), false);
  assert.equal(Object.hasOwn(persisted.activos[0], 'pass'), false);
});

test('PUT /api/travel-adjustments persiste viajes reales y bootstrap los devuelve', { concurrency: false }, async () => {
  const session = await login(ADMIN_USER.username, ADMIN_PASSWORD);

  const saved = await requestJson('/api/travel-adjustments', {
    method: 'PUT',
    token: session.token,
    body: {
      month: '2026-03',
      technicianScopeKey: `user:${TECH_USER.id}`,
      technicianScopeLabel: TECH_USER.nombre,
      destinationCode: 'TJ01',
      trips: 3,
    },
  });

  assert.equal(saved.response.status, 200, JSON.stringify(saved.data));
  assert.equal(saved.data.adjustment.month, '2026-03');
  assert.equal(saved.data.adjustment.technicianScopeKey, `user:${TECH_USER.id}`);
  assert.equal(saved.data.adjustment.destinationCode, 'TJ01');
  assert.equal(saved.data.adjustment.trips, 3);

  const bootstrap = await requestJson('/api/bootstrap', {
    token: session.token,
  });

  assert.equal(bootstrap.response.status, 200, JSON.stringify(bootstrap.data));
  assert.equal(Array.isArray(bootstrap.data.travelAdjustments), true);
  assert.equal(bootstrap.data.travelAdjustments.length, 1);
  assert.equal(bootstrap.data.travelAdjustments[0].trips, 3);

  const persisted = await readPersistedDb();
  assert.equal(Array.isArray(persisted.travelAdjustments), true);
  assert.equal(persisted.travelAdjustments.length, 1);
  assert.equal(persisted.travelAdjustments[0].trips, 3);
  assert.equal(persisted.travelAdjustments[0].technicianScopeKey, `user:${TECH_USER.id}`);
  assert.equal(persisted.auditoria.some((entry) => entry.accion === 'Viajes Reales Actualizados'), true);
});

test('POST/PATCH /api/users crea y actualiza usuarios sanitizados', { concurrency: false }, async () => {
  const session = await login(ADMIN_USER.username, ADMIN_PASSWORD);
  const username = 'usuario.integration';

  const created = await requestJson('/api/users', {
    method: 'POST',
    token: session.token,
    body: {
      nombre: 'Usuario Integracion',
      username,
      password: 'Usuario.Integration.123',
      cargo: 'Coordinador de Sistemas',
      rol: 'tecnico',
    },
  });

  assert.equal(created.response.status, 201, JSON.stringify(created.data));
  assert.equal(created.data.username, username);
  assert.equal(created.data.rol, 'tecnico');
  assert.equal(created.data.departamento, 'COORDINADOR DE SISTEMAS');
  assert.equal(Object.hasOwn(created.data, 'passwordHash'), false);

  const updated = await requestJson(`/api/users/${created.data.id}`, {
    method: 'PATCH',
    token: session.token,
    body: {
      nombre: 'Usuario Integracion Editado',
      cargo: 'Auxiliar de Sistemas',
      rol: 'solicitante',
      activo: false,
    },
  });

  assert.equal(updated.response.status, 200, JSON.stringify(updated.data));
  assert.equal(updated.data.nombre, 'Usuario Integracion Editado');
  assert.equal(updated.data.rol, 'solicitante');
  assert.equal(updated.data.activo, false);
  assert.equal(updated.data.departamento, 'AUXILIAR DE SISTEMAS');
  assert.equal(Object.hasOwn(updated.data, 'passwordHash'), false);

  const listed = await requestJson('/api/users', {
    token: session.token,
  });

  assert.equal(listed.response.status, 200);
  const listedUser = listed.data.find((item) => item.username === username);
  assert.ok(listedUser);
  assert.equal(listedUser.departamento, 'AUXILIAR DE SISTEMAS');
  assert.equal(listedUser.rol, 'solicitante');
  assert.equal(Object.hasOwn(listedUser, 'passwordHash'), false);

  const persisted = await readPersistedDb();
  const storedUser = persisted.users.find((item) => item.username === username);
  assert.ok(storedUser);
  assert.equal(storedUser.nombre, 'Usuario Integracion Editado');
  assert.equal(storedUser.departamento, 'Auxiliar de Sistemas');
  assert.equal(storedUser.rol, 'solicitante');
  assert.equal(storedUser.activo, false);
  assert.equal(typeof storedUser.passwordHash, 'string');
  assert.ok(storedUser.passwordHash.length > 20);
});

test('POST/PATCH /api/activos crea y actualiza activos persistidos', { concurrency: false }, async () => {
  const session = await login(ADMIN_USER.username, ADMIN_PASSWORD);
  const assetPayload = {
    tag: 'LAP-INT-900',
    tipo: 'Laptop',
    marca: 'Dell',
    modelo: 'Latitude 5440',
    ubicacion: 'Oficina TI',
    serial: 'LAP-INT-900-SN',
    fechaCompra: '2026-01-15',
    estado: 'Operativo',
    idInterno: 'INT-900',
    equipo: 'Laptop',
    cpu: 'Intel Core i7',
    ram: '16 GB',
    ramTipo: 'DDR5',
    disco: '512 GB',
    tipoDisco: 'SSD',
    macAddress: 'AA:BB:CC:DD:EE:91',
    ipAddress: '10.10.10.91',
    responsable: 'Mesa IT',
    departamento: 'IT',
    anydesk: '123456789',
    aniosVida: '1',
    comentarios: 'Alta de prueba',
  };

  const created = await requestJson('/api/activos', {
    method: 'POST',
    token: session.token,
    body: assetPayload,
  });

  assert.equal(created.response.status, 201, JSON.stringify(created.data));
  assert.equal(created.data.tag, 'LAP-INT-900');
  assert.equal(created.data.marca, 'Dell');
  assert.equal(Object.hasOwn(created.data, 'passwordRemota'), false);
  assert.equal(Object.hasOwn(created.data, 'pass'), false);

  const updated = await requestJson(`/api/activos/${created.data.id}`, {
    method: 'PATCH',
    token: session.token,
    body: {
      ...assetPayload,
      marca: 'Lenovo',
      modelo: 'ThinkPad T14',
      estado: 'Falla',
      ipAddress: '10.10.10.92',
      macAddress: 'AA:BB:CC:DD:EE:92',
      responsable: 'Soporte Campo',
      comentarios: 'Actualización de prueba',
    },
  });

  assert.equal(updated.response.status, 200, JSON.stringify(updated.data));
  assert.equal(updated.data.marca, 'Lenovo');
  assert.equal(updated.data.modelo, 'ThinkPad T14');
  assert.equal(updated.data.estado, 'Falla');
  assert.equal(updated.data.ipAddress, '10.10.10.92');
  assert.equal(updated.data.macAddress, 'aa:bb:cc:dd:ee:92');

  const listed = await requestJson('/api/activos?search=LAP-INT-900', {
    token: session.token,
  });

  assert.equal(listed.response.status, 200);
  assert.equal(Array.isArray(listed.data), true);
  const listedAsset = listed.data.find((item) => item.tag === 'LAP-INT-900');
  assert.ok(listedAsset);
  assert.equal(listedAsset.marca, 'Lenovo');

  const persisted = await readPersistedDb();
  const storedAsset = persisted.activos.find((item) => item.tag === 'LAP-INT-900');
  assert.ok(storedAsset);
  assert.equal(storedAsset.marca, 'Lenovo');
  assert.equal(storedAsset.modelo, 'ThinkPad T14');
  assert.equal(storedAsset.estado, 'Falla');
  assert.equal(storedAsset.ipAddress, '10.10.10.92');
  assert.equal(storedAsset.macAddress, 'aa:bb:cc:dd:ee:92');
});

test('POST/PATCH stock/DELETE /api/insumos persiste cambios de inventario', { concurrency: false }, async () => {
  const session = await login(TECH_USER.username, TECH_PASSWORD);
  const nombre = 'Mouse Optico Integracion';

  const created = await requestJson('/api/insumos', {
    method: 'POST',
    token: session.token,
    body: {
      nombre,
      unidad: 'Piezas',
      stock: 12,
      min: 4,
      categoria: 'PERIFERICOS',
    },
  });

  assert.equal(created.response.status, 201, JSON.stringify(created.data));
  assert.equal(created.data.nombre, nombre);
  assert.equal(created.data.stock, 12);
  assert.equal(created.data.activo, true);

  const adjusted = await requestJson(`/api/insumos/${created.data.id}/stock`, {
    method: 'PATCH',
    token: session.token,
    body: {
      delta: -3,
    },
  });

  assert.equal(adjusted.response.status, 200, JSON.stringify(adjusted.data));
  assert.equal(adjusted.data.stock, 9);

  const removed = await requestJson(`/api/insumos/${created.data.id}`, {
    method: 'DELETE',
    token: session.token,
  });

  assert.equal(removed.response.status, 200, JSON.stringify(removed.data));
  assert.equal(removed.data.ok, true);
  assert.equal(removed.data.deactivated.activo, false);

  const persisted = await readPersistedDb();
  const storedSupply = persisted.insumos.find((item) => item.nombre === nombre);
  assert.ok(storedSupply);
  assert.equal(storedSupply.stock, 9);
  assert.equal(storedSupply.activo, false);
  assert.equal(storedSupply.categoria, 'PERIFERICOS');
});

test('POST/PATCH /api/insumos permite un mínimo superior al stock', { concurrency: false }, async () => {
  const session = await login(TECH_USER.username, TECH_PASSWORD);
  const nombre = 'Papel Termico Bajo Minimo';

  const created = await requestJson('/api/insumos', {
    method: 'POST',
    token: session.token,
    body: {
      nombre,
      unidad: 'Rollos',
      stock: 3,
      min: 12,
      categoria: 'CONSUMIBLES',
    },
  });

  assert.equal(created.response.status, 201, JSON.stringify(created.data));
  assert.equal(created.data.stock, 3);
  assert.equal(created.data.min, 12);

  const updated = await requestJson(`/api/insumos/${created.data.id}`, {
    method: 'PATCH',
    token: session.token,
    body: {
      nombre,
      unidad: 'Rollos',
      stock: 2,
      min: 15,
      categoria: 'CONSUMIBLES',
      ubicacion: 'Almacén IT',
      proveedor: 'Proveedor Integración',
    },
  });

  assert.equal(updated.response.status, 200, JSON.stringify(updated.data));
  assert.equal(updated.data.stock, 2);
  assert.equal(updated.data.min, 15);

  const persisted = await readPersistedDb();
  const storedSupply = persisted.insumos.find((item) => Number(item.id) === Number(created.data.id));
  assert.ok(storedSupply);
  assert.equal(storedSupply.stock, 2);
  assert.equal(storedSupply.min, 15);
});

test('resolver un ticket mantiene el activo en falla si existe otro ticket abierto relacionado', { concurrency: false }, async () => {
  const session = await login(ADMIN_USER.username, ADMIN_PASSWORD);

  const created = await requestJson('/api/tickets', {
    method: 'POST',
    token: session.token,
    body: {
      activoTag: 'BAS-010',
      descripcion: 'Seguimiento adicional para la bascula',
      sucursal: 'TJ01',
      prioridad: 'ALTA',
      atencionTipo: 'REMOTO',
    },
  });

  assert.equal(created.response.status, 201, JSON.stringify(created.data));
  assert.equal(created.data.activoTag, 'BAS-010');
  assert.equal(created.data.estado, 'Abierto');

  const resolved = await requestJson('/api/tickets/702/resolve', {
    method: 'PATCH',
    token: session.token,
    body: {
      solucionAplicada: 'Atendido en sitio',
    },
  });

  assert.equal(resolved.response.status, 200, JSON.stringify(resolved.data));
  assert.equal(resolved.data.estado, 'Resuelto');

  const inventory = await requestJson('/api/activos?search=BAS-010', {
    token: session.token,
  });

  assert.equal(inventory.response.status, 200, JSON.stringify(inventory.data));
  const asset = inventory.data.find((item) => item.tag === 'BAS-010');
  assert.ok(asset);
  assert.equal(asset.estado, 'Falla');

  const persisted = await readPersistedDb();
  const storedAsset = persisted.activos.find((item) => item.tag === 'BAS-010');
  assert.ok(storedAsset);
  assert.equal(storedAsset.estado, 'Falla');
});

test('POST/PATCH /api/tickets persiste traslado y nuevos tipos de atención', { concurrency: false }, async () => {
  const session = await login(ADMIN_USER.username, ADMIN_PASSWORD);

  const created = await requestJson('/api/tickets', {
    method: 'POST',
    token: session.token,
    body: {
      activoTag: 'POS-001',
      descripcion: 'Atención fuera de horario en sucursal',
      sucursal: 'TJ01',
      prioridad: 'ALTA',
      atencionTipo: 'PRESENCIAL_FUERA_DE_HORARIO',
      trasladoRequerido: true,
    },
  });

  assert.equal(created.response.status, 201, JSON.stringify(created.data));
  assert.equal(created.data.atencionTipo, 'PRESENCIAL_FUERA_DE_HORARIO');
  assert.equal(created.data.trasladoRequerido, true);

  const updated = await requestJson(`/api/tickets/${created.data.id}`, {
    method: 'PATCH',
    token: session.token,
    body: {
      atencionTipo: 'REMOTO_FUERA_DE_HORARIO',
      trasladoRequerido: false,
    },
  });

  assert.equal(updated.response.status, 200, JSON.stringify(updated.data));
  assert.equal(updated.data.atencionTipo, 'REMOTO_FUERA_DE_HORARIO');
  assert.equal(updated.data.trasladoRequerido, false);

  const persisted = await readPersistedDb();
  const storedTicket = persisted.tickets.find((item) => item.id === created.data.id);
  assert.ok(storedTicket);
  assert.equal(storedTicket.atencionTipo, 'REMOTO_FUERA_DE_HORARIO');
  assert.equal(storedTicket.trasladoRequerido, false);
});

test('POST /api/tickets ignora modalidad enviada por solicitantes', { concurrency: false }, async () => {
  const session = await login(REQUESTER_USER.username, REQUESTER_PASSWORD);

  const created = await requestJson('/api/tickets', {
    method: 'POST',
    token: session.token,
    body: {
      activoTag: 'POS-001',
      descripcion: 'Caja sin conexión reportada por solicitante',
      sucursal: 'TJ01',
      prioridad: 'MEDIA',
      atencionTipo: 'PRESENCIAL',
      trasladoRequerido: true,
      asignadoA: TECH_USER.nombre,
    },
  });

  assert.equal(created.response.status, 201, JSON.stringify(created.data));
  assert.equal(created.data.solicitadoPorId, REQUESTER_USER.id);
  assert.equal(created.data.asignadoA, '');
  assert.equal(created.data.atencionTipo, undefined);
  assert.equal(created.data.trasladoRequerido, undefined);

  const persisted = await readPersistedDb();
  const storedTicket = persisted.tickets.find((item) => item.id === created.data.id);
  assert.ok(storedTicket);
  assert.equal(storedTicket.asignadoA, '');
  assert.equal(storedTicket.atencionTipo, undefined);
  assert.equal(storedTicket.trasladoRequerido, undefined);
});

test('POST /api/tickets/historical registra un ticket pasado cerrado con fechas personalizadas', { concurrency: false }, async () => {
  const session = await login(ADMIN_USER.username, ADMIN_PASSWORD);
  const fechaCreacion = '2026-01-10T09:00:00.000Z';
  const fechaCierre = '2026-01-12T15:30:00.000Z';

  const created = await requestJson('/api/tickets/historical', {
    method: 'POST',
    token: session.token,
    body: {
      activoTag: 'POS-001',
      descripcion: 'Falla histórica registrada de forma retroactiva',
      sucursal: 'TJ01',
      prioridad: 'ALTA',
      atencionTipo: 'REMOTO',
      estado: 'Cerrado',
      fechaCreacion,
      fechaCierre,
      asignadoA: TECH_USER.nombre,
      comentarioResolucion: 'Resuelto en su momento',
    },
  });

  assert.equal(created.response.status, 201, JSON.stringify(created.data));
  assert.equal(created.data.estado, 'Cerrado');
  assert.equal(created.data.esHistorico, true);
  assert.equal(created.data.fechaCreacion, fechaCreacion);
  assert.equal(created.data.fechaCierre, fechaCierre);
  assert.equal(created.data.atencionTipo, 'REMOTO');
  assert.equal(created.data.asignadoA, TECH_USER.nombre);
  // SLA calculado desde la fecha histórica (ALTA = 8h), no desde ahora, y solo con horas
  // hábiles: el ticket nace el sábado 10/01 a las 03:00 (cerrado), así que arranca a las
  // 09:00, consume las 3 h del sábado corto, salta el domingo y termina el lunes 12/01 a
  // las 13:00 local. El cálculo anterior devolvía sábado 11:00 porque cobraba como SLA las
  // seis horas de madrugada en que nadie podía atenderlo.
  assert.equal(created.data.fechaLimite, '2026-01-12T19:00:00.000Z');
  assert.equal(Array.isArray(created.data.historial), true);
  assert.equal(created.data.historial.length, 2);
  assert.equal(created.data.historial[0].estado, 'Cerrado');
  assert.equal(created.data.historial[1].accion, 'Ticket Creado');

  const persisted = await readPersistedDb();
  const storedTicket = persisted.tickets.find((item) => item.id === created.data.id);
  assert.ok(storedTicket);
  assert.equal(storedTicket.esHistorico, true);
  assert.equal(storedTicket.fechaCreacion, fechaCreacion);
  assert.equal(storedTicket.fechaCierre, fechaCierre);
  // Un histórico cerrado no debe alterar el estado operativo actual del activo.
  const storedAsset = persisted.activos.find((item) => item.tag === 'POS-001');
  assert.ok(storedAsset);
  assert.equal(storedAsset.estado, 'Operativo');
  assert.equal(persisted.auditoria.some((entry) => entry.accion === 'Ticket Histórico'), true);
});

test('POST /api/tickets/historical rechaza no administradores y datos inválidos', { concurrency: false }, async () => {
  const techSession = await login(TECH_USER.username, TECH_PASSWORD);
  const forbidden = await requestJson('/api/tickets/historical', {
    method: 'POST',
    token: techSession.token,
    body: {
      activoTag: 'POS-001',
      descripcion: 'Intento de histórico por técnico',
      sucursal: 'TJ01',
      prioridad: 'MEDIA',
      atencionTipo: 'REMOTO',
      estado: 'Cerrado',
      fechaCreacion: '2026-01-10T09:00:00.000Z',
      fechaCierre: '2026-01-11T09:00:00.000Z',
    },
  });
  assert.equal(forbidden.response.status, 403, JSON.stringify(forbidden.data));

  const adminSession = await login(ADMIN_USER.username, ADMIN_PASSWORD);

  const futureDate = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
  const future = await requestJson('/api/tickets/historical', {
    method: 'POST',
    token: adminSession.token,
    body: {
      activoTag: 'POS-001',
      descripcion: 'Histórico con fecha futura',
      sucursal: 'TJ01',
      prioridad: 'MEDIA',
      atencionTipo: 'REMOTO',
      estado: 'Cerrado',
      fechaCreacion: futureDate,
      fechaCierre: futureDate,
    },
  });
  assert.equal(future.response.status, 400, JSON.stringify(future.data));

  const missingClose = await requestJson('/api/tickets/historical', {
    method: 'POST',
    token: adminSession.token,
    body: {
      activoTag: 'POS-001',
      descripcion: 'Histórico cerrado sin fecha de cierre',
      sucursal: 'TJ01',
      prioridad: 'MEDIA',
      atencionTipo: 'REMOTO',
      estado: 'Cerrado',
      fechaCreacion: '2026-01-10T09:00:00.000Z',
    },
  });
  assert.equal(missingClose.response.status, 400, JSON.stringify(missingClose.data));
});

test('reabrir y cerrar de nuevo un ticket limpia y recalcula fechaCierre', { concurrency: false }, async () => {
  const session = await login(ADMIN_USER.username, ADMIN_PASSWORD);

  const firstClose = await requestJson('/api/tickets/701', {
    method: 'PATCH',
    token: session.token,
    body: {
      estado: 'Resuelto',
      solucionAplicada: 'Se corrigio la incidencia de prueba',
    },
  });

  assert.equal(firstClose.response.status, 200, JSON.stringify(firstClose.data));
  assert.equal(firstClose.data.estado, 'Resuelto');
  assert.equal(firstClose.data.fechaCierre, null);
  assert.equal(typeof firstClose.data.fechaResolucion, 'string');
  const firstClosedAt = firstClose.data.fechaResolucion;

  await delay(20);

  const reopened = await requestJson('/api/tickets/701', {
    method: 'PATCH',
    token: session.token,
    body: {
      estado: 'Abierto',
      motivoReapertura: 'Falla recurrente',
    },
  });

  assert.equal(reopened.response.status, 200, JSON.stringify(reopened.data));
  assert.equal(reopened.data.estado, 'Abierto');
  assert.equal(reopened.data.fechaCierre, null);
  assert.equal(reopened.data.fechaResolucion, null);
  assert.ok(reopened.data.historial.some((event) => event.fechaResolucion === firstClosedAt));

  await delay(20);

  assert.equal((await requestJson('/api/tickets/701/resolve', { method: 'PATCH', token: session.token, body: { solucionAplicada: 'Se corrigio la incidencia de prueba' } })).response.status, 200);
  const secondClose = await requestJson('/api/tickets/701', {
    method: 'PATCH',
    token: session.token,
    body: {
      estado: 'Cerrado',
    },
  });

  assert.equal(secondClose.response.status, 200, JSON.stringify(secondClose.data));
  assert.equal(secondClose.data.estado, 'Cerrado');
  assert.equal(typeof secondClose.data.fechaCierre, 'string');
  assert.notEqual(secondClose.data.fechaCierre, firstClosedAt);
  assert.equal(new Date(secondClose.data.fechaCierre).getTime() > new Date(firstClosedAt).getTime(), true);
});

test('un rol deshabilitado pierde acceso aunque ya tuviera una sesión activa', { concurrency: false }, async () => {
  const adminSession = await login(ADMIN_USER.username, ADMIN_PASSWORD);
  const techSession = await login(TECH_USER.username, TECH_PASSWORD);

  const blockedAdminCatalog = await requestJson('/api/catalogos', {
    method: 'PATCH',
    token: adminSession.token,
    body: {
      roles: [
        { value: 'admin', label: 'Administrador', permissions: 'Acceso total', activo: false },
        { value: 'tecnico', label: 'Técnico', permissions: 'Operación IT + tickets', activo: true },
        { value: 'consulta', label: 'Consulta', permissions: 'Solo consulta', activo: true },
        { value: 'solicitante', label: 'Solicitante', permissions: 'Crear y dar seguimiento a tickets', activo: true },
      ],
    },
  });

  assert.equal(blockedAdminCatalog.response.status, 409, JSON.stringify(blockedAdminCatalog.data));
  assert.equal(blockedAdminCatalog.data.error, 'El rol administrador debe permanecer activo.');

  const updatedCatalog = await requestJson('/api/catalogos', {
    method: 'PATCH',
    token: adminSession.token,
    body: {
      roles: [
        { value: 'admin', label: 'Administrador', permissions: 'Acceso total', activo: true },
        { value: 'tecnico', label: 'Técnico', permissions: 'Operación IT + tickets', activo: false },
        { value: 'consulta', label: 'Consulta', permissions: 'Solo consulta', activo: true },
        { value: 'solicitante', label: 'Solicitante', permissions: 'Crear y dar seguimiento a tickets', activo: true },
      ],
    },
  });

  assert.equal(updatedCatalog.response.status, 200, JSON.stringify(updatedCatalog.data));

  const forbidden = await requestJson('/api/insumos', {
    method: 'POST',
    token: techSession.token,
    body: {
      nombre: 'Cable bloqueado por rol',
      unidad: 'Piezas',
      stock: 1,
      min: 0,
      categoria: 'REDES',
    },
  });

  assert.equal(forbidden.response.status, 403, JSON.stringify(forbidden.data));
  assert.equal(forbidden.data.error, 'Tu rol está deshabilitado en catálogo.');

  // Este test muta estado compartido: sin restaurar el catálogo, el rol `tecnico` queda
  // deshabilitado para todo lo que corra después y esos tests fallan por una causa que no
  // tiene nada que ver con lo que prueban. Limpiar lo que ensucias es responsabilidad del
  // test que ensucia, no de los siguientes.
  const restaurado = await requestJson('/api/catalogos', {
    method: 'PATCH',
    token: adminSession.token,
    body: { roles: ROLE_CATALOG },
  });
  assert.equal(restaurado.response.status, 200, 'el catálogo de roles debe quedar como estaba');
});

test('GET /api/auditoria soporta all=1 y entityId para consultas bajo demanda', { concurrency: false }, async () => {
  const session = await login(ADMIN_USER.username, ADMIN_PASSWORD);

  const created = await requestJson('/api/insumos', {
    method: 'POST',
    token: session.token,
    body: {
      nombre: 'Switch Auditoría Integración',
      unidad: 'Piezas',
      stock: 5,
      min: 1,
      categoria: 'REDES',
    },
  });

  assert.equal(created.response.status, 201, JSON.stringify(created.data));

  await requestJson(`/api/insumos/${created.data.id}/stock`, {
    method: 'PATCH',
    token: session.token,
    body: {
      delta: 2,
    },
  });

  const audit = await requestJson(`/api/auditoria?module=insumos&entity=insumo&entityId=${created.data.id}&all=1&includeDiagnostics=0`, {
    token: session.token,
  });

  assert.equal(audit.response.status, 200, JSON.stringify(audit.data));
  assert.equal(Array.isArray(audit.data.items), true);
  assert.equal(audit.data.items.length >= 2, true);
  assert.equal(audit.data.pagination.total, audit.data.items.length);
  assert.equal(audit.data.filters.entityId, String(created.data.id));
  assert.equal(audit.data.summary, undefined);
  assert.equal(audit.data.integrity, undefined);
  assert.equal(audit.data.alerts, undefined);
  assert.equal(audit.data.items.every((item) => Number(item.entidadId) === Number(created.data.id)), true);
});

test('GET /api/bootstrap limita la auditoría incluida para reducir payload inicial', { concurrency: false }, async () => {
  const persisted = await readPersistedDb();
  persisted.auditoria = Array.from({ length: 40 }, (_, index) => ({
    id: 3000 + index,
    accion: `Evento ${index + 1}`,
    item: `Item ${index + 1}`,
    cantidad: 1,
    fecha: `2026-04-${String((index % 9) + 1).padStart(2, '0')} 10:00`,
    usuario: 'Admin Integracion',
    modulo: 'otros',
  }));
  await writeFile(dbFilePath, JSON.stringify(persisted, null, 2), 'utf8');

  const session = await login(ADMIN_USER.username, ADMIN_PASSWORD);
  const bootstrap = await requestJson('/api/bootstrap', {
    token: session.token,
  });

  assert.equal(bootstrap.response.status, 200, JSON.stringify(bootstrap.data));
  assert.equal(Array.isArray(bootstrap.data.auditoria), true);
  assert.equal(bootstrap.data.auditoria.length, 25);
});

// --- Regresión de hallazgos ofensivos (H1, H2, H4) ---

test('H1: un solicitante no puede consumir insumos al crear ticket (403, stock intacto)', { concurrency: false }, async () => {
  const before = await readPersistedDb();
  const supplyBefore = before.insumos.find((item) => item.id === 11);
  assert.ok(supplyBefore, 'El insumo de prueba (11) debe existir en el fixture.');
  const stockBefore = supplyBefore.stock;

  const session = await login(REQUESTER_USER.username, REQUESTER_PASSWORD);
  const created = await requestJson('/api/tickets', {
    method: 'POST',
    token: session.token,
    body: {
      activoTag: 'POS-001',
      descripcion: 'Intento de consumir insumos como solicitante',
      sucursal: 'TJ01',
      prioridad: 'MEDIA',
      insumosUsados: [{ insumoId: 11, cantidad: 5 }],
    },
  });

  assert.equal(created.response.status, 403, JSON.stringify(created.data));
  assert.equal(created.data.error, 'No autorizado para registrar consumo de insumos.');

  const after = await readPersistedDb();
  const supplyAfter = after.insumos.find((item) => item.id === 11);
  assert.ok(supplyAfter);
  assert.equal(supplyAfter.stock, stockBefore, 'El stock no debe cambiar ante un intento bloqueado.');
});

test('H2: solo un rol editor (no el solicitante) puede marcar el activo como Falla con CRÍTICA', { concurrency: false }, async () => {
  // Estado determinista: forzamos el activo a Operativo antes de la prueba.
  const seed = await readPersistedDb();
  const seedAsset = seed.activos.find((item) => item.tag === 'POS-001');
  assert.ok(seedAsset, 'El activo POS-001 debe existir.');
  seedAsset.estado = 'Operativo';
  await writeFile(dbFilePath, JSON.stringify(seed, null, 2), 'utf8');

  // Solicitante: CRÍTICA NO debe voltear el activo a Falla.
  const requesterSession = await login(REQUESTER_USER.username, REQUESTER_PASSWORD);
  const byRequester = await requestJson('/api/tickets', {
    method: 'POST',
    token: requesterSession.token,
    body: {
      activoTag: 'POS-001',
      descripcion: 'Ticket crítico creado por solicitante',
      sucursal: 'TJ01',
      prioridad: 'CRITICA',
    },
  });
  assert.equal(byRequester.response.status, 201, JSON.stringify(byRequester.data));

  const afterRequester = await readPersistedDb();
  const assetAfterRequester = afterRequester.activos.find((item) => item.tag === 'POS-001');
  assert.equal(assetAfterRequester.estado, 'Operativo', 'Un solicitante no debe poder marcar el activo como Falla.');

  // Control positivo: un admin con CRÍTICA sí preserva la derivación a Falla.
  const adminSession = await login(ADMIN_USER.username, ADMIN_PASSWORD);
  const byAdmin = await requestJson('/api/tickets', {
    method: 'POST',
    token: adminSession.token,
    body: {
      activoTag: 'POS-001',
      descripcion: 'Ticket crítico creado por admin',
      sucursal: 'TJ01',
      prioridad: 'CRITICA',
      atencionTipo: 'PRESENCIAL',
    },
  });
  assert.equal(byAdmin.response.status, 201, JSON.stringify(byAdmin.data));

  const afterAdmin = await readPersistedDb();
  const assetAfterAdmin = afterAdmin.activos.find((item) => item.tag === 'POS-001');
  assert.equal(assetAfterAdmin.estado, 'Falla', 'Un rol editor sí debe poder derivar el estado del activo a Falla.');
});

test('H4: un solicitante no accede a tickets legacy sin id/username aunque coincida el nombre', { concurrency: false }, async () => {
  const persisted = await readPersistedDb();
  // Ticket legacy: solo nombre visible homónimo, sin solicitadoPorId ni solicitadoPorUsername.
  persisted.tickets.push({
    id: 950,
    activoTag: 'POS-001',
    descripcion: 'Ticket legacy de otro usuario homónimo',
    prioridad: 'MEDIA',
    estado: 'Abierto',
    atencionTipo: 'REMOTO',
    fecha: '2026-02-01 09:00',
    fechaCreacion: '2026-02-01T09:00:00.000Z',
    fechaLimite: '2026-02-02T09:00:00.000Z',
    sucursal: 'TJ01',
    solicitadoPor: REQUESTER_USER.nombre,
    departamento: 'VENTAS',
    attachments: [],
    historial: [
      { fecha: '2026-02-01 09:00', usuario: REQUESTER_USER.nombre, accion: 'Ticket Creado', estado: 'Abierto', comentario: 'Legacy' },
    ],
  });
  await writeFile(dbFilePath, JSON.stringify(persisted, null, 2), 'utf8');

  const session = await login(REQUESTER_USER.username, REQUESTER_PASSWORD);
  const list = await requestJson('/api/tickets', { token: session.token });

  assert.equal(list.response.status, 200, JSON.stringify(list.data));
  assert.equal(Array.isArray(list.data), true);
  const ids = list.data.map((ticket) => ticket.id);
  // El ticket legacy homónimo NO debe ser visible (fail-closed).
  assert.equal(ids.includes(950), false, 'El ticket legacy homónimo no debe ser accesible.');
  // Control positivo: el ticket propio por id (701) sí debe verse.
  assert.equal(ids.includes(701), true, 'El solicitante debe seguir viendo sus tickets propios por id.');
});

test('P1: crear ticket rechaza activo inexistente sin persistir cambios', { concurrency: false }, async () => {
  const session = await login(ADMIN_USER.username, ADMIN_PASSWORD);
  const before = await readPersistedDb();

  const created = await requestJson('/api/tickets', {
    method: 'POST',
    token: session.token,
    body: {
      activoTag: 'ACTIVO-INEXISTENTE',
      descripcion: 'No debe persistirse',
      sucursal: 'TJ01',
      prioridad: 'MEDIA',
      atencionTipo: 'REMOTO',
    },
  });

  assert.equal(created.response.status, 400, JSON.stringify(created.data));
  assert.equal(created.data.error, 'El activo indicado no existe.');

  const after = await readPersistedDb();
  assert.equal(after.tickets.length, before.tickets.length);
  assert.equal(after.meta.nextId, before.meta.nextId);
  assert.equal(after.auditoria.length, before.auditoria.length);
});

test('P1: crear ticket rechaza insumo inexistente o stock insuficiente de forma atómica', { concurrency: false }, async () => {
  const session = await login(ADMIN_USER.username, ADMIN_PASSWORD);
  const before = await readPersistedDb();
  const supplyBefore = before.insumos.find((item) => item.id === 11);
  assert.ok(supplyBefore);

  const missingSupply = await requestJson('/api/tickets', {
    method: 'POST',
    token: session.token,
    body: {
      activoTag: 'POS-001',
      descripcion: 'Insumo inexistente',
      sucursal: 'TJ01',
      prioridad: 'MEDIA',
      atencionTipo: 'REMOTO',
      insumosUsados: [{ insumoId: 999999, cantidad: 1 }],
    },
  });
  assert.equal(missingSupply.response.status, 400, JSON.stringify(missingSupply.data));

  const insufficientStock = await requestJson('/api/tickets', {
    method: 'POST',
    token: session.token,
    body: {
      activoTag: 'POS-001',
      descripcion: 'Stock insuficiente',
      sucursal: 'TJ01',
      prioridad: 'MEDIA',
      atencionTipo: 'REMOTO',
      insumosUsados: [{ insumoId: 11, cantidad: supplyBefore.stock + 1 }],
    },
  });
  assert.equal(insufficientStock.response.status, 409, JSON.stringify(insufficientStock.data));

  const after = await readPersistedDb();
  const supplyAfter = after.insumos.find((item) => item.id === 11);
  assert.ok(supplyAfter);
  assert.equal(supplyAfter.stock, supplyBefore.stock);
  assert.equal(after.tickets.length, before.tickets.length);
  assert.equal(after.meta.nextId, before.meta.nextId);
  assert.equal(after.auditoria.length, before.auditoria.length);
});

test('P1: PATCH de ticket con stock insuficiente no aplica cambios parciales', { concurrency: false }, async () => {
  const session = await login(ADMIN_USER.username, ADMIN_PASSWORD);
  const created = await requestJson('/api/tickets', {
    method: 'POST',
    token: session.token,
    body: {
      activoTag: 'POS-001',
      descripcion: 'Validación atómica de actualización',
      sucursal: 'TJ01',
      prioridad: 'MEDIA',
      atencionTipo: 'REMOTO',
    },
  });
  assert.equal(created.response.status, 201, JSON.stringify(created.data));

  const before = await readPersistedDb();
  const supplyBefore = before.insumos.find((item) => item.id === 11);
  const ticketBefore = before.tickets.find((item) => item.id === created.data.id);
  assert.ok(supplyBefore);
  assert.ok(ticketBefore);

  const updated = await requestJson(`/api/tickets/${created.data.id}`, {
    method: 'PATCH',
    token: session.token,
    body: {
      estado: 'En Proceso',
      insumosUsados: [{ insumoId: 11, cantidad: supplyBefore.stock + 1 }],
    },
  });
  assert.equal(updated.response.status, 409, JSON.stringify(updated.data));

  const after = await readPersistedDb();
  const supplyAfter = after.insumos.find((item) => item.id === 11);
  const ticketAfter = after.tickets.find((item) => item.id === created.data.id);
  assert.ok(supplyAfter);
  assert.ok(ticketAfter);
  assert.equal(supplyAfter.stock, supplyBefore.stock);
  assert.equal(ticketAfter.estado, ticketBefore.estado);
  assert.deepEqual(ticketAfter.insumosUsados || [], ticketBefore.insumosUsados || []);
  assert.equal(after.meta.nextId, before.meta.nextId);
  assert.equal(after.auditoria.length, before.auditoria.length);
});

test('P1: ajuste de insumo rechaza una salida mayor al stock disponible', { concurrency: false }, async () => {
  const session = await login(ADMIN_USER.username, ADMIN_PASSWORD);
  const before = await readPersistedDb();
  const supplyBefore = before.insumos.find((item) => item.id === 11);
  assert.ok(supplyBefore);

  const adjusted = await requestJson('/api/insumos/11/stock', {
    method: 'PATCH',
    token: session.token,
    body: { delta: -(supplyBefore.stock + 1) },
  });

  assert.equal(adjusted.response.status, 409, JSON.stringify(adjusted.data));
  const after = await readPersistedDb();
  const supplyAfter = after.insumos.find((item) => item.id === 11);
  assert.ok(supplyAfter);
  assert.equal(supplyAfter.stock, supplyBefore.stock);
  assert.equal(after.meta.nextId, before.meta.nextId);
  assert.equal(after.auditoria.length, before.auditoria.length);
});

test('P1: consumo válido normaliza IDs y cantidades antes de descontar stock', { concurrency: false }, async () => {
  const session = await login(ADMIN_USER.username, ADMIN_PASSWORD);
  const before = await readPersistedDb();
  const supplyBefore = before.insumos.find((item) => item.id === 11);
  assert.ok(supplyBefore);

  const created = await requestJson('/api/tickets', {
    method: 'POST',
    token: session.token,
    body: {
      activoTag: 'pos-001',
      descripcion: 'Consumo normalizado',
      sucursal: 'TJ01',
      prioridad: 'MEDIA',
      atencionTipo: 'REMOTO',
      insumosUsados: [{ insumoId: '11', cantidad: '2' }],
    },
  });

  assert.equal(created.response.status, 201, JSON.stringify(created.data));
  assert.equal(created.data.activoTag, 'POS-001');
  assert.deepEqual(created.data.insumosUsados, [{
    insumoId: 11,
    cantidad: 2,
    nombre: supplyBefore.nombre,
  }]);

  const after = await readPersistedDb();
  const supplyAfter = after.insumos.find((item) => item.id === 11);
  assert.ok(supplyAfter);
  assert.equal(supplyAfter.stock, supplyBefore.stock - 2);
});

test('Fase 2: una sesión sigue válida después de reiniciar el servidor', { concurrency: false }, async () => {
  const session = await login(ADMIN_USER.username, ADMIN_PASSWORD);
  const previousRuntime = serverRuntime;

  await stopTestServer(previousRuntime.child);
  serverRuntime = await startTestServer(dbFilePath, attachmentsDirPath);

  const bootstrap = await requestJson('/api/bootstrap', {
    token: session.token,
  });
  assert.equal(bootstrap.response.status, 200, JSON.stringify(bootstrap.data));
  assert.equal(Array.isArray(bootstrap.data?.tickets), true);
});

// El ciclo subir -> descargar no tenía cobertura, y por eso pasó inadvertida una regresión
// que bloqueaba TODOS los adjuntos cuando ATTACHMENTS_DIR apunta fuera del árbol de datos
// (la configuración recomendada en producción: un volumen persistente).
test('adjuntos: ciclo completo subir/descargar con ATTACHMENTS_DIR fuera del árbol de datos', { concurrency: false }, async () => {
  const session = await login(ADMIN_USER.username, ADMIN_PASSWORD);
  const contenido = Buffer.from('evidencia de la falla del POS', 'utf8');

  const subida = await requestJson('/api/tickets/701/attachments', {
    method: 'POST',
    token: session.token,
    body: {
      fileName: 'evidencia.txt',
      mimeType: 'text/plain',
      contentBase64: contenido.toString('base64'),
    },
  });

  assert.equal(subida.response.status, 201, JSON.stringify(subida.data));
  const attachmentId = subida.data.attachment.id;
  assert.ok(attachmentId, 'la subida debe devolver el id del adjunto');
  assert.equal(subida.data.ticket.attachments.length, 1);
  assert.equal(subida.data.attachment.size, contenido.length);

  // El archivo debe existir físicamente en el volumen configurado, no junto al db.json.
  // El marcador de persistencia vive en el mismo directorio pero no es un adjunto.
  const enVolumen = (await readdir(attachmentsDirPath)).filter((n) => n !== '.storage-marker.json');
  assert.equal(enVolumen.length, 1, `se esperaba 1 archivo en ${attachmentsDirPath}`);
  assert.equal(enVolumen[0].endsWith('evidencia.txt'), true);

  const descarga = await fetch(
    `${serverRuntime.baseUrl}/api/tickets/701/attachments/${attachmentId}/download`,
    { headers: { Authorization: `Bearer ${session.token}` } },
  );
  assert.equal(descarga.status, 200);
  assert.equal(await descarga.text(), contenido.toString('utf8'));
});

test('adjuntos: valida tipo y base64, deriva MIME y rechaza acceso antes de guardar', { concurrency: false }, async () => {
  const admin = await login(ADMIN_USER.username, ADMIN_PASSWORD);
  const requester = await login(REQUESTER_USER.username, REQUESTER_PASSWORD);
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aD1sAAAAASUVORK5CYII=', 'base64');
  const body = { fileName: 'evidencia.png', mimeType: 'text/html', contentBase64: png.toString('base64') };
  const uploaded = await requestJson('/api/tickets/701/attachments', { method: 'POST', token: admin.token, body });
  assert.equal(uploaded.response.status, 201, JSON.stringify(uploaded.data));
  assert.equal(uploaded.data.attachment.mimeType, 'image/png');
  const longName = await requestJson('/api/tickets/701/attachments', {
    method: 'POST', token: admin.token, body: { ...body, fileName: `${'a'.repeat(200)}.png` },
  });
  assert.equal(longName.response.status, 201, JSON.stringify(longName.data));
  assert.equal(longName.data.attachment.fileName, `${'a'.repeat(146)}.png`);
  assert.equal(longName.data.attachment.fileName.length, 150);
  const persisted = await readPersistedDb();
  assert.equal(persisted.tickets.find((ticket) => ticket.id === 701).attachments[0].mimeType, 'image/png');
  const storedLongName = persisted.tickets.find((ticket) => ticket.id === 701).attachments[0].fileName;
  assert.equal(storedLongName, longName.data.attachment.fileName);
  assert.ok(storedLongName.endsWith('.png') && storedLongName.length <= 150);
  const files = (await readdir(attachmentsDirPath)).sort();
  for (const [url, token, upload, status, error] of [
    ['/api/tickets/701/attachments', admin.token, { ...body, fileName: 'pagina.html' }, 415, 'Tipo de archivo no permitido. Usa JPG, PNG, WEBP, GIF, PDF, TXT, CSV, XLSX o DOCX.'],
    ['/api/tickets/701/attachments', admin.token, { ...body, fileName: 'foto.jpg.exe' }, 415, 'Tipo de archivo no permitido. Usa JPG, PNG, WEBP, GIF, PDF, TXT, CSV, XLSX o DOCX.'],
    ['/api/tickets/701/attachments', admin.token, { ...body, contentBase64: 'Zg==!' }, 400, 'Adjunto en base64 inválido.'],
    ['/api/tickets/701/attachments', admin.token, { ...body, contentBase64: ` ${body.contentBase64}` }, 400, 'Adjunto en base64 inválido.'],
    ['/api/tickets/702/attachments', requester.token, body, 403, 'No autorizado para acceder a este ticket.'],
    ['/api/tickets/999999/attachments', admin.token, body, 404, 'Ticket no encontrado.'],
  ]) {
    const rejected = await requestJson(url, { method: 'POST', token, body: upload });
    assert.equal(rejected.response.status, status, JSON.stringify(rejected.data));
    assert.equal(rejected.data.error, error);
    assert.deepEqual((await readPersistedDb()).tickets, persisted.tickets);
    assert.deepEqual((await readdir(attachmentsDirPath)).sort(), files);
  }
  const download = await fetch(`${serverRuntime.baseUrl}/api/tickets/701/attachments/${uploaded.data.attachment.id}/download`, {
    headers: { Authorization: `Bearer ${admin.token}` },
  });
  assert.equal(download.status, 200);
  assert.equal(download.headers.get('content-type'), 'image/png');
  assert.equal(download.headers.get('x-content-type-options'), 'nosniff');
  assert.match(download.headers.get('content-disposition'), /^attachment;/);
  assert.deepEqual(Buffer.from(await download.arrayBuffer()), png);
});

test('adjuntos: un ticket ajeno no puede descargar el adjunto de otro', { concurrency: false }, async () => {
  const session = await login(ADMIN_USER.username, ADMIN_PASSWORD);
  const inexistente = await fetch(
    `${serverRuntime.baseUrl}/api/tickets/702/attachments/999999/download`,
    { headers: { Authorization: `Bearer ${session.token}` } },
  );
  assert.equal(inexistente.status, 404);
});

// Express no comprime por defecto. El bootstrap envía el dominio completo y es JSON muy
// repetitivo: sin compresión cada usuario descarga megabytes en cada arranque de sesión.
test('las respuestas grandes viajan comprimidas', { concurrency: false }, async () => {
  const session = await login(ADMIN_USER.username, ADMIN_PASSWORD);

  const response = await fetch(`${serverRuntime.baseUrl}/api/bootstrap`, {
    headers: { Authorization: `Bearer ${session.token}`, 'Accept-Encoding': 'gzip' },
  });

  assert.equal(response.status, 200);
  assert.equal(response.headers.get('content-encoding'), 'gzip');
  const payload = await response.json();
  assert.equal(Array.isArray(payload.tickets), true, 'el cuerpo debe seguir siendo JSON válido');
});

test('las respuestas pequeñas no pagan el costo de comprimir', { concurrency: false }, async () => {
  const response = await fetch(`${serverRuntime.baseUrl}/api/health`, {
    headers: { 'Accept-Encoding': 'gzip' },
  });

  assert.equal(response.status, 200);
  assert.equal(response.headers.get('content-encoding'), null);
});

// Matriz de autorización a nivel HTTP. Antes de esto el rol `consulta` no tenía NINGUNA
// prueba: ni siquiera existía en el fixture. Estas pruebas fijan quién puede hacer qué,
// para que un cambio en la matriz de permisos no abra un acceso en silencio.
const ESCRITURAS = [
  ['POST', '/api/activos', { tag: 'NUEVO-001', tipo: 'POS' }],
  ['PATCH', '/api/activos/1', { ubicacion: 'Caja 9' }],
  ['DELETE', '/api/activos/1', undefined],
  ['POST', '/api/insumos', { nombre: 'Cable X', unidad: 'Piezas', stock: 1, min: 1 }],
  ['PATCH', '/api/insumos/11/stock', { delta: -1 }],
  ['PATCH', '/api/tickets/701', { estado: 'En Proceso' }],
  ['PATCH', '/api/tickets/701/resolve', { comentarioResolucion: 'listo' }],
  ['PATCH', '/api/catalogos', { sucursales: [] }],
  ['POST', '/api/users', { nombre: 'X', username: 'x', password: 'Aa1.aaaaaaaa', rol: 'consulta' }],
];

test('autorización: el rol consulta es rechazado en toda operación de escritura', { concurrency: false }, async () => {
  const session = await login(READONLY_USER.username, READONLY_PASSWORD);

  for (const [method, url, body] of ESCRITURAS) {
    const { response } = await requestJson(url, { method, token: session.token, body });
    assert.equal(response.status, 403, `${method} ${url} debería ser 403 para consulta`);
  }
});

test('autorización: el solicitante no puede operar inventario ni administrar', { concurrency: false }, async () => {
  const session = await login(REQUESTER_USER.username, REQUESTER_PASSWORD);

  for (const [method, url, body] of ESCRITURAS) {
    const { response } = await requestJson(url, { method, token: session.token, body });
    assert.equal(response.status, 403, `${method} ${url} debería ser 403 para solicitante`);
  }
});

test('autorización: el técnico opera inventario pero no administra usuarios ni catálogos', { concurrency: false }, async () => {
  const session = await login(TECH_USER.username, TECH_PASSWORD);

  const permitido = await requestJson('/api/insumos/11/stock', {
    method: 'PATCH', token: session.token, body: { delta: -1 },
  });
  assert.notEqual(permitido.response.status, 403, 'el técnico sí opera insumos');

  for (const url of ['/api/catalogos', '/api/users']) {
    const method = url === '/api/catalogos' ? 'PATCH' : 'POST';
    const { response } = await requestJson(url, {
      method, token: session.token, body: { sucursales: [], nombre: 'X', username: 'x2', password: 'Aa1.aaaaaaaa', rol: 'consulta' },
    });
    assert.equal(response.status, 403, `${method} ${url} debería ser 403 para técnico`);
  }
});

test('autorización: el solicitante sí puede crear y comentar sus tickets', { concurrency: false }, async () => {
  const session = await login(REQUESTER_USER.username, REQUESTER_PASSWORD);

  const creado = await requestJson('/api/tickets', {
    method: 'POST',
    token: session.token,
    body: { activoTag: 'POS-001', descripcion: 'Falla reportada por el solicitante', sucursal: 'TJ01', prioridad: 'MEDIA', atencionTipo: 'REMOTO' },
  });
  assert.equal(creado.response.status, 201, JSON.stringify(creado.data));

  const comentario = await requestJson(`/api/tickets/${creado.data.id}/comments`, {
    method: 'POST', token: session.token, body: { comentario: 'Sigue fallando.' },
  });
  assert.notEqual(comentario.response.status, 403, 'el solicitante puede comentar su propio ticket');
});

// Diagnostico de almacenamiento: responde "¿los adjuntos sobreviven a un redespliegue?"
// desde la propia aplicacion, sin necesitar acceso al dashboard de Railway.
test('diagnostico: solo un admin puede consultar el estado del almacenamiento', { concurrency: false }, async () => {
  for (const [usuario, password] of [[TECH_USER.username, TECH_PASSWORD], [READONLY_USER.username, READONLY_PASSWORD]]) {
    const session = await login(usuario, password);
    const { response } = await requestJson('/api/diagnostics/storage', { token: session.token });
    assert.equal(response.status, 403, `${usuario} no debe ver el diagnostico`);
  }
});

test('diagnostico de historial: exige permiso y desactiva la caché en modo archivo', async () => {
  const url = '/api/diagnostics/state-history';
  const anonymous = await requestJson(url);
  assert.equal(anonymous.response.status, 401);
  assert.equal(anonymous.response.headers.get('cache-control'), 'private, no-store');

  const technician = await login(TECH_USER.username, TECH_PASSWORD);
  assert.equal((await requestJson(url, { token: technician.token })).response.status, 403);

  const admin = await login(ADMIN_USER.username, ADMIN_PASSWORD);
  const { response, data } = await requestJson(url, { token: admin.token });
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('cache-control'), 'private, no-store');
  assert.deepEqual(data, { enabled: false, backend: 'file' });
});

test('diagnostico: reporta el destino de los adjuntos y el marcador de persistencia', { concurrency: false }, async () => {
  const session = await login(ADMIN_USER.username, ADMIN_PASSWORD);
  const { response, data } = await requestJson('/api/diagnostics/storage', { token: session.token });

  assert.equal(response.status, 200, JSON.stringify(data));
  assert.equal(data.storageBackend, 'file');

  assert.equal(data.attachments.source, 'ATTACHMENTS_DIR');
  assert.equal(data.attachments.dir, attachmentsDirPath);
  // Con backend de archivo, estado y adjuntos comparten destino: no hay divergencia.
  assert.equal(data.attachments.durabilityRisk, false);

  assert.equal(typeof data.attachments.marker.firstSeenAt, 'string');
  assert.equal(data.attachments.marker.bootCount >= 1, true);
  assert.equal(data.attachments.marker.error, null);

  assert.equal(typeof data.integrity.total, 'number');
});

test('diagnostico: el marcador conserva su fecha original tras reiniciar el servidor', { concurrency: false }, async () => {
  const session = await login(ADMIN_USER.username, ADMIN_PASSWORD);
  const antes = await requestJson('/api/diagnostics/storage', { token: session.token });

  await stopTestServer(serverRuntime.child);
  serverRuntime = await startTestServer(dbFilePath, attachmentsDirPath);

  const despues = await requestJson('/api/diagnostics/storage', { token: session.token });

  assert.equal(
    despues.data.attachments.marker.firstSeenAt,
    antes.data.attachments.marker.firstSeenAt,
    'la fecha original debe sobrevivir al reinicio',
  );
  assert.equal(despues.data.attachments.marker.bootCount > antes.data.attachments.marker.bootCount, true);
  assert.equal(despues.data.attachments.marker.survivedRestart, true);
});

test('usuarios: conserva la trazabilidad de tickets y sus asignaciones al administrar cuentas', { concurrency: false }, async () => {
  const session = await login(ADMIN_USER.username, ADMIN_PASSWORD);

  const weakPassword = await requestJson('/api/users', {
    method: 'POST',
    token: session.token,
    body: {
      nombre: 'Password Corto',
      username: 'password.corto',
      password: 'Corto.123',
      cargo: 'Coordinador de Sistemas',
      rol: 'tecnico',
    },
  });
  assert.equal(weakPassword.response.status, 400, JSON.stringify(weakPassword.data));
  assert.match(weakPassword.data.error, /12 caracteres/);

  const createdUser = await requestJson('/api/users', {
    method: 'POST',
    token: session.token,
    body: {
      nombre: 'Tecnico Trazabilidad',
      username: 'tecnico.trazabilidad',
      password: 'Tecnico.Trazabilidad.2026',
      cargo: 'Coordinador de Sistemas',
      rol: 'tecnico',
    },
  });
  assert.equal(createdUser.response.status, 201, JSON.stringify(createdUser.data));

  const createdTicket = await requestJson('/api/tickets', {
    method: 'POST',
    token: session.token,
    body: {
      activoTag: 'POS-001',
      descripcion: 'Ticket para validar la trazabilidad del responsable',
      sucursal: 'TJ01',
      prioridad: 'MEDIA',
      atencionTipo: 'REMOTO',
      asignadoA: createdUser.data.username,
    },
  });
  assert.equal(createdTicket.response.status, 201, JSON.stringify(createdTicket.data));
  assert.equal(createdTicket.data.asignadoA, 'Tecnico Trazabilidad');

  const renamedUser = await requestJson(`/api/users/${createdUser.data.id}`, {
    method: 'PATCH',
    token: session.token,
    body: { nombre: 'Tecnico Renombrado' },
  });
  assert.equal(renamedUser.response.status, 200, JSON.stringify(renamedUser.data));

  const persisted = await readPersistedDb();
  const persistedTicket = persisted.tickets.find((ticket) => ticket.id === createdTicket.data.id);
  assert.ok(persistedTicket);
  assert.equal(persistedTicket.asignadoA, 'Tecnico Renombrado');

  const deactivate = await requestJson(`/api/users/${createdUser.data.id}`, {
    method: 'PATCH',
    token: session.token,
    body: { activo: false },
  });
  assert.equal(deactivate.response.status, 409, JSON.stringify(deactivate.data));
  assert.match(deactivate.data.error, /tickets abiertos asignados/i);

  const demote = await requestJson(`/api/users/${createdUser.data.id}`, {
    method: 'PATCH',
    token: session.token,
    body: { rol: 'solicitante' },
  });
  assert.equal(demote.response.status, 409, JSON.stringify(demote.data));
  assert.match(demote.data.error, /tickets abiertos asignados/i);

  const removed = await requestJson(`/api/users/${createdUser.data.id}`, {
    method: 'DELETE',
    token: session.token,
  });
  assert.equal(removed.response.status, 409, JSON.stringify(removed.data));
  assert.match(removed.data.error, /tickets asociados/i);
});

test('TASK-HD-001 preserva relaciones al renombrar/importar y bloquea borrados referenciados', { concurrency: false }, async () => {
  const session = await login(ADMIN_USER.username, ADMIN_PASSWORD);
  const token = session.token;
  const originalBranches = (await readPersistedDb()).catalogos.sucursales;
  const branches = [...originalBranches, { code: 'ZZ99', name: 'Prueba integridad', activo: true }];
  assert.equal((await requestJson('/api/catalogos', { method: 'PATCH', token, body: { sucursales: branches } })).response.status, 200);
  const assetPayload = { tag: 'REF-001', tipo: 'Laptop', marca: 'Dell', serial: 'REF-SERIAL', ubicacion: 'TJ01 | IT', departamento: 'TJ01', fechaCompra: '2025-01-01' };
  const asset = await requestJson('/api/activos', { method: 'POST', token, body: assetPayload });
  assert.equal(asset.response.status, 201, JSON.stringify(asset.data));
  const ticketPayload = { activoTag: 'REF-001', descripcion: 'Referencia estable', sucursal: 'TJ01', prioridad: 'MEDIA', atencionTipo: 'REMOTO' };
  const ticket = await requestJson('/api/tickets', { method: 'POST', token, body: ticketPayload });
  assert.equal(ticket.response.status, 201, JSON.stringify(ticket.data));
  assert.equal(ticket.data.activoId, asset.data.id);
  for (const endpoint of ['/api/tickets', '/api/tickets/historical']) {
    const mismatch = await requestJson(endpoint, { method: 'POST', token, body: { ...ticketPayload, sucursal: 'ZZ99', estado: 'Abierto', fechaCreacion: '2025-01-02T12:00:00.000Z' } });
    assert.equal(mismatch.response.status, 400, JSON.stringify(mismatch.data));
    assert.match(mismatch.data.error, /sucursal del activo/);
  }
  const renamed = await requestJson(`/api/activos/${asset.data.id}`, { method: 'PATCH', token, body: { ...assetPayload, tag: 'REF-002' } });
  assert.equal(renamed.response.status, 200, JSON.stringify(renamed.data));
  let persisted = await readPersistedDb();
  let linked = persisted.tickets.find((item) => item.id === ticket.data.id);
  assert.equal(linked.activoTag, 'REF-002');
  assert.equal(linked.activoId, asset.data.id);
  assert.deepEqual(linked.historial, ticket.data.historial);
  const imported = await requestJson('/api/activos/import', { method: 'POST', token, body: { upsert: true, items: [{ ...assetPayload, tag: 'REF-003' }] } });
  assert.equal(imported.response.status, 200, JSON.stringify(imported.data));
  assert.equal(imported.data.updated, 1, JSON.stringify(imported.data));
  persisted = await readPersistedDb();
  linked = persisted.tickets.find((item) => item.id === ticket.data.id);
  assert.equal(linked.activoTag, 'REF-003');
  assert.equal(linked.activoId, asset.data.id);
  const beforeDeleteCount = persisted.activos.length;
  for (const endpoint of [`/api/activos/${asset.data.id}`, '/api/activos']) {
    const deleted = await requestJson(endpoint, { method: 'DELETE', token });
    assert.equal(deleted.response.status, 409, JSON.stringify(deleted.data));
    assert.equal((await readPersistedDb()).activos.length, beforeDeleteCount);
  }
  const removedBranch = await requestJson('/api/catalogos', { method: 'PATCH', token, body: { sucursales: branches.filter((branch) => branch.code !== 'TJ01') } });
  assert.equal(removedBranch.response.status, 409, JSON.stringify(removedBranch.data));
  const disabledBranch = await requestJson('/api/catalogos', { method: 'PATCH', token, body: { sucursales: branches.map((branch) => ({ ...branch, activo: branch.code !== 'TJ01' })) } });
  assert.equal(disabledBranch.response.status, 200, JSON.stringify(disabledBranch.data));
  assert.equal((await readPersistedDb()).tickets.find((item) => item.id === ticket.data.id).sucursal, 'TJ01');
  assert.equal((await requestJson('/api/catalogos', { method: 'PATCH', token, body: { sucursales: originalBranches } })).response.status, 200);
  const unlinked = await requestJson('/api/activos', { method: 'POST', token, body: { ...assetPayload, tag: 'UNLINKED', serial: 'UNLINKED' } });
  assert.equal(unlinked.response.status, 201, JSON.stringify(unlinked.data));
  assert.equal((await requestJson(`/api/activos/${unlinked.data.id}`, { method: 'DELETE', token })).response.status, 200);
});

test('TASK-HD-002 cancelacion conserva expediente y binarios; purga y reactivacion bloqueadas', { concurrency: false }, async () => {
  const admin = await login(ADMIN_USER.username, ADMIN_PASSWORD);
  const tech = await login(TECH_USER.username, TECH_PASSWORD);
  const requester = await login(REQUESTER_USER.username, REQUESTER_PASSWORD);
  const body = { activoTag: 'POS-001', sucursal: 'TJ01', descripcion: 'Expediente conservado', prioridad: 'MEDIA' };
  const created = await requestJson('/api/tickets', { method: 'POST', token: requester.token, body });
  assert.equal(created.response.status, 201, JSON.stringify(created.data));
  const url = `/api/tickets/${created.data.id}`;
  const content = Buffer.from('evidencia que debe conservarse');
  const upload = await requestJson(`${url}/attachments`, { method: 'POST', token: requester.token,
    body: { fileName: 'evidencia.txt', mimeType: 'text/plain', contentBase64: content.toString('base64') } });
  assert.equal(upload.response.status, 201, JSON.stringify(upload.data));
  const original = (await readPersistedDb()).tickets.find((item) => item.id === created.data.id);
  const missingReason = await requestJson(`${url}/retention`, { method: 'POST', token: tech.token, body: { accion: 'cancelar', motivo: ' ' } });
  assert.equal(missingReason.response.status, 400);
  const bypass = await requestJson(url, { method: 'PATCH', token: tech.token, body: { estado: 'cancelado' } });
  assert.equal(bypass.response.status, 400);
  const cancelled = await requestJson(`${url}/retention`, { method: 'POST', token: requester.token, body: { accion: 'cancelar', motivo: 'Solicitud duplicada por llamada' } });
  assert.equal(cancelled.response.status, 200, JSON.stringify(cancelled.data));
  assert.equal(cancelled.data.estado, 'Cancelado');
  assert.equal(cancelled.data.cancelacion.usuarioId, REQUESTER_USER.id);
  assert.equal(cancelled.data.cancelacion.estadoAnterior, 'Abierto');
  assert.equal(new Date(cancelled.data.cancelacion.fecha).toISOString(), cancelled.data.cancelacion.fecha);
  assert.deepEqual(cancelled.data.historial.slice(1), original.historial);
  assert.deepEqual(cancelled.data.attachments, upload.data.ticket.attachments);
  assert.deepEqual((await readPersistedDb()).tickets.find((item) => item.id === created.data.id).attachments, original.attachments);
  for (const token of [tech.token, admin.token, requester.token]) {
    assert.equal((await requestJson(url, { method: 'DELETE', token })).response.status, 403);
  }
  assert.equal((await requestJson(url, { method: 'PATCH', token: admin.token, body: { estado: 'Abierto' } })).response.status, 409);
  assert.equal((await requestJson(`${url}/resolve`, { method: 'PATCH', token: tech.token, body: { solucionAplicada: 'Se corrigio la incidencia de prueba' } })).response.status, 409);
  const attachmentId = original.attachments[0].id;
  assert.equal((await requestJson(`${url}/attachments/${attachmentId}`, { method: 'DELETE', token: admin.token })).response.status, 409);
  const download = await fetch(`${serverRuntime.baseUrl}${url}/attachments/${attachmentId}/download`, { headers: { Authorization: `Bearer ${requester.token}` } });
  assert.equal(download.status, 200);
  assert.deepEqual(Buffer.from(await download.arrayBuffer()), content);
  const archived = await requestJson(`${url}/retention`, { method: 'POST', token: admin.token, body: { accion: 'archivar', motivo: 'Expediente finalizado' } });
  assert.equal(archived.response.status, 200, JSON.stringify(archived.data));
  assert.equal(archived.data.estado, 'Cancelado');
  assert.equal(archived.data.archivo.estadoAnterior, 'Cancelado');
  const other = await requestJson('/api/tickets', { method: 'POST', token: admin.token, body: { ...body, atencionTipo: 'REMOTO' } });
  assert.equal(other.response.status, 201, JSON.stringify(other.data));
  const forbidden = await requestJson(`/api/tickets/${other.data.id}/retention`, { method: 'POST', token: requester.token, body: { accion: 'cancelar', motivo: 'Ajeno' } });
  assert.equal(forbidden.response.status, 403);
  assert.equal((await requestJson(`/api/tickets/${other.data.id}/retention`, { method: 'POST', token: admin.token, body: { accion: 'archivar', motivo: 'Pendiente' } })).response.status, 409);
  assert.equal((await requestJson(`/api/tickets/${other.data.id}/resolve`, { method: 'PATCH', token: tech.token, body: { solucionAplicada: 'Se corrigio la incidencia de prueba' } })).response.status, 200);
  const archivedResolved = await requestJson(`/api/tickets/${other.data.id}/retention`, { method: 'POST', token: tech.token, body: { accion: 'archivar', motivo: 'Atencion terminada' } });
  assert.equal(archivedResolved.response.status, 200);
  assert.equal(archivedResolved.data.estado, 'Resuelto');
});

test('TASK-HD-003 rechaza destinos push no aprobados sin reflejar tokens', async () => {
  const session = await login(TECH_USER.username, TECH_PASSWORD);
  for (const endpoint of ['https://localhost/SECRET', 'https://internal.example/SECRET', 'https://fcm.googleapis.com.evil.test/SECRET']) {
    const result = await requestJson('/api/push/subscriptions', { method: 'POST', token: session.token,
      body: { endpoint, keys: { p256dh: 'a'.repeat(88), auth: 'b'.repeat(24) } } });
    assert.equal(result.response.status, 400);
    assert.doesNotMatch(JSON.stringify(result.data), /SECRET|localhost|internal\.example/);
  }
  assert.equal((await readPersistedDb()).pushSubscriptions.some((item) => item.endpoint.includes('SECRET')), false);
});

test('TASK-HD-004 API separa primera atencion, resolucion y cierre sin sobrescritura', { concurrency: false }, async () => {
  const session = await login(TECH_USER.username, TECH_PASSWORD);
  const token = session.token;
  const created = await requestJson('/api/tickets', { method: 'POST', token, body: {
    activoTag: 'POS-001', sucursal: 'TJ01', descripcion: 'Hitos independientes', prioridad: 'MEDIA', atencionTipo: 'REMOTO',
  } });
  assert.equal(created.response.status, 201, JSON.stringify(created.data));
  const url = `/api/tickets/${created.data.id}`;
  assert.equal(created.data.fechaPrimeraAtencion, null);
  const assigned = await requestJson(url, { method: 'PATCH', token, body: { asignadoA: TECH_USER.username } });
  assert.equal(assigned.data.fechaPrimeraAtencion, null, 'asignar no equivale a atender');
  const working = await requestJson(url, { method: 'PATCH', token, body: { estado: 'En Proceso' } });
  assert.equal(working.response.status, 200);
  assert.ok(working.data.fechaPrimeraAtencion);
  await delay(10);
  const resolved = await requestJson(`${url}/resolve`, { method: 'PATCH', token, body: { solucionAplicada: 'Se corrigio la incidencia de prueba' } });
  assert.equal(resolved.response.status, 200);
  assert.equal(resolved.data.fechaCierre, null);
  assert.equal(resolved.data.fechaPrimeraAtencion, working.data.fechaPrimeraAtencion);
  assert.ok(resolved.data.fechaResolucion > working.data.fechaPrimeraAtencion);
  await delay(10);
  const closed = await requestJson(url, { method: 'PATCH', token, body: { estado: 'Cerrado' } });
  assert.equal(closed.response.status, 200);
  assert.equal(closed.data.fechaResolucion, resolved.data.fechaResolucion);
  assert.ok(closed.data.fechaCierre > resolved.data.fechaResolucion);
  assert.equal(closed.data.fechaCreacion, created.data.fechaCreacion);
  for (const entry of closed.data.historial) assert.equal(new Date(entry.fecha).toISOString(), entry.fecha);
});

test('TASK-HD-005 transiciones y reapertura requieren motivo y preservan autor', { concurrency: false }, async () => {
  const session = await login(TECH_USER.username, TECH_PASSWORD);
  const token = session.token;
  const created = await requestJson('/api/tickets', { method: 'POST', token, body: {
    activoTag: 'POS-001', sucursal: 'TJ01', descripcion: 'Maquina de estados', prioridad: 'MEDIA', atencionTipo: 'REMOTO',
  } });
  assert.equal(created.response.status, 201);
  const url = `/api/tickets/${created.data.id}`;
  assert.equal((await requestJson(url, { method: 'PATCH', token, body: { estado: 'Cerrado' } })).response.status, 409);
  assert.equal((await requestJson(`${url}/resolve`, { method: 'PATCH', token, body: { solucionAplicada: 'Se corrigio la incidencia de prueba' } })).response.status, 200);
  assert.equal((await requestJson(url, { method: 'PATCH', token, body: { estado: 'Cerrado' } })).response.status, 200);
  assert.equal((await requestJson(url, { method: 'PATCH', token, body: { asignadoA: ADMIN_USER.nombre } })).response.status, 409);
  assert.equal((await requestJson(url, { method: 'PATCH', token, body: { estado: 'En Proceso' } })).response.status, 409);
  assert.equal((await requestJson(`${url}/resolve`, { method: 'PATCH', token, body: { solucionAplicada: 'Se corrigio la incidencia de prueba' } })).response.status, 409);
  assert.equal((await requestJson(url, { method: 'PATCH', token, body: { estado: 'Abierto' } })).response.status, 400);
  const reopened = await requestJson(url, { method: 'PATCH', token, body: { estado: 'Abierto', motivoReapertura: 'Persisten los sintomas' } });
  assert.equal(reopened.response.status, 200, JSON.stringify(reopened.data));
  assert.equal(reopened.data.ultimaReapertura.usuarioId, TECH_USER.id);
  assert.equal(reopened.data.ultimaReapertura.estadoAnterior, 'Cerrado');
  assert.equal(reopened.data.historial[0].tipo, 'reapertura');
  assert.equal(reopened.data.historial[0].motivo, 'Persisten los sintomas');
  assert.equal((await requestJson(url, { method: 'PATCH', token, body: { estado: 'En Proceso' } })).response.status, 200);
});

test('TASK-HD-006 API exige solucion tanto en resolve como PATCH y conserva diagnostico', async () => {
  const session = await login(TECH_USER.username, TECH_PASSWORD);
  const token = session.token;
  const created = await requestJson('/api/tickets', { method: 'POST', token, body: {
    activoTag: 'POS-001', sucursal: 'TJ01', descripcion: 'Solucion verificable', prioridad: 'MEDIA', atencionTipo: 'REMOTO',
  } });
  assert.equal(created.response.status, 201);
  const url = `/api/tickets/${created.data.id}`;
  for (const endpoint of [url, `${url}/resolve`]) {
    for (const solucionAplicada of [undefined, '', '   ', 123, 'a'.repeat(8001)]) {
      const result = await requestJson(endpoint, { method: 'PATCH', token, body: { estado: 'Resuelto', solucionAplicada } });
      assert.equal(result.response.status, 400, JSON.stringify(result.data));
    }
  }
  assert.equal((await readPersistedDb()).tickets.find((ticket) => ticket.id === created.data.id).estado, 'Abierto');
  const resolved = await requestJson(`${url}/resolve`, { method: 'PATCH', token,
    body: { solucionAplicada: 'Se reemplazo el cable', diagnostico: 'Cable danado' } });
  assert.equal(resolved.response.status, 200);
  assert.equal(resolved.data.solucionAplicada, 'Se reemplazo el cable');
  assert.equal(resolved.data.diagnostico, 'Cable danado');
  assert.equal(resolved.data.historial[0].solucionAplicada, 'Se reemplazo el cable');
  assert.equal(resolved.data.historial[0].actorId, TECH_USER.id);
});

test('TASK-HD-007 reapertura conserva ciclo completo y nueva atencion no altera hitos anteriores', async () => {
  const session = await login(TECH_USER.username, TECH_PASSWORD);
  const token = session.token;
  const created = await requestJson('/api/tickets', { method: 'POST', token, body: {
    activoTag: 'POS-001', sucursal: 'TJ01', descripcion: 'Ciclos verificables', prioridad: 'MEDIA', atencionTipo: 'REMOTO', asignadoA: TECH_USER.username,
  } });
  assert.equal(created.response.status, 201);
  const url = `/api/tickets/${created.data.id}`;
  assert.equal(created.data.ciclos.length, 1);
  assert.equal((await requestJson(url, { method: 'PATCH', token, body: { estado: 'En Proceso' } })).response.status, 200);
  assert.equal((await requestJson(`${url}/resolve`, { method: 'PATCH', token, body: { solucionAplicada: 'Primera solucion' } })).response.status, 200);
  const closed = await requestJson(url, { method: 'PATCH', token, body: { estado: 'Cerrado' } });
  assert.equal(closed.response.status, 200);
  const originalCycle = structuredClone(closed.data.ciclos[0]);
  const firstAttention = closed.data.fechaPrimeraAtencion;
  const reopened = await requestJson(url, { method: 'PATCH', token, body: { estado: 'Abierto', motivoReapertura: 'Recurrencia comprobada' } });
  assert.equal(reopened.response.status, 200, JSON.stringify(reopened.data));
  assert.equal(reopened.data.ciclos.length, 2);
  assert.deepEqual(reopened.data.ciclos[0], originalCycle);
  assert.equal(reopened.data.ciclos[1].fechaPrimeraAtencion, null);
  assert.equal(reopened.data.solucionAplicada, null);
  await delay(10);
  assert.equal((await requestJson(url, { method: 'PATCH', token, body: { estado: 'En Proceso' } })).response.status, 200);
  const resolvedAgain = await requestJson(`${url}/resolve`, { method: 'PATCH', token, body: { solucionAplicada: 'Segunda solucion' } });
  assert.equal(resolvedAgain.response.status, 200);
  assert.equal(resolvedAgain.data.fechaPrimeraAtencion, firstAttention);
  assert.deepEqual(resolvedAgain.data.ciclos[0], originalCycle);
  assert.ok(resolvedAgain.data.ciclos[1].fechaPrimeraAtencion > firstAttention);
  assert.equal(resolvedAgain.data.ciclos[1].solucionAplicada, 'Segunda solucion');
  const stored = (await readPersistedDb()).tickets.find((ticket) => ticket.id === created.data.id);
  assert.deepEqual(stored.ciclos[0], originalCycle);
});

test('TASK-HD-008 exige clasificación compatible y conserva etiquetas históricas', { concurrency: false }, async () => {
  const session = await login(ADMIN_USER.username, ADMIN_PASSWORD);
  const valid = await requestJson('/api/tickets', { method: 'POST', token: session.token, body: {
    activoTag: 'POS-001', sucursal: 'TJ01', descripcion: 'Clasificación estructurada', prioridad: 'MEDIA', atencionTipo: 'REMOTO',
    areaId: 'AREA_CAJAS', categoriaId: 'CAT_POS',
  } });
  assert.equal(valid.response.status, 201, JSON.stringify(valid.data));
  assert.equal(valid.data.areaNombre, 'Línea de cajas');
  assert.equal(valid.data.categoriaNombre, 'Punto de venta');

  const mismatch = await requestJson('/api/tickets', { method: 'POST', token: session.token, body: {
    activoTag: 'POS-001', sucursal: 'TJ01', descripcion: 'Par incompatible', prioridad: 'MEDIA', atencionTipo: 'REMOTO',
    areaId: 'AREA_GERENCIA', categoriaId: 'CAT_POS',
  } });
  assert.equal(mismatch.response.status, 400);

  const current = await requestJson('/api/catalogos', { token: session.token });
  assert.equal(current.response.status, 200);
  const customArea = { id: 'AREA_LABORATORIO', nombre: 'Laboratorio', activo: true };
  const customCategory = { id: 'CAT_EQUIPO_LAB', areaId: customArea.id, nombre: 'Equipo de laboratorio', activo: true };
  const expandedAreas = [...current.data.areas, customArea];
  const expandedCategories = [...current.data.categorias, customCategory];
  assert.equal((await requestJson('/api/catalogos', { method: 'PATCH', token: session.token,
    body: { areas: expandedAreas, categorias: expandedCategories } })).response.status, 200);

  const customTicket = await requestJson('/api/tickets', { method: 'POST', token: session.token, body: {
    activoTag: 'POS-001', sucursal: 'TJ01', descripcion: 'Etiqueta histórica estable', prioridad: 'MEDIA', atencionTipo: 'REMOTO',
    areaId: customArea.id, categoriaId: customCategory.id,
  } });
  assert.equal(customTicket.response.status, 201, JSON.stringify(customTicket.data));

  const removeUsed = await requestJson('/api/catalogos', { method: 'PATCH', token: session.token, body: {
    areas: expandedAreas,
    categorias: expandedCategories.filter((category) => category.id !== customCategory.id),
  } });
  assert.equal(removeUsed.response.status, 409);

  const deactivated = await requestJson('/api/catalogos', { method: 'PATCH', token: session.token, body: {
    areas: expandedAreas.map((area) => area.id === customArea.id ? { ...area, nombre: 'Laboratorio clínico', activo: false } : area),
    categorias: expandedCategories.map((category) => category.id === customCategory.id ? { ...category, nombre: 'Equipo clínico', activo: false } : category),
  } });
  assert.equal(deactivated.response.status, 200, JSON.stringify(deactivated.data));
  const rejectedInactive = await requestJson('/api/tickets', { method: 'POST', token: session.token, body: {
    activoTag: 'POS-001', sucursal: 'TJ01', descripcion: 'No debe usar clasificación inactiva', prioridad: 'MEDIA', atencionTipo: 'REMOTO',
    areaId: customArea.id, categoriaId: customCategory.id,
  } });
  assert.equal(rejectedInactive.response.status, 400);

  const stored = (await readPersistedDb()).tickets.find((ticket) => ticket.id === customTicket.data.id);
  assert.equal(stored.areaNombre, 'Laboratorio');
  assert.equal(stored.categoriaNombre, 'Equipo de laboratorio');
});

test('TASK-HD-009 reclasifica prioridad con vencimiento y trazabilidad del ciclo actual', { concurrency: false }, async () => {
  const session = await login(TECH_USER.username, TECH_PASSWORD);
  const invalidCreate = await requestJson('/api/tickets', { method: 'POST', token: session.token, body: {
    activoTag: 'POS-001', sucursal: 'TJ01', descripcion: 'Prioridad inválida', prioridad: 'URGENTE', atencionTipo: 'REMOTO',
  } });
  assert.equal(invalidCreate.response.status, 400);
  assert.match(invalidCreate.data.error, /Prioridad/);

  const created = await requestJson('/api/tickets', { method: 'POST', token: session.token, body: {
    activoTag: 'POS-001', sucursal: 'TJ01', descripcion: 'Reclasificación auditable', prioridad: 'MEDIA', atencionTipo: 'REMOTO',
  } });
  assert.equal(created.response.status, 201, JSON.stringify(created.data));
  const originalDueDate = created.data.fechaLimite;
  const updated = await requestJson(`/api/tickets/${created.data.id}`, { method: 'PATCH', token: session.token,
    body: { prioridad: 'ALTA' } });
  assert.equal(updated.response.status, 200, JSON.stringify(updated.data));
  assert.equal(updated.data.prioridad, 'ALTA');
  assert.ok(Date.parse(updated.data.fechaLimite) < Date.parse(originalDueDate));
  assert.equal(updated.data.historial[0].accion, 'Prioridad Ticket');
  assert.equal(updated.data.historial[0].prioridadAnterior, 'MEDIA');
  assert.equal(updated.data.historial[0].prioridadNueva, 'ALTA');
  assert.equal(updated.data.historial[0].fechaLimiteAnterior, originalDueDate);
  assert.equal(updated.data.ciclos[0].prioridad, 'ALTA');

  const invalidPatch = await requestJson(`/api/tickets/${created.data.id}`, { method: 'PATCH', token: session.token,
    body: { prioridad: 'BAJA' } });
  assert.equal(invalidPatch.response.status, 400);
  assert.equal((await readPersistedDb()).tickets.find((ticket) => ticket.id === created.data.id).prioridad, 'ALTA');

  assert.equal((await requestJson(`/api/tickets/${created.data.id}/resolve`, { method: 'PATCH', token: session.token,
    body: { solucionAplicada: 'Solución registrada' } })).response.status, 200);
  const terminalChange = await requestJson(`/api/tickets/${created.data.id}`, { method: 'PATCH', token: session.token,
    body: { prioridad: 'CRITICA' } });
  assert.equal(terminalChange.response.status, 409);
});

test('TASK-HD-010 separa creador y solicitante sin ampliar acceso', { concurrency: false }, async () => {
  const tech = await login(TECH_USER.username, TECH_PASSWORD);
  const requester = await login(REQUESTER_USER.username, REQUESTER_PASSWORD);
  const createdForRequester = await requestJson('/api/tickets', { method: 'POST', token: tech.token, body: {
    activoTag: 'POS-001', sucursal: 'TJ01', descripcion: 'Llamada registrada por soporte', prioridad: 'MEDIA', atencionTipo: 'REMOTO',
    requesterUserId: REQUESTER_USER.id,
  } });
  assert.equal(createdForRequester.response.status, 201, JSON.stringify(createdForRequester.data));
  assert.equal(createdForRequester.data.createdByUserId, TECH_USER.id);
  assert.equal(createdForRequester.data.createdBy, TECH_USER.nombre);
  assert.equal(createdForRequester.data.requesterUserId, REQUESTER_USER.id);
  assert.equal(createdForRequester.data.solicitadoPor, REQUESTER_USER.nombre);
  assert.notEqual(createdForRequester.data.createdByUserId, createdForRequester.data.requesterUserId);

  const requesterBootstrap = await requestJson('/api/bootstrap', { token: requester.token });
  assert.equal(requesterBootstrap.response.status, 200);
  assert.ok(requesterBootstrap.data.tickets.some((ticket) => ticket.id === createdForRequester.data.id));

  const impersonation = await requestJson('/api/tickets', { method: 'POST', token: requester.token, body: {
    activoTag: 'POS-001', sucursal: 'TJ01', descripcion: 'Intento de atribución', prioridad: 'MEDIA',
    requesterUserId: TECH_USER.id,
  } });
  assert.equal(impersonation.response.status, 403);

  const unknownRequester = await requestJson('/api/tickets', { method: 'POST', token: tech.token, body: {
    activoTag: 'POS-001', sucursal: 'TJ01', descripcion: 'Solicitante inexistente', prioridad: 'MEDIA', atencionTipo: 'REMOTO',
    requesterUserId: 999999,
  } });
  assert.equal(unknownRequester.response.status, 400);

  const selfCreated = await requestJson('/api/tickets', { method: 'POST', token: requester.token, body: {
    activoTag: 'POS-001', sucursal: 'TJ01', descripcion: 'Autoregistro del empleado', prioridad: 'MEDIA',
  } });
  assert.equal(selfCreated.response.status, 201, JSON.stringify(selfCreated.data));
  assert.equal(selfCreated.data.createdByUserId, REQUESTER_USER.id);
  assert.equal(selfCreated.data.requesterUserId, REQUESTER_USER.id);
});

test('TASK-HD-011 permite servicios sin activo y conserva incidentes vinculados', { concurrency: false }, async () => {
  const session = await login(TECH_USER.username, TECH_PASSWORD);
  const beforeAsset = (await readPersistedDb()).activos.find((asset) => asset.tag === 'POS-001');
  const service = await requestJson('/api/tickets', { method: 'POST', token: session.token, body: {
    tipoSolicitud: 'SOLICITUD_SERVICIO', sucursal: 'TJ01', descripcion: 'Alta de cuenta de correo', prioridad: 'CRITICA', atencionTipo: 'REMOTO',
    activoTag: '',
  } });
  assert.equal(service.response.status, 201, JSON.stringify(service.data));
  assert.equal(service.data.tipoSolicitud, 'SOLICITUD_SERVICIO');
  assert.equal(service.data.activoId, null);
  assert.equal(service.data.activoTag, '');
  const afterAsset = (await readPersistedDb()).activos.find((asset) => asset.tag === 'POS-001');
  assert.equal(afterAsset.estado, beforeAsset.estado, 'un servicio crítico sin activo no cambia inventario');

  const incidentWithoutAsset = await requestJson('/api/tickets', { method: 'POST', token: session.token, body: {
    tipoSolicitud: 'INCIDENTE_ACTIVO', sucursal: 'TJ01', descripcion: 'Incidente incompleto', prioridad: 'MEDIA', atencionTipo: 'REMOTO',
    activoTag: '',
  } });
  assert.equal(incidentWithoutAsset.response.status, 400);

  const relatedService = await requestJson('/api/tickets', { method: 'POST', token: session.token, body: {
    tipoSolicitud: 'SOLICITUD_SERVICIO', sucursal: 'TJ01', descripcion: 'Instalar software en equipo', prioridad: 'MEDIA', atencionTipo: 'REMOTO',
    activoTag: 'POS-001',
  } });
  assert.equal(relatedService.response.status, 201, JSON.stringify(relatedService.data));
  assert.equal(relatedService.data.activoId, 1);

  const invalidType = await requestJson('/api/tickets', { method: 'POST', token: session.token, body: {
    tipoSolicitud: 'OTRO', sucursal: 'TJ01', descripcion: 'Tipo desconocido', prioridad: 'MEDIA', atencionTipo: 'REMOTO',
  } });
  assert.equal(invalidType.response.status, 400);
});

test('TASK-HD-013 versiona el SLA por ciclo y congela el resultado histórico', { concurrency: false }, async () => {
  const session = await login(TECH_USER.username, TECH_PASSWORD);
  const created = await requestJson('/api/tickets', { method: 'POST', token: session.token, body: {
    activoTag: 'POS-001', sucursal: 'TJ01', descripcion: 'SLA versionado', prioridad: 'MEDIA', atencionTipo: 'REMOTO',
  } });
  assert.equal(created.response.status, 201, JSON.stringify(created.data));
  const url = `/api/tickets/${created.data.id}`;
  const initialSla = created.data.ciclos[0].slaAsignado;
  assert.match(initialSla.versionPolitica, /^sla-[a-f0-9]{16}$/);
  assert.equal(initialSla.horasAsignadas, 24);
  assert.equal(initialSla.fechaLimite, created.data.fechaLimite);
  assert.equal(initialSla.cicloId, created.data.ciclos[0].id);
  assert.equal(initialSla.cicloNumero, 1);
  assert.equal(initialSla.calendario.zonaHoraria, 'America/Mexico_City');

  const reprioritized = await requestJson(url, { method: 'PATCH', token: session.token, body: { prioridad: 'ALTA' } });
  assert.equal(reprioritized.response.status, 200, JSON.stringify(reprioritized.data));
  const firstCycle = reprioritized.data.ciclos[0];
  assert.equal(firstCycle.slaAsignado.horasAsignadas, 8);
  assert.equal(firstCycle.slaRevisiones.length, 1);
  assert.equal(firstCycle.slaRevisiones[0].anterior.horasAsignadas, 24);
  assert.equal(firstCycle.slaRevisiones[0].nuevo.horasAsignadas, 8);

  const resolved = await requestJson(`${url}/resolve`, { method: 'PATCH', token: session.token,
    body: { solucionAplicada: 'Atención dentro del compromiso' } });
  assert.equal(resolved.response.status, 200, JSON.stringify(resolved.data));
  assert.equal(resolved.data.slaResultado.estado, 'CUMPLIDO');
  assert.equal(resolved.data.slaResultado.fechaLimite, firstCycle.slaAsignado.fechaLimite);
  assert.equal(resolved.data.slaResultado.versionPolitica, firstCycle.slaAsignado.versionPolitica);
  assert.equal((await requestJson(url, { method: 'PATCH', token: session.token,
    body: { estado: 'Cerrado' } })).response.status, 200);
  const closed = await requestJson('/api/bootstrap', { token: session.token });
  const closedTicket = closed.data.tickets.find((ticket) => ticket.id === created.data.id);
  const frozenCycle = structuredClone(closedTicket.ciclos[0]);

  const reopened = await requestJson(url, { method: 'PATCH', token: session.token,
    body: { estado: 'Abierto', motivoReapertura: 'Nuevo ciclo de atención' } });
  assert.equal(reopened.response.status, 200, JSON.stringify(reopened.data));
  assert.deepEqual(reopened.data.ciclos[0], frozenCycle);
  assert.equal(reopened.data.ciclos[1].slaAsignado.horasAsignadas, 8);
  assert.equal(reopened.data.ciclos[1].slaAsignado.cicloNumero, 2);
  assert.equal(reopened.data.slaResultado, null);
});

test('TASK-HD-014 exige motivo de espera y aplica su regla explícita de SLA', { concurrency: false }, async () => {
  const session = await login(TECH_USER.username, TECH_PASSWORD);
  const created = await requestJson('/api/tickets', { method: 'POST', token: session.token, body: {
    activoTag: 'POS-001', sucursal: 'TJ01', descripcion: 'Espera controlada', prioridad: 'ALTA', atencionTipo: 'REMOTO',
  } });
  assert.equal(created.response.status, 201, JSON.stringify(created.data));
  const url = `/api/tickets/${created.data.id}`;
  const originalDueDate = created.data.fechaLimite;

  const missingReason = await requestJson(url, { method: 'PATCH', token: session.token, body: { estado: 'En Espera' } });
  assert.equal(missingReason.response.status, 400);
  assert.equal((await readPersistedDb()).tickets.find((ticket) => ticket.id === created.data.id).estado, 'Abierto');

  const waitingApproval = await requestJson(url, { method: 'PATCH', token: session.token,
    body: { estado: 'En Espera', motivoEspera: 'AUTORIZACION' } });
  assert.equal(waitingApproval.response.status, 200, JSON.stringify(waitingApproval.data));
  assert.equal(waitingApproval.data.esperaActual.motivo, 'AUTORIZACION');
  assert.equal(waitingApproval.data.esperaActual.pausaSla, false);
  const resumed = await requestJson(url, { method: 'PATCH', token: session.token, body: { estado: 'En Proceso' } });
  assert.equal(resumed.response.status, 200, JSON.stringify(resumed.data));
  assert.equal(resumed.data.fechaLimite, originalDueDate);
  assert.equal(resumed.data.ciclos[0].esperas[0].minutosPausados, 0);

  const waitingUser = await requestJson(url, { method: 'PATCH', token: session.token,
    body: { estado: 'En Espera', motivoEspera: 'USUARIO' } });
  assert.equal(waitingUser.response.status, 200, JSON.stringify(waitingUser.data));
  assert.equal(waitingUser.data.esperaActual.pausaSla, true);
  const resolved = await requestJson(`${url}/resolve`, { method: 'PATCH', token: session.token,
    body: { solucionAplicada: 'Respuesta recibida y aplicada' } });
  assert.equal(resolved.response.status, 200, JSON.stringify(resolved.data));
  assert.equal(resolved.data.esperaActual, null);
  assert.ok(resolved.data.ciclos[0].esperas[1].fechaFin);
  assert.equal(resolved.data.ciclos[0].slaResultado.estado, 'CUMPLIDO');
});

test('TASK-HD-021 conserva una cronología estructurada y atribuible del ticket', { concurrency: false }, async () => {
  const session = await login(TECH_USER.username, TECH_PASSWORD);
  const created = await requestJson('/api/tickets', { method: 'POST', token: session.token, body: {
    activoTag: 'POS-001', sucursal: 'TJ01', descripcion: 'Cronología completa', prioridad: 'MEDIA', atencionTipo: 'REMOTO',
  } });
  assert.equal(created.response.status, 201, JSON.stringify(created.data));
  const url = `/api/tickets/${created.data.id}`;

  assert.equal((await requestJson(url, { method: 'PATCH', token: session.token,
    body: { asignadoA: TECH_USER.nombre } })).response.status, 200);
  assert.equal((await requestJson(url, { method: 'PATCH', token: session.token,
    body: { prioridad: 'ALTA' } })).response.status, 200);
  assert.equal((await requestJson(`${url}/comments`, { method: 'POST', token: session.token,
    body: { comentario: 'Diagnóstico inicial confirmado' } })).response.status, 201);
  const resolved = await requestJson(`${url}/resolve`, { method: 'PATCH', token: session.token,
    body: { diagnostico: 'Cable de red defectuoso', solucionAplicada: 'Se reemplazó el cable y se validó conectividad' } });
  assert.equal(resolved.response.status, 200, JSON.stringify(resolved.data));
  const closed = await requestJson(url, { method: 'PATCH', token: session.token, body: { estado: 'Cerrado' } });
  assert.equal(closed.response.status, 200, JSON.stringify(closed.data));

  const expectedTypes = ['creacion', 'asignacion', 'prioridad', 'comentario', 'solucion', 'cierre'];
  for (const type of expectedTypes) {
    assert.ok(closed.data.historial.some((event) => event.tipo === type), `falta evento ${type}`);
  }
  for (const event of closed.data.historial.filter((item) => expectedTypes.includes(item.tipo))) {
    assert.equal(event.actorId, TECH_USER.id);
    assert.equal(event.nombreMostrado, TECH_USER.nombre);
    assert.match(event.fecha, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);
    assert.equal(typeof event.tipo, 'string');
    assert.ok(Object.hasOwn(event, 'before'));
    assert.ok(Object.hasOwn(event, 'after'));
  }
  const solutionEvent = closed.data.historial.find((event) => event.tipo === 'solucion');
  assert.equal(solutionEvent.diagnostico, 'Cable de red defectuoso');
  assert.equal(solutionEvent.solucionAplicada, 'Se reemplazó el cable y se validó conectividad');
});

test('TASK-HD-030 una intención concurrente crea un solo ticket y claves distintas permiten incidencias legítimas', { concurrency: false }, async () => {
  const session = await login(TECH_USER.username, TECH_PASSWORD);
  const payload = {
    activoTag: 'POS-001',
    sucursal: 'TJ01',
    descripcion: 'Reintento idempotente de creación',
    prioridad: 'MEDIA',
    atencionTipo: 'REMOTO',
  };
  const key = 'ticket-intent-task-hd-030';
  const options = {
    method: 'POST',
    token: session.token,
    body: payload,
    headers: { 'Idempotency-Key': key },
  };

  const [first, second] = await Promise.all([
    requestJson('/api/tickets', options),
    requestJson('/api/tickets', options),
  ]);
  assert.deepEqual([first.response.status, second.response.status].sort(), [200, 201]);
  assert.equal(first.data.id, second.data.id);
  assert.deepEqual(
    [first.response.headers.get('idempotency-replayed'), second.response.headers.get('idempotency-replayed')].sort(),
    ['false', 'true'],
  );
  let persisted = await readPersistedDb();
  assert.equal(persisted.tickets.filter((ticket) => ticket.descripcion === payload.descripcion).length, 1);

  const conflict = await requestJson('/api/tickets', {
    ...options,
    body: { ...payload, descripcion: 'Misma clave con contenido diferente' },
  });
  assert.equal(conflict.response.status, 409, JSON.stringify(conflict.data));
  assert.match(conflict.data.error, /datos distintos/i);

  const independent = await requestJson('/api/tickets', {
    ...options,
    headers: { 'Idempotency-Key': 'ticket-intent-task-hd-030-independent' },
  });
  assert.equal(independent.response.status, 201, JSON.stringify(independent.data));
  assert.notEqual(independent.data.id, first.data.id);
  persisted = await readPersistedDb();
  assert.equal(persisted.tickets.filter((ticket) => ticket.descripcion === payload.descripcion).length, 2);
});

test('el alta de un solicitante siempre usa prioridad MEDIA y el SLA correspondiente', { concurrency: false }, async () => {
  const requester = await login(REQUESTER_USER.username, REQUESTER_PASSWORD);
  const technician = await login(TECH_USER.username, TECH_PASSWORD);
  const body = {
    tipoSolicitud: 'SOLICITUD_SERVICIO',
    sucursal: 'TJ01',
    descripcion: 'Solicitud de servicio para verificar la prioridad de alta',
  };

  for (const priorityFields of [{ prioridad: 'CRITICA' }, {}, { prioridad: 'URGENTE' }]) {
    const { response, data: ticket } = await requestJson('/api/tickets', {
      method: 'POST', token: requester.token, body: { ...body, ...priorityFields },
    });
    assert.equal(response.status, 201, JSON.stringify(ticket));
    assert.equal(ticket.prioridad, 'MEDIA');
    assert.equal(ticket.slaActual.horasAsignadas, 24);
    const { zonaHoraria, jornada, feriados } = ticket.slaActual.calendario;
    assert.equal(ticket.fechaLimite, addBusinessHours(Date.parse(ticket.fechaCreacion), 24, {
      timeZone: zonaHoraria, schedule: jornada, holidays: feriados,
    }));
    assert.equal(ticket.historial[0].after.prioridad, 'MEDIA');
    const persisted = await readPersistedDb();
    const audit = persisted.auditoria.find((entry) => entry.accion === 'Nuevo Ticket' && entry.entidadId === ticket.id);
    assert.equal(audit?.after.prioridad, 'MEDIA');
  }

  const critical = await requestJson('/api/tickets', {
    method: 'POST', token: technician.token, body: { ...body, atencionTipo: 'REMOTO', prioridad: 'CRITICA' },
  });
  assert.equal(critical.response.status, 201, JSON.stringify(critical.data));
  assert.equal(critical.data.prioridad, 'CRITICA');

  const invalid = await requestJson('/api/tickets', {
    method: 'POST', token: technician.token, body: { ...body, atencionTipo: 'REMOTO', prioridad: 'URGENTE' },
  });
  assert.equal(invalid.response.status, 400);
  assert.equal(invalid.data.error, 'Prioridad no válida.');
});

test('las notas internas quedan restringidas a IT en todos los contratos HTTP y la auditoría', async () => {
  const technician = await login(TECH_USER.username, TECH_PASSWORD);
  const requester = await login(REQUESTER_USER.username, REQUESTER_PASSWORD);
  const reader = await login(READONLY_USER.username, READONLY_PASSWORD);
  const created = await requestJson('/api/tickets', {
    method: 'POST', token: requester.token,
    body: { tipoSolicitud: 'SOLICITUD_SERVICIO', descripcion: 'Ticket con nota privada', sucursal: 'TJ01' },
  });
  assert.equal(created.response.status, 201, JSON.stringify(created.data));
  const id = created.data.id;
  const url = `/api/tickets/${id}`;
  const secret = 'NOTA-IT-CONFIDENCIAL-93851';
  const before = (await readPersistedDb()).tickets.find((ticket) => ticket.id === id);
  for (const [token, body, status] of [
    [requester.token, { comentario: secret, interna: true }, 403],
    [technician.token, { comentario: secret, interna: true, requiereRespuesta: true }, 400],
    [technician.token, { comentario: secret, interna: 'si' }, 400],
  ]) {
    const rejected = await requestJson(url + '/comments', { method: 'POST', token, body });
    assert.equal(rejected.response.status, status, JSON.stringify(rejected.data));
    assert.deepEqual((await readPersistedDb()).tickets.find((ticket) => ticket.id === id), before);
  }
  const note = await requestJson(url + '/comments', {
    method: 'POST', token: technician.token, body: { comentario: secret, interna: true },
  });
  assert.equal(note.response.status, 201, JSON.stringify(note.data));
  assert.equal(note.data.historial[0].tipo, 'nota-interna');
  assert.equal(note.data.historial[0].interna, true);
  assert.ok(JSON.stringify((await requestJson(url, { token: technician.token })).data).includes(secret));
  const technicianTickets = await requestJson('/api/tickets', { token: technician.token });
  const technicianSummary = technicianTickets.data.find((ticket) => ticket.id === id);
  assert.equal(technicianSummary.ultimoComentarioInterno, true);
  assert.equal(technicianSummary.ultimoComentario, secret);

  for (const token of [requester.token, reader.token]) {
    for (const path of [url, '/api/tickets', '/api/tickets?page=1&pageSize=100', '/api/bootstrap']) {
      const result = await requestJson(path, { token });
      assert.equal(result.response.status, 200);
      assert.equal(JSON.stringify(result.data).includes(secret), false, path);
      const tickets = result.data.tickets ?? result.data.items ?? result.data;
      if (Array.isArray(tickets)) {
        const summary = tickets.find((ticket) => ticket.id === id);
        if (summary) {
          assert.equal(summary.historialCount, before.historial.length);
          assert.notEqual(summary.ultimoComentario, secret);
          assert.equal(summary.ultimoComentarioInterno, false);
        }
      }
    }
  }
  // Una acción posterior toma un snapshot completo del ticket para auditoría.
  assert.equal((await requestJson(url, {
    method: 'PATCH', token: technician.token, body: { asignadoA: TECH_USER.username },
  })).response.status, 200);
  const audit = await requestJson('/api/auditoria?all=1', { token: reader.token });
  assert.equal(audit.response.status, 200);
  assert.equal(JSON.stringify(audit.data).includes(secret), false);

  const comment = await requestJson(url + '/comments', {
    method: 'POST', token: requester.token, body: { comentario: 'Respuesta pública' },
  });
  assert.equal(comment.response.status, 201);
  assert.equal(JSON.stringify(comment.data).includes(secret), false);
  const persisted = (await readPersistedDb()).tickets.find((ticket) => ticket.id === id);
  assert.ok(persisted.historial.some((entry) => entry.interna && entry.comentario === secret));
  const cancelled = await requestJson(url + '/retention', {
    method: 'POST', token: requester.token, body: { accion: 'cancelar', motivo: 'Solicitud retirada por el dueño' },
  });
  assert.equal(cancelled.response.status, 200, JSON.stringify(cancelled.data));
  assert.equal(JSON.stringify(cancelled.data).includes(secret), false, 'la respuesta de cancelación debe filtrar las notas internas');
  assert.equal(cancelled.data.historial.some((entry) => entry.interna === true), false);
  assert.ok((await readPersistedDb()).tickets.find((ticket) => ticket.id === id)
    .historial.some((entry) => entry.interna === true && entry.comentario === secret));
  for (const token of [requester.token, reader.token]) {
    const detail = await requestJson(url, { token });
    assert.equal(detail.response.status, 200);
    assert.equal(JSON.stringify(detail.data).includes(secret), false);
  }
  const auditAfterCancellation = await requestJson('/api/auditoria?all=1', { token: reader.token });
  assert.equal(JSON.stringify(auditAfterCancellation.data).includes(secret), false);
});

test('POST /api/activos sin tag asigna PREFIJO-NNNNN y guarda sitio y área', { concurrency: false }, async () => {
  const session = await login(ADMIN_USER.username, ADMIN_PASSWORD);
  const base = {
    tipo: 'Laptop',
    marca: 'HP',
    modelo: 'ProBook 440',
    ubicacion: 'Escritorio gerente',
    serial: 'SN-FASE1-0001',
    sitio: 'tj01',
    area: 'gerencia',
  };

  const first = await requestJson('/api/activos', { method: 'POST', token: session.token, body: base });
  assert.equal(first.response.status, 201, JSON.stringify(first.data));
  assert.match(first.data.tag, /^LAP-\d{5}$/);
  assert.equal(first.data.sitio, 'TJ01');
  assert.equal(first.data.area, 'Gerencia');
  assert.equal(first.data.etiquetaImpresa, false);

  const second = await requestJson('/api/activos', {
    method: 'POST',
    token: session.token,
    body: { ...base, tipo: 'Monitor', serial: 'SN-FASE1-0002' },
  });
  assert.equal(second.response.status, 201, JSON.stringify(second.data));
  assert.match(second.data.tag, /^MON-\d{5}$/);
  assert.equal(Number(second.data.tag.slice(4)), Number(first.data.tag.slice(4)) + 1);

  const badSite = await requestJson('/api/activos', {
    method: 'POST',
    token: session.token,
    body: { ...base, serial: 'SN-FASE1-0003', sitio: 'CEDIS' },
  });
  assert.equal(badSite.response.status, 400);
  assert.match(badSite.data.error, /Sitio no válido/);

  const badArea = await requestJson('/api/activos', {
    method: 'POST',
    token: session.token,
    body: { ...base, serial: 'SN-FASE1-0004', area: 'Azotea' },
  });
  assert.equal(badArea.response.status, 400);
  assert.match(badArea.data.error, /Área no válida/);
});

test('el sitio del activo valida incidentes y bloquea eliminar una sucursal sin tickets', { concurrency: false }, async () => {
  const { token } = await login(ADMIN_USER.username, ADMIN_PASSWORD);
  const originalBranches = (await readPersistedDb()).catalogos.sucursales;
  const branches = [...originalBranches, { code: 'TJ02', name: 'Sucursal sitio de prueba', activo: true }];
  assert.equal((await requestJson('/api/catalogos', {
    method: 'PATCH', token, body: { sucursales: branches },
  })).response.status, 200);
  const payload = { tipo: 'Monitor', marca: 'Dell', ubicacion: 'Escritorio gerente', departamento: 'IT', sitio: 'TJ01', serial: 'SITIO-PRINCIPAL' };
  const asset = await requestJson('/api/activos', { method: 'POST', token, body: payload });
  assert.equal(asset.response.status, 201, JSON.stringify(asset.data));
  const siteOnlyAsset = await requestJson('/api/activos', {
    method: 'POST', token, body: { ...payload, sitio: 'TJ02', serial: 'SITIO-SIN-TICKETS' },
  });
  assert.equal(siteOnlyAsset.response.status, 201, JSON.stringify(siteOnlyAsset.data));
  assert.equal((await readPersistedDb()).tickets.some((ticket) => ticket.sucursal === 'TJ02'), false);
  const removedBranch = await requestJson('/api/catalogos', {
    method: 'PATCH', token, body: { sucursales: originalBranches },
  });
  assert.equal(removedBranch.response.status, 409, JSON.stringify(removedBranch.data));
  assert.equal(removedBranch.data.error, 'La sucursal tiene activos, tickets o usuarios asociados. Desactívela en lugar de eliminarla.');
  const ticketPayload = { activoTag: asset.data.tag, descripcion: 'Incidente validado por sitio', sucursal: 'TJ01', prioridad: 'MEDIA', atencionTipo: 'REMOTO' };
  for (const endpoint of ['/api/tickets', '/api/tickets/historical']) {
    const historical = { estado: 'Abierto', fechaCreacion: '2025-01-02T12:00:00.000Z' };
    const created = await requestJson(endpoint, { method: 'POST', token, body: { ...ticketPayload, ...historical } });
    assert.equal(created.response.status, 201, JSON.stringify(created.data));
    assert.equal(created.data.activoId, asset.data.id);
    const mismatch = await requestJson(endpoint, { method: 'POST', token, body: { ...ticketPayload, ...historical, sucursal: 'TJ02' } });
    assert.equal(mismatch.response.status, 400, JSON.stringify(mismatch.data));
    assert.match(mismatch.data.error, /sucursal del activo/);
  }
  assert.equal((await requestJson(`/api/activos/${siteOnlyAsset.data.id}`, { method: 'DELETE', token })).response.status, 200);
  assert.equal((await requestJson('/api/catalogos', {
    method: 'PATCH', token, body: { sucursales: originalBranches },
  })).response.status, 200);
});

test('editar el tag reinicia etiquetaImpresa y editar otro campo la conserva', { concurrency: false }, async () => {
  const { token } = await login(ADMIN_USER.username, ADMIN_PASSWORD);
  const payload = { tipo: 'Monitor', marca: 'Dell', ubicacion: 'Oficina', serial: 'ETIQUETA-RENOMBRADA' };
  const created = await requestJson('/api/activos', { method: 'POST', token, body: payload });
  assert.equal(created.response.status, 201, JSON.stringify(created.data));
  const { id, tag } = created.data;
  assert.equal((await requestJson('/api/activos/etiquetas/impresas', {
    method: 'POST', token, body: { ids: [id] },
  })).data.updated, 1);
  const edited = await requestJson(`/api/activos/${id}`, {
    method: 'PATCH', token, body: { ...payload, tag, modelo: 'Modelo actualizado' },
  });
  assert.equal(edited.response.status, 200, JSON.stringify(edited.data));
  assert.equal(edited.data.etiquetaImpresa, true);
  const renamed = await requestJson(`/api/activos/${id}`, {
    method: 'PATCH', token, body: { ...payload, tag: 'MON-RENOMBRADO' },
  });
  assert.equal(renamed.response.status, 200, JSON.stringify(renamed.data));
  assert.equal(renamed.data.etiquetaImpresa, false);
  assert.equal((await readPersistedDb()).activos.find((asset) => asset.id === id).etiquetaImpresa, false);
});

test('ubicaciones en bloque, tokens QR por lote y etiquetas impresas', { concurrency: false }, async () => {
  const session = await login(ADMIN_USER.username, ADMIN_PASSWORD);
  const createOne = async (serial) => {
    const created = await requestJson('/api/activos', {
      method: 'POST',
      token: session.token,
      body: { tipo: 'CPU', marca: 'Dell', ubicacion: 'Caja 2', serial },
    });
    assert.equal(created.response.status, 201, JSON.stringify(created.data));
    return created.data;
  };
  const a = await createOne('SN-LOTE-A');
  const b = await createOne('SN-LOTE-B');
  const locationAudits = () => readPersistedDb().then((db) => db.auditoria.filter((entry) => entry.accion === 'Asignación Sitio/Área'));
  const printAudits = () => readPersistedDb().then((db) => db.auditoria.filter((entry) => entry.accion === 'Etiquetas Impresas'));
  const initialLocationAudits = (await locationAudits()).length;

  const sinSitio = await requestJson('/api/activos?sitio=SIN', { token: session.token });
  assert.ok(sinSitio.data.some((item) => item.id === a.id));

  const assigned = await requestJson('/api/activos/ubicaciones', {
    method: 'POST',
    token: session.token,
    body: { items: [{ id: a.id, sitio: 'TJ01', area: 'Cajas' }, { id: b.id, sitio: 'TJ01', area: 'cajas' }] },
  });
  assert.equal(assigned.response.status, 200, JSON.stringify(assigned.data));
  assert.equal(assigned.data.updated, 2);
  const locationAudit = (await locationAudits())[0];
  assert.equal((await locationAudits()).length, initialLocationAudits + 1);
  assert.equal(locationAudit.cantidad, 2);
  assert.deepEqual(locationAudit.meta, {
    ids: [a.id, b.id],
    changes: [a, b].map((asset) => ({
      id: asset.id,
      sitioAnterior: asset.sitio, areaAnterior: asset.area,
      sitioNuevo: 'TJ01', areaNueva: 'Cajas',
    })),
  });
  const moved = await requestJson('/api/activos/ubicaciones', {
    method: 'POST', token: session.token, body: { items: [{ id: a.id, sitio: 'TJ01', area: 'Gerencia' }, { id: 999999, sitio: 'TJ01', area: 'Cajas' }] },
  });
  assert.equal(moved.data.updated, 1);
  assert.deepEqual((await locationAudits())[0].meta, {
    ids: [a.id], changes: [{ id: a.id, sitioAnterior: 'TJ01', areaAnterior: 'Cajas', sitioNuevo: 'TJ01', areaNueva: 'Gerencia' }],
  });
  for (const items of [
    [{ id: a.id, sitio: 'TJ01', area: 'Gerencia' }],
    [{ id: 999999, sitio: 'TJ01', area: 'Cajas' }],
  ]) {
    const noChange = await requestJson('/api/activos/ubicaciones', { method: 'POST', token: session.token, body: { items } });
    assert.equal(noChange.response.status, 200);
    assert.equal(noChange.data.updated, 0);
    assert.equal((await locationAudits()).length, initialLocationAudits + 2);
  }

  const rejected = await requestJson('/api/activos/ubicaciones', {
    method: 'POST',
    token: session.token,
    body: { items: [{ id: a.id, sitio: 'NOPE', area: 'Cajas' }] },
  });
  assert.equal(rejected.response.status, 400);

  const pending = await requestJson('/api/activos?sitio=TJ01&sinEtiqueta=1', { token: session.token });
  const pendingIds = pending.data.map((item) => item.id);
  assert.ok(pendingIds.includes(a.id) && pendingIds.includes(b.id));

  const tokens = await requestJson('/api/activos/qr-tokens', {
    method: 'POST',
    token: session.token,
    body: { ids: [a.id, b.id, 999999] },
  });
  assert.equal(tokens.response.status, 200, JSON.stringify(tokens.data));
  assert.equal(tokens.data.tokens.length, 2);
  assert.match(tokens.data.tokens[0].token, /^mtiqr1\./);

  const initialPrintAudits = (await printAudits()).length;
  const marked = await requestJson('/api/activos/etiquetas/impresas', {
    method: 'POST',
    token: session.token,
    body: { ids: [a.id, a.id, 999999] },
  });
  assert.equal(marked.data.updated, 1);
  assert.equal((await printAudits()).length, initialPrintAudits + 1);
  assert.equal((await printAudits())[0].cantidad, 1);
  assert.deepEqual((await printAudits())[0].meta, { ids: [a.id] });
  const markedAgain = await requestJson('/api/activos/etiquetas/impresas', {
    method: 'POST', token: session.token, body: { ids: [a.id, 999999] },
  });
  assert.equal(markedAgain.data.updated, 0);
  assert.equal((await printAudits()).length, initialPrintAudits + 1);

  const stillPending = await requestJson('/api/activos?sitio=TJ01&sinEtiqueta=1', { token: session.token });
  assert.equal(stillPending.data.some((item) => item.id === a.id), false);
  assert.equal(stillPending.data.some((item) => item.id === b.id), true);

  const readonly = await login(READONLY_USER.username, READONLY_PASSWORD);
  const forbidden = await requestJson('/api/activos/ubicaciones', {
    method: 'POST',
    token: readonly.token,
    body: { items: [{ id: a.id, sitio: 'TJ01', area: 'Cajas' }] },
  });
  assert.equal(forbidden.response.status, 403);
});

test('la auditoría conserva todos los activos de lotes mayores de 30 sin truncar los cambios', { concurrency: false }, async () => {
  const { token } = await login(ADMIN_USER.username, ADMIN_PASSWORD);
  const imported = await requestJson('/api/activos/import', {
    method: 'POST', token,
    body: { items: Array.from({ length: 31 }, (_, index) => ({
      tag: `AUDIT-${index}`, tipo: 'Monitor', marca: 'Dell', ubicacion: 'Bodega', serial: `AUDITORIA-LOTE-${index}`,
    })) },
  });
  assert.equal(imported.response.status, 200, JSON.stringify(imported.data));
  assert.equal(imported.data.created, 31, JSON.stringify(imported.data));
  const ids = (await readPersistedDb()).activos.filter((asset) => asset.serial.startsWith('AUDITORIA-LOTE-')).map((asset) => asset.id);
  assert.equal(ids.length, 31);
  const assigned = await requestJson('/api/activos/ubicaciones', {
    method: 'POST', token, body: { items: ids.map((id) => ({ id, sitio: 'TJ01', area: 'Bodega' })) },
  });
  assert.equal(assigned.response.status, 200);
  assert.equal(assigned.data.updated, 31);
  const printed = await requestJson('/api/activos/etiquetas/impresas', { method: 'POST', token, body: { ids } });
  assert.equal(printed.response.status, 200);
  assert.equal(printed.data.updated, 31);
  const audit = (await readPersistedDb()).auditoria;
  for (const accion of ['Asignación Sitio/Área', 'Etiquetas Impresas']) {
    const entries = audit.filter((entry) => entry.accion === accion && entry.meta.ids.some((id) => ids.includes(id)));
    assert.equal(entries.length, 2);
    assert.equal(entries.reduce((total, entry) => total + entry.cantidad, 0), 31);
    assert.deepEqual(entries.flatMap((entry) => entry.meta.ids).sort((a, b) => a - b), [...ids].sort((a, b) => a - b));
    assert.equal(JSON.stringify(entries).includes('[TRUNCATED]'), false);
    if (accion === 'Asignación Sitio/Área') {
      const changes = entries.flatMap((entry) => entry.meta.changes);
      assert.equal(changes.length, 31);
      for (const change of changes) {
        assert.equal(change.sitioAnterior, '');
        assert.equal(change.areaAnterior, '');
        assert.equal(change.sitioNuevo, 'TJ01');
        assert.equal(change.areaNueva, 'Bodega');
      }
    }
  }
});

test('sucursal opcional del usuario: catálogo activo, auditoría y sesión vigente sin cambiar authVersion', { concurrency: false }, async () => {
  const admin = await login(ADMIN_USER.username, ADMIN_PASSWORD);
  const originalBranches = (await readPersistedDb()).catalogos.sucursales;
  const branches = [...originalBranches,
    { code: 'SU06', name: 'Sucursal de usuarios', activo: true },
    { code: 'SD06', name: 'Sucursal inactiva', activo: false },
  ];
  assert.equal((await requestJson('/api/catalogos', { method: 'PATCH', token: admin.token, body: { sucursales: branches } })).response.status, 200);
  const body = { nombre: 'Usuario con sucursal', username: 'sucursal.integration', password: 'Sucursal.Integration.123', cargo: 'Auxiliar de Sistemas', rol: 'solicitante', sucursal: ' su06 ' };
  const created = await requestJson('/api/users', { method: 'POST', token: admin.token, body });
  assert.equal(created.response.status, 201, JSON.stringify(created.data));
  assert.equal(created.data.sucursal, 'SU06');
  const { id } = created.data;
  const session = await login(body.username, body.password);
  assert.equal(session.user.sucursal, 'SU06');
  const persistedUser = async () => (await readPersistedDb()).users.find((user) => user.id === id);
  assert.equal((await persistedUser()).sucursal, 'SU06');
  const authVersion = (await persistedUser()).authVersion;
  const me = () => requestJson('/api/auth/me', { token: session.token });
  assert.equal((await me()).data.user.sucursal, 'SU06');
  assert.equal((await requestJson('/api/auth/me')).response.status, 401);
  const listed = await requestJson('/api/users', { token: admin.token });
  assert.equal(listed.data.find((user) => user.id === id).sucursal, 'SU06');
  assert.equal(listed.data.find((user) => user.id === ADMIN_USER.id).sucursal, '');

  for (const sucursal of ['NOPE', 'SD06']) {
    const before = await persistedUser();
    for (const [url, method, payload] of [
      ['/api/users', 'POST', { ...body, username: `invalid.${sucursal.toLowerCase()}`, sucursal }],
      [`/api/users/${id}`, 'PATCH', { sucursal }],
    ]) {
      const invalid = await requestJson(url, { method, token: admin.token, body: payload });
      assert.equal(invalid.response.status, 400, JSON.stringify(invalid.data));
      assert.equal(invalid.data.error, 'Sucursal inválida.');
    }
    assert.deepEqual(await persistedUser(), before);
  }

  const disabledBranches = branches.map((branch) => ({ ...branch, activo: branch.code === 'SU06' ? false : branch.activo }));
  assert.equal((await requestJson('/api/catalogos', { method: 'PATCH', token: admin.token, body: { sucursales: disabledBranches } })).response.status, 200);
  const kept = await requestJson(`/api/users/${id}`, {
    method: 'PATCH', token: admin.token, body: { nombre: 'Usuario de sucursal desactivada', sucursal: ' su06 ' },
  });
  assert.equal(kept.response.status, 200, JSON.stringify(kept.data));
  assert.equal(kept.data.nombre, 'Usuario de sucursal desactivada');
  assert.equal(kept.data.sucursal, 'SU06');
  assert.equal((await persistedUser()).sucursal, 'SU06');
  const beforeInactiveChange = await persistedUser();
  const inactiveChange = await requestJson(`/api/users/${id}`, { method: 'PATCH', token: admin.token, body: { sucursal: 'SD06' } });
  assert.equal(inactiveChange.response.status, 400, JSON.stringify(inactiveChange.data));
  assert.equal(inactiveChange.data.error, 'Sucursal inválida.');
  assert.deepEqual(await persistedUser(), beforeInactiveChange);
  const clearedInactive = await requestJson(`/api/users/${id}`, { method: 'PATCH', token: admin.token, body: { sucursal: '' } });
  assert.equal(clearedInactive.response.status, 200);
  assert.equal(clearedInactive.data.sucursal, '');
  assert.equal((await persistedUser()).sucursal, '');
  assert.equal((await persistedUser()).authVersion, authVersion);
  assert.equal((await me()).response.status, 200);
  assert.equal((await requestJson('/api/catalogos', { method: 'PATCH', token: admin.token, body: { sucursales: branches } })).response.status, 200);
  assert.equal((await requestJson(`/api/users/${id}`, { method: 'PATCH', token: admin.token, body: { sucursal: 'SU06' } })).response.status, 200);
  const removedBranch = await requestJson('/api/catalogos', {
    method: 'PATCH', token: admin.token, body: { sucursales: branches.filter((branch) => branch.code !== 'SU06') },
  });
  assert.equal(removedBranch.response.status, 409, JSON.stringify(removedBranch.data));
  assert.equal(removedBranch.data.error, 'La sucursal tiene activos, tickets o usuarios asociados. Desactívela en lugar de eliminarla.');
  const changed = await requestJson(`/api/users/${id}`, { method: 'PATCH', token: admin.token, body: { sucursal: ' tj01 ' } });
  assert.equal(changed.response.status, 200, JSON.stringify(changed.data));
  assert.equal(changed.data.sucursal, 'TJ01');
  assert.equal((await persistedUser()).authVersion, authVersion);
  const stillValid = await me();
  assert.equal(stillValid.response.status, 200);
  assert.equal(stillValid.data.user.sucursal, 'TJ01');
  const audit = (await readPersistedDb()).auditoria.find((entry) => entry.accion === 'Edición Usuario' && entry.entidadId === id);
  assert.equal(audit.before.sucursal, 'SU06');
  assert.equal(audit.after.sucursal, 'TJ01');
  assert.equal(Object.hasOwn(audit.before, 'passwordHash'), false);
  assert.equal(Object.hasOwn(audit.after, 'passwordHash'), false);
  assert.equal((await requestJson(`/api/users/${id}`, { method: 'PATCH', token: admin.token, body: { nombre: 'Usuario actualizado' } })).data.sucursal, 'TJ01');
  for (const sucursal of ['', null]) {
    const cleared = await requestJson(`/api/users/${id}`, { method: 'PATCH', token: admin.token, body: { sucursal } });
    assert.equal(cleared.response.status, 200);
    assert.equal(cleared.data.sucursal, '');
    assert.equal((await persistedUser()).authVersion, authVersion);
    assert.equal((await me()).response.status, 200);
    if (sucursal === '') {
      assert.equal((await requestJson(`/api/users/${id}`, { method: 'PATCH', token: admin.token, body: { sucursal: 'SU06' } })).response.status, 200);
    }
  }
  assert.equal((await me()).data.user.sucursal, '');
  assert.equal((await requestJson('/api/catalogos', { method: 'PATCH', token: admin.token, body: { sucursales: originalBranches } })).response.status, 200);
});

test('el resumen marca la petición pública de IT hasta que responde el solicitante, ignorando notas internas', async () => {
  const technician = await login(TECH_USER.username, TECH_PASSWORD);
  const requester = await login(REQUESTER_USER.username, REQUESTER_PASSWORD);
  const created = await requestJson('/api/tickets', {
    method: 'POST', token: requester.token,
    body: { tipoSolicitud: 'SOLICITUD_SERVICIO', descripcion: 'Seguimiento de respuesta pendiente', sucursal: 'TJ01' },
  });
  assert.equal(created.response.status, 201, JSON.stringify(created.data));
  const id = created.data.id;
  const add = (token, body) => requestJson(`/api/tickets/${id}/comments`, { method: 'POST', token, body });
  const summary = async () => {
    const result = await requestJson('/api/tickets', { token: requester.token });
    assert.equal(result.response.status, 200);
    return result.data.find((ticket) => ticket.id === id);
  };
  assert.equal((await summary()).respuestaPendiente, false);
  assert.equal((await add(technician.token, { comentario: '¿Puedes adjuntar una foto?', requiereRespuesta: true })).response.status, 201);
  assert.equal((await summary()).respuestaPendiente, true);
  assert.equal((await add(technician.token, { comentario: 'NOTA-SOLO-IT-PENDIENTE', interna: true })).response.status, 201);
  const pending = await summary();
  assert.equal(pending.respuestaPendiente, true);
  assert.equal(JSON.stringify(pending).includes('NOTA-SOLO-IT-PENDIENTE'), false);
  assert.equal((await add(requester.token, { comentario: 'Adjunto la información solicitada.' })).response.status, 201);
  assert.equal((await summary()).respuestaPendiente, false);
});

test('retail agrega solo ids faltantes, conserva personalizaciones y tickets; repetir no escribe estado ni auditoría', { concurrency: false }, async () => {
  for (const [user, password] of [[TECH_USER, TECH_PASSWORD], [READONLY_USER, READONLY_PASSWORD], [REQUESTER_USER, REQUESTER_PASSWORD]]) {
    const session = await login(user.username, password);
    const denied = await requestJson('/api/catalogos/clasificacion/retail', { method: 'POST', token: session.token });
    assert.equal(denied.response.status, 403, user.rol);
  }
  const admin = await login(ADMIN_USER.username, ADMIN_PASSWORD);
  const current = (await requestJson('/api/catalogos', { token: admin.token })).data;
  assert.equal(current.areas.some((area) => area.id === 'AREA_CEDIS'), false, 'no se amplió el catálogo guardado al arrancar');
  const customized = {
    areas: current.areas.map((area) => area.id === 'AREA_CAJAS' ? { ...area, nombre: 'Cajas de mi tienda' }
      : area.id === 'AREA_RECIBOS' ? { ...area, activo: false } : area),
    categorias: current.categorias.map((category) => category.id === 'CAT_POS'
      ? { ...category, nombre: 'POS personalizado', activo: false, areaId: 'AREA_TIENDA' } : category),
  };
  assert.equal((await requestJson('/api/catalogos', { method: 'PATCH', token: admin.token, body: customized })).response.status, 200);
  const before = await readPersistedDb();
  const applied = await requestJson('/api/catalogos/clasificacion/retail', { method: 'POST', token: admin.token });
  assert.equal(applied.response.status, 200);
  assert.deepEqual(applied.data.agregadas, {
    areas: ['AREA_PERECEDEROS', 'AREA_CEDIS'],
    categorias: RETAIL_TICKET_CATEGORIES.slice(10).map((category) => category.id),
  });
  for (const key of ['areas', 'categorias']) {
    for (const item of before.catalogos[key]) {
      assert.deepEqual(applied.data.catalogos[key].find((row) => row.id === item.id), item);
    }
  }
  for (const category of RETAIL_TICKET_CATEGORIES.slice(10)) {
    const added = applied.data.catalogos.categorias.find((row) => row.id === category.id);
    assert.equal(added.activo, category.areaId !== 'AREA_RECIBOS');
  }
  const after = await readPersistedDb();
  assert.deepEqual(after.tickets, before.tickets);
  const audit = after.auditoria.filter((event) => event.accion === 'Catálogo Retail Aplicado');
  assert.equal(audit.length, 1);
  assert.deepEqual(audit[0].meta, applied.data.agregadas);
  assert.deepEqual(after.catalogos, applied.data.catalogos);
  const bytes = await readFile(dbFilePath, 'utf8');
  const modifiedAt = (await stat(dbFilePath)).mtimeMs;
  const repeated = await requestJson('/api/catalogos/clasificacion/retail', { method: 'POST', token: admin.token });
  assert.equal(repeated.response.status, 200);
  assert.deepEqual(repeated.data.agregadas, { areas: [], categorias: [] });
  assert.deepEqual(repeated.data.catalogos, after.catalogos);
  assert.equal(await readFile(dbFilePath, 'utf8'), bytes, 'no cambia estado, revisión ni auditoría');
  assert.equal((await stat(dbFilePath)).mtimeMs, modifiedAt, 'no reescribe el archivo');
});

// Usuarios y expedientes independientes: no dependen de estados cambiados por pruebas previas.
async function withManagerFixture(run) {
  const original = await readPersistedDb();
  const db = structuredClone(original);
  const password = 'Gerente.Integration.123';
  const manager = { id: ++db.meta.nextId, nombre: 'Gerente de prueba', username: 'gerente.integration',
    rol: 'gerente', sucursal: 'TJ01', departamento: CARGO_CATALOG[0], activo: true, authVersion: 1,
    passwordHash: createUserPasswordHash(password) };
  db.users.push(manager);
  db.catalogos.sucursales.push({ code: 'MG11', name: 'Segunda sucursal gerente', activo: true },
    { code: 'MI11', name: 'Sucursal inactiva gerente', activo: false });
  const template = buildFixtureDb().tickets[0];
  const branchOther = { ...structuredClone(template), id: ++db.meta.nextId, descripcion: 'Reporte de otro en mi sucursal' };
  const ownElse = { ...structuredClone(template), id: ++db.meta.nextId, sucursal: 'MG11', solicitadoPorId: manager.id,
    solicitadoPorUsername: manager.username, solicitadoPor: manager.nombre };
  const elseOther = { ...structuredClone(template), id: ++db.meta.nextId, sucursal: 'MG11', descripcion: 'AJENO-OTRA-SUCURSAL-NO-VISIBLE' };
  const ownHere = { ...structuredClone(ownElse), id: ++db.meta.nextId, sucursal: 'TJ01' };
  const secret = 'NOTA-INTERNA-GERENTE-NUNCA-VISIBLE';
  branchOther.historial.unshift({ tipo: 'nota-interna', interna: true, accion: 'Nota interna',
    comentario: secret, usuario: TECH_USER.nombre, estado: 'Abierto', fecha: '2026-04-01T12:00:00Z' });
  db.tickets.push(branchOther, ownElse, elseOther, ownHere);
  await writeFile(dbFilePath, JSON.stringify(db), 'utf8');
  try { await run({ db, manager, password, branchOther, ownElse, elseOther, ownHere, secret }); }
  finally { await writeFile(dbFilePath, JSON.stringify(original), 'utf8'); }
}

test('gerente: alcance de sucursal más propios, datos reducidos y matriz HTTP sin permisos técnicos', { concurrency: false }, async () => {
  await withManagerFixture(async ({ db, manager, password, branchOther, ownElse, elseOther, ownHere, secret }) => {
    const session = await login(manager.username, password);
    const bootstrap = await requestJson('/api/bootstrap', { token: session.token });
    assert.equal(bootstrap.response.status, 200);
    assert.deepEqual(bootstrap.data.catalogos.roles.find((role) => role.value === 'gerente'), {
      value: 'gerente', label: 'Gerente de sucursal', permissions: 'Seguimiento de tickets de su sucursal', activo: true,
    });
    const expected = db.tickets.filter((ticket) => ticket.sucursal === manager.sucursal || ticket.solicitadoPorId === manager.id).map((ticket) => ticket.id).sort((a, b) => a - b);
    assert.deepEqual(bootstrap.data.tickets.map((ticket) => ticket.id).sort((a, b) => a - b), expected);
    for (const key of ['users', 'auditoria', 'insumos', 'travelAdjustments']) assert.deepEqual(bootstrap.data[key], [], key);
    assert.equal('riskSummary' in bootstrap.data, false);
    assert.ok(bootstrap.data.activos.length > 0);
    for (const asset of bootstrap.data.activos) {
      assert.ok(Object.keys(asset).every((key) => ['id', 'tag', 'tipo', 'ubicacion', 'departamento', 'nombreVisible'].includes(key)));
    }
    assert.equal(JSON.stringify(bootstrap.data).includes(secret), false);
    assert.equal(JSON.stringify(bootstrap.data).includes(elseOther.descripcion), false);
    const list = await requestJson('/api/tickets', { token: session.token });
    assert.equal(list.response.status, 200);
    assert.equal(JSON.stringify(list.data).includes(secret), false);
    const detail = await requestJson(`/api/tickets/${branchOther.id}`, { token: session.token });
    assert.equal(detail.response.status, 200);
    assert.equal(JSON.stringify(detail.data).includes(secret), false);
    assert.equal((await requestJson(`/api/tickets/${ownElse.id}`, { token: session.token })).response.status, 200);
    assert.equal((await requestJson(`/api/tickets/${elseOther.id}`, { token: session.token })).response.status, 404);
    for (const url of ['/api/activos', '/api/activos/riesgos', '/api/activos/1/qr-token', '/api/users', '/api/auditoria']) {
      assert.equal((await requestJson(url, { token: session.token })).response.status, 403, url);
    }
    for (const [method, url, body] of [...ESCRITURAS, ['POST', '/api/activos/qr-tokens', { ids: [1] }], ['POST', '/api/catalogos/clasificacion/retail', {}]]) {
      assert.equal((await requestJson(url, { method, token: session.token, body })).response.status, 403, `${method} ${url}`);
    }
    const summary = await requestJson('/api/summary', { token: session.token });
    assert.equal(summary.data.totalActivos, 0);
    assert.equal(summary.data.stockBajo, 0);
    const before = (await readPersistedDb()).tickets.find((ticket) => ticket.id === branchOther.id);
    const internal = await requestJson(`/api/tickets/${branchOther.id}/comments`, { method: 'POST', token: session.token, body: { comentario: 'No autorizado', interna: true } });
    assert.equal(internal.response.status, 403);
    const deniedCancel = await requestJson(`/api/tickets/${branchOther.id}/retention`, { method: 'POST', token: session.token, body: { accion: 'cancelar', motivo: 'No soy el dueño' } });
    assert.equal(deniedCancel.response.status, 403);
    assert.deepEqual((await readPersistedDb()).tickets.find((ticket) => ticket.id === branchOther.id), before);
    const comment = await requestJson(`/api/tickets/${branchOther.id}/comments`, { method: 'POST', token: session.token, body: { comentario: 'Doy seguimiento desde gerencia.' } });
    assert.equal(comment.response.status, 201, JSON.stringify(comment.data));
    assert.equal(JSON.stringify(comment.data).includes(secret), false);
    assert.ok((await readPersistedDb()).tickets.find((ticket) => ticket.id === branchOther.id).historial.some((entry) => entry.comentario === secret));
    const attachment = await requestJson(`/api/tickets/${branchOther.id}/attachments`, { method: 'POST', token: session.token,
      body: { fileName: 'seguimiento.txt', contentBase64: Buffer.from('Seguimiento de gerencia').toString('base64') } });
    assert.equal(attachment.response.status, 201, JSON.stringify(attachment.data));
    const category = db.catalogos.categorias.find((item) => item.activo !== false && db.catalogos.areas.some((area) => area.id === item.areaId && area.activo !== false));
    const created = await requestJson('/api/tickets', { method: 'POST', token: session.token, body: {
      tipoSolicitud: 'SOLICITUD_SERVICIO', sucursal: 'TJ01', descripcion: 'Reporte nuevo del gerente', prioridad: 'CRITICA', areaId: category.areaId, categoriaId: category.id,
    } });
    assert.equal(created.response.status, 201, JSON.stringify(created.data));
    assert.equal(created.data.prioridad, 'MEDIA');
    const ownCancel = await requestJson(`/api/tickets/${ownHere.id}/retention`, { method: 'POST', token: session.token, body: { accion: 'cancelar', motivo: 'Reporte duplicado' } });
    assert.equal(ownCancel.response.status, 200);
    assert.equal(ownCancel.data.estado, 'Cancelado');
  });
});

test('gerente sin sucursal y rol inventado guardado: bootstrap falla cerrado, sin datos ni tickets ajenos', { concurrency: false }, async () => {
  await withManagerFixture(async ({ manager, password, ownElse, ownHere, branchOther, elseOther }) => {
    for (const rol of ['gerente', 'inventado']) {
      const db = await readPersistedDb();
      Object.assign(db.users.find((user) => user.id === manager.id), { rol, sucursal: rol === 'gerente' ? '' : 'TJ01' });
      await writeFile(dbFilePath, JSON.stringify(db), 'utf8');
      const session = await login(manager.username, password);
      assert.equal(session.user.rol, rol, 'la normalización no lo convierte en consulta');
      const bootstrap = await requestJson('/api/bootstrap', { token: session.token });
      assert.equal(bootstrap.response.status, 200);
      assert.deepEqual(bootstrap.data.tickets.map((ticket) => ticket.id).sort((a, b) => a - b), [ownElse.id, ownHere.id]);
      for (const key of ['users', 'auditoria', 'insumos', 'travelAdjustments']) assert.deepEqual(bootstrap.data[key], [], `${rol}: ${key}`);
      assert.equal('riskSummary' in bootstrap.data, false);
      for (const ticket of [branchOther, elseOther]) {
        assert.equal((await requestJson(`/api/tickets/${ticket.id}`, { token: session.token })).response.status, 404);
      }
      assert.equal((await requestJson('/api/activos', { token: session.token })).response.status, 403);
      assert.equal((await requestJson('/api/auditoria', { token: session.token })).response.status, 403);
    }
  });
});

test('usuarios gerente: sucursal activa obligatoria y cambio de sucursal revoca sesiones', { concurrency: false }, async () => {
  await withManagerFixture(async ({ manager, password }) => {
    const admin = await login(ADMIN_USER.username, ADMIN_PASSWORD);
    const body = { nombre: 'Nueva gerente', username: 'gerente.nueva', password, rol: 'gerente', cargo: CARGO_CATALOG[0] };
    for (const sucursal of [undefined, '', null, 'MI11', 'NOEXISTE']) {
      const created = await requestJson('/api/users', { method: 'POST', token: admin.token, body: { ...body, sucursal } });
      assert.equal(created.response.status, 400);
      assert.equal(created.data.error, 'Un gerente necesita una sucursal activa.');
      const edited = await requestJson(`/api/users/${manager.id}`, { method: 'PATCH', token: admin.token, body: { sucursal: sucursal === undefined ? '' : sucursal } });
      assert.equal(edited.response.status, 400);
      assert.equal(edited.data.error, 'Un gerente necesita una sucursal activa.');
    }
    const promote = await requestJson(`/api/users/${REQUESTER_USER.id}`, { method: 'PATCH', token: admin.token, body: { rol: 'gerente', sucursal: '' } });
    assert.equal(promote.response.status, 400);
    const created = await requestJson('/api/users', { method: 'POST', token: admin.token, body: { ...body, sucursal: ' tj01 ' } });
    assert.equal(created.response.status, 201, JSON.stringify(created.data));
    assert.equal(created.data.sucursal, 'TJ01');
    const session = await login(manager.username, password);
    const before = (await readPersistedDb()).users.find((user) => user.id === manager.id);
    const unchanged = await requestJson(`/api/users/${manager.id}`, { method: 'PATCH', token: admin.token, body: { sucursal: 'TJ01' } });
    assert.equal(unchanged.response.status, 200);
    assert.equal((await requestJson('/api/auth/me', { token: session.token })).response.status, 200);
    const moved = await requestJson(`/api/users/${manager.id}`, { method: 'PATCH', token: admin.token, body: { sucursal: 'MG11' } });
    assert.equal(moved.response.status, 200);
    assert.equal((await readPersistedDb()).users.find((user) => user.id === manager.id).authVersion, before.authVersion + 1);
    assert.equal((await requestJson('/api/auth/me', { token: session.token })).response.status, 401);
    const fresh = await login(manager.username, password);
    assert.equal(fresh.user.sucursal, 'MG11');
    const demoted = await requestJson(`/api/users/${manager.id}`, { method: 'PATCH', token: admin.token, body: { rol: 'solicitante' } });
    assert.equal(demoted.response.status, 200);
    assert.equal((await requestJson('/api/auth/me', { token: fresh.token })).response.status, 401);
  });
});

test('usuarios gerente: si su sucursal se desactiva después, el admin puede editarlo y desactivarlo', { concurrency: false }, async () => {
  await withManagerFixture(async ({ manager }) => {
    const admin = await login(ADMIN_USER.username, ADMIN_PASSWORD);
    const { catalogos } = (await requestJson('/api/bootstrap', { token: admin.token })).data;
    const branch = (await readPersistedDb()).users.find((user) => user.id === manager.id).sucursal;
    const off = await requestJson('/api/catalogos', { method: 'PATCH', token: admin.token,
      body: { sucursales: catalogos.sucursales.map((item) => (item.code === branch ? { ...item, activo: false } : item)) } });
    assert.equal(off.response.status, 200, JSON.stringify(off.data));
    const patch = (id, body) => requestJson(`/api/users/${id}`, { method: 'PATCH', token: admin.token, body });
    assert.equal((await patch(manager.id, { email: 'gerente@example.test', sucursal: branch })).response.status, 200);
    assert.equal((await patch(manager.id, { activo: false })).response.status, 200);
    const reactivate = await patch(manager.id, { activo: true });
    assert.equal(reactivate.response.status, 400);
    assert.equal(reactivate.data.error, 'Un gerente necesita una sucursal activa.');
    assert.equal((await patch(REQUESTER_USER.id, { rol: 'gerente', sucursal: branch })).response.status, 400);
    assert.equal((await patch(manager.id, { sucursal: '' })).response.status, 400);
  });
});

const LEGACY_USERNAME_ERROR = 'Ese nombre de usuario aparece en tickets antiguos sin dueño identificado. Elige otro.';

async function withLegacyOwnershipFixture(run) {
  await withManagerFixture(async (managerFixture) => {
    const db = await readPersistedDb();
    const password = 'Legacy.Ownership.123';
    const owner = { id: ++db.meta.nextId, nombre: 'Solicitante Legacy', username: 'legacy.owner.13', rol: 'solicitante',
      activo: true, departamento: CARGO_CATALOG[0], passwordHash: createUserPasswordHash(password), authVersion: 1 };
    const other = { ...owner, id: ++db.meta.nextId, nombre: 'Otro Solicitante Legacy', username: 'legacy.other.13' };
    db.users.push(owner, other);
    const template = buildFixtureDb().tickets[0];
    const makeLegacy = (username, overrides = {}) => ({ ...structuredClone(template), id: ++db.meta.nextId,
      requesterUserId: null, solicitadoPorId: null, solicitadoPorUsername: username, ...overrides });
    const own = makeLegacy(` ${owner.username.toUpperCase()} `, { solicitadoPor: owner.nombre });
    const ownClosed = makeLegacy(owner.username, { solicitadoPor: owner.nombre, estado: 'Cerrado' });
    const managerOwn = makeLegacy(managerFixture.manager.username, { solicitadoPor: managerFixture.manager.nombre, sucursal: 'MG11' });
    const orphan = makeLegacy('legacy.orphan.13', { solicitadoPor: owner.nombre });
    const invalidId = makeLegacy('legacy.decimal.13', { requesterUserId: 77.5, solicitadoPorId: 77.5 });
    const identified = makeLegacy(owner.username, { requesterUserId: other.id, solicitadoPorId: other.id });
    const assignment = makeLegacy(ADMIN_USER.username, { requesterUserId: ADMIN_USER.id, solicitadoPorId: ADMIN_USER.id,
      estado: 'Cerrado', asignadoAId: owner.id, asignadoA: owner.nombre });
    db.tickets.push(own, ownClosed, managerOwn, orphan, invalidId, identified, assignment);
    await writeFile(dbFilePath, JSON.stringify(db), 'utf8');
    const admin = await login(ADMIN_USER.username, ADMIN_PASSWORD);
    // Persiste la forma normalizada antes de tomar fotos de fechas e historial.
    const normalized = await requestJson(`/api/users/${owner.id}`, { method: 'PATCH', token: admin.token,
      body: { email: 'legacy.owner@example.test' } });
    assert.equal(normalized.response.status, 200, JSON.stringify(normalized.data));
    await run({ ...managerFixture, owner, other, password, managerPassword: managerFixture.password, admin,
      own, ownClosed, managerOwn, orphan, invalidId, identified, assignment });
  });
}

test('legacy #13: el solicitante ve, abre y cancela su ticket con ids null; otro solicitante no accede', { concurrency: false }, async () => {
  await withLegacyOwnershipFixture(async ({ owner, other, password, own, identified }) => {
    const mine = await login(owner.username, password);
    const theirs = await login(other.username, password);
    const bootstrap = await requestJson('/api/bootstrap', { token: mine.token });
    assert.ok(bootstrap.data.tickets.some((ticket) => ticket.id === own.id));
    assert.equal(bootstrap.data.tickets.some((ticket) => ticket.id === identified.id), false, 'el id ajeno prevalece sobre el username');
    assert.equal((await requestJson(`/api/tickets/${own.id}`, { token: mine.token })).response.status, 200);
    const otherBootstrap = await requestJson('/api/bootstrap', { token: theirs.token });
    assert.equal(otherBootstrap.data.tickets.some((ticket) => ticket.id === own.id), false);
    assert.equal((await requestJson(`/api/tickets/${own.id}`, { token: theirs.token })).response.status, 404);
    const before = (await readPersistedDb()).tickets.find((ticket) => ticket.id === own.id);
    const denied = await requestJson(`/api/tickets/${own.id}/retention`, { method: 'POST', token: theirs.token,
      body: { accion: 'cancelar', motivo: 'No soy el dueño' } });
    assert.equal(denied.response.status, 403);
    assert.deepEqual((await readPersistedDb()).tickets.find((ticket) => ticket.id === own.id), before);
    const cancelled = await requestJson(`/api/tickets/${own.id}/retention`, { method: 'POST', token: mine.token,
      body: { accion: 'cancelar', motivo: 'Reporte duplicado' } });
    assert.equal(cancelled.response.status, 200);
    assert.equal(cancelled.data.estado, 'Cancelado');
  });
});

test('legacy #13: gerente cancela el propio sin id, incluso fuera de su sucursal, pero no el ajeno de su sucursal', { concurrency: false }, async () => {
  await withLegacyOwnershipFixture(async ({ manager, managerPassword, managerOwn, own }) => {
    const session = await login(manager.username, managerPassword);
    assert.equal((await requestJson(`/api/tickets/${own.id}`, { token: session.token })).response.status, 200);
    const denied = await requestJson(`/api/tickets/${own.id}/retention`, { method: 'POST', token: session.token,
      body: { accion: 'cancelar', motivo: 'No soy el dueño' } });
    assert.equal(denied.response.status, 403);
    const cancelled = await requestJson(`/api/tickets/${managerOwn.id}/retention`, { method: 'POST', token: session.token,
      body: { accion: 'cancelar', motivo: 'Reporte propio duplicado' } });
    assert.equal(cancelled.response.status, 200);
  });
});

test('legacy #13: renombrar vincula los antiguos al id sin alterar historia; reutilizar el username no hereda expedientes', { concurrency: false }, async () => {
  await withLegacyOwnershipFixture(async ({ owner, other, password, admin, own, ownClosed, identified, assignment }) => {
    const oldSession = await login(owner.username, password);
    const before = await readPersistedDb();
    const nextUsername = 'legacy.renamed.13';
    const edited = await requestJson(`/api/users/${owner.id}`, { method: 'PATCH', token: admin.token,
      body: { username: nextUsername, nombre: `${owner.nombre} Nuevo` } });
    assert.equal(edited.response.status, 200, JSON.stringify(edited.data));
    assert.equal((await requestJson('/api/auth/me', { token: oldSession.token })).response.status, 401);
    const after = await readPersistedDb();
    for (const { id } of [own, ownClosed]) {
      const oldTicket = before.tickets.find((ticket) => ticket.id === id);
      const ticket = after.tickets.find((ticket) => ticket.id === id);
      assert.deepEqual(ticket, { ...oldTicket, requesterUserId: owner.id, solicitadoPorId: owner.id });
    }
    assert.deepEqual(after.tickets.find((ticket) => ticket.id === identified.id), before.tickets.find((ticket) => ticket.id === identified.id));
    assert.equal(after.tickets.find((ticket) => ticket.id === assignment.id).asignadoA, `${owner.nombre} Nuevo`);
    const audit = after.auditoria.find((entry) => entry.accion === 'Edición Usuario' && entry.entidadId === owner.id);
    assert.deepEqual(audit.meta, { legacyTicketsLinked: 2, ticketAssignmentsRenamed: 1 });
    const fresh = await login(nextUsername, password);
    const bootstrap = await requestJson('/api/bootstrap', { token: fresh.token });
    for (const { id } of [own, ownClosed]) assert.ok(bootstrap.data.tickets.some((ticket) => ticket.id === id));
    assert.equal((await requestJson(`/api/tickets/${own.id}`, { token: fresh.token })).response.status, 200);
    const reused = await requestJson('/api/users', { method: 'POST', token: admin.token,
      body: { nombre: 'Nuevo usuario del nombre anterior', username: owner.username, password, rol: 'solicitante', cargo: CARGO_CATALOG[0] } });
    assert.equal(reused.response.status, 201, JSON.stringify(reused.data));
    assert.notEqual(reused.data.id, owner.id);
    assert.notEqual(reused.data.id, other.id);
    const nextOwner = await login(owner.username, password);
    const noInheritance = await requestJson('/api/bootstrap', { token: nextOwner.token });
    assert.deepEqual(noInheritance.data.tickets, []);
    assert.equal((await requestJson(`/api/tickets/${own.id}`, { token: nextOwner.token })).response.status, 404);
  });
});

test('legacy #13: rechaza nombres reservados en alta y cambio, prioriza DUPLICATE y no guarda nada ante errores', { concurrency: false }, async () => {
  await withLegacyOwnershipFixture(async ({ owner, other, password, admin, orphan, invalidId }) => {
    const create = (username) => requestJson('/api/users', { method: 'POST', token: admin.token,
      body: { nombre: 'Cuenta nueva', username, password, rol: 'solicitante', cargo: CARGO_CATALOG[0] } });
    const change = (username) => requestJson(`/api/users/${other.id}`, { method: 'PATCH', token: admin.token,
      body: { username, nombre: 'No se debe guardar' } });
    for (const operation of [create, change]) {
      const bytes = await readFile(dbFilePath, 'utf8');
      for (const ticket of [orphan, invalidId]) {
        const reserved = await operation(` ${ticket.solicitadoPorUsername.toUpperCase()} `);
        assert.equal(reserved.response.status, 409);
        assert.equal(reserved.data.error, LEGACY_USERNAME_ERROR);
        assert.equal(await readFile(dbFilePath, 'utf8'), bytes, 'no modifica documento ni auditoría');
      }
      const duplicate = await operation(owner.username);
      assert.equal(duplicate.response.status, 409);
      assert.equal(duplicate.data.error, 'El usuario ya existe.');
      assert.equal(await readFile(dbFilePath, 'utf8'), bytes);
    }
    const bytes = await readFile(dbFilePath, 'utf8');
    const invalid = await requestJson(`/api/users/${owner.id}`, { method: 'PATCH', token: admin.token,
      body: { username: 'legacy.validname.13', sucursal: 'NOEXISTE' } });
    assert.equal(invalid.response.status, 400);
    assert.equal(await readFile(dbFilePath, 'utf8'), bytes, 'no vincula antes de terminar la validación');
  });
});

test('legacy #13: reenviar el username actual con otro campo guarda sin vincular ni rechazar sus tickets antiguos', { concurrency: false }, async () => {
  await withLegacyOwnershipFixture(async ({ owner, admin, own }) => {
    const updated = await requestJson(`/api/users/${owner.id}`, { method: 'PATCH', token: admin.token,
      body: { username: ` ${owner.username.toUpperCase()} `, email: 'cambio.legacy@example.test' } });
    assert.equal(updated.response.status, 200);
    assert.equal(updated.data.email, 'cambio.legacy@example.test');
    const db = await readPersistedDb();
    const ticket = db.tickets.find((ticket) => ticket.id === own.id);
    assert.equal(ticket.requesterUserId, null);
    assert.equal(ticket.solicitadoPorId, null);
    const audit = db.auditoria.find((entry) => entry.accion === 'Edición Usuario' && entry.entidadId === owner.id);
    assert.equal(Object.hasOwn(audit.meta || {}, 'legacyTicketsLinked'), false);
  });
});

test('días no laborables #14: API estricta, preservación y los cuatro compromisos SLA usan el catálogo del mismo estado', { concurrency: false }, async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'mesa-it-days-'));
  const previousRuntime = serverRuntime;
  const previousDbFile = dbFilePath;
  let runtime;
  try {
    const clockPath = path.join(dir, 'clock.mjs');
    await writeFile(clockPath, `const OriginalDate = Date;
      const now = OriginalDate.parse('2026-12-24T21:00:00.000Z');
      globalThis.Date = class extends OriginalDate {
        constructor(...args) { if (args.length) super(...args); else super(now); }
        static now() { return now; }
      };`, 'utf8');
    dbFilePath = path.join(dir, 'db.json');
    await writeFile(dbFilePath, JSON.stringify(buildFixtureDb()), 'utf8');
    runtime = await startTestServer(dbFilePath, path.join(dir, 'attachments'), {
      execArgv: ['--import', pathToFileURL(clockPath).href],
      extraEnv: { SLA_TIMEZONE: 'America/Mexico_City', SLA_HOLIDAYS: '2026-12-31', SLA_POLICY_VERSION: '', SLA_WATCH_ENABLE: 'false' },
    });
    serverRuntime = runtime;
    const admin = await login(ADMIN_USER.username, ADMIN_PASSWORD);
    const days = [{ fecha: '2026-12-25', nombre: 'Navidad' }];
    const patch = (body, token = admin.token) => requestJson('/api/catalogos', { method: 'PATCH', token, body });
    assert.equal((await requestJson('/api/bootstrap', { token: admin.token })).data.catalogos.diasNoLaborables.length, 0);
    // Normaliza la semilla antes de comparar el documento completo tras rechazos.
    assert.equal((await patch({ diasNoLaborables: [] })).response.status, 200);
    for (const invalid of [null, {}, 'x', [null], [{ fecha: '2026-02-31', nombre: 'Fecha inválida' }],
      [{ fecha: '2026-02-29', nombre: 'No bisiesto' }], [{ fecha: '2026-12-25', nombre: '' }],
      [{ fecha: '2026-12-25', nombre: 'a'.repeat(81) }], [...days, ...days], Array.from({ length: 201 }, () => days[0])]) {
      const before = await readFile(dbFilePath, 'utf8');
      const rejected = await patch({ diasNoLaborables: invalid });
      assert.equal(rejected.response.status, 400, JSON.stringify(rejected.data));
      assert.ok(rejected.data.error);
      assert.equal(await readFile(dbFilePath, 'utf8'), before);
    }
    const beforeTickets = (await readPersistedDb()).tickets;
    const saved = await patch({ diasNoLaborables: days });
    assert.equal(saved.response.status, 200);
    assert.deepEqual(saved.data.diasNoLaborables, days);
    assert.deepEqual((await readPersistedDb()).tickets, beforeTickets, 'no recalcula expedientes existentes');
    const addedAudit = (await readPersistedDb()).auditoria.find((entry) => entry.accion === 'Catálogos Actualizados');
    assert.deepEqual(addedAudit.meta.diasNoLaborables, { agregadas: ['2026-12-25'], quitadas: [] });
    for (const key of ['sucursales', 'cargos', 'roles', 'areas', 'categorias']) {
      const changed = await patch({ [key]: saved.data[key] });
      assert.equal(changed.response.status, 200, key);
      assert.deepEqual(changed.data.diasNoLaborables, days, key);
    }
    const retail = await requestJson('/api/catalogos/clasificacion/retail', { method: 'POST', token: admin.token });
    assert.equal(retail.response.status, 200);
    assert.deepEqual(retail.data.catalogos.diasNoLaborables, days);
    for (const [user, password] of [[TECH_USER, TECH_PASSWORD], [READONLY_USER, READONLY_PASSWORD], [REQUESTER_USER, REQUESTER_PASSWORD]]) {
      const session = await login(user.username, password);
      assert.equal((await patch({ diasNoLaborables: [] }, session.token)).response.status, 403, user.rol);
    }
    const manager = await requestJson('/api/users', { method: 'POST', token: admin.token, body: {
      nombre: 'Gerente Fechas', username: 'gerente.fechas', password: 'Gerente.Fechas.123', rol: 'gerente', sucursal: 'TJ01', cargo: CARGO_CATALOG[0],
    } });
    assert.equal(manager.response.status, 201);
    const managerSession = await login('gerente.fechas', 'Gerente.Fechas.123');
    assert.equal((await patch({ diasNoLaborables: [] }, managerSession.token)).response.status, 403);
    const body = { tipoSolicitud: 'SOLICITUD_SERVICIO', descripcion: 'Servicio durante Navidad', sucursal: 'TJ01', prioridad: 'ALTA', atencionTipo: 'REMOTO' };
    const created = await requestJson('/api/tickets', { method: 'POST', token: admin.token, body });
    assert.equal(created.response.status, 201, JSON.stringify(created.data));
    assert.equal(created.data.fechaLimite, '2026-12-28T17:00:00.000Z');
    assert.deepEqual(created.data.slaActual.calendario.feriados, ['2026-12-25', '2026-12-31']);
    const historical = await requestJson('/api/tickets/historical', { method: 'POST', token: admin.token,
      body: { ...body, estado: 'Abierto', fechaCreacion: '2026-12-24T21:00:00.000Z' } });
    assert.equal(historical.response.status, 201, JSON.stringify(historical.data));
    assert.equal(historical.data.fechaLimite, created.data.fechaLimite);
    const atCreation = (await readPersistedDb()).tickets;
    assert.equal((await patch({ diasNoLaborables: [] })).response.status, 200);
    assert.deepEqual((await readPersistedDb()).tickets, atCreation);
    const removedAudit = (await readPersistedDb()).auditoria.find((entry) => entry.accion === 'Catálogos Actualizados');
    assert.deepEqual(removedAudit.meta.diasNoLaborables, { agregadas: [], quitadas: ['2026-12-25'] });
    await requestJson(`/api/tickets/${created.data.id}`, { method: 'PATCH', token: admin.token, body: { prioridad: 'MEDIA' } });
    const changed = await requestJson(`/api/tickets/${created.data.id}`, { method: 'PATCH', token: admin.token, body: { prioridad: 'ALTA' } });
    assert.equal(changed.response.status, 200);
    assert.equal(changed.data.fechaLimite, '2026-12-25T20:00:00.000Z');
    assert.deepEqual(changed.data.slaActual.calendario.feriados, ['2026-12-31']);
    const reprioritize = await requestJson('/api/tickets', { method: 'POST', token: admin.token, body: { ...body, prioridad: 'MEDIA' } });
    assert.equal(reprioritize.response.status, 201);
    await patch({ diasNoLaborables: days });
    const withDays = await requestJson(`/api/tickets/${reprioritize.data.id}`, { method: 'PATCH', token: admin.token, body: { prioridad: 'ALTA' } });
    assert.equal(withDays.response.status, 200);
    assert.equal(withDays.data.fechaLimite, '2026-12-28T17:00:00.000Z');
    assert.deepEqual(withDays.data.slaActual.calendario.feriados, ['2026-12-25', '2026-12-31']);
    await requestJson(`/api/tickets/${created.data.id}`, { method: 'PATCH', token: admin.token, body: { estado: 'En Proceso' } });
    const resolved = await requestJson(`/api/tickets/${created.data.id}/resolve`, { method: 'PATCH', token: admin.token, body: { solucionAplicada: 'Prueba terminada' } });
    assert.equal(resolved.response.status, 200, JSON.stringify(resolved.data));
    await patch({ diasNoLaborables: days });
    const reopened = await requestJson(`/api/tickets/${created.data.id}`, { method: 'PATCH', token: admin.token,
      body: { estado: 'Abierto', motivoReapertura: 'Validar calendario de reapertura' } });
    assert.equal(reopened.response.status, 200, JSON.stringify(reopened.data));
    assert.equal(reopened.data.fechaLimite, '2026-12-28T17:00:00.000Z');
    assert.deepEqual(reopened.data.slaActual.calendario.feriados, ['2026-12-25', '2026-12-31']);
  } finally {
    await stopTestServer(runtime?.child);
    serverRuntime = previousRuntime;
    dbFilePath = previousDbFile;
    await rm(dir, { recursive: true, force: true });
  }
});

test('días no laborables #14b: login y bootstrap toleran datos dañados; PATCH sigue estricto y el aviso no se repite', { concurrency: false }, async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'mesa-it-damaged-days-'));
  const previousRuntime = serverRuntime;
  const previousDbFile = dbFilePath;
  const valid = [{ fecha: '2026-01-01', nombre: 'Año nuevo' }, { fecha: '2026-12-25', nombre: 'Navidad' }];
  const mixed = [null, { fecha: '2026-02-31', nombre: 'CONTENIDO_PRIVADO_NO_LOG' },
    { fecha: '2026-01-02', nombre: ' ' }, { fecha: '2026-01-03', nombre: 'x'.repeat(81) },
    valid[1], { fecha: '2026-12-25', nombre: 'Duplicada' }, valid[0]];
  try {
    for (const [index, stored] of [mixed, null].entries()) {
      let runtime;
      try {
        dbFilePath = path.join(dir, 'db-' + index + '.json');
        const fixture = buildFixtureDb();
        fixture.catalogos.diasNoLaborables = stored;
        await writeFile(dbFilePath, JSON.stringify(fixture), 'utf8');
        runtime = await startTestServer(dbFilePath, path.join(dir, 'attachments-' + index), {
          extraEnv: { SLA_WATCH_ENABLE: 'false' },
        });
        serverRuntime = runtime;
        const session = await login(ADMIN_USER.username, ADMIN_PASSWORD);
        const expected = stored === null ? [] : valid;
        for (let read = 0; read < 3; read += 1) {
          // Vuelve a dejar el valor dañado para probar lecturas repetidas aunque login lo normalice al escribir.
          const current = await readPersistedDb();
          current.catalogos.diasNoLaborables = stored;
          await writeFile(dbFilePath, JSON.stringify(current), 'utf8');
          const bootstrap = await requestJson('/api/bootstrap', { token: session.token });
          assert.equal(bootstrap.response.status, 200);
          assert.deepEqual(bootstrap.data.catalogos.diasNoLaborables, expected);
        }
        for (const invalid of [mixed, null, {}, 'texto', [...valid, valid[0]], Array.from({ length: 201 }, () => valid[0])]) {
          const before = await readFile(dbFilePath, 'utf8');
          const rejected = await requestJson('/api/catalogos', { method: 'PATCH', token: session.token,
            body: { diasNoLaborables: invalid } });
          assert.equal(rejected.response.status, 400);
          assert.equal(await readFile(dbFilePath, 'utf8'), before);
        }
        const warnings = runtime.getLogs().split('\n').filter((line) => line.includes('[dias-no-laborables]'));
        assert.equal(warnings.length, 1, 'una advertencia por proceso, no en cada lectura');
        assert.equal(warnings[0].trim(), '[dias-no-laborables] Entradas omitidas al leer: ' + (stored === null ? 1 : 5) + '.');
        assert.equal(runtime.getLogs().includes('CONTENIDO_PRIVADO_NO_LOG'), false);
      } finally {
        await stopTestServer(runtime?.child);
      }
    }
  } finally {
    serverRuntime = previousRuntime;
    dbFilePath = previousDbFile;
    await rm(dir, { recursive: true, force: true });
  }
});
