import { useRef, useState } from 'react';
import { changeOwnPassword } from '../../api/password';
import { validatePassword } from '../../../shared/password-policy.js';
import { ApiError, getApiErrorMessage } from '../../utils/api';
import { isSessionRejectedApiError } from '../../utils/format';
import type { SetStoredSession, ShowToast } from '../../types/actionDependencies';

export type PasswordField = 'currentPassword' | 'newPassword' | 'repeatPassword';
const emptyValues = { currentPassword: '', newPassword: '', repeatPassword: '' };
interface Options {
  username: string; setStoredSession: SetStoredSession; clearSession: () => void;
  showToast: ShowToast; closeSidebar: () => void; refreshSessionUser: () => Promise<void>;
}
export function usePasswordActions({ username, setStoredSession, clearSession, showToast, closeSidebar, refreshSessionUser }: Options) {
  const [isOpen, setIsOpen] = useState(false);
  const [values, setValues] = useState(emptyValues);
  const [errors, setErrors] = useState<Partial<Record<PasswordField, string>>>({});
  const [isSending, setIsSending] = useState(false);
  const busy = useRef(false);
  const [owner, setOwner] = useState(username);
  // A local logout or account switch also discards an unfinished credential draft.
  if (owner !== username) {
    setOwner(username); setIsOpen(false); setValues({ ...emptyValues }); setErrors({});
  }
  const reset = () => { setValues({ ...emptyValues }); setErrors({}); setIsOpen(false); };
  const close = () => { if (!busy.current) reset(); };
  const open = () => { closeSidebar(); setValues({ ...emptyValues }); setErrors({}); setIsOpen(true); };
  const submit = async (): Promise<PasswordField | undefined> => {
    if (busy.current) return;
    const current = values.currentPassword.trim(), next = values.newPassword.trim();
    const invalid: Partial<Record<PasswordField, string>> = {};
    if (!current) invalid.currentPassword = 'Escribe tu contraseña actual.';
    const policy = validatePassword(next);
    if (policy) invalid.newPassword = policy;
    else if (next === current || next === username) invalid.newPassword = 'Elige una contraseña distinta de la actual y del usuario.';
    if (next !== values.repeatPassword.trim() || !values.repeatPassword.trim()) invalid.repeatPassword = 'Las contraseñas no coinciden.';
    setErrors(invalid);
    const first = (Object.keys(emptyValues) as PasswordField[]).find((key) => invalid[key]);
    if (first) return first;
    busy.current = true; setIsSending(true);
    try {
      const result = await changeOwnPassword(current, next);
      reset();
      if (result.token === null) {
        clearSession();
        showToast('Contraseña actualizada. Inicia sesión con la nueva.', 'success');
      } else {
        setStoredSession(result);
        showToast('Contraseña actualizada. Se cerraron tus otras sesiones.', 'success');
      }
    } catch (error) {
      let code = '';
      if (error instanceof ApiError) {
        try { code = JSON.parse(error.message).code || ''; } catch { /* non-JSON backend */ }
      }
      if (code === 'INVALID_CURRENT_PASSWORD') {
        setErrors({ currentPassword: 'La contraseña actual es incorrecta.' });
        return 'currentPassword';
      }
      // La cuenta se marcó como compartida con esta sesión abierta: al actualizarla desaparece la opción.
      if (code === 'SHARED_ACCOUNT') { reset(); void refreshSessionUser(); }
      if (isSessionRejectedApiError(error)) { reset(); clearSession(); }
      showToast(getApiErrorMessage(error) || 'No se pudo cambiar la contraseña.', 'error');
    } finally { busy.current = false; setIsSending(false); }
  };
  return { isOpen, values, setValues, errors, isSending, open, close, submit };
}
