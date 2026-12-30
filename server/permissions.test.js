import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  PERMISSIONS,
  READ_PERMISSIONS,
  ADMIN_ONLY_PERMISSIONS,
  EDITOR_PERMISSIONS,
  TICKET_AUTHOR_PERMISSIONS,
  roleHasPermission,
} from '../shared/permissions.js';
import {
  USER_ROLE_ORDER,
  canEditByRole,
  canCreateTicketsByRole,
  getTicketScope,
  isRestrictedViewer,
  normalizeStoredUserRole,
} from './domain/roles.js';
import { getCatalogsFromDb } from './utils/helpers.js';

// La matriz de permisos se introduce SIN cambiar el comportamiento: cada permiso debe
// otorgarse exactamente a los mismos roles que hoy autorizan los helpers booleanos.
// Si esta equivalencia se rompe, el refactor abrió (o cerró) un acceso.

test('los permisos de administrador se otorgan solo al rol admin', () => {
  for (const role of USER_ROLE_ORDER) {
    for (const permission of ADMIN_ONLY_PERMISSIONS) {
      assert.equal(
        roleHasPermission(role, permission),
        role === 'admin',
        `${role} / ${permission}`,
      );
    }
  }
});

test('los permisos de edición equivalen exactamente a canEditByRole', () => {
  for (const role of USER_ROLE_ORDER) {
    for (const permission of EDITOR_PERMISSIONS) {
      assert.equal(
        roleHasPermission(role, permission),
        canEditByRole(role),
        `${role} / ${permission}`,
      );
    }
  }
});

test('los permisos de autoría de tickets equivalen exactamente a canCreateTicketsByRole', () => {
  for (const role of USER_ROLE_ORDER) {
    for (const permission of TICKET_AUTHOR_PERMISSIONS) {
      assert.equal(
        roleHasPermission(role, permission),
        canCreateTicketsByRole(role),
        `${role} / ${permission}`,
      );
    }
  }
});

test('el rol consulta no obtiene ningún permiso de escritura', () => {
  assert.deepEqual(PERMISSIONS.filter((permission) => roleHasPermission('consulta', permission)), READ_PERMISSIONS);
});

test('los grupos cubren el catálogo completo y no se solapan', () => {
  const union = [...ADMIN_ONLY_PERMISSIONS, ...EDITOR_PERMISSIONS, ...TICKET_AUTHOR_PERMISSIONS, ...READ_PERMISSIONS];
  assert.equal(new Set(union).size, union.length, 'ningún permiso puede estar en dos grupos');
  assert.deepEqual([...union].sort(), [...PERMISSIONS].sort());
});

test('falla cerrado ante permisos o roles desconocidos', () => {
  assert.equal(roleHasPermission('admin', 'permiso.inventado'), false);
  assert.equal(roleHasPermission('rol.inventado', 'tickets.create'), false);
  assert.equal(roleHasPermission('', 'tickets.create'), false);
  assert.equal(roleHasPermission(undefined, 'tickets.create'), false);
});

test('el gerente tiene exactamente los permisos de autor, sin permisos técnicos', () => {
  assert.deepEqual(PERMISSIONS.filter((permission) => roleHasPermission('gerente', permission)), [...TICKET_AUTHOR_PERMISSIONS]);
});

test('el alcance es explícito para los cinco roles y falla cerrado para desconocidos', () => {
  for (const [role, scope] of Object.entries({ admin: 'all', tecnico: 'all', consulta: 'all', gerente: 'branch', solicitante: 'own', inventado: 'own' })) {
    assert.equal(getTicketScope(role), scope, role);
    assert.equal(isRestrictedViewer(role), scope !== 'all', role);
  }
  assert.equal(getTicketScope(null), 'own');
  assert.equal(getTicketScope(' GERENTE '), 'branch');
  assert.equal(normalizeStoredUserRole(' INVENTADO '), 'inventado', 'la normalización no convierte un rol desconocido en consulta');
});

test('el catálogo agrega gerente si falta y conserva las filas personalizadas o desactivadas', () => {
  const existing = { value: 'tecnico', label: 'Soporte propio', permissions: 'Descripción propia', activo: false };
  const catalogs = getCatalogsFromDb({ catalogos: { roles: [existing] } });
  assert.deepEqual(catalogs.roles.find((role) => role.value === 'tecnico'), existing);
  assert.deepEqual(catalogs.roles.find((role) => role.value === 'gerente'), {
    value: 'gerente', label: 'Gerente de sucursal', permissions: 'Seguimiento de tickets de su sucursal', activo: true,
  });
  const manager = { value: 'gerente', label: 'Gerencia propia', permissions: 'Texto propio', activo: false };
  assert.deepEqual(getCatalogsFromDb({ catalogos: { roles: [existing, manager] } }).roles.find((role) => role.value === 'gerente'), manager);
});
