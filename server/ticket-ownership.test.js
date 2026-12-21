// Visibilidad de tickets por solicitante.
//
// Estas tres funciones son la frontera entre los expedientes de un solicitante y los del
// resto de la empresa: si una devuelve `true` de más, un usuario lee tickets ajenos. Hasta
// ahora solo estaban cubiertas de forma indirecta por la prueba de integración, donde un
// fallo aparece como "el listado trajo 4 en lugar de 3" y no señala la regla que se rompió.
//
// El contrato que fijan estas pruebas:
//   1. El id del solicitante manda. Si el ticket lo tiene, nada más decide.
//   2. Sin id, la identidad es el username, nunca el nombre visible (hay homónimos).
//   3. Sin id NI username, se niega. Un expediente legacy incompleto no se abre.

import assert from 'node:assert/strict';
import { test, describe } from 'node:test';
import { getTicketRequesterId, ticketBelongsToRequester } from '../shared/ticket-ownership.js';

import {
  ticketBelongsToUser,
  filterTicketsForUser,
  canAccessTicketByAuthUser,
} from './utils/helpers.js';

const SOLICITANTE = {
  id: 77,
  nombre: 'Ana Pérez',
  username: 'aperez',
  rol: 'solicitante',
};

test('legacy #13: ids null activan el respaldo por username sin conceder acceso por nombre visible', () => {
  const legacy = { requesterUserId: null, solicitadoPorId: null, solicitadoPorUsername: ' APEREZ ', solicitadoPor: SOLICITANTE.nombre };
  assert.equal(ticketBelongsToUser(legacy, SOLICITANTE), true);
  assert.equal(ticketBelongsToUser({ ...legacy, solicitadoPorUsername: 'otro' }, SOLICITANTE), false);
  assert.equal(ticketBelongsToUser({ ...legacy, requesterUserId: 78 }, SOLICITANTE), false);
  assert.equal(ticketBelongsToUser({ ...legacy, solicitadoPorUsername: '' }, SOLICITANTE), false);
});

test('legacy #13: ids vacíos nunca convierten al usuario cero o sin id en dueño', () => {
  const legacy = { requesterUserId: null, solicitadoPorId: null };
  for (const id of [0, undefined, null, '', -1, 0.5]) {
    assert.equal(ticketBelongsToUser(legacy, { id }), false);
  }
});

test('legacy #13: el extractor solo admite ids enteros seguros positivos y respeta el campo vigente', () => {
  for (const value of [null, undefined, '', '  ', 0, '0', -1, '-77', 77.5, '77.5', 'no numérico', NaN,
    Infinity, Number.MAX_SAFE_INTEGER + 1, true, [], {}, Symbol('id')]) {
    assert.equal(getTicketRequesterId({ requesterUserId: value, solicitadoPorId: null }), null);
  }
  for (const value of [77, '77', ' 77 ', Number.MAX_SAFE_INTEGER]) {
    assert.equal(getTicketRequesterId({ requesterUserId: value }), Number(value));
    assert.equal(getTicketRequesterId({ requesterUserId: null, solicitadoPorId: value }), Number(value));
  }
  assert.equal(getTicketRequesterId({ requesterUserId: 78, solicitadoPorId: 77 }), 78);
  assert.equal(getTicketRequesterId({ requesterUserId: 0, solicitadoPorId: 77 }), null);
  assert.equal(getTicketRequesterId(null), null);
  assert.equal(getTicketRequesterId(undefined), null);
  assert.equal(ticketBelongsToRequester({ requesterUserId: '77', solicitadoPorUsername: 'otro' }, { id: '77' }), true);
  assert.equal(ticketBelongsToRequester({ requesterUserId: 77, solicitadoPorUsername: 'aperez' }, { id: 0, username: 'aperez' }), false);
});

