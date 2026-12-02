import React from 'react';
import { Sun, Moon, User } from 'lucide-react';
import { LogoGigantes } from '../brand/LogoGigantes';
import { Button } from '../ui/Button';
import { Field } from '../ui/Field';
import { Input } from '../ui/Input';
import { Toast } from '../ui/Toast';

interface LoginViewProps {
  theme: string;
  toggleTheme: () => void;
  handleLogin: (e: React.FormEvent<HTMLFormElement>) => Promise<void>;
  loginLoading: boolean;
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
  loginForm,
  setLoginForm,
  AUTHOR_SIGNATURE,
  toast,
  setToast,
}: LoginViewProps) {
  return (
    <div className="min-h-screen bg-surface-sunken flex items-center justify-center p-4 font-sans">
      <Button
        size="icon"
        className="fixed top-4 right-4 z-20 rounded-(--radius-control) text-text-muted transition-colors hover:bg-surface hover:text-text"
        onClick={toggleTheme}
        title={theme === 'dark' ? 'Cambiar a tema claro' : 'Cambiar a tema oscuro'}
      >
        {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
      </Button>
      <div className="bg-surface w-full max-w-[400px] rounded-(--radius-card) shadow-(--shadow-card) border border-border p-6 sm:p-8 text-center">
        <div className="flex items-center justify-center mb-2">
          <LogoGigantes className="block w-56 sm:w-64 max-w-full h-auto mx-auto" />
        </div>
        <p className="text-sm text-text-muted mb-8">
          IT Management System
        </p>

        <form onSubmit={handleLogin} className="space-y-4 text-left">
          <Field label="Usuario" htmlFor="login-username">
            <Input
              id="login-username"
              className="w-full"
              value={loginForm.username || ''}
              onChange={(e) => setLoginForm((prev) => ({ ...prev, username: e.target.value }))}
              placeholder="admin"
              autoComplete="username"
            />
          </Field>
          <Field label="Contraseña" htmlFor="login-password">
            <Input
              id="login-password"
              type="password"
              className="w-full"
              value={loginForm.password || ''}
              onChange={(e) => setLoginForm((prev) => ({ ...prev, password: e.target.value }))}
              placeholder="Ingresa tu contraseña"
              autoComplete="current-password"
            />
          </Field>
          <Button
            variant="primary"
            size="md"
            className="w-full"
            type="submit"
            disabled={loginLoading}
          >
            <User size={18} /> {loginLoading ? 'Entrando...' : 'Iniciar sesión'}
          </Button>
        </form>

        <div className="mt-6 text-left text-xs text-text-subtle">
          <p>Solicita tus credenciales al administrador del sistema.</p>
          <p className="mt-2">
            {AUTHOR_SIGNATURE}
          </p>
        </div>
      </div>
      {toast && (
        <Toast message={toast.message} type={toast.type} onClose={() => setToast(null)} />
      )}
    </div>
  );
}
