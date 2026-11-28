// Paginación y recorte de auditoría en el bootstrap.
//
// `parsePagination` y `paginateList` sirven a los listados de tickets
// (`routes/tickets.js`), activos (`routes/activos.js`) y auditoría (`index.js`), y
// `getBootstrapAuditRows` recorta lo que viaja en `/api/bootstrap`. Las tres no tenían
// ninguna prueba: el único límite verificado era implícito, vía la prueba de integración.
//
// Importan por dos motivos distintos. Uno es el contrato de borde: una `page` fuera de
// rango, un `pageSize` enorme o una lista vacía no deben devolver basura ni reventar. El
// otro es que estas tres funciones eran el punto donde una variable de entorno mal escrita
// se convertía en "cero filas en todos los endpoints", porque `Math.min(candidato, NaN)`
// da NaN y `rows.slice(0, NaN)` da `[]`. Con la configuración saneada ese modo de fallo
// desaparece, pero el contrato de borde conviene fijarlo igual.

import assert from 'node:assert/strict';
import { test, describe } from 'node:test';

import {
  parsePagination,
  paginateList,
  getBootstrapAuditRows,
  PAGINATION_DEFAULT_PAGE_SIZE,
  PAGINATION_MAX_PAGE_SIZE,
  BOOTSTRAP_AUDIT_LIMIT,
} from './utils/helpers.js';

const filas = (n) => Array.from({ length: n }, (_, i) => ({ id: i + 1 }));

describe('las constantes de paginación son números usables', () => {
  test('ninguna es NaN y el techo no es menor que el tamaño por defecto', () => {
    assert.ok(Number.isFinite(PAGINATION_DEFAULT_PAGE_SIZE));
    assert.ok(Number.isFinite(PAGINATION_MAX_PAGE_SIZE));
    assert.ok(Number.isFinite(BOOTSTRAP_AUDIT_LIMIT));
    assert.ok(PAGINATION_DEFAULT_PAGE_SIZE > 0);
    assert.ok(PAGINATION_MAX_PAGE_SIZE >= PAGINATION_DEFAULT_PAGE_SIZE);
    assert.ok(BOOTSTRAP_AUDIT_LIMIT >= 0);
  });
});

describe('parsePagination', () => {
  test('sin parámetros usa página 1 y el tamaño por defecto', () => {
    assert.deepEqual(parsePagination({}), { page: 1, pageSize: PAGINATION_DEFAULT_PAGE_SIZE });
  });

  test('acepta números en texto, como llegan de la query string', () => {
    assert.deepEqual(parsePagination({ page: '3', pageSize: '15' }), { page: 3, pageSize: 15 });
  });

  test('una página inválida, cero o negativa cae en la 1', () => {
    for (const page of ['0', '-4', 'abc', '', null, undefined, {}]) {
      assert.equal(parsePagination({ page }).page, 1, `page=${JSON.stringify(page)}`);
    }
  });

  test('un pageSize inválido o no positivo cae en el tamaño por defecto', () => {
    for (const pageSize of ['0', '-10', 'muchos', '', null, undefined]) {
      assert.equal(
        parsePagination({ pageSize }).pageSize,
        PAGINATION_DEFAULT_PAGE_SIZE,
        `pageSize=${JSON.stringify(pageSize)}`,
      );
    }
  });

  test('un pageSize desmedido se recorta al techo', () => {
    // Sin este recorte, un cliente pediría el documento entero en una sola respuesta.
    assert.equal(parsePagination({ pageSize: '999999' }).pageSize, PAGINATION_MAX_PAGE_SIZE);
  });

  test('un pageSize decimal se trunca', () => {
    assert.equal(parsePagination({ pageSize: '15.9' }).pageSize, 15);
  });

  test('nunca devuelve NaN, cualquiera sea la query', () => {
    const entradas = [{}, { page: 'x', pageSize: 'y' }, { page: '1e999' }, { pageSize: 'Infinity' }];
    for (const query of entradas) {
      const { page, pageSize } = parsePagination(query);
      assert.ok(Number.isFinite(page), `page no finito con ${JSON.stringify(query)}`);
      assert.ok(Number.isFinite(pageSize), `pageSize no finito con ${JSON.stringify(query)}`);
      assert.ok(pageSize >= 1, 'un pageSize menor a 1 devolvería una página vacía');
    }
  });
});