test('el gerente ve su sucursal actual más sus tickets de otras sucursales, sin heredar su propiedad', () => {
  const gerente = { ...SOLICITANTE, rol: 'gerente', sucursal: ' tj01 ' };
  const tickets = [
    { id: 1, requesterUserId: 78, sucursal: 'TJ01' },
    { id: 2, requesterUserId: 77, sucursal: 'TJ02' },
    { id: 3, requesterUserId: 78, sucursal: 'TJ02' },
    { id: 4, requesterUserId: 78, sucursal: '' },
  ];
  assert.deepEqual(filterTicketsForUser(tickets, gerente).map((ticket) => ticket.id), [1, 2]);
  assert.equal(canAccessTicketByAuthUser({ authUser: gerente }, tickets[0]), true);
  assert.equal(ticketBelongsToUser(tickets[0], gerente), false);
  assert.equal(canAccessTicketByAuthUser({ authUser: gerente }, tickets[2]), false);
  assert.deepEqual(filterTicketsForUser(tickets, { ...gerente, sucursal: '' }).map((ticket) => ticket.id), [2]);
  assert.deepEqual(filterTicketsForUser(tickets, { ...gerente, sucursal: 'TJ02' }).map((ticket) => ticket.id), [2, 3]);
  assert.deepEqual(filterTicketsForUser(tickets, { ...gerente, rol: 'inventado' }).map((ticket) => ticket.id), [2]);
});

function ticket(overrides = {}) {
  return { id: 1, estado: 'Abierto', activoTag: 'PC-001', ...overrides };
}

describe('ticketBelongsToUser — el id del solicitante es la autoridad', () => {
  test('reconoce al dueño por requesterUserId', () => {
    assert.equal(ticketBelongsToUser(ticket({ requesterUserId: 77 }), SOLICITANTE), true);
  });

  test('niega cuando el requesterUserId es de otro usuario', () => {
    assert.equal(ticketBelongsToUser(ticket({ requesterUserId: 78 }), SOLICITANTE), false);
  });

  test('acepta solicitadoPorId como alias legacy', () => {
    assert.equal(ticketBelongsToUser(ticket({ solicitadoPorId: 77 }), SOLICITANTE), true);
    assert.equal(ticketBelongsToUser(ticket({ solicitadoPorId: 78 }), SOLICITANTE), false);
  });

  test('requesterUserId gana sobre solicitadoPorId cuando ambos existen', () => {
    // Si los dos campos discrepan, el nuevo manda: el alias no debe reabrir un ticket
    // que el campo vigente ya atribuyó a otra persona.
    assert.equal(
      ticketBelongsToUser(ticket({ requesterUserId: 78, solicitadoPorId: 77 }), SOLICITANTE),
      false,
    );
  });

  test('un id numérico en texto sigue identificando al dueño', () => {
    // El documento JSONB ha guardado ids como string en expedientes viejos.
    assert.equal(ticketBelongsToUser(ticket({ requesterUserId: '77' }), SOLICITANTE), true);
  });

  test('con id presente, un username coincidente NO concede acceso', () => {
    // Esta es la regla que hace que el id sea "la autoridad": una vez que el ticket
    // declara un id, el username deja de ser una segunda puerta de entrada.
    assert.equal(
      ticketBelongsToUser(
        ticket({ requesterUserId: 78, solicitadoPorUsername: 'aperez' }),
        SOLICITANTE,
      ),
      false,
    );
  });
});

describe('ticketBelongsToUser — sin id, la identidad es el username', () => {
  test('reconoce al dueño por username', () => {
    assert.equal(
      ticketBelongsToUser(ticket({ solicitadoPorUsername: 'aperez' }), SOLICITANTE),
      true,
    );
  });

  test('compara el username sin distinguir mayúsculas ni espacios extremos', () => {
    assert.equal(
      ticketBelongsToUser(ticket({ solicitadoPorUsername: '  APerez  ' }), SOLICITANTE),
      true,
    );
  });

  test('niega cuando el username es de otra persona', () => {
    assert.equal(
      ticketBelongsToUser(ticket({ solicitadoPorUsername: 'jlopez' }), SOLICITANTE),
      false,
    );
  });

  test('un id no numérico cae al username en lugar de abrir el ticket', () => {
    // Number('') y Number(null) dan 0, que ES finito: el contrato exige que un id
    // vacío no se confunda con el id 0 ni deje pasar a cualquiera.
    assert.equal(
      ticketBelongsToUser(
        ticket({ requesterUserId: 'N/D', solicitadoPorUsername: 'aperez' }),
        SOLICITANTE,
      ),
      true,
    );
    assert.equal(
      ticketBelongsToUser(
        ticket({ requesterUserId: 'N/D', solicitadoPorUsername: 'jlopez' }),
        SOLICITANTE,
      ),
      false,
    );
  });
});

