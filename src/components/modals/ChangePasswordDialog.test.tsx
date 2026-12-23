import { beforeEach, describe, expect, test, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, act, renderHook } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { ChangePasswordDialog } from './ChangePasswordDialog';
import { usePasswordActions } from '../../hooks/actions/usePasswordActions';
import { AppSidebar } from '../layout/AppSidebar';
import { apiRequest, readStoredSession, writeStoredSession } from '../../utils/app';
import { isSessionRejectedApiError } from '../../utils/format';
import { useAppStore } from '../../store/useAppStore';
import { useAuditActions } from '../../hooks/actions/useAuditActions';
import { buildDefaultAuditFilters } from '../../utils/app';
import { useAppBootstrap } from '../../hooks/useAppBootstrap';
import type { StoredSession } from '../../types/app';

const user = { id: 501, nombre: 'Persona ficticia', username: 'persona.ficticia', rol: 'consulta' as const, departamento: 'IT' };
const session = (token: string): StoredSession => ({ user, token, loggedAt: new Date().toISOString() });
const secret = () => crypto.randomUUID();
const toast = vi.fn(), clear = vi.fn(), closeSidebar = vi.fn(), refreshSessionUser = vi.fn(async () => undefined);
function Harness() {
  const actions = usePasswordActions({ username: user.username, showToast: toast, clearSession: clear,
    setStoredSession: writeStoredSession, closeSidebar, refreshSessionUser });
  return <MemoryRouter><AppSidebar navItems={[]} sidebarOpen getItemHref={() => '/'} onCloseSidebar={closeSidebar}
    onLogout={vi.fn()} onChangePassword={actions.open} authorBrand="Cuenta ficticia" />
    {actions.isOpen && <ChangePasswordDialog username={user.username} actions={actions} />}</MemoryRouter>;
}
const open = () => fireEvent.click(screen.getByRole('button', { name: 'Cambiar contraseña' }));
const fill = () => {
  const current = secret(), next = secret();
  fireEvent.change(screen.getByLabelText('Contraseña actual'), { target: { value: current } });
  fireEvent.change(screen.getByLabelText('Nueva contraseña'), { target: { value: next } });
  fireEvent.change(screen.getByLabelText('Repetir nueva contraseña'), { target: { value: next } });
  return { currentPassword: current, newPassword: next };
};
const response = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
beforeEach(() => { vi.restoreAllMocks(); vi.clearAllMocks(); window.sessionStorage.clear(); writeStoredSession(session('initial-token')); });

