import assert from 'node:assert/strict';
import { test } from 'node:test';

import { DEFAULT_BUSINESS_CALENDAR, isWithinBusinessHours } from '../shared/business-calendar.js';
import {
  MINUTOS_DE_AVISO_POR_DEFECTO,
  TIPO_AVISO_SLA,
  TIPO_ESCALAMIENTO_SLA,
  leerMinutosDeAviso,
  leerMinutosDeGracia,
  leerAntiguedadMaxDias,
  leerEscalamientoHabilitado,
  revisarSlaUnaVez,
  ticketsParaEscalar,
  ticketsPorVencer,
} from './modules/sla-watcher.js';
import { MOTIVOS } from './modules/ticket-notifications.js';
import { createNotificationLedger, NOTIFICATION_STATES } from './modules/notification-ledger.js';

const MINUTO = 60_000;
// Miercoles 9 de septiembre de 2026, 10:00 en America/Mexico_City (UTC-6).
const MIERCOLES_10H = Date.parse('2026-09-09T16:00:00.000Z');
// Mismo dia, 03:00 local: fuera de jornada.
const MIERCOLES_3H = Date.parse('2026-09-09T09:00:00.000Z');

function ticket(extra = {}) {
  return {
    id: 1,
    estado: 'Abierto',
    prioridad: 'ALTA',
    asignadoA: '',
    fechaLimite: new Date(MIERCOLES_10H + 30 * MINUTO).toISOString(),
    ...extra,
  };
}

function ledgerQueSiempreConcede() {
  const reclamados = [];
  return {
    reclamados,
    async iniciar(id, tipo) { reclamados.push(`${id}:${tipo}`); return { acquired: true, token: `${id}:${tipo}` }; },
    async marcarEnviada() { return true; },
    async marcarFallida() { return true; },
  };
}

test('avisa solo dentro de la ventana: ni vencido, ni demasiado pronto', () => {
  const tickets = [
    ticket({ id: 1, fechaLimite: new Date(MIERCOLES_10H + 30 * MINUTO).toISOString() }),
    ticket({ id: 2, fechaLimite: new Date(MIERCOLES_10H - 5 * MINUTO).toISOString() }),
    ticket({ id: 3, fechaLimite: new Date(MIERCOLES_10H + 8 * 60 * MINUTO).toISOString() }),
  ];

  const elegidos = ticketsPorVencer(tickets, MIERCOLES_10H, 60).map((t) => t.id);

  assert.deepEqual(elegidos, [1]);
});

test('un ticket cerrado o sin fecha limite nunca entra', () => {
  const tickets = [
    ticket({ id: 10, estado: 'Cerrado' }),
    ticket({ id: 11, estado: 'Resuelto' }),
    ticket({ id: 12, fechaLimite: '' }),
    ticket({ id: 13, fechaLimite: 'no es una fecha' }),
  ];

  assert.deepEqual(ticketsPorVencer(tickets, MIERCOLES_10H, 60), []);
});

test('una lista ausente no rompe la revision', () => {
  assert.deepEqual(ticketsPorVencer(undefined, MIERCOLES_10H, 60), []);
  assert.deepEqual(ticketsPorVencer([null, undefined], MIERCOLES_10H, 60), []);
});

test('el margen de aviso se limita a valores utiles', () => {
  assert.equal(leerMinutosDeAviso('90'), 90);
  assert.equal(leerMinutosDeAviso(''), MINUTOS_DE_AVISO_POR_DEFECTO);
  assert.equal(leerMinutosDeAviso('cero'), MINUTOS_DE_AVISO_POR_DEFECTO);
  assert.equal(leerMinutosDeAviso('-5'), MINUTOS_DE_AVISO_POR_DEFECTO);
  // Un margen mayor a una jornada haria que todo ticket naciera "por vencer".
  assert.equal(leerMinutosDeAviso('99999'), 12 * 60);
});