describe('ticketBelongsToUser — falla cerrado', () => {
  test('un expediente sin id ni username se niega aunque el nombre visible coincida', () => {
    // El nombre visible es forjable por homonimia: dos "Ana Pérez" en plantilla y el
    // ticket de una se abriría a la otra. Por eso no cuenta como identidad.
    assert.equal(
      ticketBelongsToUser(ticket({ solicitadoPor: 'Ana Pérez' }), SOLICITANTE),
      false,
    );
  });

  test('un ticket o un usuario ausente se niegan', () => {
    assert.equal(ticketBelongsToUser(null, SOLICITANTE), false);
    assert.equal(ticketBelongsToUser(undefined, SOLICITANTE), false);
    assert.equal(ticketBelongsToUser(ticket({ requesterUserId: 77 }), null), false);
    assert.equal(ticketBelongsToUser(ticket({ requesterUserId: 77 }), undefined), false);
  });

  test('un usuario sin id ni username no hereda ningún ticket', () => {
    const anonimo = { rol: 'solicitante' };
    assert.equal(ticketBelongsToUser(ticket({ solicitadoPorUsername: 'aperez' }), anonimo), false);
    assert.equal(ticketBelongsToUser(ticket({ solicitadoPor: 'Ana Pérez' }), anonimo), false);
  });
});

describe('filterTicketsForUser — recorta el listado al solicitante', () => {
  const tickets = [
    ticket({ id: 1, requesterUserId: 77 }),
    ticket({ id: 2, requesterUserId: 78 }),
    ticket({ id: 3, solicitadoPorUsername: 'aperez' }),
    ticket({ id: 4, solicitadoPor: 'Ana Pérez' }),
  ];

  test('un solicitante solo recibe los suyos', () => {
    const visibles = filterTicketsForUser(tickets, SOLICITANTE);
    assert.deepEqual(visibles.map((t) => t.id), [1, 3]);
  });

  test('admin, técnico y consulta reciben el listado completo', () => {
    for (const rol of ['admin', 'tecnico', 'consulta']) {
      const visibles = filterTicketsForUser(tickets, { id: 1, username: 'x', rol });
      assert.equal(visibles.length, tickets.length, `el rol ${rol} debe ver todo`);
    }
  });

  test('tolera una lista ausente o corrupta sin lanzar', () => {
    assert.deepEqual(filterTicketsForUser([], SOLICITANTE), []);
    assert.deepEqual(filterTicketsForUser([null, undefined], SOLICITANTE), []);
  });

  test('el rol llega normalizado: una variante de capitalización no debe abrir el listado', () => {
    // normalizeDbShape pasa `rol` por normalizeUserRole al leer, así que en producción
    // el valor ya viene en minúsculas. Esta prueba fija que el filtro no dependa de que
    // esa normalización haya corrido: si alguien construye el usuario por otra vía,
    // "Solicitante" tiene que seguir recortando el listado y no entregarlo entero.
    const visibles = filterTicketsForUser(tickets, { ...SOLICITANTE, rol: 'Solicitante' });
    assert.deepEqual(visibles.map((t) => t.id), [1, 3]);
  });
});

describe('canAccessTicketByAuthUser — misma regla desde req.authUser', () => {
  test('el solicitante accede a su ticket y no al ajeno', () => {
    const req = { authUser: SOLICITANTE };
    assert.equal(canAccessTicketByAuthUser(req, ticket({ requesterUserId: 77 })), true);
    assert.equal(canAccessTicketByAuthUser(req, ticket({ requesterUserId: 78 })), false);
  });

  test('los demás roles acceden a cualquier ticket', () => {
    for (const rol of ['admin', 'tecnico', 'consulta']) {
      const req = { authUser: { id: 1, username: 'x', rol } };
      assert.equal(canAccessTicketByAuthUser(req, ticket({ requesterUserId: 78 })), true);
    }
  });

  test('una petición sin authUser no accede a nada', () => {
    // Sin sesión no hay rol, y un rol vacío no debe caer en la rama "no es solicitante,
    // ve todo". requireAuth ya corta antes, pero la función no debe depender de eso.
    assert.equal(canAccessTicketByAuthUser({}, ticket({ requesterUserId: 78 })), false);
    assert.equal(canAccessTicketByAuthUser({ authUser: null }, ticket({ requesterUserId: 78 })), false);
  });
});
