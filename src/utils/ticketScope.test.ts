import { expect, test } from 'vitest';
import type { TicketItem, UserSession } from '../types/app';
import { ticketBelongsToSessionUser, ticketVisibleToSessionUser } from './appHelpers';

const user: UserSession = { id: 8, username: 'gerente', nombre: 'Ana', rol: 'gerente', sucursal: 'TJ01' };
const ticket: TicketItem = { id: 1, activoTag: '', descripcion: 'Reporte', estado: 'Abierto', prioridad: 'MEDIA',
  fecha: '', sucursal: 'TJ01', requesterUserId: 9, solicitadoPorUsername: 'gerente' };

test('la sucursal permite seguimiento sin convertir al gerente en dueño', () => {
  expect(ticketVisibleToSessionUser(ticket, user)).toBe(true);
  expect(ticketBelongsToSessionUser(ticket, user)).toBe(false);
  expect(ticketVisibleToSessionUser({ ...ticket, sucursal: 'TC01' }, user)).toBe(false);
  expect(ticketVisibleToSessionUser({ ...ticket, requesterUserId: 8, sucursal: 'TC01' }, user)).toBe(true);
  expect(ticketVisibleToSessionUser(ticket, { ...user, sucursal: '' })).toBe(false);
});

test('el filtro usa la sucursal actual y falla cerrado con roles desconocidos o sin sesión', () => {
  expect(ticketVisibleToSessionUser(ticket, { ...user, sucursal: 'TC01' })).toBe(false);
  expect(ticketVisibleToSessionUser(ticket, { ...user, rol: 'inventado' as UserSession['rol'] })).toBe(false);
  expect(ticketVisibleToSessionUser({ ...ticket, requesterUserId: 8 }, { ...user, rol: 'inventado' as UserSession['rol'] })).toBe(true);
  expect(ticketVisibleToSessionUser(ticket, null)).toBe(false);
  for (const rol of ['admin', 'tecnico', 'consulta'] as const) {
    expect(ticketVisibleToSessionUser({ ...ticket, sucursal: 'TC01' }, { ...user, rol })).toBe(true);
  }
});
