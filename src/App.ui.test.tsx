import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { beforeEach, describe, expect, test, vi } from 'vitest';

import App from './App';
import { useAppStore } from './store/useAppStore';
import { readStoredSession } from './utils/app';
import { compressImage } from './utils/imageCompression';
import { RETAIL_TICKET_AREAS, RETAIL_TICKET_CATEGORIES } from '../shared/ticket-classification.js';

vi.mock('./utils/imageCompression', async (importOriginal) => ({
  ...await importOriginal<typeof import('./utils/imageCompression')>(),
  compressImage: vi.fn(),
}));

const ADMIN_USER = {
  id: 501,
  nombre: 'Admin Integracion',
  username: 'admin.integration',
  rol: 'admin',
  departamento: 'IT',
};

const REQUESTER_USER = {
  id: 601,
  nombre: 'Solicitante Integracion',
  username: 'solicitante.integration',
  rol: 'solicitante' as const,
  departamento: 'VENTAS',
};

const CONSULTA_USER = {
  id: 701,
  nombre: 'Consulta Integracion',
  username: 'consulta.integration',
  rol: 'consulta',
  departamento: 'OPERACIONES',
};

const TICKET_STATES = ['Abierto', 'En Proceso', 'En Espera', 'Resuelto', 'Cerrado'];

const BASE_CATALOGS = {
  // Fixture pequeño y estable: los defaults retail se prueban de forma explícita.
  areas: [
    { id: 'AREA_CAJAS', nombre: 'Línea de cajas', activo: true },
    { id: 'AREA_GERENCIA', nombre: 'Gerencia', activo: true },
  ],
  categorias: [
    { id: 'CAT_POS', areaId: 'AREA_CAJAS', nombre: 'Punto de venta', activo: true },
    { id: 'CAT_PERIFERICOS', areaId: 'AREA_CAJAS', nombre: 'Periféricos de caja', activo: true },
    { id: 'CAT_REPORTES', areaId: 'AREA_GERENCIA', nombre: 'Reportes e indicadores', activo: true },
  ],
  sucursales: [
    { code: 'TJ01', name: 'Sucursal Norte', activo: true },
  ],
  cargos: ['Coordinador de Sistemas', 'Auxiliar de Sistemas'],
  roles: [
    { value: 'admin', label: 'Administrador', permissions: 'Acceso total', activo: true },
    { value: 'tecnico', label: 'Técnico', permissions: 'Operación IT + tickets', activo: true },
    { value: 'consulta', label: 'Consulta', permissions: 'Solo consulta', activo: true },
    { value: 'solicitante', label: 'Solicitante', permissions: 'Crear y dar seguimiento a tickets', activo: true },
  ],
};

function createJsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json',
    },
  });
}

function getRequestUrl(input: string | URL | Request): string {
  if (input instanceof Request) return input.url;
  return String(input);
}

function getRequestPath(input: string | URL | Request): string {
  return new URL(getRequestUrl(input), 'http://localhost').pathname;
}

function installFetchMock(routes: Array<{
  method: string;
  path: string;
  response: unknown | ((input: string | URL | Request, init?: RequestInit) => unknown);
  status?: number;
}>) {
  const fetchMock = vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
    const method = String(init?.method || 'GET').toUpperCase();
    const path = getRequestPath(input);
    const match = routes.find((route) => route.method === method && route.path === path);

    if (!match) {
      throw new Error(`Solicitud inesperada en pruebas UI: ${method} ${path}`);
    }

    const body = typeof match.response === 'function'
      ? await match.response(input, init)
      : match.response;

    if (body instanceof Response) return body;
    return createJsonResponse(body, match.status);
  });

  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

function buildAdminBootstrap() {
  return {
    activos: [
      {
        id: 1,
        tag: 'POS-001',
        tipo: 'POS',
        marca: 'IBM',
        ubicacion: 'Caja 1',
        estado: 'Operativo',
        responsable: 'Caja Norte',
        departamento: 'TJ01',
      },
      {
        id: 2,
        tag: 'BAS-010',
        tipo: 'Báscula',
        marca: 'Datalogic',
        ubicacion: 'Frutas',
        estado: 'Falla',
        responsable: 'Frutas',
        departamento: 'TJ01',
      },
    ],
    insumos: [],
    tickets: [
      {
        id: 701,
        activoTag: 'POS-001',
        descripcion: 'Impresora fiscal desconectada',
        sucursal: 'TJ01',
        prioridad: 'MEDIA',
        estado: 'Abierto',
        atencionTipo: 'REMOTO',
        fecha: '2026-03-29 09:00',
        fechaCreacion: '2026-03-29T09:00:00.000Z',
        fechaLimite: '2026-03-30T09:00:00.000Z',
        solicitadoPor: REQUESTER_USER.nombre,
        solicitadoPorId: REQUESTER_USER.id,
        solicitadoPorUsername: REQUESTER_USER.username,
        departamento: REQUESTER_USER.departamento,
        historialCount: 1,
        attachmentCount: 0,
        ultimoComentario: 'Generado en pruebas UI',
      },
      {
        id: 702,
        activoTag: 'BAS-010',
        descripcion: 'Báscula sin comunicación con caja',
        sucursal: 'TJ01',
        prioridad: 'ALTA',
        estado: 'En Proceso',
        atencionTipo: 'PRESENCIAL',
        fecha: '2026-03-30 12:00',
        fechaCreacion: '2026-03-30T12:00:00.000Z',
        fechaLimite: '2026-03-30T20:00:00.000Z',
        asignadoA: 'Técnico Integración',
        solicitadoPor: ADMIN_USER.nombre,
        solicitadoPorId: ADMIN_USER.id,
        solicitadoPorUsername: ADMIN_USER.username,
        departamento: ADMIN_USER.departamento,
        historialCount: 1,
        attachmentCount: 0,
        ultimoComentario: 'Generado en pruebas UI',
      },
    ],
    auditoria: [],
    users: [
      { ...ADMIN_USER, activo: true },
      {
        id: 502,
        nombre: 'Técnico Integración',
        username: 'tecnico.integration',
        rol: 'tecnico',
        departamento: 'IT',
        activo: true,
      },
      { ...CONSULTA_USER, activo: true },
      { ...REQUESTER_USER, activo: true },
    ],
    catalogos: BASE_CATALOGS,
    ticketStates: TICKET_STATES,
  };
}

function buildRequesterBootstrap() {
  return {
    activos: [],
    insumos: [],
    tickets: [
      {
        id: 801,
        activoTag: 'POS-001',
        descripcion: 'Terminal sin conexión al servidor',
        sucursal: 'TJ01',
        prioridad: 'MEDIA',
        estado: 'Abierto',
        atencionTipo: 'REMOTO',
        fecha: '2026-03-30 08:30',
        fechaCreacion: '2026-03-30T08:30:00.000Z',
        fechaLimite: '2026-03-31T08:30:00.000Z',
        solicitadoPor: REQUESTER_USER.nombre,
        solicitadoPorId: REQUESTER_USER.id,
        solicitadoPorUsername: REQUESTER_USER.username,
        departamento: REQUESTER_USER.departamento,
        historialCount: 1,
        attachmentCount: 0,
        ultimoComentario: 'Generado en pruebas UI',
      },
    ],
    auditoria: [],
    users: [],
    catalogos: BASE_CATALOGS,
    ticketStates: TICKET_STATES,
  };
}

function resetUiState() {
  window.localStorage.clear();
  window.sessionStorage.clear();
  document.documentElement.className = '';
  document.documentElement.removeAttribute('data-theme');
  useAppStore.setState({
    sessionUser: null,
    itamAvailable: false,
    theme: 'light',
    sidebarOpen: false,
    toast: null,
    activos: [],
    insumos: [],
    tickets: [],
    users: [],
    auditoria: [],
    isSyncing: false,
    backendConnected: false,
    lastSync: null,
  });
}

function fillLoginForm(username: string, password: string) {
  fireEvent.change(screen.getByPlaceholderText('admin'), {
    target: { value: username },
  });
  fireEvent.change(screen.getByPlaceholderText('Ingresa tu contraseña'), {
    target: { value: password },
  });
  fireEvent.click(screen.getByRole('button', { name: /Iniciar Sesi[oó]n/i }));
}

function RouteLocation() {
  return <output data-testid="current-path">{useLocation().pathname}</output>;
}

function renderApp(initialPath = '/') {
  return render(
    <MemoryRouter initialEntries={[initialPath]}>
      <RouteLocation />
      <App />
    </MemoryRouter>,
  );
}

