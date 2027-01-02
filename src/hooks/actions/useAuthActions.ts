import { useState, useCallback } from 'react';
import { apiRequest, getApiErrorMessage } from '../../utils/api';
import type { LoginResponse } from '../../types/app';
import type { SetStoredSession, ShowToast } from '../../types/actionDependencies';

interface UseAuthActionsProps {
  clearSession: () => void;
  setStoredSession: SetStoredSession;
  showToast: ShowToast;
}

export function useAuthActions({
  clearSession,
  setStoredSession,
  showToast,
}: UseAuthActionsProps) {
  const [loginForm, setLoginForm] = useState({ username: '', password: '' });
  const [loginLoading, setLoginLoading] = useState(false);
  const [loginError, setLoginError] = useState('');
  const [loginFieldErrors, setLoginFieldErrors] = useState<{ username?: string; password?: string }>({});

  const handleLogin = async (e?: React.FormEvent<HTMLFormElement>) => {
    if (e) e.preventDefault();
    setLoginError('');
    setLoginFieldErrors({});
    if (!loginForm.username.trim() || !loginForm.password.trim()) {
      setLoginFieldErrors({
        username: !loginForm.username.trim() ? 'Escribe tu usuario.' : undefined,
        password: !loginForm.password.trim() ? 'Escribe tu contraseña.' : undefined,
      });
      setLoginError('Completa los campos indicados para continuar.');
      return;
    }
    setLoginLoading(true);

    try {
      const auth = await apiRequest<LoginResponse>('/auth/login', {
        method: 'POST',
        body: JSON.stringify(loginForm),
      });
      setStoredSession({
        user: auth.user,
        token: auth.token,
        loggedAt: auth.loggedAt,
      });
      showToast(`Bienvenido ${auth.user.nombre}`, 'success');
    } catch (error) {
      const message = getApiErrorMessage(error);
      setLoginError(message || 'No se pudo conectar con el servidor. Comprueba la conexión y vuelve a intentarlo.');
    } finally {
      setLoginLoading(false);
    }
  };

  const handleLogout = useCallback(async () => {
    try {
      await apiRequest('/auth/logout', { method: 'POST' });
    } catch {
      // Ignora error de logout remoto y limpia sesión local de todas formas.
    }
    clearSession();
  }, [clearSession]);

  return {
    loginForm,
    setLoginForm,
    loginLoading,
    loginError,
    loginFieldErrors,
    handleLogin,
    handleLogout,
  };
}
