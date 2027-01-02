import React, { useEffect, useRef } from 'react';
import { Sun, Moon, User } from 'lucide-react';
import { LogoGigantes } from '../brand/LogoGigantes';
import { Button } from '../ui/Button';
import { Field } from '../ui/Field';
import { Input } from '../ui/Input';
import { Toast } from '../ui/Toast';
import { FeedbackState } from '../ui/FeedbackState';

interface LoginViewProps {
  theme: string;
  toggleTheme: () => void;
  handleLogin: (e: React.FormEvent<HTMLFormElement>) => Promise<void>;
  loginLoading: boolean;
  loginError: string;
  loginFieldErrors: { username?: string; password?: string };
  loginForm: { username: string; password: string };
  setLoginForm: React.Dispatch<React.SetStateAction<{ username: string; password: string }>>;
  AUTHOR_SIGNATURE: string;
  toast: { message: string; type: 'success' | 'warning' | 'error' } | null;
  setToast: (toast: { message: string; type: 'success' | 'warning' | 'error' } | null) => void;
}

export function LoginView({
  theme,
  toggleTheme,
  handleLogin,
  loginLoading,
  loginError,
  loginFieldErrors,
  loginForm,
  setLoginForm,
  AUTHOR_SIGNATURE,
  toast,
  setToast,
}: LoginViewProps) {
  const errorRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (loginError && !loginLoading) errorRef.current?.focus();
  }, [loginError, loginLoading]);
  return (
    <main
      aria-label="Inicio de sesión"
      className="min-h-screen bg-surface-sunken flex items-center justify-center p-4 font-sans"
    >
      <Button
        size="icon"
        className="fixed top-4 right-4 z-20 rounded-(--radius-control) text-text-muted transition-colors hover:bg-surface hover:text-text"
        onClick={toggleTheme}
        title={theme === 'dark' ? 'Cambiar a tema claro' : 'Cambiar a tema oscuro'}
        aria-label={theme === 'dark' ? 'Cambiar a tema claro' : 'Cambiar a tema oscuro'}
      >
        {theme === 'dark' ? <Sun size={16} aria-hidden="true" /> : <Moon size={16} aria-hidden="true" />}
      </Button>
      <div className="bg-surface w-full max-w-[400px] rounded-(--radius-card) shadow-(--shadow-card) border border-border p-6 sm:p-8 text-center">
        <div className="flex items-center justify-center mb-2">
          <LogoGigantes className="block w-56 sm:w-64 max-w-full h-auto mx-auto" />
        </div>
        <p className="text-sm text-text-muted mb-8">IT Management System</p>

        <h1 className="mb-4 text-xl font-semibold text-text">Acceso a Mesa IT</h1>
        <form onSubmit={handleLogin} noValidate aria-busy={loginLoading} className="space-y-4 text-left">
          {loginError && (
            <div ref={errorRef} tabIndex={-1} id="login-error">
              <FeedbackState kind="error" title="No se pudo iniciar sesión" description={loginError} />
            </div>
          )}
          <Field
            label="Usuario"
            htmlFor="login-username"
            required
            error={loginFieldErrors.username}
            errorId="login-username-error"
          >
            <Input
              id="login-username"
              name="username"
              required
              invalid={!!loginFieldErrors.username}
              aria-describedby={loginFieldErrors.username ? 'login-username-error' : undefined}
              className="w-full"
              value={loginForm.username || ''}
              onChange={(e) => setLoginForm((prev) => ({ ...prev, username: e.target.value }))}
              placeholder="admin"
              autoComplete="username"
            />
          </Field>
          <Field
            label="Contraseña"
            htmlFor="login-password"
            required
            error={loginFieldErrors.password}
            errorId="login-password-error"
          >
            <Input
              id="login-password"
              name="password"
              required
              invalid={!!loginFieldErrors.password}
              aria-describedby={loginFieldErrors.password ? 'login-password-error' : undefined}
              type="password"
              className="w-full"
              value={loginForm.password || ''}
              onChange={(e) => setLoginForm((prev) => ({ ...prev, password: e.target.value }))}
              placeholder="Ingresa tu contraseña"
              autoComplete="current-password"
            />
          </Field>
          <Button variant="primary" size="md" className="w-full" type="submit" disabled={loginLoading}>
            <User size={18} aria-hidden="true" /> {loginLoading ? 'Entrando...' : 'Iniciar sesión'}
          </Button>
        </form>

        <div className="mt-6 text-left text-xs text-text-subtle">
          <p>Solicita tus credenciales al administrador del sistema.</p>
          <p className="mt-2">{AUTHOR_SIGNATURE}</p>
        </div>
      </div>
      {toast && <Toast message={toast.message} type={toast.type} onClose={() => setToast(null)} />}
    </main>
  );
}