test('fuera de jornada no se avisa: un correo de madrugada no lo lee nadie', async () => {
  const enviados = [];
  const resumen = await revisarSlaUnaVez({
    leerDb: async () => ({ tickets: [ticket()], users: [] }),
    ledger: ledgerQueSiempreConcede(),
    ahoraMs: MIERCOLES_3H,
    enviar: (aviso) => { enviados.push(aviso); return { sent: true }; },
  });

  assert.equal(resumen.motivo, 'fuera-de-jornada');
  assert.equal(enviados.length, 0);
});

test('con responsable el aviso es personal; sin responsable se difunde', async () => {
  const users = [
    { nombre: 'Tono Tecnico', rol: 'tecnico', activo: true, email: 'tono@losgigantes.mx' },
    { nombre: 'Ana Admin', rol: 'admin', activo: true, email: 'ana@losgigantes.mx' },
  ];
  const enviados = [];
  await revisarSlaUnaVez({
    leerDb: async () => ({
      tickets: [ticket({ id: 1, asignadoA: 'Tono Tecnico' }), ticket({ id: 2, asignadoA: '' })],
      users,
    }),
    ledger: ledgerQueSiempreConcede(),
    ahoraMs: MIERCOLES_10H,
    enviar: (aviso) => { enviados.push(aviso); return { sent: true }; },
  });

  assert.equal(enviados.length, 2);
  assert.deepEqual(enviados[0].destinatarios, ['tono@losgigantes.mx']);
  assert.equal(enviados[0].motivo, MOTIVOS.POR_VENCER);
  assert.deepEqual(enviados[1].destinatarios.sort(), ['ana@losgigantes.mx', 'tono@losgigantes.mx']);
});

test('si el registro dice que ya se aviso, no se repite', async () => {
  const enviados = [];
  const resumen = await revisarSlaUnaVez({
    leerDb: async () => ({ tickets: [ticket()], users: [] }),
    ledger: { async iniciar() { return { acquired: false }; } },
    ahoraMs: MIERCOLES_10H,
    enviar: (aviso) => { enviados.push(aviso); return { sent: true }; },
  });

  assert.equal(resumen.revisados, 1);
  assert.equal(resumen.avisados, 0);
  assert.equal(enviados.length, 0);
});

test('si no se puede dejar constancia NO se envia: mejor perder un aviso que repetirlo cada vuelta', async () => {
  const enviados = [];
  const registrados = [];
  const resumen = await revisarSlaUnaVez({
    leerDb: async () => ({ tickets: [ticket()], users: [] }),
    ledger: { async iniciar() { throw new Error('Neon dormida'); } },
    ahoraMs: MIERCOLES_10H,
    enviar: (aviso) => { enviados.push(aviso); return { sent: true }; },
    log: (...args) => registrados.push(args),
  });

  assert.equal(enviados.length, 0);
  assert.equal(resumen.avisados, 0);
  assert.equal(registrados.length, 1, 'el fallo debe quedar registrado');
});

test('un fallo al leer la base no tumba el proceso', async () => {
  const registrados = [];
  const resumen = await revisarSlaUnaVez({
    leerDb: async () => { throw new Error('sin conexion'); },
    ledger: ledgerQueSiempreConcede(),
    ahoraMs: MIERCOLES_10H,
    log: (...args) => registrados.push(args),
  });

  assert.ok(resumen.error, 'el resumen debe reportar el fallo');
  assert.equal(resumen.avisados, 0);
  assert.equal(registrados.length, 1);
});

test('el aviso se reserva con el tipo esperado', async () => {
  const ledger = ledgerQueSiempreConcede();
  await revisarSlaUnaVez({
    leerDb: async () => ({ tickets: [ticket({ id: 77 })], users: [] }),
    ledger,
    ahoraMs: MIERCOLES_10H,
    enviar: () => ({ sent: true }),
  });

  assert.deepEqual(ledger.reclamados, [`77:${TIPO_AVISO_SLA}:${ticket({ id: 77 }).fechaLimite}`]);
});

