// `findTicketAssignee`: decide a quién se le puede asignar un ticket a partir de un texto.
//
// Solo resuelve a usuarios que pueden atender (admin y técnico, vía `canEditByRole`) y que
// siguen activos. Si resolviera a un solicitante o a un usuario de consulta, un ticket
// quedaría asignado a alguien que no puede verlo en la cola de atención ni resolverlo.

import assert from 'node:assert/strict';
import { test, describe } from 'node:test';
import { findTicketAssignee } from './utils/helpers.js';

const ana = { id: 1, nombre: 'Ana Pérez', username: 'aperez', rol: 'tecnico', activo: true };
const root = { id: 2, nombre: 'Root', username: 'root', rol: 'admin', activo: true };

describe('findTicketAssignee: resolución por nombre y username', () => {
  test('resuelve por nombre', () => {
    assert.equal(findTicketAssignee([ana, root], 'Ana Pérez'), ana);
  });

  test('resuelve por username', () => {
    assert.equal(findTicketAssignee([ana, root], 'aperez'), ana);
  });

  test('un admin también puede ser asignatario', () => {
    assert.equal(findTicketAssignee([ana, root], 'root'), root);
  });

  test('ignora mayúsculas', () => {
    assert.equal(findTicketAssignee([ana], 'ANA PÉREZ'), ana);
    assert.equal(findTicketAssignee([ana], 'APEREZ'), ana);
  });

  test('ignora acentos en ambos lados', () => {
    // El texto suele venir de un formulario o de un import sin tildes.
    assert.equal(findTicketAssignee([ana], 'ana perez'), ana);
    const sinTilde = { ...ana, nombre: 'Ana Perez' };
    assert.equal(findTicketAssignee([sinTilde], 'Ana Pérez'), sinTilde);
  });

  test('recorta espacios alrededor del valor', () => {
    assert.equal(findTicketAssignee([ana], '  aperez  '), ana);
  });
});

describe('findTicketAssignee: quién NO puede ser asignatario', () => {
  test('no resuelve a un solicitante', () => {
    const sol = { id: 3, nombre: 'Luis', username: 'luis', rol: 'solicitante', activo: true };
    // Un solicitante no puede atender tickets.
    assert.equal(findTicketAssignee([sol], 'Luis'), null);
    assert.equal(findTicketAssignee([sol], 'luis'), null);
  });

  test('no resuelve a un usuario de consulta', () => {
    const con = { id: 4, nombre: 'Marta', username: 'marta', rol: 'consulta', activo: true };
    assert.equal(findTicketAssignee([con], 'Marta'), null);
  });

  test('no resuelve a un rol desconocido, nulo o ausente', () => {
    const raros = [
      { id: 5, nombre: 'X', username: 'x1', rol: 'superadmin', activo: true },
      { id: 6, nombre: 'Y', username: 'y1', rol: null, activo: true },
      { id: 7, nombre: 'Z', username: 'z1', activo: true },
    ];
    for (const valor of ['X', 'Y', 'Z']) {
      assert.equal(findTicketAssignee(raros, valor), null, `resolvió ${valor}`);
    }
  });

  test('ignora a los usuarios con activo === false', () => {
    const baja = { ...ana, activo: false };
    // Asignar a alguien desactivado dejaría el ticket huérfano.
    assert.equal(findTicketAssignee([baja], 'Ana Pérez'), null);
    assert.equal(findTicketAssignee([baja], 'aperez'), null);
  });

  test('si el homónimo inactivo está primero, resuelve al activo', () => {
    const baja = { ...ana, id: 10, activo: false };
    assert.equal(findTicketAssignee([baja, ana], 'aperez'), ana);
  });

  test('tolera entradas nulas dentro de la lista', () => {
    assert.equal(findTicketAssignee([null, undefined, ana], 'aperez'), ana);
  });
});

describe('findTicketAssignee: sin valor o sin coincidencia', () => {
  test('devuelve null con valor vacío, solo espacios, null o undefined', () => {
    for (const valor of ['', '   ', null, undefined]) {
      assert.equal(findTicketAssignee([ana], valor), null);
    }
  });

  test('devuelve null cuando nadie coincide', () => {
    assert.equal(findTicketAssignee([ana, root], 'nadie'), null);
  });

  test('no hace coincidencia parcial', () => {
    // Un prefijo no debe asignar al azar: la igualdad es exacta tras normalizar.
    assert.equal(findTicketAssignee([ana], 'Ana'), null);
    assert.equal(findTicketAssignee([ana], 'apere'), null);
  });

  test('lista vacía devuelve null', () => {
    assert.equal(findTicketAssignee([], 'aperez'), null);
  });
});

describe('findTicketAssignee: colisión entre nombre de uno y username de otro', () => {
  // CARACTERIZACIÓN: documenta el comportamiento actual, no necesariamente el deseable.
  // La función usa `Array.prototype.find` con un OR entre nombre y username, así que NO hay
  // precedencia entre ambos campos: gana el primero de la lista que coincida por cualquiera
  // de los dos. El orden de `users` decide, y ese orden es el de inserción en la base.
  // Un username no tiene por qué ser distinto de los nombres visibles, de modo que la
  // colisión es posible (p. ej. un usuario cuyo nombre es "soporte" y otro con username "soporte").
  const porNombre = { id: 20, nombre: 'soporte', username: 'jlopez', rol: 'tecnico', activo: true };
  const porUsername = { id: 21, nombre: 'Juan Soporte', username: 'soporte', rol: 'tecnico', activo: true };

  test('gana el primero de la lista aunque coincida por username', () => {
    assert.equal(findTicketAssignee([porUsername, porNombre], 'soporte'), porUsername);
  });

  test('gana el primero de la lista aunque coincida por nombre', () => {
    assert.equal(findTicketAssignee([porNombre, porUsername], 'soporte'), porNombre);
  });

  test('el nombre NO tiene prioridad sobre el username: solo cuenta el orden', () => {
    const a = findTicketAssignee([porNombre, porUsername], 'soporte');
    const b = findTicketAssignee([porUsername, porNombre], 'soporte');
    assert.notEqual(a, b, 'invertir el orden cambia el resultado');
  });
});
