import assert from 'node:assert/strict';
import { test } from 'node:test';
import { validateNonWorkingDays, normalizeNonWorkingDays, isRealCalendarDate } from '../shared/non-working-days.js';
import { buildSlaCalendar, buildSlaPolicyDefinition, getSlaCalendar, getSlaPolicyDefinition, createSlaAssignment, calcSlaDueDate } from './modules/sla-calendar.js';
import { createSlaAssignment as assignFromDb, normalizeCatalogState } from './utils/helpers.js';
import { recordTicketWaitTransition, syncTicketCycle } from './domain/ticket-lifecycle.js';
import { parseTicketWaitReason } from '../shared/ticket-wait-policy.js';

const days = [{ fecha: '2026-12-25', nombre: 'Navidad' }];
const db = { catalogos: { diasNoLaborables: days } };

test('valida fechas reales, bisiestos, nombres, duplicados y máximo de 200 sin descartar errores', () => {
  assert.equal(isRealCalendarDate('2028-02-29'), true);
  for (const fecha of ['2026-02-29', '2026-02-31', '2026-13-01', '2026-2-01', 'fecha', null]) assert.equal(isRealCalendarDate(fecha), false);
  for (const value of [null, {}, 'x', [null], [{ fecha: '2026-02-31', nombre: 'Inválido' }], [...days, ...days],
    [{ fecha: '2026-12-25', nombre: ' ' }], [{ fecha: '2026-12-25', nombre: 'a'.repeat(81) }],
    Array.from({ length: 201 }, () => days[0])]) {
    assert.equal(validateNonWorkingDays(value).ok, false);
  }
  const twoHundred = Array.from({ length: 200 }, (_, index) => ({ fecha: new Date(Date.UTC(2026, 0, index + 1)).toISOString().slice(0, 10), nombre: 'a'.repeat(80) }));
  assert.equal(normalizeNonWorkingDays(twoHundred).length, 200);
  assert.deepEqual(normalizeNonWorkingDays(), []);
  assert.deepEqual(normalizeNonWorkingDays([...days, { fecha: '2026-01-01', nombre: ' Año nuevo ' }]), [{ fecha: '2026-01-01', nombre: 'Año nuevo' }, ...days]);
  assert.deepEqual(normalizeCatalogState({}).diasNoLaborables, []);
});

test('catálogo vacío conserva calendario, política, versión y vencimiento originales', () => {
  const empty = { catalogos: { diasNoLaborables: [] } };
  assert.strictEqual(getSlaCalendar(empty), getSlaCalendar());
  assert.strictEqual(getSlaPolicyDefinition(empty), getSlaPolicyDefinition());
  const start = Date.parse('2026-12-24T21:00:00Z');
  assert.deepEqual(assignFromDb('ALTA', start, new Date(start).toISOString(), empty), createSlaAssignment('ALTA', start, new Date(start).toISOString()));
  assert.equal(assignFromDb('ALTA', start, new Date(start).toISOString(), empty).fechaLimite, calcSlaDueDate('ALTA', start));
});

test('une variable y catálogo ordenados, sin duplicados; versión depende de fechas, no nombres', () => {
  const env = { SLA_HOLIDAYS: '2026-12-25,2026-01-01,2026-12-25', SLA_TIMEZONE: 'America/Mexico_City' };
  const mixed = [...days, { fecha: '2026-12-24', nombre: 'Día acordado' }];
  assert.deepEqual(buildSlaCalendar(env, mixed).holidays, ['2026-01-01', '2026-12-24', '2026-12-25']);
  assert.equal(buildSlaPolicyDefinition(env, days).version, buildSlaPolicyDefinition(env).version);
  assert.notEqual(buildSlaPolicyDefinition(env, mixed).version, buildSlaPolicyDefinition(env).version);
  assert.equal(buildSlaPolicyDefinition(env, mixed).version, buildSlaPolicyDefinition(env, mixed.map((day) => ({ ...day, nombre: 'Otro nombre' }))).version);
  assert.equal(buildSlaPolicyDefinition({ ...env, SLA_POLICY_VERSION: 'manual-v1' }, mixed).version, 'manual-v1');
});

test('ALTA jueves 24-dic-2026 15:00 con viernes no laborable vence lunes 28 a las 11:00', () => {
  const start = Date.parse('2026-12-24T15:00:00-06:00');
  const policy = buildSlaPolicyDefinition({ SLA_TIMEZONE: 'America/Mexico_City' }, days);
  assert.equal(createSlaAssignment('ALTA', start, new Date(start).toISOString(), policy).fechaLimite, '2026-12-28T17:00:00.000Z');
});

test('las pausas conservan el calendario guardado; legacy sin copia usa el catálogo actual', () => {
  const start = '2026-12-24T21:00:00.000Z';
  const base = { id: 14, estado: 'En Proceso', prioridad: 'ALTA', fechaCreacion: start,
    fechaLimite: '2026-12-25T20:00:00.000Z' };
  const withSnapshot = { ...base, slaActual: createSlaAssignment('ALTA', Date.parse(start), start, buildSlaPolicyDefinition({ SLA_TIMEZONE: 'America/Mexico_City' })) };
  const legacy = { ...base, id: 15 };
  const close = (ticket, catalog) => {
    syncTicketCycle(ticket);
    ticket.estado = 'En Espera';
    recordTicketWaitTransition(ticket, 'En Proceso', start, parseTicketWaitReason('USUARIO'), 1, catalog);
    ticket.estado = 'En Proceso';
    return recordTicketWaitTransition(ticket, 'En Espera', '2026-12-26T15:00:00.000Z', null, 1, catalog);
  };
  assert.equal(close(withSnapshot, db).minutosPausados, 660, 'jueves 2h y viernes 9h con su calendario original');
  assert.equal(close(legacy, db).minutosPausados, 120, 'legacy omite el viernes con el calendario actual');
});

test('lectura tolerante: conserva válidos, primera fecha repetida y máximo 200, sin mutar la entrada', () => {
  for (const value of [null, {}, 'texto', undefined]) {
    assert.doesNotThrow(() => normalizeNonWorkingDays(value));
    assert.deepEqual(normalizeNonWorkingDays(value), []);
  }
  const mixed = [null, {}, 'texto', { fecha: '2026-02-31', nombre: 'Irreal' },
    { fecha: '2026-01-01', nombre: '' }, { fecha: '2026-01-02', nombre: 'x'.repeat(81) },
    { fecha: '2026-12-25', nombre: ' Primera ' }, { fecha: '2026-12-25', nombre: 'Duplicada' },
    { fecha: '2026-01-01', nombre: 'Año nuevo' }];
  const before = structuredClone(mixed);
  const expected = [{ fecha: '2026-01-01', nombre: 'Año nuevo' }, { fecha: '2026-12-25', nombre: 'Primera' }];
  assert.deepEqual(normalizeNonWorkingDays(mixed), expected);
  assert.deepEqual(normalizeCatalogState({ diasNoLaborables: mixed }).diasNoLaborables, expected);
  assert.deepEqual(buildSlaCalendar({}, mixed).holidays, expected.map((day) => day.fecha));
  assert.deepEqual(mixed, before);
  const oversized = Array.from({ length: 205 }, (_, index) => ({
    fecha: new Date(Date.UTC(2026, 0, index + 1)).toISOString().slice(0, 10), nombre: 'Válido',
  }));
  assert.deepEqual(normalizeNonWorkingDays([null, ...oversized]), oversized.slice(0, 200));
  assert.equal(validateNonWorkingDays(mixed).ok, false);
  assert.equal(validateNonWorkingDays(oversized).ok, false);
});