test('la jornada se respeta: sabado medio dia, domingo cerrado', () => {
  const cal = DEFAULT_BUSINESS_CALENDAR;
  // Sabado 12 de septiembre de 2026: jornada 09:00-12:00 local.
  assert.equal(isWithinBusinessHours(Date.parse('2026-09-12T16:00:00.000Z'), cal), true, 'sabado 10:00');
  assert.equal(isWithinBusinessHours(Date.parse('2026-09-12T19:00:00.000Z'), cal), false, 'sabado 13:00');
  // Domingo 13 de septiembre: cerrado todo el dia.
  assert.equal(isWithinBusinessHours(Date.parse('2026-09-13T17:00:00.000Z'), cal), false, 'domingo 11:00');
  // Miercoles dentro y fuera.
  assert.equal(isWithinBusinessHours(MIERCOLES_10H, cal), true, 'miercoles 10:00');
  assert.equal(isWithinBusinessHours(MIERCOLES_3H, cal), false, 'miercoles 03:00');
});

test('un feriado cargado apaga la jornada de ese dia', () => {
  const conFeriado = { ...DEFAULT_BUSINESS_CALENDAR, holidays: ['2026-09-09'] };
  assert.equal(isWithinBusinessHours(MIERCOLES_10H, conFeriado), false);
});

test('un día del catálogo lee la base pero no reserva ni envía avisos o escalamientos; al siguiente día hábil sí', async () => {
  let lecturas = 0;
  const envios = [];
  const ledger = ledgerQueSiempreConcede();
  const tickets = [ticket({ id: 1, fechaLimite: '2026-09-09T16:30:00Z' }), ticket({ id: 2, fechaLimite: '2026-09-09T15:00:00Z' })];
  const options = { leerDb: async () => { lecturas += 1; return { tickets, users: [], catalogos: { diasNoLaborables: [{ fecha: '2026-09-09', nombre: 'Acuerdo del negocio' }] } }; },
    ledger, calendario: DEFAULT_BUSINESS_CALENDAR, enviar: async (aviso) => { envios.push(aviso); return { sent: true }; }, log: () => {} };
  assert.equal((await revisarSlaUnaVez({ ...options, ahoraMs: MIERCOLES_3H })).motivo, 'fuera-de-jornada');
  assert.equal(lecturas, 0);
  assert.equal((await revisarSlaUnaVez({ ...options, ahoraMs: MIERCOLES_10H })).motivo, 'fuera-de-jornada');
  assert.equal(lecturas, 1);
  assert.deepEqual(ledger.reclamados, []);
  assert.deepEqual(envios, []);
  const next = await revisarSlaUnaVez({ ...options, ahoraMs: MIERCOLES_10H + 86_400_000 });
  assert.equal(next.escalados, 2);
  assert.equal(envios.length, 2);
});

const DIA = 24 * 60 * MINUTO;
const ADMIN = { id: 10, nombre: 'Ana Admin', rol: 'admin', activo: true, email: 'ana@losgigantes.mx' };
const TECNICO = { id: 20, nombre: 'Tono Tecnico', rol: 'tecnico', activo: true, email: 'tono@losgigantes.mx' };
const vencido = (extra = {}) => ticket({ fechaLimite: new Date(MIERCOLES_10H - 60 * MINUTO).toISOString(), ...extra });
const ledgerEnMemoria = () => createNotificationLedger({ backend: 'file', getPool: async () => null });

function prepararPasada(tickets, users = [ADMIN, TECNICO]) {
  const db = { tickets, users };
  const envios = [];
  const ledger = ledgerEnMemoria();
  return {
    db, envios, ledger,
    pasar: (extra = {}) => revisarSlaUnaVez({ leerDb: async () => db, ledger,
      ahoraMs: MIERCOLES_10H, calendario: DEFAULT_BUSINESS_CALENDAR,
      graciaMin: 0, antiguedadMaxDias: 7, escalamientoHabilitado: true,
      enviar: async (aviso) => { envios.push(aviso); return { sent: true }; },
      log: () => {}, ...extra }),
  };
}

