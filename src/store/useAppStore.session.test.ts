import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import type { StoredSession } from '../types/app';
import { readStoredSession } from '../utils/app';
import { useAppStore } from './useAppStore';

const session: StoredSession = {
  user: { id: 601, username: 'solicitante', nombre: 'Solicitante', rol: 'solicitante' },
  token: 'token-original',
  loggedAt: '2026-12-14T12:00:00.000Z',
};

const response = (user: StoredSession['user']) => new Response(JSON.stringify({ user }), {
  headers: { 'Content-Type': 'application/json' },
});

beforeEach(() => {
  window.sessionStorage.clear();
  useAppStore.getState().setStoredSession(session);
});

afterEach(() => {
  useAppStore.getState().logout();
  vi.unstubAllGlobals();
});

test('un perfil idéntico con distinto orden de propiedades conserva el objeto de sesión', async () => {
  const user = { rol: session.user.rol, nombre: session.user.nombre, username: session.user.username, id: session.user.id };
  vi.stubGlobal('fetch', vi.fn(async () => response(user)));
  const originalUser = useAppStore.getState().sessionUser;
  await useAppStore.getState().refreshSessionUser();
  expect(useAppStore.getState().sessionUser).toBe(originalUser);
  expect(readStoredSession()).toEqual(session);
});

test.each(['logout', 'otra-sesion'])('una respuesta tardía de auth/me no sobrescribe %s', async (change) => {
  let finish!: (value: Response) => void;
  vi.stubGlobal('fetch', vi.fn(() => new Promise<Response>((resolve) => { finish = resolve; })));
  const pending = useAppStore.getState().refreshSessionUser();
  const replacement = { ...session, token: 'token-nuevo' };
  if (change === 'logout') useAppStore.getState().logout();
  else useAppStore.getState().setStoredSession(replacement);
  finish(response({ ...session.user, sucursal: 'TC01' }));
  await pending;
  expect(readStoredSession()).toEqual(change === 'logout' ? null : replacement);
  expect(useAppStore.getState().sessionUser).toEqual(change === 'logout' ? null : replacement.user);
});
