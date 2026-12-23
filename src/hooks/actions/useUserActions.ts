import type React from 'react';
import { useCallback } from 'react';
import { apiRequest, getApiErrorMessage } from '../../utils/api';
import type { UserFormState, UserItem, UserRole, UserSession } from '../../types/app';
import type { RefreshAppData, ShowConfirm, ShowToast } from '../../types/actionDependencies';
import { isUserRole } from '../../utils/assets';
import { normalizeForCompare } from '../../utils/format';

interface UseUserActionsProps {
  sessionUser: UserSession | null;
  users: UserItem[];
  backendConnected: boolean;
  refreshAppData: RefreshAppData | null;
  showToast: ShowToast;
  showConfirm: ShowConfirm | null;
  canManageUsers: boolean;
  isValidUserBranch: (branch: string) => boolean;
  editingUserId: number | null;
  newUserForm: UserFormState;
  setNewUserForm: React.Dispatch<React.SetStateAction<UserFormState>>;
  setIsCreatingUser: React.Dispatch<React.SetStateAction<boolean>>;
  setEditingUserId: React.Dispatch<React.SetStateAction<number | null>>;
  setUserActionLoadingId: React.Dispatch<React.SetStateAction<number | null>>;
  resetNewUserForm: () => void;
}

export function useUserActions({
  sessionUser,
  users,
  backendConnected,
  refreshAppData,
  showToast,
  showConfirm,
  canManageUsers,
  isValidUserBranch,
  editingUserId,
  newUserForm,
  setNewUserForm,
  setIsCreatingUser,
  setEditingUserId,
  setUserActionLoadingId,
  resetNewUserForm,
}: UseUserActionsProps) {
  const ensureBackendConnected = useCallback(
    (action: string) => {
      if (backendConnected) return true;
      showToast(`${action} requiere conexión con el backend.`, 'warning');
      return false;
    },
    [backendConnected, showToast],
  );

  const refreshData = useCallback(async () => {
    if (!refreshAppData) return;
    await refreshAppData({ silent: true, force: true });
  }, [refreshAppData]);

  const handleCreateUser = async (e: React.FormEvent<HTMLFormElement>): Promise<boolean> => {
    e.preventDefault();
    if (!canManageUsers) {
      showToast('Solo administradores pueden crear usuarios', 'warning');
      return false;
    }

    const isEditing = editingUserId !== null;
    const nombre = newUserForm.nombre.trim();
    const username = newUserForm.username.trim().toLowerCase();
    const password = newUserForm.password;
    const departamento = newUserForm.departamento.trim().toUpperCase();
    const rol = newUserForm.rol;
    const email = newUserForm.email.trim().toLowerCase();
    const sucursal = newUserForm.sucursal.trim().toUpperCase();
    const { cuentaCompartida } = newUserForm;
    if (rol === 'gerente' && (!sucursal || !isValidUserBranch(sucursal))) {
      showToast('Un gerente necesita una sucursal activa.', 'warning');
      return false;
    }

    if (!nombre || !username || !departamento) {
      showToast('Completa nombre, usuario y cargo', 'warning');
      return false;
    }
    if (!isEditing && !password) {
      showToast('Password requerido para nuevo usuario', 'warning');
      return false;
    }
    if (!/^[a-z0-9._-]{3,32}$/.test(username)) {
      showToast('Usuario inválido: usa a-z, 0-9, ., _, - (3 a 32)', 'warning');
      return false;
    }
    if (password && password.length < 12) {
      showToast('El password debe tener al menos 12 caracteres', 'warning');
      return false;
    }
    // El correo es opcional, pero si viene tiene que ser valido: el backend lo rechaza
    // igual, y avisar aqui evita un viaje de ida y vuelta con un error generico.
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      showToast('Correo inválido', 'warning');
      return false;
    }
    if (users.some((user) => normalizeForCompare(user.username) === normalizeForCompare(username) && (!isEditing || user.id !== editingUserId))) {
      showToast('El usuario ya existe', 'warning');
      return false;
    }
    if (!ensureBackendConnected(isEditing ? 'Editar usuario' : 'Crear usuario')) return false;

    setIsCreatingUser(true);
    try {
      if (isEditing && editingUserId !== null) {
        // `email` se envia siempre en la edicion, incluso vacio: es como se borra un
        // correo. El backend distingue "no enviado" de "enviado vacio".
        const payload: Record<string, unknown> = { nombre, username, departamento, rol, email, sucursal, cuentaCompartida };
        if (password) payload.password = password;
        await apiRequest(`/users/${editingUserId}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        });
      } else {
        await apiRequest('/users', {
          method: 'POST',
          body: JSON.stringify({
            nombre,
            username,
            password,
            departamento,
            rol,
            email,
            sucursal,
            cuentaCompartida,
          }),
        });
      }

      await refreshData();
      showToast(isEditing ? `Usuario ${username} actualizado` : `Usuario ${username} creado`, 'success');
      resetNewUserForm();
      return true;
    } catch (error) {
      showToast(getApiErrorMessage(error) || 'No se pudo guardar el usuario', 'error');
      return false;
    } finally {
      setIsCreatingUser(false);
    }
  };

  const handleEditUser = (user: UserItem) => {
    if (!canManageUsers) return;
    const nextRole = isUserRole(user.rol) ? user.rol : ('solicitante' as UserRole);
    setNewUserForm({
      username: user.username,
      nombre: user.nombre,
      rol: nextRole,
      departamento: user.departamento || '',
      password: '',
      email: user.email || '',
      sucursal: user.sucursal || '',
      cuentaCompartida: user.cuentaCompartida === true,
    });
    setEditingUserId(user.id);
    // Ojo: NO se toca `isCreatingUser`. Esa bandera significa "hay un guardado en curso"
    // y el boton la usa para deshabilitarse. Encenderla al abrir el formulario dejaba el
    // boton en "Guardando..." desde el primer momento, sin forma de guardar nunca. Que el
    // formulario este en modo edicion ya lo dice `editingUserId`.
  };

  const handleToggleUserActive = async (user: UserItem): Promise<boolean> => {
    if (!canManageUsers) return false;
    if (!ensureBackendConnected('Cambiar estado de usuario')) return false;
    if (user.username === sessionUser?.username) {
      showToast('No puedes desactivar tu propio usuario', 'warning');
      return false;
    }

    setUserActionLoadingId(user.id);
    try {
      await apiRequest(`/users/${user.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ activo: !user.activo }),
      });
      await refreshData();
      showToast(user.activo ? 'Usuario desactivado' : 'Usuario activado', 'success');
      return true;
    } catch (error) {
      showToast(getApiErrorMessage(error) || 'No se pudo actualizar el estado del usuario', 'error');
      return false;
    } finally {
      setUserActionLoadingId(null);
    }
  };

  const handleDeleteUser = async (user: UserItem): Promise<boolean> => {
    if (!canManageUsers) return false;
    if (user.username === sessionUser?.username) {
      showToast('No puedes eliminar tu propio usuario', 'warning');
      return false;
    }

    const confirmacion = showConfirm
      ? await showConfirm(`Eliminar usuario ${user.username}?`)
      : window.confirm(`Eliminar usuario ${user.username}?`);
    if (!confirmacion) return false;
    if (!ensureBackendConnected('Eliminar usuarios')) return false;

    setUserActionLoadingId(user.id);
    try {
      await apiRequest(`/users/${user.id}`, { method: 'DELETE' });
      await refreshData();
      if (editingUserId === user.id) {
        resetNewUserForm();
      }
      showToast('Usuario eliminado', 'success');
      return true;
    } catch (error) {
      showToast(getApiErrorMessage(error) || 'No se pudo eliminar el usuario', 'error');
      return false;
    } finally {
      setUserActionLoadingId(null);
    }
  };

  return {
    handleCreateUser,
    handleEditUser,
    handleToggleUserActive,
    handleDeleteUser,
  };
}