test('selección de escalamiento: solo abiertos con fecha válida ya vencida; no muta la lista', () => {
  const tickets = [vencido({ id: 1 }), ticket({ id: 2 }),
    ...['Cerrado', 'Resuelto', 'Cancelado'].map((estado, index) => vencido({ id: 3 + index, estado })),
    vencido({ id: 6, fechaLimite: 'inválida' }), vencido({ id: 7, fechaLimite: '' }), null,
    vencido({ id: 8, fechaLimite: new Date(MIERCOLES_10H).toISOString() })];
  const before = structuredClone(tickets);
  assert.deepEqual(ticketsParaEscalar(tickets, MIERCOLES_10H).map((ticket) => ticket.id), [1, 8]);
  assert.deepEqual(tickets, before);
  assert.deepEqual(ticketsParaEscalar(undefined, MIERCOLES_10H), []);
  assert.deepEqual(ticketsParaEscalar(tickets, NaN), []);
});

test('gracia y rezago: espera 30 minutos y descarta vencimientos de más de 7 días', () => {
  const tickets = [vencido({ id: 1, fechaLimite: new Date(MIERCOLES_10H - 10 * MINUTO).toISOString() }),
    vencido({ id: 2, fechaLimite: new Date(MIERCOLES_10H - 31 * MINUTO).toISOString() }),
    vencido({ id: 3, fechaLimite: new Date(MIERCOLES_10H - 8 * DIA).toISOString() }),
    vencido({ id: 4, fechaLimite: new Date(MIERCOLES_10H - 7 * DIA).toISOString() }),
    vencido({ id: 5, fechaLimite: new Date(MIERCOLES_10H - 30 * MINUTO).toISOString() })];
  assert.deepEqual(ticketsParaEscalar(tickets, MIERCOLES_10H, { graciaMin: 30, antiguedadMaxDias: 7 }).map((ticket) => ticket.id), [2, 4, 5]);
  assert.ok(ticketsParaEscalar(tickets, MIERCOLES_10H, { antiguedadMaxDias: 10 }).some((ticket) => ticket.id === 3));
});

test('una pausa activa de SLA no escala; una espera de autorización o ya terminada sí puede escalar', () => {
  const pausa = { pausaSla: true, fechaInicio: new Date(MIERCOLES_10H - 90 * MINUTO).toISOString(), fechaFin: null };
  const tickets = ['USUARIO', 'PROVEEDOR', 'REFACCION'].map((motivo, index) => vencido({
    id: index + 1, estado: 'En Espera', esperaActual: { ...pausa, motivo },
  }));
  tickets.push(vencido({ id: 4, estado: 'En Espera', esperaActual: { ...pausa, motivo: 'AUTORIZACION', pausaSla: false } }),
    vencido({ id: 5, estado: 'En Espera', esperaActual: { ...pausa, fechaFin: new Date(MIERCOLES_10H - MINUTO).toISOString() } }),
    vencido({ id: 6, estado: 'En Proceso', esperaActual: { ...pausa } }));
  assert.deepEqual(ticketsParaEscalar(tickets, MIERCOLES_10H).map((ticket) => ticket.id), [4, 5, 6]);
});