describe('cambio de contraseña propia', () => {
  test('abre desde el menú, cierra el cajón, valida y enfoca; cerrar limpia y oculta', async () => {
    render(<Harness />); open();
    expect(closeSidebar).toHaveBeenCalled();
    expect(screen.getByText('Mínimo 12 caracteres. Una frase larga es fácil de recordar.')).not.toBeNull();
    expect(screen.getByLabelText('Contraseña actual').getAttribute('autocomplete')).toBe('current-password');
    fireEvent.click(screen.getByRole('button', { name: 'Guardar contraseña' }));
    await waitFor(() => expect(document.activeElement).toBe(screen.getByLabelText('Contraseña actual')));
    expect(screen.getByLabelText('Contraseña actual').getAttribute('aria-invalid')).toBe('true');
    expect(document.getElementById(screen.getByLabelText('Contraseña actual').getAttribute('aria-describedby')!)?.textContent).toBe('Escribe tu contraseña actual.');
    fill(); fireEvent.click(screen.getByRole('button', { name: 'Mostrar contraseñas' }));
    expect(screen.getByRole('button', { name: 'Mostrar contraseñas' }).getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
    expect(screen.queryByRole('dialog')).toBeNull(); open();
    for (const label of ['Contraseña actual', 'Nueva contraseña', 'Repetir nueva contraseña']) expect((screen.getByLabelText(label) as HTMLInputElement).value).toBe('');
    expect(screen.getByLabelText('Nueva contraseña').getAttribute('type')).toBe('password');
  });
  test('un envío, conserva token nuevo y limpia valores al terminar', async () => {
    let resolve!: (value: Response) => void;
    const fetchMock = vi.fn<typeof fetch>(() => new Promise<Response>((done) => { resolve = done; })); vi.stubGlobal('fetch', fetchMock);
    render(<Harness />); open(); const values = fill();
    const submit = screen.getByRole('button', { name: 'Guardar contraseña' });
    fireEvent.click(submit); fireEvent.submit(submit.closest('form')!);
    expect(fetchMock).toHaveBeenCalledTimes(1); expect((submit as HTMLButtonElement).disabled).toBe(true);
    expect(JSON.parse(fetchMock.mock.calls[0][1]!.body as string)).toEqual(values);
    await act(async () => resolve(response(session('rotated-token'))));
    expect(readStoredSession()?.token).toBe('rotated-token');
    expect(toast).toHaveBeenCalledWith('Contraseña actualizada. Se cerraron tus otras sesiones.', 'success');
    expect(screen.queryByRole('dialog')).toBeNull(); open(); expect((screen.getByLabelText('Contraseña actual') as HTMLInputElement).value).toBe('');
  });
  test('token null cierra sesión y avisa que la contraseña cambió', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => response({ passwordChanged: true, token: null })));
    render(<Harness />); open(); fill(); fireEvent.click(screen.getByRole('button', { name: 'Guardar contraseña' }));
    await waitFor(() => expect(clear).toHaveBeenCalledTimes(1));
    expect(toast).toHaveBeenCalledWith('Contraseña actualizada. Inicia sesión con la nueva.', 'success');
    expect(screen.queryByRole('dialog')).toBeNull();
  });
  test('tras INVALID_CURRENT_PASSWORD enfoca la actual después de habilitarla y conserva la sesión', async () => {
    let rejectPassword!: (value: Response) => void;
    vi.stubGlobal('fetch', vi.fn(() => new Promise<Response>((resolve) => { rejectPassword = resolve; })));
    render(<Harness />); open(); fill();
    const current = screen.getByLabelText('Contraseña actual') as HTMLInputElement;
    const submit = screen.getByRole('button', { name: 'Guardar contraseña' });
    // fireEvent.click no mueve el foco: reproducir el foco real del botón evita un falso positivo.
    submit.focus();
    expect(document.activeElement).toBe(submit);
    fireEvent.click(submit);
    expect(current.disabled).toBe(true);
    await act(async () => {
      rejectPassword(response({ code: 'INVALID_CURRENT_PASSWORD', error: 'La contraseña actual es incorrecta.' }, 400));
    });
    expect(screen.getByText('La contraseña actual es incorrecta.')).not.toBeNull();
    expect(current.disabled).toBe(false);
    expect(document.activeElement).toBe(current);
    expect(clear).not.toHaveBeenCalled();
  });
  test('SHARED_ACCOUNT cierra y limpia el diálogo, conserva la sesión y actualiza el usuario', async () => {
    const message = 'Esta cuenta es compartida. Pide a un administrador que cambie la contraseña.';
    vi.stubGlobal('fetch', vi.fn(async () => response({ code: 'SHARED_ACCOUNT', error: message }, 403)));
    render(<Harness />); open(); fill(); fireEvent.click(screen.getByRole('button', { name: 'Guardar contraseña' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(toast).toHaveBeenCalledWith(message, 'error');
    expect(refreshSessionUser).toHaveBeenCalledTimes(1);
    expect(clear).not.toHaveBeenCalled();
    expect(readStoredSession()?.token).toBe('initial-token');
    open(); expect((screen.getByLabelText('Contraseña actual') as HTMLInputElement).value).toBe('');
  });
  test('valida coincidencia, máximo y contraseña distinta sin petición', async () => {
    const fetchMock = vi.fn(); vi.stubGlobal('fetch', fetchMock); render(<Harness />); open(); fill();
    fireEvent.change(screen.getByLabelText('Nueva contraseña'), { target: { value: secret().repeat(4) } });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar contraseña' }));
    await waitFor(() => expect(document.activeElement).toBe(screen.getByLabelText('Nueva contraseña')));
    expect(screen.getByText('La contraseña no puede superar 128 caracteres.')).not.toBeNull();
    expect(screen.getByText('Las contraseñas no coinciden.')).not.toBeNull(); expect(fetchMock).not.toHaveBeenCalled();
    const { currentPassword } = fill(); fireEvent.change(screen.getByLabelText('Nueva contraseña'), { target: { value: currentPassword } });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar contraseña' }));
    expect(await screen.findByText('Elige una contraseña distinta de la actual y del usuario.')).not.toBeNull();
  });
});

test('rechazo central ignora 401/403 de token anterior; mantiene rechazo del vigente', async () => {
  let resolve!: (value: Response) => void;
  vi.stubGlobal('fetch', vi.fn(() => new Promise<Response>((done) => { resolve = done; })));
  const pending = apiRequest('/auditoria').catch((error: unknown) => error);
  writeStoredSession(session('rotated-token')); resolve(response({}, 401));
  expect(isSessionRejectedApiError(await pending)).toBe(false);
  vi.stubGlobal('fetch', vi.fn(async () => response({}, 401)));
  expect(isSessionRejectedApiError(await apiRequest('/bootstrap').catch((error: unknown) => error))).toBe(true);
  vi.stubGlobal('fetch', vi.fn(async () => response({ error: 'Tu rol está deshabilitado en catálogo.' }, 403)));
  const stale = apiRequest('/auditoria').catch((error: unknown) => error);
  writeStoredSession(session('latest-token'));
  expect(isSessionRejectedApiError(await stale)).toBe(false);
});

function BootstrapHarness({ rejected }: { rejected: () => void }) { useAppBootstrap({ onSessionRejected: rejected }); return null; }
test.each([false, true])('bootstrap 401: token rotado=%s conserva/cierra la sesión correctamente', async (rotate) => {
  const rejected = vi.fn(); let rejectBootstrap!: (value: Response) => void;
  vi.stubGlobal('fetch', vi.fn(async (input: string | URL | Request) => {
    if (String(input).includes('/auth/me')) return response({ user });
    return new Promise<Response>((resolve) => { rejectBootstrap = resolve; });
  }));
  useAppStore.getState().setStoredSession(session('initial-token'));
  const view = render(<BootstrapHarness rejected={rejected} />);
  await waitFor(() => expect(rejectBootstrap).toBeTypeOf('function'));
  if (rotate) writeStoredSession(session('rotated-token'));
  await act(async () => rejectBootstrap(response({}, 401)));
  expect(rejected).toHaveBeenCalledTimes(rotate ? 0 : 1); view.unmount(); useAppStore.getState().logout();
});


test.each([false, true])('auditoría 401: token rotado=%s conserva/cierra la sesión correctamente', async (rotate) => {
  let resolve!: (value: Response) => void;
  vi.stubGlobal('fetch', vi.fn(() => new Promise<Response>((done) => { resolve = done; })));
  const rejected = vi.fn();
  const { result } = renderHook(() => useAuditActions({ hasSession: true, backendConnected: true,
    isRestrictedUser: false, view: 'dashboard', auditFilters: buildDefaultAuditFilters(), auditPage: 1, auditPageSize: 25,
    clearSession: rejected, showToast: vi.fn(), setAuditRemoteRows: vi.fn(), setAuditPagination: vi.fn(),
    setAuditSummary: vi.fn(), setAuditIntegrity: vi.fn(), setAuditAlerts: vi.fn(), setIsAuditLoading: vi.fn(),
  }));
  const pending = result.current.loadAllAuditRows({});
  if (rotate) writeStoredSession(session('rotated-token'));
  await act(async () => { resolve(response({}, 401)); await pending; });
  expect(rejected).toHaveBeenCalledTimes(rotate ? 0 : 1);
});
