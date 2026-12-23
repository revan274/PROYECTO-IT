import { act, renderHook } from '@testing-library/react';
import type { FormEvent } from 'react';
import { describe, expect, test, vi } from 'vitest';

import type { UserFormState, UserItem, UserSession } from '../../types/app';
import { useUserActions } from './useUserActions';

const USUARIO: UserItem = {
  id: 7,
  nombre: 'ADMIN IT',
  username: 'admin',
  rol: 'admin',
  departamento: 'IT',
  activo: true,
  email: 'admin@empresa.com',
};

const FORM_VACIO: UserFormState = {
  username: '',
  nombre: '',
  rol: 'solicitante',
  departamento: '',
  password: '',
  email: '',
  sucursal: '',
  cuentaCompartida: false,
};

const SESION: UserSession = {
  id: 1,
  nombre: 'Otro Admin',
  username: 'otro',
  rol: 'admin',
  departamento: 'IT',
};

function montar(overrides: Partial<Parameters<typeof useUserActions>[0]> = {}) {
  const setNewUserForm = vi.fn();
  const setIsCreatingUser = vi.fn();
  const setEditingUserId = vi.fn();
  const showToast = vi.fn();
  const resetNewUserForm = vi.fn();

  const { result } = renderHook(() => useUserActions({
    sessionUser: SESION,
    users: [USUARIO],
    backendConnected: true,
    refreshAppData: null,
    showToast,
    showConfirm: null,
    canManageUsers: true,
    isValidUserBranch: () => true,
    editingUserId: null,
    newUserForm: FORM_VACIO,
    setNewUserForm,
    setIsCreatingUser,
    setEditingUserId,
    setUserActionLoadingId: vi.fn(),
    resetNewUserForm,
    ...overrides,
  }));

  return { result, setNewUserForm, setIsCreatingUser, setEditingUserId, showToast, resetNewUserForm };
}

test.each([null, 7])('el formulario muestra el 409 del servidor y conserva el borrador al guardar usuario %s', async (editingUserId) => {
  const message = 'Ese nombre de usuario aparece en tickets antiguos sin dueño identificado. Elige otro.';
  vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ error: message }), {
    status: 409, headers: { 'Content-Type': 'application/json' },
  })));
  try {
    const { result, showToast, resetNewUserForm } = montar({ editingUserId, users: [], newUserForm: {
      ...FORM_VACIO, nombre: 'Cuenta Nueva', username: 'legacy.orphan.13', departamento: 'IT', password: 'Password.Nueva.123',
    } });
    await act(async () => {
      expect(await result.current.handleCreateUser({ preventDefault: vi.fn() } as unknown as FormEvent<HTMLFormElement>)).toBe(false);
    });
    expect(showToast).toHaveBeenCalledWith(message, 'error');
    expect(resetNewUserForm).not.toHaveBeenCalled();
  } finally {
    vi.unstubAllGlobals();
  }
});

describe('cuenta compartida', () => {
  async function enviar(accion: (result: ReturnType<typeof montar>['result']) => Promise<unknown>, overrides = {}) {
    const fetchMock = vi.fn<typeof fetch>(async () => new Response('{}', { headers: { 'Content-Type': 'application/json' } }));
    vi.stubGlobal('fetch', fetchMock);
    try {
      const { result } = montar(overrides);
      await act(async () => { await accion(result); });
      return JSON.parse(String(fetchMock.mock.calls[0][1]?.body));
    } finally {
      vi.unstubAllGlobals();
    }
  }
  const guardar = (result: ReturnType<typeof montar>['result']) => result.current.handleCreateUser(
    { preventDefault: vi.fn() } as unknown as FormEvent<HTMLFormElement>,
  );
  const formulario = {
    ...FORM_VACIO, nombre: 'Caja', username: 'caja.compartida', departamento: 'IT', password: 'Password.Nueva.123',
  };

  test.each([
    ['alta', null, true], ['alta', null, false], ['edición', 7, true], ['edición', 7, false],
  ])('la %s envía el valor elegido', async (_caso, editingUserId, cuentaCompartida) => {
    const payload = await enviar(guardar, { editingUserId, newUserForm: { ...formulario, cuentaCompartida } });
    expect(payload.cuentaCompartida).toBe(cuentaCompartida);
  });

  test('activar o desactivar no la envía, para no pisar el valor guardado', async () => {
    const payload = await enviar((result) => result.current.handleToggleUserActive({ ...USUARIO, cuentaCompartida: true }));
    expect(payload).toEqual({ activo: false });
  });

  test.each([[true, true], [false, false], [undefined, false]])('editar carga %s como %s', (guardado, esperado) => {
    const { result, setNewUserForm } = montar();
    result.current.handleEditUser({ ...USUARIO, cuentaCompartida: guardado });
    expect(setNewUserForm).toHaveBeenCalledWith(expect.objectContaining({ cuentaCompartida: esperado }));
  });
});

describe('handleEditUser', () => {
  // El boton de guardar lee `isCreatingUser` para deshabilitarse y mostrar "Guardando...".
  // Abrir el formulario no es guardar: si al pulsar "Editar" se enciende esa bandera, el
  // boton nace deshabilitado y el usuario NUNCA puede guardar sus cambios.
  test('abrir la edicion no marca que haya un guardado en curso', () => {
    const { result, setIsCreatingUser } = montar();

    result.current.handleEditUser(USUARIO);

    expect(setIsCreatingUser).not.toHaveBeenCalledWith(true);
  });

  test('abrir la edicion carga la ficha en el formulario', () => {
    const { result, setNewUserForm, setEditingUserId } = montar();

    result.current.handleEditUser(USUARIO);

    expect(setEditingUserId).toHaveBeenCalledWith(USUARIO.id);
    expect(setNewUserForm).toHaveBeenCalledWith(expect.objectContaining({
      username: 'admin',
      nombre: 'ADMIN IT',
      rol: 'admin',
      email: 'admin@empresa.com',
      sucursal: '',
      // La contrasena nunca se precarga: no viaja al cliente y dejarla vacia significa
      // "no la cambies".
      password: '',
    }));
  });
});