test('la pausa no reserva el aviso del ciclo: al reanudar y vencer el SLA ajustado puede escalar', async () => {
  const { pasar, db, ledger, envios } = prepararPasada([vencido({ cicloActualId: 'pausado', estado: 'En Espera',
    esperaActual: { motivo: 'USUARIO', pausaSla: true, fechaFin: null } })]);
  assert.equal((await pasar()).escalados, 0);
  assert.equal(await ledger.obtener(1, `${TIPO_ESCALAMIENTO_SLA}:pausado`), null);
  // Simula el documento que el flujo de reanudación existente entrega al vigilante.
  db.tickets[0] = { ...db.tickets[0], estado: 'En Proceso', esperaActual: null,
    fechaLimite: new Date(MIERCOLES_10H + 90 * MINUTO).toISOString() };
  assert.equal((await pasar()).escalados, 0);
  assert.equal((await pasar({ ahoraMs: MIERCOLES_10H + 2 * 60 * MINUTO })).escalados, 1);
  assert.equal(envios.length, 1);
  assert.equal(envios[0].motivo, MOTIVOS.VENCIDO);
});

test('configuración de escalamiento: valores predeterminados, finitos y acotados', () => {
  for (const value of ['', null, 'inválido', Infinity]) {
    assert.equal(leerMinutosDeGracia(value), 0);
    assert.equal(leerAntiguedadMaxDias(value), 7);
  }
  assert.equal(leerMinutosDeGracia('-5'), 0);
  assert.equal(leerMinutosDeGracia('999'), 240);
  assert.equal(leerMinutosDeGracia('30.9'), 30);
  assert.equal(leerAntiguedadMaxDias('0'), 1);
  assert.equal(leerAntiguedadMaxDias('99'), 30);
  assert.equal(leerAntiguedadMaxDias('3.9'), 3);
  assert.equal(leerEscalamientoHabilitado(null), true);
  assert.equal(leerEscalamientoHabilitado(''), true);
  assert.equal(leerEscalamientoHabilitado(' FALSE '), false);
});

test('vence de madrugada: no lee ni avisa fuera de jornada y escala en la primera pasada de la mañana', async () => {
  const { pasar, envios } = prepararPasada([vencido({ fechaLimite: new Date(MIERCOLES_3H - MINUTO).toISOString() })]);
  let lecturas = 0;
  const noche = await pasar({ ahoraMs: MIERCOLES_3H, leerDb: async () => { lecturas += 1; return {}; } });
  assert.equal(noche.motivo, 'fuera-de-jornada');
  assert.equal(noche.escalados, 0);
  assert.equal(lecturas, 0);
  assert.equal(envios.length, 0);
  const manana = await pasar();
  assert.equal(manana.escalados, 1);
  assert.equal(envios[0].motivo, MOTIVOS.VENCIDO);
  assert.equal(envios[0].ahoraMs, MIERCOLES_10H);
});

test('un correo por ciclo; nuevo ciclo o fecha legacy permite volver a escalar, sin escribir tickets ni historial', async () => {
  const caso = prepararPasada([vencido({ cicloActualId: 'ciclo-1', historial: [{ accion: 'Ticket creado' }] })]);
  const before = structuredClone(caso.db);
  assert.equal((await caso.pasar()).escalados, 1);
  assert.equal((await caso.pasar()).escalados, 0);
  assert.equal((await caso.ledger.obtener(1, `${TIPO_ESCALAMIENTO_SLA}:ciclo-1`)).status, NOTIFICATION_STATES.SENT);
  assert.deepEqual(caso.db, before);
  caso.db.tickets[0] = { ...caso.db.tickets[0], cicloActualId: 'ciclo-2' };
  assert.equal((await caso.pasar()).escalados, 1);
  caso.db.tickets[0] = vencido();
  assert.equal((await caso.pasar()).escalados, 1);
  assert.equal((await caso.pasar()).escalados, 0);
  caso.db.tickets[0] = vencido({ fechaLimite: new Date(MIERCOLES_10H - 2 * 60 * MINUTO).toISOString() });
  assert.equal((await caso.pasar()).escalados, 1);
  assert.equal(caso.envios.length, 4);
});