describe('paginateList', () => {
  test('devuelve la primera página y los totales correctos', () => {
    const { items, pagination } = paginateList(filas(100), 1, 25);
    assert.equal(items.length, 25);
    assert.equal(items[0].id, 1);
    assert.deepEqual(pagination, { page: 1, pageSize: 25, total: 100, totalPages: 4 });
  });

  test('una página intermedia arranca en el desplazamiento correcto', () => {
    const { items, pagination } = paginateList(filas(100), 3, 25);
    assert.equal(items[0].id, 51);
    assert.equal(items.at(-1).id, 75);
    assert.equal(pagination.page, 3);
  });

  test('la última página puede venir incompleta', () => {
    const { items, pagination } = paginateList(filas(10), 3, 4);
    assert.deepEqual(items.map((f) => f.id), [9, 10]);
    assert.equal(pagination.totalPages, 3);
  });

  test('una página más allá del final se recorta a la última, no devuelve vacío', () => {
    // Importa para la UI: pedir la página 99 de 4 debe mostrar la 4, no una tabla en blanco.
    const { items, pagination } = paginateList(filas(100), 99, 25);
    assert.equal(pagination.page, 4);
    assert.equal(items.length, 25);
    assert.equal(items[0].id, 76);
  });

  test('una página cero o negativa se recorta a la primera', () => {
    assert.equal(paginateList(filas(10), 0, 5).pagination.page, 1);
    assert.equal(paginateList(filas(10), -3, 5).pagination.page, 1);
  });

  test('una lista vacía informa una página, no cero', () => {
    const { items, pagination } = paginateList([], 1, 25);
    assert.deepEqual(items, []);
    assert.deepEqual(pagination, { page: 1, pageSize: 25, total: 0, totalPages: 1 });
  });

  test('un pageSize mayor que el total devuelve todo en una página', () => {
    const { items, pagination } = paginateList(filas(7), 1, 25);
    assert.equal(items.length, 7);
    assert.equal(pagination.totalPages, 1);
  });

  test('las filas devueltas son las mismas referencias, sin copiar el documento', () => {
    const fuente = filas(5);
    const { items } = paginateList(fuente, 1, 5);
    assert.equal(items[0], fuente[0]);
  });
});

describe('getBootstrapAuditRows', () => {
  test('recorta al límite configurado', () => {
    const recortado = getBootstrapAuditRows(filas(500));
    assert.equal(recortado.length, Math.min(500, BOOTSTRAP_AUDIT_LIMIT));
  });

  test('una lista más corta que el límite pasa entera', () => {
    assert.equal(getBootstrapAuditRows(filas(3)).length, 3);
  });

  test('con el límite vigente devuelve algo: la auditoría no llega vacía por accidente', () => {
    // Antes, un BOOTSTRAP_AUDIT_LIMIT mal escrito daba NaN, `NaN <= 0` es false, y el
    // slice posterior devolvía []: la auditoría del bootstrap quedaba vacía en silencio.
    assert.ok(BOOTSTRAP_AUDIT_LIMIT > 0, 'el valor por defecto debe mostrar auditoría');
    assert.ok(getBootstrapAuditRows(filas(50)).length > 0);
  });

  test('una entrada que no es arreglo devuelve lista vacía sin lanzar', () => {
    for (const entrada of [null, undefined, 'x', 42, {}]) {
      assert.deepEqual(getBootstrapAuditRows(entrada), []);
    }
  });
});
