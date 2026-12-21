import { expect, test } from 'vitest';
import type { TicketItem, UserSession } from '../types/app';
import { ticketBelongsToSessionUser } from './appHelpers';
import { getTicketRequesterId, ticketBelongsToRequester } from '../../shared/ticket-ownership.js';

const user: UserSession = { id: 77, username: 'aperez', nombre: 'Ana Pérez', rol: 'solicitante' };
const legacy: TicketItem = { id: 1, descripcion: 'Reporte antiguo', activoTag: '', estado: 'Abierto', prioridad: 'MEDIA', fecha: '',
  requesterUserId: null, solicitadoPorId: null, solicitadoPorUsername: ' APEREZ ', solicitadoPor: user.nombre };

test('legacy #13: ids null activan el respaldo por username, nunca por nombre visible o contra un id ajeno', () => {
  expect(ticketBelongsToSessionUser(legacy, user)).toBe(true);
  expect(ticketBelongsToSessionUser({ ...legacy, solicitadoPorUsername: 'otro' }, user)).toBe(false);
  expect(ticketBelongsToSessionUser({ ...legacy, requesterUserId: 78 }, user)).toBe(false);
  expect(ticketBelongsToSessionUser({ ...legacy, solicitadoPorUsername: '' }, user)).toBe(false);
});

test('legacy #13: ids vacíos no conceden propiedad a un usuario cero o sin id', () => {
  for (const id of [0, undefined, null, '', -1, 0.5]) {
    expect(ticketBelongsToSessionUser({ ...legacy, solicitadoPorUsername: '' }, { id } as unknown as UserSession)).toBe(false);
  }
});

test('legacy #13: tabla de ids válidos e inválidos y precedencia de aliases compartida con el servidor', () => {
  for (const value of [null, undefined, '', '  ', 0, '0', -1, '-77', 77.5, '77.5', 'no numérico', NaN,
    Infinity, Number.MAX_SAFE_INTEGER + 1, true, [], {}, Symbol('id')]) {
    expect(getTicketRequesterId({ requesterUserId: value, solicitadoPorId: null })).toBeNull();
  }
  for (const value of [77, '77', ' 77 ', Number.MAX_SAFE_INTEGER]) {
    expect(getTicketRequesterId({ requesterUserId: value })).toBe(Number(value));
    expect(getTicketRequesterId({ requesterUserId: null, solicitadoPorId: value })).toBe(Number(value));
  }
  expect(getTicketRequesterId({ requesterUserId: 78, solicitadoPorId: 77 })).toBe(78);
  expect(getTicketRequesterId({ requesterUserId: 0, solicitadoPorId: 77 })).toBeNull();
  expect(getTicketRequesterId(null)).toBeNull();
  expect(getTicketRequesterId(undefined)).toBeNull();
  expect(ticketBelongsToRequester({ requesterUserId: '77', solicitadoPorUsername: 'otro' }, { id: '77' })).toBe(true);
  expect(ticketBelongsToRequester({ requesterUserId: 77, solicitadoPorUsername: 'aperez' }, { id: 0, username: 'aperez' })).toBe(false);
  expect(ticketBelongsToRequester(null, user)).toBe(false);
  expect(ticketBelongsToRequester(legacy, undefined)).toBe(false);
});