test('el escalamiento sigue a los avisos por vencer y se dirige a admins activos más el responsable sin duplicados', async () => {
  const users = [ADMIN, TECNICO, { ...ADMIN, id: 11, email: ' ANA@LOSGIGANTES.MX ' },
    { ...ADMIN, id: 12, activo: false, email: 'baja@losgigantes.mx' },
    { ...ADMIN, id: 13, email: '' }, { ...ADMIN, id: 14, email: 'correo-inválido' }];
  const { pasar, envios } = prepararPasada([vencido({ id: 2, asignadoAId: TECNICO.id }), ticket()], users);
  const resumen = await pasar();
  assert.equal(resumen.avisados, 1);
  assert.equal(resumen.escalados, 1);
  assert.deepEqual(envios.map((envio) => envio.motivo), [MOTIVOS.POR_VENCER, MOTIVOS.VENCIDO]);
  assert.deepEqual(envios[1].destinatarios, [ADMIN.email, TECNICO.email]);
  const mismoAdmin = prepararPasada([vencido({ asignadoAId: ADMIN.id })], users);
  await mismoAdmin.pasar();
  assert.deepEqual(mismoAdmin.envios[0].destinatarios, [ADMIN.email]);
});

test('sin admin con correo válido usa difusión; nunca un solicitante, gerente o técnico inactivo homónimo', async () => {
  const users = [
    { ...TECNICO, id: 1, rol: 'solicitante', email: 'solicitante@losgigantes.mx' },
    { ...TECNICO, id: 2, rol: 'gerente', email: 'gerente@losgigantes.mx' },
    { ...TECNICO, id: 3, activo: false, email: 'baja@losgigantes.mx' },
    TECNICO, { ...ADMIN, email: '' },
    { id: 30, nombre: 'Dev', rol: 'consulta', departamento: 'Desarrollador', email: 'dev@losgigantes.mx' },
  ];
  const { pasar, envios } = prepararPasada([vencido({ asignadoA: TECNICO.nombre })], users);
  await pasar();
  assert.deepEqual(envios[0].destinatarios, [TECNICO.email, 'dev@losgigantes.mx']);
  // Un id inválido para atención no debe caer a un homónimo por nombre.
  const degradado = prepararPasada([vencido({ asignadoAId: 1, asignadoA: TECNICO.nombre })], [users[0], ADMIN]);
  await degradado.pasar();
  assert.deepEqual(degradado.envios[0].destinatarios, [ADMIN.email]);
});

test('tope: 12 vencidos se procesan en dos pasadas (10 y 2); los confirmados no consumen cupo ni quedan pendientes', async () => {
  const { pasar, envios, db } = prepararPasada(Array.from({ length: 12 }, (_, index) => vencido({ id: index + 1 })));
  const first = await pasar();
  assert.equal(first.escalados, 10);
  assert.equal(first.pendientesDeEscalar, 2);
  // Coloca dos enviados al final para cubrir también el conteo después del tope.
  db.tickets = [...db.tickets.slice(2), ...db.tickets.slice(0, 2)];
  const second = await pasar();
  assert.equal(second.escalados, 2);
  assert.equal(second.pendientesDeEscalar, 0);
  assert.equal((await pasar()).escalados, 0);
  assert.equal(envios.length, 12);
});

test('el cupo de intentos fallidos no oculta confirmados posteriores ni impide procesar otros tickets', async () => {
  const { pasar, db } = prepararPasada(Array.from({ length: 12 }, (_, index) => vencido({ id: index + 1 })));
  // Confirma primero los dos últimos y conserva la misma instancia del ledger.
  const full = db.tickets;
  db.tickets = full.slice(10);
  assert.equal((await pasar()).escalados, 2);
  db.tickets = full;
  let intentos = 0;
  const failed = await pasar({ enviar: async () => { intentos += 1; throw new Error('SMTP caído'); } });
  assert.equal(intentos, 10);
  assert.equal(failed.escalados, 0);
  assert.equal(failed.pendientesDeEscalar, 10);
  assert.equal(failed.error, undefined);
});

