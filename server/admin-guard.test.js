// `countActiveAdmins`: el guard que impide quedarse sin ningún administrador.
//
// Las rutas de usuarios lo consultan con `excludeUserId` para simular "si saco a este,
// ¿queda alguno?" (users.js, al editar y al borrar). Si el conteo se equivoca hacia arriba,
// se puede desactivar o borrar al último admin y el sistema queda sin nadie que gestione
// usuarios; si se equivoca hacia abajo, se bloquean operaciones legítimas.

import assert from 'node:assert/strict';
import { test, describe } from 'node:test';
import { countActiveAdmins } from './utils/helpers.js';

const admin = (id, extra = {}) => ({ id, rol: 'admin', activo: true, ...extra });

describe('countActiveAdmins: qué cuenta como administrador activo', () => {
  test('cuenta solo los admin activos e ignora los demás roles', () => {
    const users = [
      admin(1),
      { id: 2, rol: 'tecnico', activo: true },
      { id: 3, rol: 'consulta', activo: true },
      { id: 4, rol: 'solicitante', activo: true },
      admin(5),
    ];
    // Un técnico o un solicitante nunca pueden sostener la gestión de usuarios.
    assert.equal(countActiveAdmins(users), 2);
  });

  test('un admin con activo === false no cuenta', () => {
    const users = [admin(1, { activo: false }), admin(2)];
    // Un admin desactivado no puede iniciar sesión: contarlo dejaría pasar el borrado del último real.
    assert.equal(countActiveAdmins(users), 1);
  });

  test('activo ausente (undefined) se trata como activo', () => {
    // Caracterización: el criterio es `activo !== false`, no `activo === true`. Coincide con
    // requireAuth, que también solo rechaza el `false` explícito.
    assert.equal(countActiveAdmins([{ id: 1, rol: 'admin' }]), 1);
  });

  test('un rol null, indefinido o desconocido no cuenta como admin', () => {
    const users = [
      { id: 1, rol: null, activo: true },
      { id: 2, activo: true },
      { id: 3, rol: 'superadmin', activo: true },
      { id: 4, rol: '', activo: true },
    ];
    // Fail-closed: ante un rol raro, no se asume privilegio.
    assert.equal(countActiveAdmins(users), 0);
  });

  test('la comparación de rol es literal: "Admin" con mayúscula no cuenta', () => {
    // Caracterización. Hoy es seguro porque el store normaliza los roles al guardar; si ese
    // supuesto cambiara, este conteo se quedaría corto en vez de largo (lado seguro).
    assert.equal(countActiveAdmins([{ id: 1, rol: 'Admin', activo: true }]), 0);
  });

  test('lista vacía devuelve 0', () => {
    assert.equal(countActiveAdmins([]), 0);
  });
});

describe('countActiveAdmins: excludeUserId', () => {
  test('excluye de verdad al usuario indicado', () => {
    const users = [admin(1), admin(2)];
    // Es la pregunta "¿queda alguno si saco al 1?".
    assert.equal(countActiveAdmins(users, 1), 1);
  });

  test('si solo hay un admin y se lo excluye, quedan 0 (dispara LAST_ADMIN)', () => {
    assert.equal(countActiveAdmins([admin(1), { id: 2, rol: 'tecnico', activo: true }], 1), 0);
  });

  test('compara por número aunque el id llegue como string', () => {
    const users = [admin(1), admin(2)];
    // Los ids de la URL (req.params.id) llegan como string.
    assert.equal(countActiveAdmins(users, '1'), 1);
    assert.equal(countActiveAdmins([admin('7'), admin(8)], 7), 1);
  });

  test('excludeUserId: null no excluye a nadie', () => {
    assert.equal(countActiveAdmins([admin(1), admin(2)], null), 2);
  });

  test('sin segundo argumento tampoco excluye a nadie', () => {
    assert.equal(countActiveAdmins([admin(1), admin(2)]), 2);
  });

  test('excluir un id inexistente no altera el conteo', () => {
    assert.equal(countActiveAdmins([admin(1), admin(2)], 999), 2);
  });

  test('excluir a un usuario que no es admin no altera el conteo', () => {
    const users = [admin(1), { id: 2, rol: 'tecnico', activo: true }];
    assert.equal(countActiveAdmins(users, 2), 1);
  });

  test('un excludeUserId no numérico no excluye a nadie', () => {
    // Number('abc') es NaN y NaN nunca es igual a nada: se cuenta a todos. Las rutas ya
    // validan el id con toInt antes de llegar acá.
    assert.equal(countActiveAdmins([admin(1)], 'abc'), 1);
  });
});