describe('App UI flow', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    resetUiState();
    vi.mocked(compressImage).mockResolvedValue(new Blob(['jpeg'], { type: 'image/jpeg' }));
  });

  test('login expone errores persistentes y enfocados, conserva credenciales y no solicita con campos vacíos', async () => {
    const fetchMock = installFetchMock([{ method: 'POST', path: '/api/auth/login', status: 503, response: { error: 'Servicio temporalmente no disponible' } }]);
    renderApp();
    fireEvent.click(screen.getByRole('button', { name: 'Iniciar sesión' }));
    await screen.findByText('No se pudo iniciar sesión');
    expect(document.activeElement?.id).toBe('login-error');
    expect(screen.getByLabelText('Usuario').getAttribute('aria-invalid')).toBe('true');
    expect(fetchMock).not.toHaveBeenCalled();
    fillLoginForm('demo.user', 'demo-password');
    await screen.findByText('Servicio temporalmente no disponible');
    await waitFor(() => expect(document.activeElement?.id).toBe('login-error'));
    expect((screen.getByLabelText('Usuario') as HTMLInputElement).value).toBe('demo.user');
    expect((screen.getByLabelText('Contraseña') as HTMLInputElement).value).toBe('demo-password');
  });

  test.each(['/dashboard', '/tickets', '/inventory'])('carga inicial y reintento coherentes en %s', async (path) => {
    const user = { ...ADMIN_USER, rol: 'admin' as const };
    useAppStore.getState().setStoredSession({ user, token: 'shared-feedback-token', loggedAt: new Date().toISOString() });
    let release!: () => void;
    const gate = new Promise<void>((resolve) => { release = resolve; });
    let attempts = 0;
    installFetchMock([
      { method: 'GET', path: '/api/auth/me', response: { user } },
      { method: 'GET', path: '/api/bootstrap', response: async () => {
        attempts += 1;
        if (attempts === 1) { await gate; return createJsonResponse({ error: 'Sin conexión' }, 503); }
        return buildAdminBootstrap();
      } },
    ]);
    renderApp(path);
    expect(within(screen.getByRole('main')).getByRole('status').textContent).toContain('Cargando datos');
    expect(screen.queryByText('Aún no hay activos')).toBeNull();
    expect(screen.queryByText('Aún no hay tickets')).toBeNull();
    expect(screen.queryByRole('heading', { name: 'Prioridades de atención' })).toBeNull();
    await act(async () => { release(); });
    await screen.findByText('No se pudieron cargar los datos');
    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }));
    await screen.findByRole('heading', { name: path === '/dashboard' ? 'Prioridades de atención' : path === '/tickets' ? 'Tickets IT' : 'Activos IT' }, { timeout: 5000 });
    expect(attempts).toBe(2);
    expect(useAppStore.getState().tickets).toHaveLength(2);
  });

  test('fallo al actualizar mantiene los datos visibles y permite recuperarse', async () => {
    const user = { ...ADMIN_USER, rol: 'admin' as const };
    useAppStore.getState().setStoredSession({ user, token: 'retained-feedback-token', loggedAt: new Date().toISOString() });
    let fail = false;
    installFetchMock([
      { method: 'GET', path: '/api/auth/me', response: { user } },
      { method: 'GET', path: '/api/bootstrap', response: () => fail ? createJsonResponse({ error: 'Sin conexión' }, 503) : buildAdminBootstrap() },
    ]);
    renderApp('/tickets');
    await screen.findByRole('heading', { name: 'Tickets IT' });
    fail = true;
    await act(async () => { await useAppStore.getState().refreshAppData?.({ force: true }); });
    await screen.findByText('No se pudieron actualizar los datos');
    expect(screen.getByRole('heading', { name: 'Tickets IT' })).toBeTruthy();
    expect(useAppStore.getState().tickets).toHaveLength(2);
    fail = false;
    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }));
    await waitFor(() => expect(screen.queryByText('No se pudieron actualizar los datos')).toBeNull());
    await waitFor(() => expect(useAppStore.getState().backendConnected).toBe(true));
  });

  test.each([false, true])('Gestión de activos sigue la capacidad de bootstrap (%s)', async (available) => {
    // Cargar el módulo antes de medir la interacción; la suite instrumentada compila el chunk en frío.
    if (available) await import('./components/views/ItamView');
    const user = { ...ADMIN_USER, rol: 'admin' as const };
    useAppStore.getState().setStoredSession({ user, token: 'itam-ui-token', loggedAt: new Date().toISOString() });
    const entries = [
      { kind: 'category', name: 'Impresoras', site: '', id: 1 },
      { kind: 'department', name: 'Recibo', site: 'TJ01', id: 2 },
      { kind: 'location', name: 'Mostrador', site: 'TJ01', id: 3 },
      { kind: 'status', name: 'Operativo', site: '', id: 4 },
    ].map((entry) => ({ ...entry, active: true, parent_id: null }));
    const fetchMock = installFetchMock([
      { method: 'GET', path: '/api/auth/me', response: { user } },
      { method: 'GET', path: '/api/bootstrap', response: { ...buildAdminBootstrap(), itamAvailable: available } },
      { method: 'GET', path: '/api/itam/catalogs', response: { branches: BASE_CATALOGS.sucursales, entries } },
      { method: 'POST', path: '/api/itam/assets', response: (_input: string | URL | Request, init?: RequestInit) => ({
        ...JSON.parse(String(init?.body)), id: 111, code: 'SMLG-IT-000111', tag: 'IMP-00111',
        estado: 'Operativo', revision: 2, previousIdentifiers: [],
      }) },
      { method: 'GET', path: '/api/itam/assets', response: { items: [], nextCursor: null, revision: 1, canWrite: true, canManage: true } },
    ]);
    renderApp();
    await waitFor(() => expect(useAppStore.getState().backendConnected).toBe(true));
    if (available) {
      fireEvent.click(await screen.findByRole('link', { name: 'Gestión de activos' }));
      expect(await screen.findByRole('heading', { name: 'Gestión de activos' })).toBeTruthy();
      fireEvent.click(await screen.findByRole('button', { name: 'Registrar activo' }));
      const form = within(screen.getByRole('dialog', { name: 'Registrar activo' }));
      for (const [label, value] of [
        ['Sucursal', 'TJ01'], ['Categoría o subcategoría', '1'], ['Departamento', '2'],
        ['Ubicación física', '3'], ['Estado operativo', '4'],
        ['Tipo de equipo', 'IMPRESORA'], ['Marca', 'Prueba ITAM'], ['Detalle de ubicación', 'Mostrador'],
      ]) fireEvent.change(form.getByLabelText(label, { exact: true }), { target: { value } });
      fireEvent.click(form.getByRole('button', { name: 'Guardar activo' }));
      expect(await screen.findByRole('heading', { name: /SMLG-IT-000111/ })).toBeTruthy();
      const call = fetchMock.mock.calls.find(([url, init]) => getRequestPath(url) === '/api/itam/assets' && init?.method === 'POST');
      expect(JSON.parse(String(call?.[1]?.body))).toMatchObject({ sitio: 'TJ01', locationId: 3, statusId: 4, tipo: 'IMPRESORA' });
    } else {
      expect(screen.queryByRole('link', { name: 'Gestión de activos' })).toBeNull();
      expect(fetchMock.mock.calls.some(([url]) => getRequestPath(url).startsWith('/api/itam'))).toBe(false);
    }
  });

  test.each([false, true])('admin adopta retail, refresca y muestra cantidades reales del servidor (sin altas: %s)', async (noAdditions) => {
    const user = { ...ADMIN_USER, rol: 'admin' as const };
    useAppStore.getState().setStoredSession({ user, token: 'admin-retail-token', loggedAt: new Date().toISOString() });
    const bootstrap = buildAdminBootstrap();
    let applied = false;
    const catalogos = (complete: boolean) => ({
      ...BASE_CATALOGS,
      areas: (complete ? RETAIL_TICKET_AREAS : RETAIL_TICKET_AREAS.slice(0, 5)).map((area) => ({ ...area })),
      categorias: (complete ? RETAIL_TICKET_CATEGORIES : RETAIL_TICKET_CATEGORIES.slice(0, 10)).map((category) => ({ ...category })),
    });
    const fetchMock = installFetchMock([
      { method: 'GET', path: '/api/auth/me', response: { user } },
      { method: 'GET', path: '/api/bootstrap', response: () => ({ ...bootstrap, catalogos: catalogos(applied) }) },
      { method: 'POST', path: '/api/catalogos/clasificacion/retail', response: () => {
        applied = true;
        return { agregadas: noAdditions ? { areas: [], categorias: [] } : {
          areas: RETAIL_TICKET_AREAS.slice(5).map((area) => area.id),
          categorias: RETAIL_TICKET_CATEGORIES.slice(10).map((category) => category.id),
        }, catalogos: catalogos(true) };
      } },
    ]);
    renderApp('/users');
    await screen.findByText('Conectado');
    // UsersView se carga de forma diferida: espera su sección antes de buscar controles.
    const catalog = within((await screen.findByRole('heading', { name: 'Áreas y categorías' })).closest('section')!);
    const button = catalog.getByRole('button', { name: 'Agregar catálogo retail sugerido' });
    fireEvent.click(button);
    const confirmation = within(await screen.findByRole('dialog', { name: 'Agregar catálogo retail sugerido' }));
    expect(confirmation.getByText(/Se agregarán 2 áreas y 17 categorías/)).toBeTruthy();
    fireEvent.click(confirmation.getByRole('button', { name: 'Agregar' }));
    await screen.findByText(noAdditions ? 'El catálogo ya tenía todo' : 'Se agregaron 2 áreas y 17 categorías');
    expect((screen.getByRole('button', { name: 'Catálogo retail completo' }) as HTMLButtonElement).disabled).toBe(true);
    expect(useAppStore.getState().catalogos.areas).toHaveLength(7);
    expect(useAppStore.getState().catalogos.categorias).toHaveLength(27);
    expect(fetchMock.mock.calls.filter(([input, init]) => getRequestPath(input) === '/api/catalogos/clasificacion/retail' && init?.method === 'POST')).toHaveLength(1);
  });

  async function openRequesterCancellation(status = 200) {
    useAppStore.getState().setStoredSession({
      user: REQUESTER_USER, token: 'requester-cancellation-token', loggedAt: new Date().toISOString(),
    });
    const bootstrap = buildRequesterBootstrap();
    let ticket = { ...bootstrap.tickets[0], historial: [], attachments: [] };
    const requests: Array<{ path: string; body: unknown }> = [];
    installFetchMock([
      { method: 'GET', path: '/api/auth/me', response: { user: REQUESTER_USER } },
      { method: 'GET', path: '/api/bootstrap', response: () => ({ ...bootstrap, tickets: [ticket] }) },
      { method: 'GET', path: '/api/tickets/801', response: () => ticket },
      { method: 'POST', path: '/api/tickets/801/retention', response: (input: string | URL | Request, init?: RequestInit) => {
        requests.push({ path: getRequestPath(input), body: JSON.parse(String(init?.body)) });
        if (status === 403) return createJsonResponse({ error: 'Solo puedes cancelar tus tickets abiertos.' }, 403);
        ticket = { ...ticket, estado: 'Cancelado' };
        return createJsonResponse(ticket);
      } },
    ]);
    renderApp();
    fireEvent.click(await screen.findByRole('button', { name: /Ver detalle del ticket #801/ }));
    fireEvent.click(await screen.findByRole('button', { name: 'Cancelar reporte' }));
    const prompt = within(await screen.findByRole('dialog', { name: 'Cancelar ticket' }));
    expect(prompt.getByText('Cuéntanos por qué cancelas este reporte. Se conservará el historial.')).toBeTruthy();
    return { prompt, requests };
  }

  test('el solicitante cancela con motivo usando el handler existente, cierra el detalle y pasa a Cerrados', async () => {
    const { prompt, requests } = await openRequesterCancellation();
    fireEvent.change(prompt.getByRole('textbox', { name: 'Cancelar ticket' }), { target: { value: '  Ya envié otro reporte  ' } });
    fireEvent.click(prompt.getByRole('button', { name: 'Aceptar' }));
    await screen.findByText('Ticket cancelado; expediente conservado');
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Ticket #801' })).toBeNull());
    expect(requests).toEqual([{ path: '/api/tickets/801/retention', body: { accion: 'cancelar', motivo: 'Ya envié otro reporte' } }]);
    const closed = within(screen.getByRole('region', { name: 'Cerrados' }));
    expect(closed.getByRole('button', { name: /Ver detalle del ticket #801/ })).toBeTruthy();
    expect(closed.getByText('Cancelado')).toBeTruthy();
  });

  test.each(['botón', 'Escape'])('cancelar el diálogo con %s devuelve null y mantiene el detalle sin peticiones', async (method) => {
    const { prompt, requests } = await openRequesterCancellation();
    if (method === 'Escape') fireEvent.keyDown(document, { key: 'Escape' });
    else fireEvent.click(prompt.getByRole('button', { name: 'Cancelar' }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Cancelar ticket' })).toBeNull());
    expect(screen.getByRole('dialog', { name: 'Ticket #801' })).toBeTruthy();
    await waitFor(() => expect((screen.getByRole('button', { name: 'Cancelar reporte' }) as HTMLButtonElement).disabled).toBe(false));
    expect(requests).toEqual([]);
    expect(useAppStore.getState().tickets[0].estado).toBe('Abierto');
  });

  test('si la cancelación recibe 403 muestra el toast existente y conserva abierto el detalle', async () => {
    const { prompt, requests } = await openRequesterCancellation(403);
    fireEvent.change(prompt.getByRole('textbox', { name: 'Cancelar ticket' }), { target: { value: 'Reporte duplicado' } });
    fireEvent.click(prompt.getByRole('button', { name: 'Aceptar' }));
    await screen.findByText('Solo puedes cancelar tus tickets abiertos.');
    expect(screen.getByRole('dialog', { name: 'Ticket #801' })).toBeTruthy();
    expect(requests).toHaveLength(1);
    expect(useAppStore.getState().tickets[0].estado).toBe('Abierto');
    expect(screen.queryByText('Ticket cancelado; expediente conservado')).toBeNull();
  });

  function quickReportApi(failFirstPhoto = false, creationGate: Promise<void> = Promise.resolve(), firstPhotoGate: Promise<void> = Promise.resolve()) {
    const user = { ...REQUESTER_USER, sucursal: 'TC01' };
    useAppStore.getState().setStoredSession({ user, token: 'quick-report-token', loggedAt: new Date().toISOString() });
    const initial = buildRequesterBootstrap();
    const ticket = { ...initial.tickets[0], id: 990, descripcion: 'La caja no imprime los recibos', sucursal: 'TC01', historial: [], attachments: [] };
    let created = false;
    const payloads: Array<{ kind: string; body: Record<string, unknown> }> = [];
    const fetchMock = installFetchMock([
      { method: 'GET', path: '/api/auth/me', response: { user } },
      { method: 'GET', path: '/api/bootstrap', response: () => ({
        ...initial, tickets: created ? [ticket, ...initial.tickets] : initial.tickets,
        catalogos: { ...BASE_CATALOGS, sucursales: [...BASE_CATALOGS.sucursales, { code: 'TC01', name: 'Camargo', activo: true }] },
      }) },
      { method: 'GET', path: '/api/tickets/990', response: ticket },
      { method: 'POST', path: '/api/tickets', response: async (_input: string | URL | Request, init?: RequestInit) => {
        payloads.push({ kind: 'ticket', body: JSON.parse(String(init?.body)) });
        await creationGate;
        created = true;
        return createJsonResponse(ticket, 201);
      } },
      { method: 'POST', path: '/api/tickets/990/attachments', response: async (_input: string | URL | Request, init?: RequestInit) => {
        payloads.push({ kind: 'photo', body: JSON.parse(String(init?.body)) });
        const first = payloads.filter((item) => item.kind === 'photo').length === 1;
        if (first) await firstPhotoGate;
        return first && failFirstPhoto ? createJsonResponse({ error: 'Falló la subida' }, 500) : createJsonResponse({ ticket }, 201);
      } },
    ]);
    let urlId = 0;
    const revoke = vi.fn();
    vi.stubGlobal('URL', class extends URL {
      static createObjectURL = vi.fn(() => `blob:quick-${++urlId}`);
      static revokeObjectURL = revoke;
    });
    return { fetchMock, payloads, revoke };
  }

  async function prepareQuickReport() {
    renderApp();
    await screen.findByRole('button', { name: /Ver detalle del ticket #801/ });
    fireEvent.click(screen.getByRole('button', { name: 'Reportar un problema' }));
    const dialog = within(await screen.findByRole('dialog', { name: 'Reportar un problema' }));
    expect((dialog.getByLabelText('Sucursal del ticket') as HTMLSelectElement).value).toBe('TC01');
    fireEvent.change(dialog.getByLabelText('¿Qué está pasando?'), { target: { value: '  La caja no imprime los recibos  ' } });
    fireEvent.click(dialog.getByRole('button', { name: 'Línea de cajas' }));
    fireEvent.click(dialog.getByRole('button', { name: 'Punto de venta' }));
    fireEvent.change(dialog.getByLabelText('Fotos desde la galería'), { target: { files: [
      new File(['one'], 'original.heic', { type: 'image/heic' }),
      new File(['two'], 'otra.png', { type: 'image/png' }),
    ] } });
    await dialog.findByAltText('Foto 2');
    await waitFor(() => expect((dialog.getByRole('button', { name: 'Enviar' }) as HTMLButtonElement).disabled).toBe(false));
    return dialog;
  }

  test('reporte rápido crea una sola vez y sube JPEG secuencialmente después del ticket', async () => {
    let releaseCreation!: () => void;
    let releasePhoto!: () => void;
    const creation = new Promise<void>((resolve) => { releaseCreation = resolve; });
    const photo = new Promise<void>((resolve) => { releasePhoto = resolve; });
    const { payloads, revoke } = quickReportApi(false, creation, photo);
    const dialog = await prepareQuickReport();
    const send = dialog.getByRole('button', { name: 'Enviar' });
    fireEvent.click(send);
    fireEvent.click(send);
    expect((dialog.getByRole('button', { name: 'Enviando…' }) as HTMLButtonElement).disabled).toBe(true);
    await waitFor(() => expect(payloads).toHaveLength(1));
    expect(payloads[0]).toEqual({ kind: 'ticket', body: {
      descripcion: 'La caja no imprime los recibos', areaId: 'AREA_CAJAS', categoriaId: 'CAT_POS',
      sucursal: 'TC01', tipoSolicitud: 'SOLICITUD_SERVICIO',
    } });
    await act(async () => { releaseCreation(); });
    await waitFor(() => expect(payloads).toHaveLength(2));
    expect(payloads[1].body.fileName).toBe('foto-1.jpg');
    await act(async () => { releasePhoto(); });
    await screen.findByText('Reporte #990 enviado');
    expect(payloads.map((item) => item.kind)).toEqual(['ticket', 'photo', 'photo']);
    expect(payloads.slice(1).map((item) => item.body)).toEqual([1, 2].map((number) => ({
      fileName: `foto-${number}.jpg`, mimeType: 'image/jpeg', contentBase64: 'anBlZw==',
    })));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Reportar un problema' })).toBeNull());
    await waitFor(() => expect(revoke.mock.calls.flat()).toEqual(['blob:quick-1', 'blob:quick-2']));
  });

  test('una foto fallida conserva el ticket, avisa y abre su detalle sin borrar nada', async () => {
    const { payloads, fetchMock } = quickReportApi(true);
    const dialog = await prepareQuickReport();
    fireEvent.click(dialog.getByRole('button', { name: 'Enviar' }));
    await screen.findByText('Tu reporte #990 se creó, pero 1 foto(s) no se pudieron subir. Puedes adjuntarlas desde el detalle.');
    expect(await screen.findByRole('dialog', { name: /990/ })).toBeTruthy();
    expect(payloads.map((item) => item.kind)).toEqual(['ticket', 'photo', 'photo']);
    expect(fetchMock.mock.calls.some(([, init]) => init?.method === 'DELETE')).toBe(false);
    expect(useAppStore.getState().tickets.some((ticket) => ticket.id === 990)).toBe(true);
  });

  test('permite login admin, persiste token y muestra tickets cargados desde bootstrap', async () => {
    const fetchMock = installFetchMock([
      {
        method: 'POST',
        path: '/api/auth/login',
        response: {
          user: ADMIN_USER,
          token: 'token-admin-ui',
          loggedAt: '2026-03-30T18:00:00.000Z',
        },
      },
      {
        method: 'GET',
        path: '/api/bootstrap',
        response: (_input: string | URL | Request, init?: RequestInit) => {
          const headers = new Headers(init?.headers);
          const etag = 'W/"mesa-it-bootstrap-v3-10-501-admin"';
          if (headers.get('If-None-Match') === etag) {
            return new Response(null, {
              status: 304,
              headers: { ETag: etag },
            });
          }
          return new Response(JSON.stringify(buildAdminBootstrap()), {
            status: 200,
            headers: {
              'Content-Type': 'application/json',
              ETag: etag,
            },
          });
        },
      },
      {
        method: 'GET',
        path: '/api/tickets/701',
        response: {
          ...buildAdminBootstrap().tickets[0],
          historial: [{
            fecha: '2026-03-29T09:00:00.000Z',
            usuario: REQUESTER_USER.nombre,
            accion: 'Ticket Creado',
            estado: 'Abierto',
            comentario: 'Generado en pruebas UI',
          }],
          attachments: [],
        },
      },
      {
        method: 'GET',
        path: '/api/tickets/702',
        response: {
          ...buildAdminBootstrap().tickets[1],
          historial: [{
            fecha: '2026-03-30T12:00:00.000Z',
            usuario: ADMIN_USER.nombre,
            accion: 'Ticket Creado',
            estado: 'En Proceso',
            comentario: 'Generado en pruebas UI',
          }],
          attachments: [],
        },
      },
    ]);

    renderApp();

    expect(screen.getByRole('button', { name: /Iniciar Sesi[oó]n/i })).toBeTruthy();

    fillLoginForm(ADMIN_USER.username, 'Admin.Ui.123');

    await screen.findByText('Conectado');

    expect(readStoredSession()?.token).toBe('token-admin-ui');
    await screen.findByText('/dashboard', { selector: 'output' });
    expect(screen.queryByRole('link', { name: 'Mis tickets' })).toBeNull();
    expect(useAppStore.getState().sessionUser?.username).toBe(ADMIN_USER.username);

    const loginCall = fetchMock.mock.calls.find(([input]) => getRequestPath(input) === '/api/auth/login');
    expect(loginCall).toBeTruthy();
    expect(String(loginCall?.[1]?.body || '')).toContain(ADMIN_USER.username);

    const bootstrapCall = fetchMock.mock.calls.find(([input]) => getRequestPath(input) === '/api/bootstrap');
    expect(bootstrapCall).toBeTruthy();
    const bootstrapHeaders = new Headers(bootstrapCall?.[1]?.headers);
    expect(bootstrapHeaders.get('Authorization')).toBe('Bearer token-admin-ui');

    await act(async () => {
      await useAppStore.getState().refreshAppData?.({ silent: true });
    });
    const bootstrapCalls = fetchMock.mock.calls.filter(
      ([input]) => getRequestPath(input) === '/api/bootstrap',
    );
    expect(bootstrapCalls.length).toBeGreaterThanOrEqual(2);
    const conditionalCall = bootstrapCalls.at(-1);
    const conditionalHeaders = new Headers(conditionalCall?.[1]?.headers);
    expect(conditionalHeaders.get('If-None-Match')).toBe('W/"mesa-it-bootstrap-v3-10-501-admin"');
    expect(useAppStore.getState().tickets).toHaveLength(2);

    fireEvent.click(screen.getByRole('link', { name: /^Tickets$/i }));

    await screen.findByText('Tickets IT');

    expect(screen.getByRole('button', { name: /Nuevo Ticket/i })).toBeTruthy();
    expect(screen.getByText(/POS-001\s+\|\s+Impresora fiscal desconectada/i)).toBeTruthy();
    expect(screen.getByText(/BAS-010\s+\|\s+Báscula sin comunicación con caja/i)).toBeTruthy();

    expect(fetchMock.mock.calls.some(([input]) => /^\/api\/tickets\/\d+$/.test(getRequestPath(input)))).toBe(false);
    fireEvent.click(screen.getAllByRole('button', { name: /Ver detalle/i })[0]);
    await screen.findByText('Ticket Creado');
    expect(fetchMock.mock.calls.some(([input]) => /^\/api\/tickets\/\d+$/.test(getRequestPath(input)))).toBe(true);
    const internal = screen.getByLabelText('Nota interna (solo la ve el equipo de IT)');
    const response = screen.getByLabelText('Este comentario requiere respuesta y debe notificar al otro participante') as HTMLInputElement;
    expect(internal.className).toBe(response.className);
    expect(internal.closest('label')?.className).toBe(response.closest('label')?.className);
    fireEvent.click(response);
    expect(response.checked).toBe(true);
    fireEvent.click(internal);
    expect(response.checked).toBe(false);
    expect(response.disabled).toBe(true);
    const uploadInput = screen.getByLabelText('Adjuntar archivo') as HTMLInputElement;
    expect(uploadInput.accept).toBe('.jpg,.jpeg,.png,.webp,.gif,.pdf,.txt,.log,.csv,.xlsx,.docx,image/*');
    fireEvent.change(uploadInput, { target: { files: [new File(['MZ'], 'programa.exe', { type: 'application/octet-stream' })] } });
    await screen.findByText('Tipo de archivo no permitido. Usa JPG, PNG, WEBP, GIF, PDF, TXT, CSV, XLSX o DOCX.');
    expect(fetchMock.mock.calls.some(([input, init]) => /\/attachments$/.test(getRequestPath(input)) && init?.method === 'POST')).toBe(false);
  });

  test('el técnico conserva el borrador de una nota fallida y lo limpia al guardar', async () => {
    const technician = { ...ADMIN_USER, rol: 'tecnico' };
    const summary = { ...buildAdminBootstrap().tickets[1], ultimoComentarioInterno: true, ultimoComentario: 'Resumen privado de IT' };
    const detail = { ...summary, historial: [], attachments: [] };
    let attempts = 0;
    const sent: unknown[] = [];
    installFetchMock([
      { method: 'POST', path: '/api/auth/login', response: {
        user: technician, token: 'token-notas-tecnico', loggedAt: '2026-03-30T18:00:00.000Z',
      } },
      { method: 'GET', path: '/api/bootstrap', response: { ...buildAdminBootstrap(), tickets: [summary] } },
      { method: 'GET', path: '/api/tickets/702', response: detail },
      { method: 'POST', path: '/api/tickets/702/comments', response: (_input: string | URL | Request, init?: RequestInit) => {
        sent.push(JSON.parse(String(init?.body)));
        attempts += 1;
        return attempts === 1 ? createJsonResponse({ error: 'Error de prueba' }, 500) : createJsonResponse(detail, 201);
      } },
    ]);
    renderApp();
    fillLoginForm(technician.username, 'Tecnico.Ui.123');
    await screen.findByText('Conectado');
    await screen.findByText('/dashboard', { selector: 'output' });
    expect(screen.queryByRole('link', { name: 'Mis tickets' })).toBeNull();
    fireEvent.click(screen.getByRole('link', { name: /^Tickets$/i }));
    await screen.findByText('Última nota interna: Resumen privado de IT');
    fireEvent.click((await screen.findAllByRole('button', { name: /Ver detalle/i }))[0]);
    const note = await screen.findByLabelText('Nota interna (solo la ve el equipo de IT)') as HTMLInputElement;
    const draft = screen.getByPlaceholderText('Agregar comentario...') as HTMLInputElement;
    fireEvent.change(draft, { target: { value: 'Borrador reservado de IT' } });
    fireEvent.click(note);
    fireEvent.click(screen.getByRole('button', { name: /^Guardar$/ }));
    await screen.findByText('Error de prueba');
    expect(note.checked).toBe(true);
    expect(draft.value).toBe('Borrador reservado de IT');
    fireEvent.click(screen.getByRole('button', { name: /^Guardar$/ }));
    await screen.findByText('Nota interna agregada');
    expect(draft.value).toBe('');
    expect(note.checked).toBe(false);
    expect(sent).toEqual([
      { comentario: 'Borrador reservado de IT', requiereRespuesta: false, interna: true },
      { comentario: 'Borrador reservado de IT', requiereRespuesta: false, interna: true },
    ]);
  });

  test.each(['interna', 'respuesta'] as const)('cerrar sesión limpia la marca %s antes de que comente el solicitante', async (mark) => {
    const technician = { ...ADMIN_USER, rol: 'tecnico' };
    const requesterBootstrap = buildRequesterBootstrap();
    const detail = { ...requesterBootstrap.tickets[0], historial: [], attachments: [] };
    let requesterSession = false;
    const sent: unknown[] = [];
    installFetchMock([
      { method: 'POST', path: '/api/auth/login', response: (_input: string | URL | Request, init?: RequestInit) => {
        requesterSession = JSON.parse(String(init?.body)).username === REQUESTER_USER.username;
        return {
          user: requesterSession ? REQUESTER_USER : technician,
          token: requesterSession ? 'token-solicitante-relogin' : 'token-tecnico-relogin',
          loggedAt: '2026-03-30T18:00:00.000Z',
        };
      } },
      { method: 'POST', path: '/api/auth/logout', response: { ok: true } },
      { method: 'GET', path: '/api/bootstrap', response: () => requesterSession
        ? requesterBootstrap
        : { ...buildAdminBootstrap(), tickets: requesterBootstrap.tickets } },
      { method: 'GET', path: '/api/tickets/801', response: detail },
      { method: 'POST', path: '/api/tickets/801/comments', response: (_input: string | URL | Request, init?: RequestInit) => {
        sent.push(JSON.parse(String(init?.body)));
        return createJsonResponse(detail, 201);
      } },
    ]);
    renderApp();
    fillLoginForm(technician.username, 'Tecnico.Ui.123');
    await screen.findByText('Conectado');
    fireEvent.click(screen.getByRole('link', { name: /^Tickets$/i }));
    fireEvent.click((await screen.findAllByRole('button', { name: /Ver detalle/i }))[0]);
    const label = mark === 'interna'
      ? 'Nota interna (solo la ve el equipo de IT)'
      : 'Este comentario requiere respuesta y debe notificar al otro participante';
    const checkbox = await screen.findByLabelText(label) as HTMLInputElement;
    fireEvent.click(checkbox);
    expect(checkbox.checked).toBe(true);
    fireEvent.change(screen.getByPlaceholderText('Agregar comentario...'), { target: { value: 'Borrador del técnico' } });
    fireEvent.click(screen.getByRole('button', { name: /Cerrar sesión/i }));
    await screen.findByRole('button', { name: /Iniciar Sesi[oó]n/i });
    fillLoginForm(REQUESTER_USER.username, 'Solicitante.Ui.123');
    await screen.findByRole('heading', { name: 'Mis tickets' });
    await screen.findByText('Último comentario: Generado en pruebas UI');
    fireEvent.click((await screen.findAllByRole('button', { name: /Ver detalle/i }))[0]);
    const draft = await screen.findByPlaceholderText('Agregar comentario...') as HTMLInputElement;
    expect(draft.value).toBe('');
    expect(screen.queryByLabelText('Nota interna (solo la ve el equipo de IT)')).toBeNull();
    expect(screen.queryByLabelText('Este comentario requiere respuesta y debe notificar al otro participante')).toBeNull();
    fireEvent.change(draft, { target: { value: 'Comentario público del solicitante' } });
    fireEvent.click(screen.getByRole('button', { name: /^Enviar$/ }));
    await screen.findByText('Comentario agregado');
    expect(sent).toEqual([{ comentario: 'Comentario público del solicitante', requiereRespuesta: false }]);
  });

  test('pagina resúmenes de tickets sin montar toda la lista', async () => {
    const user = { ...ADMIN_USER, rol: 'admin' as const };
    useAppStore.getState().setStoredSession({ user, token: 'token-admin-pagination-ui', loggedAt: '2026-03-30T18:00:00.000Z' });
    const bootstrap = buildAdminBootstrap();
    const template = bootstrap.tickets[0];
    bootstrap.tickets = Array.from({ length: 21 }, (_, index) => ({
      ...template,
      id: 1001 + index,
      descripcion: `Incidencia paginada ${index + 1}`,
      fecha: `2026-03-${String(30 - Math.min(index, 20)).padStart(2, '0')} 09:00`,
      fechaCreacion: `2026-03-${String(30 - Math.min(index, 20)).padStart(2, '0')}T09:00:00.000Z`,
    }));
    installFetchMock([
      { method: 'GET', path: '/api/auth/me', response: { user } },
      { method: 'GET', path: '/api/bootstrap', response: bootstrap },
    ]);

    // La autenticación se cubre en sus propios casos. Este recorrido solo ejercita
    // la lista; acotar las consultas evita recorrer cientos de controles con jsdom.
    renderApp('/tickets');
    await screen.findByText(/Mostrando 1–20 de 21 filtrados/i);
    const tickets = within(screen.getByRole('region', { name: 'Tickets IT' }));
    expect(tickets.getAllByRole('heading', { name: /Incidencia paginada/i })).toHaveLength(20);
    expect(tickets.queryByText(/Incidencia paginada 21/i)).toBeNull();
    const pagination = within(tickets.getByRole('navigation', { name: 'Paginación de tickets' }));
    fireEvent.click(pagination.getByRole('button', { name: 'Siguiente' }));
    await screen.findByText(/Mostrando 21–21 de 21 filtrados/i);
    expect(tickets.getAllByRole('heading', { name: /Incidencia paginada/i })).toHaveLength(1);
    expect(tickets.getByText(/Incidencia paginada 21/i)).toBeTruthy();
  });

  test('un solicitante entra directo a Mis tickets y solo ve esa navegación', async () => {
    installFetchMock([
      {
        method: 'POST',
        path: '/api/auth/login',
        response: {
          user: REQUESTER_USER,
          token: 'token-requester-ui',
          loggedAt: '2026-03-30T18:10:00.000Z',
        },
      },
      {
        method: 'GET',
        path: '/api/bootstrap',
        response: buildRequesterBootstrap(),
      },
      {
        method: 'GET',
        path: '/api/tickets/801',
        response: { ...buildRequesterBootstrap().tickets[0], historial: [], attachments: [] },
      },
    ]);

    renderApp();

    fillLoginForm(REQUESTER_USER.username, 'Solicitante.Ui.123');

    await screen.findByRole('heading', { name: 'Mis tickets' });

    expect(screen.getByTestId('current-path').textContent).toBe('/mis-tickets');
    expect(within(screen.getByRole('navigation', { name: 'Navegación principal' })).getAllByRole('link').map((link) => link.textContent)).toEqual(['Mis tickets']);
    expect(screen.queryByRole('link', { name: /^Dashboard$/i })).toBeNull();
    expect(screen.queryByRole('link', { name: /^Usuarios$/i })).toBeNull();
    expect(screen.queryByText('Prioridades de atención')).toBeNull();
    expect(screen.getByText(/Terminal sin conexión al servidor/i)).toBeTruthy();
    expect(screen.queryByText(/BAS-010\s+\|/i)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Ver detalle/i }));
    await screen.findByRole('heading', { name: 'Conversación' });
    expect(screen.queryByLabelText('Nota interna (solo la ve el equipo de IT)')).toBeNull();
  });

  test('un usuario de consulta ve operacion en lectura y no puede generar tickets', async () => {
    installFetchMock([
      {
        method: 'POST',
        path: '/api/auth/login',
        response: {
          user: CONSULTA_USER,
          token: 'token-consulta-ui',
          loggedAt: '2026-03-30T18:15:00.000Z',
        },
      },
      {
        method: 'GET',
        path: '/api/bootstrap',
        response: buildAdminBootstrap(),
      },
    ]);

    renderApp();

    fillLoginForm(CONSULTA_USER.username, 'Consulta.Ui.123');

    await screen.findByText('Conectado');

    expect(screen.getByRole('link', { name: /^Dashboard$/i })).toBeTruthy();
    expect(screen.getByRole('link', { name: /^Tickets$/i })).toBeTruthy();
    expect(screen.queryByRole('link', { name: /^Usuarios$/i })).toBeNull();

    fireEvent.click(screen.getByRole('link', { name: /^Tickets$/i }));

    await screen.findByText('Tickets IT');

    const newTicketButton = screen.getByRole('button', { name: /Nuevo Ticket/i }) as HTMLButtonElement;
    expect(newTicketButton.disabled).toBe(true);
  });

  test('si bootstrap falla muestra backend offline y no rellena tickets locales', async () => {
    installFetchMock([
      {
        method: 'POST',
        path: '/api/auth/login',
        response: {
          user: ADMIN_USER,
          token: 'token-admin-offline-ui',
          loggedAt: '2026-03-30T18:20:00.000Z',
        },
      },
      {
        method: 'GET',
        path: '/api/bootstrap',
        response: {
          error: 'Backend de pruebas fuera de linea',
        },
        status: 503,
      },
    ]);

    renderApp();

    fillLoginForm(ADMIN_USER.username, 'Admin.Ui.123');

    await screen.findByText('Sin conexión');
    await screen.findByText(/Backend de pruebas fuera de linea/i);

    fireEvent.click(screen.getByRole('link', { name: /^Tickets$/i }));

    expect(await screen.findByText('No se pudieron cargar los datos')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Reintentar' })).toBeTruthy();
    expect(screen.queryByText(/Los tickets que puedas consultar aparecerán aquí/i)).toBeNull();
    expect(screen.queryByText(/POS-001\s+\|/i)).toBeNull();
  });

  test('Dashboard conserva pendientes antiguos al cambiar el período y navega con filtros existentes', async () => {
    const bootstrap = buildAdminBootstrap();
    const oldCritical = {
      ...bootstrap.tickets[0], id: 799, activoTag: '', prioridad: 'CRITICA',
      descripcion: 'Servicio crítico antiguo pendiente', fechaCreacion: '2020-01-01T10:00:00Z', fecha: '2020-01-01',
    };
    const closedCritical = { ...oldCritical, id: 798, estado: 'Cerrado', descripcion: 'Crítico ya cerrado' };
    bootstrap.tickets.push(oldCritical, closedCritical);
    installFetchMock([
      { method: 'POST', path: '/api/auth/login', response: { user: ADMIN_USER, token: 'token-dashboard-priorities', loggedAt: '2027-01-01T10:00:00Z' } },
      { method: 'GET', path: '/api/bootstrap', response: bootstrap },
    ]);
    renderApp();
    fillLoginForm(ADMIN_USER.username, 'Admin.Ui.123');
    const dashboard = within(await screen.findByRole('region', { name: 'Dashboard de Mesa IT' }));
    const queue = within(dashboard.getByRole('region', { name: 'Atender primero' }));
    await queue.findByText(/Servicio crítico antiguo pendiente/);
    expect(queue.getAllByRole('button', { name: /Ver ticket #/ })[0].textContent).toContain(oldCritical.descripcion);
    expect(queue.queryByText(/Crítico ya cerrado/)).toBeNull();
    fireEvent.click(dashboard.getByRole('button', { name: 'Hoy' }));
    expect(queue.getByText(/Servicio crítico antiguo pendiente/)).toBeTruthy();
    const indicators = within(dashboard.getByRole('group', { name: 'Indicadores del sistema' }));
    fireEvent.click(indicators.getByRole('button', { name: /Críticos/ }));
    expect(await screen.findByText('Tickets IT')).toBeTruthy();
    expect(screen.getByRole<HTMLSelectElement>('combobox', { name: 'Filtrar por ciclo de vida' }).value).toBe('ABIERTOS');
    expect(screen.getByRole<HTMLSelectElement>('combobox', { name: 'Filtrar por prioridad' }).value).toBe('CRITICA');
    expect(screen.getByText(/Servicio crítico antiguo pendiente/)).toBeTruthy();
    expect(screen.queryByText(/Crítico ya cerrado/)).toBeNull();
    fireEvent.click(screen.getByRole('link', { name: 'Dashboard' }));
    const returned = within(await screen.findByRole('region', { name: 'Atender primero' }));
    fireEvent.click(returned.getByRole('button', { name: /Ver ticket #799/ }));
    await screen.findByText('Tickets IT');
    await waitFor(() => expect(screen.getByText(/Mostrando 1–1 de 1 filtrados/)).toBeTruthy());
    for (const input of screen.getAllByPlaceholderText('Buscar...')) expect((input as HTMLInputElement).value).toBe('799');
  });

  test('Inventario sincroniza búsqueda local y global, combina filtros y recupera resultados', async () => {
    installFetchMock([
      { method: 'POST', path: '/api/auth/login', response: { user: ADMIN_USER, token: 'token-inventory-ux', loggedAt: '2027-01-01T10:00:00Z' } },
      { method: 'GET', path: '/api/bootstrap', response: buildAdminBootstrap() },
    ]);
    renderApp();
    fillLoginForm(ADMIN_USER.username, 'Admin.Ui.123');
    await screen.findByText('Conectado');
    fireEvent.click(screen.getByRole('link', { name: /^Inventario$/i }));
    const inventory = within(await screen.findByRole('region', { name: 'Inventario de activos' }));
    const search = inventory.getByRole<HTMLInputElement>('searchbox', { name: 'Buscar activos' });
    fireEvent.change(search, { target: { value: 'POS-001' } });
    await waitFor(() => expect(inventory.getByRole('status').textContent).toContain('de 1 resultados'));
    for (const input of screen.getAllByPlaceholderText('Buscar...')) expect((input as HTMLInputElement).value).toBe('POS-001');
    fireEvent.change(inventory.getByLabelText('Estado'), { target: { value: 'Falla' } });
    expect(await inventory.findByText('Sin coincidencias')).toBeTruthy();
    fireEvent.click(inventory.getByRole('button', { name: 'Limpiar búsqueda y filtros' }));
    await waitFor(() => expect(inventory.getByRole('status').textContent).toContain('de 2 resultados'));
    expect(search.value).toBe('');
    expect(inventory.getByLabelText<HTMLSelectElement>('Estado').value).toBe('TODOS');
    fireEvent.change(search, { target: { value: 'BAS' } });
    await waitFor(() => expect(inventory.getByRole('status').textContent).toContain('de 1 resultados'));
    fireEvent.click(inventory.getByRole('button', { name: 'Limpiar búsqueda de activos' }));
    expect(document.activeElement).toBe(search);
    expect(search.value).toBe('');
  });

  test('rechaza QR locales: solo acepta tokens firmados, tags o series exactos', async () => {
    installFetchMock([
      {
        method: 'POST',
        path: '/api/auth/login',
        response: {
          user: ADMIN_USER,
          token: 'token-admin-qr-ui',
          loggedAt: '2026-04-03T10:00:00.000Z',
        },
      },
      {
        method: 'GET',
        path: '/api/bootstrap',
        response: buildAdminBootstrap(),
      },
    ]);

    renderApp();

    fillLoginForm(ADMIN_USER.username, 'Admin.Ui.123');

    await screen.findByText('Conectado');

    fireEvent.click(screen.getByRole('link', { name: /^Inventario$/i }));

    await screen.findByText('Activos IT');

    fireEvent.click(screen.getByRole('button', { name: /Escanear QR/i }));

    fireEvent.change(screen.getByPlaceholderText(/QR, el tag o el número de serie/i), {
      target: { value: 'mtiqr0.1.POS-001' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Resolver QR/i }));

    // Un QR sin firma válida no abre nada, aunque contenga un tag: solo cuentan el token
    // firmado, el tag exacto o la serie exacta.
    await screen.findByText(/Código no registrado/i);
    expect(screen.queryByText(/resuelto por QR/i)).toBeNull();
  });

  test('el admin crea y edita usuarios enviando la sucursal y la ve en la lista', async () => {
    const bootstrap = buildAdminBootstrap();
    const catalogos = { ...BASE_CATALOGS, sucursales: [...BASE_CATALOGS.sucursales,
      { code: 'TJ02', name: 'Sucursal Sur', activo: true },
      { code: 'TJ03', name: 'Sucursal inactiva', activo: false },
    ] };
    const saved = { id: 802, nombre: 'Usuario Sucursal', username: 'nuevo.sucursal', rol: 'solicitante', departamento: 'COORDINADOR DE SISTEMAS', sucursal: '', activo: true, email: '' };
    let created = false;
    const sent: Array<{ method: string; payload: Record<string, unknown> }> = [];
    installFetchMock([
      { method: 'POST', path: '/api/auth/login', response: { user: ADMIN_USER, token: 'token-admin-sucursal', loggedAt: '2026-12-14T12:00:00.000Z' } },
      { method: 'GET', path: '/api/bootstrap', response: () => ({ ...bootstrap, catalogos, users: created ? [...bootstrap.users, saved] : bootstrap.users }) },
      ...(['POST', 'PATCH'] as const).map((method) => ({
        method, path: method === 'POST' ? '/api/users' : '/api/users/802',
        response: (_input: string | URL | Request, init?: RequestInit) => {
          const payload = JSON.parse(String(init?.body));
          sent.push({ method, payload });
          Object.assign(saved, payload);
          created = true;
          return saved;
        },
      })),
    ]);
    renderApp();
    fillLoginForm(ADMIN_USER.username, 'Admin.Ui.123');
    await screen.findByText('Conectado');
    fireEvent.click(screen.getByRole('link', { name: /^Usuarios$/i }));
    const userForm = within((await screen.findByLabelText('Nombre completo')).closest('form')!);
    const branch = userForm.getByLabelText('Sucursal', { exact: true }) as HTMLSelectElement;
    expect([...branch.options].map((option) => option.value)).toEqual(['', 'TJ01', 'TJ02']);
    fireEvent.change(userForm.getByLabelText('Nombre completo'), { target: { value: saved.nombre } });
    fireEvent.change(userForm.getByLabelText('Usuario', { exact: true }), { target: { value: saved.username } });
    fireEvent.change(userForm.getByLabelText('Contraseña'), { target: { value: 'Usuario.Sucursal.123' } });
    fireEvent.change(userForm.getByLabelText('Cargo'), { target: { value: saved.departamento } });
    fireEvent.change(branch, { target: { value: 'TJ02' } });
    fireEvent.click(userForm.getByRole('button', { name: 'Crear usuario' }));
    await screen.findByText('Usuario nuevo.sucursal creado');
    expect(sent[0].payload.sucursal).toBe('TJ02');
    const row = screen.getByText(saved.username).closest('tr')!;
    expect(within(row).getByText('TJ02 - Sucursal Sur')).toBeTruthy();
    fireEvent.click(within(row).getByRole('button', { name: 'Editar' }));
    expect(branch.value).toBe('TJ02');
    fireEvent.change(branch, { target: { value: '' } });
    fireEvent.click(userForm.getByRole('button', { name: 'Guardar cambios' }));
    await screen.findByText('Usuario nuevo.sucursal actualizado');
    expect(sent[1]).toMatchObject({ method: 'PATCH', payload: { sucursal: '' } });
    expect(within(screen.getByText(saved.username).closest('tr')!).getByText('Sin sucursal')).toBeTruthy();
  });

  test('el admin marca una cuenta como compartida, la ve en la lista y el formulario se limpia', async () => {
    const bootstrap = buildAdminBootstrap();
    const target = { ...CONSULTA_USER, departamento: 'COORDINADOR DE SISTEMAS', activo: true, cuentaCompartida: false };
    const users = () => bootstrap.users.map((user) => (user.id === target.id ? { ...target } : user));
    const sent: Array<Record<string, unknown>> = [];
    const user = { ...ADMIN_USER, rol: 'admin' as const };
    useAppStore.getState().setStoredSession({ user, token: 'token-admin-compartida', loggedAt: new Date().toISOString() });
    installFetchMock([
      { method: 'GET', path: '/api/auth/me', response: { user } },
      { method: 'GET', path: '/api/bootstrap', response: () => ({ ...bootstrap, users: users() }) },
      { method: 'PATCH', path: `/api/users/${target.id}`, response: (_input: string | URL | Request, init?: RequestInit) => {
        const payload = JSON.parse(String(init?.body));
        sent.push(payload);
        Object.assign(target, payload);
        return target;
      } },
    ]);
    renderApp('/users');
    await screen.findByText('Conectado');
    const shared = await screen.findByRole('checkbox', { name: 'Cuenta compartida' }) as HTMLInputElement;
    expect(document.getElementById(shared.getAttribute('aria-describedby')!)?.textContent)
      .toBe('La usan varias personas. Solo un administrador puede cambiar su contraseña.');
    const row = () => screen.getByText(target.username).closest('tr')!;
    expect(within(row()).queryByText('Compartida')).toBeNull();
    fireEvent.click(within(row()).getByRole('button', { name: 'Editar' }));
    expect(shared.checked).toBe(false);
    fireEvent.click(shared);
    fireEvent.click(screen.getByRole('button', { name: 'Guardar cambios' }));
    await screen.findByText(`Usuario ${target.username} actualizado`);
    expect(sent[0].cuentaCompartida).toBe(true);
    expect(within(row()).getByText('Compartida')).toBeTruthy();
    expect(shared.checked).toBe(false);
    fireEvent.click(within(row()).getByRole('button', { name: 'Editar' }));
    expect(shared.checked).toBe(true);
  });

  test.each([[true, false], [false, true], [undefined, true]])('con cuentaCompartida=%s el menú muestra Cambiar contraseña: %s', async (cuentaCompartida, visible) => {
    const user = { ...REQUESTER_USER, cuentaCompartida };
    useAppStore.getState().setStoredSession({ user, token: 'token-menu', loggedAt: new Date().toISOString() });
    installFetchMock([
      { method: 'GET', path: '/api/auth/me', response: { user } },
      { method: 'GET', path: '/api/bootstrap', response: buildRequesterBootstrap() },
    ]);
    renderApp();
    await screen.findByText('Conectado');
    expect(Boolean(screen.queryByRole('button', { name: 'Cambiar contraseña' }))).toBe(visible);
    expect(screen.getByRole('button', { name: 'Cerrar sesión' })).toBeTruthy();
  });

  test('si la cuenta se marca con la sesión abierta, el rechazo retira la opción sin cerrar la sesión', async () => {
    let shared = false;
    const token = 'token-marcada-despues';
    useAppStore.getState().setStoredSession({ user: REQUESTER_USER, token, loggedAt: new Date().toISOString() });
    installFetchMock([
      { method: 'GET', path: '/api/auth/me', response: () => ({ user: { ...REQUESTER_USER, cuentaCompartida: shared } }) },
      { method: 'GET', path: '/api/bootstrap', response: buildRequesterBootstrap() },
      { method: 'PATCH', path: '/api/auth/password', status: 403, response: { code: 'SHARED_ACCOUNT', error: 'Cuenta compartida de prueba.' } },
    ]);
    renderApp();
    await screen.findByText('Conectado');
    fireEvent.click(screen.getByRole('button', { name: 'Cambiar contraseña' }));
    shared = true;
    fireEvent.change(screen.getByLabelText('Contraseña actual'), { target: { value: crypto.randomUUID() } });
    const next = crypto.randomUUID();
    fireEvent.change(screen.getByLabelText('Nueva contraseña'), { target: { value: next } });
    fireEvent.change(screen.getByLabelText('Repetir nueva contraseña'), { target: { value: next } });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar contraseña' }));
    await screen.findByText('Cuenta compartida de prueba.');
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Cambiar contraseña' })).toBeNull());
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(readStoredSession()?.token).toBe(token);
  });

  test.each([
    ['TJ02', 'TJ02'], ['', 'TJ01'], [undefined, 'TJ01'], ['TJ03', 'TJ01'], ['NOPE', 'TJ01'],
  ])('el ticket usa la sucursal de sesión %s o la predeterminada y permite cambiarla', async (assigned, expected) => {
    const catalogos = { ...BASE_CATALOGS, sucursales: [...BASE_CATALOGS.sucursales,
      { code: 'TJ02', name: 'Sucursal Sur', activo: true },
      { code: 'TJ03', name: 'Sucursal inactiva', activo: false },
    ] };
    installFetchMock([
      { method: 'POST', path: '/api/auth/login', response: { user: { ...REQUESTER_USER, sucursal: assigned }, token: 'token-ticket-sucursal', loggedAt: '2026-12-14T12:00:00.000Z' } },
      { method: 'GET', path: '/api/bootstrap', response: { ...buildRequesterBootstrap(), catalogos } },
    ]);
    renderApp();
    fillLoginForm(REQUESTER_USER.username, 'Solicitante.Ui.123');
    await screen.findByRole('heading', { name: 'Mis tickets' });
    fireEvent.click(screen.getByRole('button', { name: /Reportar un problema/i }));
    const branch = await screen.findByLabelText('Sucursal del ticket') as HTMLSelectElement;
    expect(branch.value).toBe(expected);
    expect(branch.disabled).toBe(false);
    const next = expected === 'TJ02' ? 'TJ01' : 'TJ02';
    fireEvent.change(branch, { target: { value: next } });
    expect(branch.value).toBe(next);
  });

  test('una sesión guardada sin sucursal obtiene TC01 de auth/me una vez y conserva el token', async () => {
    const stored = { user: REQUESTER_USER, token: 'token-sesion-guardada', loggedAt: '2026-12-14T12:00:00.000Z' };
    const currentUser = { ...REQUESTER_USER, sucursal: 'TC01' };
    useAppStore.getState().setStoredSession(stored);
    const fetchMock = installFetchMock([
      { method: 'GET', path: '/api/auth/me', response: { user: currentUser } },
      { method: 'GET', path: '/api/bootstrap', response: {
        ...buildRequesterBootstrap(), catalogos: { ...BASE_CATALOGS, sucursales: [
          ...BASE_CATALOGS.sucursales, { code: 'TC01', name: 'Camargo', activo: true },
        ] },
      } },
    ]);
    renderApp();
    await screen.findByText('Conectado');
    expect(useAppStore.getState().sessionUser).toEqual(currentUser);
    expect(readStoredSession()).toEqual({ ...stored, user: currentUser });
    const meCall = fetchMock.mock.calls.find(([input]) => getRequestPath(input) === '/api/auth/me');
    expect(new Headers(meCall?.[1]?.headers).get('Authorization')).toBe(`Bearer ${stored.token}`);
    fireEvent.click(screen.getByRole('button', { name: /Reportar un problema/i }));
    const branch = await screen.findByLabelText('Sucursal del ticket') as HTMLSelectElement;
    expect(branch.value).toBe('TC01');
    await act(async () => {
      window.dispatchEvent(new Event('focus'));
      await useAppStore.getState().refreshAppData?.({ silent: true });
    });
    expect(fetchMock.mock.calls.filter(([input]) => getRequestPath(input) === '/api/auth/me')).toHaveLength(1);
  });

  test.each(['http', 'red'])('un fallo de auth/me (%s) conserva la sesión y permite cargar los datos', async (failure) => {
    const stored = { user: REQUESTER_USER, token: 'token-perfil-no-disponible', loggedAt: '2026-12-14T12:00:00.000Z' };
    useAppStore.getState().setStoredSession(stored);
    installFetchMock([
      { method: 'GET', path: '/api/auth/me', response: () => {
        if (failure === 'red') throw new Error('Sin red para perfil');
        return createJsonResponse({ error: 'Perfil no disponible' }, 500);
      } },
      { method: 'GET', path: '/api/bootstrap', response: buildRequesterBootstrap() },
    ]);
    renderApp();
    await screen.findByText('Conectado');
    expect(useAppStore.getState().sessionUser).toEqual(stored.user);
    expect(readStoredSession()).toEqual(stored);
    expect(screen.queryByText('Perfil no disponible')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Reportar un problema/i }));
    expect((await screen.findByLabelText('Sucursal del ticket') as HTMLSelectElement).value).toBe('TJ01');
  });

  test.each(['/tickets', '/mis-tickets'])('la ruta %s de solicitante muestra Mis tickets', async (path) => {
    useAppStore.getState().setStoredSession({ user: REQUESTER_USER, token: 'token-ruta-solicitante', loggedAt: '2026-12-14T12:00:00Z' });
    installFetchMock([
      { method: 'GET', path: '/api/auth/me', response: { user: REQUESTER_USER } },
      { method: 'GET', path: '/api/bootstrap', response: buildRequesterBootstrap() },
    ]);
    renderApp(path);
    await screen.findByText('Conectado');
    expect(screen.getByTestId('current-path').textContent).toBe('/mis-tickets');
    expect(within(screen.getByRole('navigation', { name: 'Navegación principal' })).getAllByRole('link').map((link) => link.textContent)).toEqual(['Mis tickets']);
    expect(screen.queryByRole('button', { name: 'Limpiar filtros' })).toBeNull();
  });

  test('el gerente aterriza en Mis tickets, solo navega ahí y filtra su sucursal más los propios', async () => {
    const gerente = { ...REQUESTER_USER, id: 602, username: 'gerente.ui', nombre: 'Gerente Norte', rol: 'gerente' as const, sucursal: 'TJ01' };
    const bootstrap = buildRequesterBootstrap();
    const template = bootstrap.tickets[0];
    const tickets = [template,
      { ...template, id: 802, solicitadoPorId: gerente.id, solicitadoPorUsername: gerente.username, solicitadoPor: gerente.nombre, sucursal: 'TC01', descripcion: 'Reporte propio de otra sucursal' },
      { ...template, id: 803, sucursal: 'TC01', descripcion: 'AJENO-OTRA-SUCURSAL' },
    ];
    useAppStore.getState().setStoredSession({ user: gerente, token: 'token-gerente-ui', loggedAt: '2026-12-14T12:00:00Z' });
    installFetchMock([
      { method: 'GET', path: '/api/auth/me', response: { user: gerente } },
      { method: 'GET', path: '/api/bootstrap', response: { ...bootstrap, tickets } },
    ]);
    renderApp('/dashboard');
    await screen.findByText('Conectado');
    expect(screen.getByTestId('current-path').textContent).toBe('/mis-tickets');
    expect(within(screen.getByRole('navigation', { name: 'Navegación principal' })).getAllByRole('link').map((link) => link.textContent)).toEqual(['Mis tickets']);
    expect(screen.getByText(`Reportó: ${REQUESTER_USER.nombre}`)).toBeTruthy();
    expect(screen.queryByText('AJENO-OTRA-SUCURSAL')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Mis reportes' }));
    expect(screen.getAllByRole('button', { name: /Ver detalle/ })).toHaveLength(1);
    expect(screen.getByText('Reporte propio de otra sucursal')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Reportar un problema' }));
    expect(screen.getByRole('dialog', { name: 'Reportar un problema' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Usar el formulario completo' }));
    expect((await screen.findByLabelText('Sucursal del ticket') as HTMLSelectElement).value).toBe('TJ01');
    expect(screen.queryByLabelText('Prioridad')).toBeNull();
  });

  test('el admin puede crear un gerente y debe asignarle una sucursal activa', async () => {
    const bootstrap = buildAdminBootstrap();
    let created: Record<string, unknown> | undefined;
    installFetchMock([
      { method: 'POST', path: '/api/auth/login', response: { user: ADMIN_USER, token: 'token-admin-gerente', loggedAt: '2026-12-14T12:00:00Z' } },
      { method: 'GET', path: '/api/bootstrap', response: () => ({ ...bootstrap, users: created ? [...bootstrap.users, created] : bootstrap.users }) },
      { method: 'POST', path: '/api/users', response: (_input: string | URL | Request, init?: RequestInit) => {
        created = { ...JSON.parse(String(init?.body)), id: 811, activo: true };
        return created;
      } },
    ]);
    renderApp();
    fillLoginForm(ADMIN_USER.username, 'Admin.Ui.123');
    await screen.findByText('Conectado');
    fireEvent.click(screen.getByRole('link', { name: /^Usuarios$/i }));
    const form = (await screen.findByLabelText('Nombre completo')).closest('form')!;
    const fields = within(form);
    fireEvent.change(fields.getByLabelText('Nombre completo'), { target: { value: 'Gerente Norte' } });
    fireEvent.change(fields.getByLabelText('Usuario', { exact: true }), { target: { value: 'gerente.norte' } });
    fireEvent.change(fields.getByLabelText('Contraseña'), { target: { value: 'Gerente.Norte.123' } });
    fireEvent.change(fields.getByLabelText('Cargo'), { target: { value: 'COORDINADOR DE SISTEMAS' } });
    fireEvent.change(fields.getByLabelText('Rol'), { target: { value: 'gerente' } });
    const branch = fields.getByLabelText('Sucursal', { exact: true }) as HTMLSelectElement;
    expect(branch.required).toBe(true);
    fireEvent.submit(form);
    await screen.findByText('Un gerente necesita una sucursal activa.');
    expect(created).toBeUndefined();
    fireEvent.change(branch, { target: { value: 'TJ01' } });
    fireEvent.click(fields.getByRole('button', { name: 'Crear usuario' }));
    await screen.findByText('Usuario gerente.norte creado');
    expect(created).toMatchObject({ rol: 'gerente', sucursal: 'TJ01' });
    const row = screen.getByText('gerente.norte').closest('tr')!;
    expect(within(row).getByText('Gerente de sucursal')).toBeTruthy();
  });

  test('admin guarda días desde Usuarios y conserva el borrador mostrando el error real del servidor', async () => {
    const bootstrap = buildAdminBootstrap();
    let days: Array<{ fecha: string; nombre: string }> = [];
    let fail = true;
    installFetchMock([
      { method: 'POST', path: '/api/auth/login', response: { user: ADMIN_USER, token: 'days-admin', loggedAt: '2026-12-24T12:00:00Z' } },
      { method: 'GET', path: '/api/bootstrap', response: () => ({ ...bootstrap, catalogos: { ...BASE_CATALOGS, diasNoLaborables: days } }) },
      { method: 'PATCH', path: '/api/catalogos', response: (_input: string | URL | Request, init?: RequestInit) => {
        if (fail) return createJsonResponse({ error: 'No se pudo guardar el calendario de la tienda.' }, 400);
        days = JSON.parse(String(init?.body)).diasNoLaborables;
        return { ...BASE_CATALOGS, diasNoLaborables: days };
      } },
    ]);
    renderApp(); fillLoginForm(ADMIN_USER.username, 'Admin.Ui.123');
    await screen.findByText('Conectado');
    fireEvent.click(screen.getByRole('link', { name: /^Usuarios$/i }));
    const section = within(await screen.findByRole('region', { name: 'Días no laborables' }));
    fireEvent.change(section.getByLabelText('Fecha'), { target: { value: '2026-12-25' } });
    fireEvent.change(section.getByLabelText('Nombre'), { target: { value: 'Navidad' } });
    fireEvent.click(section.getByRole('button', { name: 'Agregar día' }));
    await screen.findByText('No se pudo guardar el calendario de la tienda.');
    expect((section.getByLabelText('Nombre') as HTMLInputElement).value).toBe('Navidad');
    expect((section.getByLabelText('Fecha') as HTMLInputElement).value).toBe('2026-12-25');
    fail = false;
    fireEvent.click(section.getByRole('button', { name: 'Agregar día' }));
    await section.findByRole('button', { name: 'Quitar 25 de diciembre de 2026, Navidad' });
    expect(days).toEqual([{ fecha: '2026-12-25', nombre: 'Navidad' }]);
  });

  test('con cargo Gerente y otro rol, el formulario avisa que solo verá sus propios tickets sin cambiar el rol', async () => {
    const bootstrap = buildAdminBootstrap();
    installFetchMock([
      { method: 'POST', path: '/api/auth/login', response: { user: ADMIN_USER, token: 'token-admin-aviso', loggedAt: '2026-12-14T12:00:00Z' } },
      { method: 'GET', path: '/api/bootstrap', response: { ...bootstrap, catalogos: { ...BASE_CATALOGS, cargos: [...BASE_CATALOGS.cargos, 'Gerente'] } } },
    ]);
    renderApp();
    fillLoginForm(ADMIN_USER.username, 'Admin.Ui.123');
    await screen.findByText('Conectado');
    fireEvent.click(screen.getByRole('link', { name: /^Usuarios$/i }));
    const fields = within((await screen.findByLabelText('Nombre completo')).closest('form')!);
    const hint = /Este usuario solo verá sus propios tickets/;
    const role = fields.getByLabelText('Rol') as HTMLSelectElement;
    fireEvent.change(role, { target: { value: 'solicitante' } });
    expect(fields.queryByText(hint)).toBeNull();
    fireEvent.change(fields.getByLabelText('Cargo'), { target: { value: 'GERENTE' } });
    expect(fields.getByText(hint)).toBeTruthy();
    expect(role.getAttribute('aria-describedby')).toBe('user-form-rol-hint');
    expect(role.value).toBe('solicitante');
    fireEvent.change(role, { target: { value: 'gerente' } });
    expect(fields.queryByText(hint)).toBeNull();
    expect(role.getAttribute('aria-describedby')).toBeNull();
  });

  test('Mis tickets vacío permite abrir el modal existente para reportar un problema', async () => {
    useAppStore.getState().setStoredSession({ user: REQUESTER_USER, token: 'token-solicitante-vacio', loggedAt: '2026-12-14T12:00:00Z' });
    installFetchMock([
      { method: 'GET', path: '/api/auth/me', response: { user: REQUESTER_USER } },
      { method: 'GET', path: '/api/bootstrap', response: { ...buildRequesterBootstrap(), tickets: [] } },
    ]);
    renderApp();
    await screen.findByText('Conectado');
    expect(screen.getByText('Aún no has reportado nada')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Reportar un problema' }));
    const dialog = await screen.findByRole('dialog', { name: 'Reportar un problema' });
    expect((within(dialog).getByLabelText('Sucursal del ticket') as HTMLSelectElement).value).toBe('TJ01');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Usar el formulario completo' }));
    expect(await screen.findByRole('dialog', { name: 'Ticket' })).toBeTruthy();
  });

  test('permite filtrar usuarios por rol y busqueda', async () => {
    installFetchMock([
      {
        method: 'POST',
        path: '/api/auth/login',
        response: {
          user: ADMIN_USER,
          token: 'token-admin-users-ui',
          loggedAt: '2026-04-03T10:30:00.000Z',
        },
      },
      {
        method: 'GET',
        path: '/api/bootstrap',
        response: buildAdminBootstrap(),
      },
    ]);

    renderApp();

    fillLoginForm(ADMIN_USER.username, 'Admin.Ui.123');

    await screen.findByText('Conectado');

    fireEvent.click(screen.getByRole('link', { name: /^Usuarios$/i }));

    await screen.findByText('Usuarios registrados');
    await screen.findByText(/Mostrando 4 de 4/i);

    fireEvent.change(screen.getByDisplayValue('Todos los roles'), {
      target: { value: 'solicitante' },
    });

    await screen.findByText(/Mostrando 1 de 4/i);
    expect(screen.getByText(REQUESTER_USER.nombre)).toBeTruthy();
    expect(screen.queryByText(ADMIN_USER.username)).toBeNull();

    fireEvent.change(screen.getByPlaceholderText(/Nombre, usuario o cargo/i), {
      target: { value: 'integration' },
    });

    await screen.findByText(/Mostrando 1 de 4/i);
    expect(screen.getByText(REQUESTER_USER.username)).toBeTruthy();
  });
});