test('una reserva rechazada sin fila (PostgreSQL) consulta el ledger y no cuenta enviados como pendientes', async () => {
  const { pasar, ledger, envios } = prepararPasada([vencido()]);
  const postgresLike = {
    ...ledger,
    async iniciar(...args) {
      const claim = await ledger.iniciar(...args);
      return claim.acquired ? claim : { acquired: false, record: null };
    },
  };
  assert.equal((await pasar({ ledger: postgresLike })).escalados, 1);
  const repeated = await pasar({ ledger: postgresLike });
  assert.equal(repeated.escalados, 0);
  assert.equal(repeated.pendientesDeEscalar, 0);
  assert.equal(envios.length, 1);
});

test('SLA_ESCALATION_ENABLE=false conserva los avisos por vencer', async (t) => {
  const previous = process.env.SLA_ESCALATION_ENABLE;
  t.after(() => {
    if (previous === undefined) delete process.env.SLA_ESCALATION_ENABLE;
    else process.env.SLA_ESCALATION_ENABLE = previous;
  });
  process.env.SLA_ESCALATION_ENABLE = 'false';
  const { pasar, envios } = prepararPasada([vencido({ id: 2 }), ticket()]);
  const resumen = await pasar({ escalamientoHabilitado: undefined });
  assert.equal(resumen.escalados, 0);
  assert.equal(resumen.pendientesDeEscalar, 0);
  assert.equal(resumen.avisados, 1);
  assert.equal(envios[0].motivo, MOTIVOS.POR_VENCER);
});

test('un fallo de envío queda en el ledger, no tumba la pasada y permite el reintento posterior', async (t) => {
  let ahoraMs = MIERCOLES_10H;
  t.mock.method(Date, 'now', () => ahoraMs);
  const { pasar, ledger } = prepararPasada([vencido({ id: 1, cicloActualId: 'uno' }), vencido({ id: 2, cicloActualId: 'dos' })]);
  let intentos = 0;
  const enviar = async () => {
    intentos += 1;
    if (intentos === 1) throw new Error('SMTP caído');
    return { sent: true };
  };
  const first = await pasar({ enviar });
  assert.equal(first.escalados, 1);
  assert.equal(first.pendientesDeEscalar, 1);
  assert.equal((await ledger.obtener(1, `${TIPO_ESCALAMIENTO_SLA}:uno`)).status, NOTIFICATION_STATES.FAILED);
  ahoraMs += 10 * MINUTO;
  const retry = await pasar({ enviar, ahoraMs });
  assert.equal(retry.escalados, 1);
  assert.equal(retry.pendientesDeEscalar, 0);
  assert.equal(intentos, 3, 'no repite el ticket enviado con éxito');
});

test('lectura mixta no rompe el vigilante y conserva los días válidos sin reservar ni enviar', async () => {
  const caso = prepararPasada([vencido(), ticket({ id: 2 })]);
  caso.db.catalogos = { diasNoLaborables: [null, { fecha: '2026-02-31', nombre: 'Inválida' },
    { fecha: '2026-09-09', nombre: 'Asueto' }, { fecha: '2026-09-09', nombre: 'Repetida' }] };
  const before = structuredClone(caso.db);
  const ledger = ledgerQueSiempreConcede();
  const holiday = await caso.pasar({ ledger });
  assert.equal(holiday.motivo, 'fuera-de-jornada');
  assert.equal(holiday.error, undefined);
  assert.deepEqual(caso.envios, []);
  assert.deepEqual(ledger.reclamados, []);
  assert.deepEqual(caso.db, before);
  const nextDay = await caso.pasar({ ledger, ahoraMs: MIERCOLES_10H + DIA });
  assert.equal(nextDay.error, undefined);
  assert.equal(nextDay.escalados, 2);
  assert.equal(caso.envios.length, 2);
});
