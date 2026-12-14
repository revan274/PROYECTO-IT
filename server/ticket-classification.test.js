import assert from 'node:assert/strict';
import test from 'node:test';

import {
  migrateLegacyTicketClassification,
  normalizeTicketClassificationCatalogs,
  resolveTicketClassification,
  DEFAULT_TICKET_AREAS,
  DEFAULT_TICKET_CATEGORIES,
  RETAIL_TICKET_AREAS,
  RETAIL_TICKET_CATEGORIES,
  getMissingRetailTicketClassification,
} from '../shared/ticket-classification.js';

test('clasificación resuelve únicamente pares área/categoría compatibles', () => {
  const catalogs = normalizeTicketClassificationCatalogs();
  assert.deepEqual(resolveTicketClassification(catalogs, {
    areaId: 'AREA_CAJAS',
    categoriaId: 'CAT_POS',
  }), {
    areaId: 'AREA_CAJAS',
    areaNombre: 'Línea de cajas',
    categoriaId: 'CAT_POS',
    categoriaNombre: 'Punto de venta',
  });
  assert.equal(resolveTicketClassification(catalogs, {
    areaId: 'AREA_GERENCIA',
    categoriaId: 'CAT_POS',
  }), null);
});

test('retail es inmutable, tiene ids estables únicos y es el default solo para catálogos vacíos', () => {
  assert.equal(RETAIL_TICKET_AREAS.length, 7);
  assert.equal(RETAIL_TICKET_CATEGORIES.length, 27);
  assert.equal(DEFAULT_TICKET_AREAS, RETAIL_TICKET_AREAS);
  assert.equal(DEFAULT_TICKET_CATEGORIES, RETAIL_TICKET_CATEGORIES);
  assert.ok(Object.isFrozen(RETAIL_TICKET_AREAS));
  assert.ok(Object.isFrozen(RETAIL_TICKET_CATEGORIES));
  const ids = new Set(RETAIL_TICKET_AREAS.map((area) => area.id));
  assert.equal(ids.size, 7);
  assert.equal(new Set(RETAIL_TICKET_CATEGORIES.map((category) => category.id)).size, 27);
  for (const item of [...RETAIL_TICKET_AREAS, ...RETAIL_TICKET_CATEGORIES]) {
    assert.match(item.id, /^[A-Z_]+$/);
    assert.ok(Object.isFrozen(item));
  }
  for (const category of RETAIL_TICKET_CATEGORIES) assert.ok(ids.has(category.areaId));
  const stored = {
    areas: RETAIL_TICKET_AREAS.slice(0, 5).map((area) => ({ ...area })),
    categorias: RETAIL_TICKET_CATEGORIES.slice(0, 10).map((category) => ({ ...category })),
  };
  assert.deepEqual(normalizeTicketClassificationCatalogs(stored), stored, 'no amplía lo guardado');
  assert.equal(normalizeTicketClassificationCatalogs().categorias.length, 27);
});

test('calcular faltantes no muta catálogos y no propone reactivar ni renombrar valores existentes', () => {
  const current = {
    areas: [{ id: 'AREA_RECIBOS', nombre: 'Recibo personalizado', activo: false }],
    categorias: [{ id: 'CAT_IMPRESION', areaId: 'AREA_RECIBOS', nombre: 'Mi impresión', activo: false }],
  };
  const snapshot = JSON.stringify(current);
  const missing = getMissingRetailTicketClassification(current);
  assert.equal(missing.areas.some((area) => area.id === 'AREA_RECIBOS'), false);
  assert.equal(missing.categorias.some((category) => category.id === 'CAT_IMPRESION'), false);
  assert.ok(missing.categorias.filter((category) => category.areaId === 'AREA_RECIBOS').every((category) => category.activo === false));
  assert.equal(JSON.stringify(current), snapshot);
  const complete = { areas: [...current.areas, ...missing.areas], categorias: [...current.categorias, ...missing.categorias] };
  assert.deepEqual(getMissingRetailTicketClassification(complete), { areas: [], categorias: [] });
});

test('migración legacy solo clasifica coincidencias inequívocas y marca el resto', () => {
  const catalogs = normalizeTicketClassificationCatalogs();
  const migrated = migrateLegacyTicketClassification({
    id: 1,
    descripcion: 'Área afectada: Línea de cajas | Punto de venta',
  }, catalogs);
  assert.equal(migrated.areaId, 'AREA_CAJAS');
  assert.equal(migrated.categoriaId, 'CAT_POS');
  assert.equal(migrated.descripcion, 'Punto de venta');
  assert.equal(migrated.clasificacionPendiente, undefined);

  const unknown = migrateLegacyTicketClassification({ id: 2, descripcion: 'Falla sin etiqueta histórica' }, catalogs);
  assert.equal(unknown.areaId, undefined);
  assert.equal(unknown.clasificacionPendiente, true);

  const partial = migrateLegacyTicketClassification({
    id: 3,
    descripcion: 'Área afectada: Línea de cajas | Texto libre no clasificable',
  }, catalogs);
  assert.equal(partial.areaId, 'AREA_CAJAS');
  assert.equal(partial.categoriaId, undefined);
  assert.equal(partial.clasificacionPendiente, true);
});
