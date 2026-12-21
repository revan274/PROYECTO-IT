// Vigilante de SLA: avisa antes del vencimiento y escala los vencidos a administración.
//
// Es el unico aviso que nadie "acciona": el disparador es el paso del tiempo, asi que hace
// falta revisar cada cierto rato. La logica de QUE tickets avisar esta separada del
// temporizador a proposito, para poder probarla con un reloj fijo y sin esperar.
//
// Dos decisiones que conviene no perder de vista:
//
// 1. El vencimiento ya se calcula en horas habiles, pero el momento de AVISAR se decide
//    con reloj de pared y solo dentro de la jornada. Un aviso a las 3 de la manana no lo
//    lee nadie y ademas entrena a la gente a ignorar el buzon.
// 2. La constancia de "ya avise" vive en una tabla aparte (ver notification-ledger.js),
//    nunca en el documento JSONB, que se reescribe entero bajo lock global.
import { isWithinBusinessHours } from '../../shared/business-calendar.js';
import { roleHasPermission } from '../../shared/permissions.js';
import { CLOSED_STATES } from '../utils/helpers.js';
import { getSlaCalendar, withNonWorkingDays } from './sla-calendar.js';
import {
  avisar, MOTIVOS, destinatariosDeDifusion, esUsuarioDeAtencion,
} from './ticket-notifications.js';
import { dedupeRecipients } from './mailer.js';
import { entregarNotificacion, NOTIFICATION_STATES } from './notification-ledger.js';

export const TIPO_AVISO_SLA = 'sla-por-vencer';
export const TIPO_ESCALAMIENTO_SLA = 'sla-vencido';
const MAX_ESCALAMIENTOS_POR_PASADA = 10;

/** Minutos de reloj antes del vencimiento en los que se avisa. */
export const MINUTOS_DE_AVISO_POR_DEFECTO = 60;

export function leerMinutosDeAviso(valor = process.env.SLA_WARNING_MINUTES) {
  const parsed = Math.trunc(Number(valor));
  if (!Number.isFinite(parsed) || parsed <= 0) return MINUTOS_DE_AVISO_POR_DEFECTO;
  // Un margen mayor a una jornada haria que todo ticket naciera "por vencer".
  return Math.min(parsed, 12 * 60);
}

function enteroAcotado(valor, porDefecto, min, max) {
  if (valor === undefined || valor === null || String(valor).trim() === '') return porDefecto;
  const parsed = Math.trunc(Number(valor));
  return Number.isFinite(parsed) ? Math.min(max, Math.max(min, parsed)) : porDefecto;
}

export function leerMinutosDeGracia(valor = process.env.SLA_ESCALATION_GRACE_MINUTES) {
  return enteroAcotado(valor, 0, 0, 240);
}

export function leerAntiguedadMaxDias(valor = process.env.SLA_ESCALATION_MAX_AGE_DAYS) {
  return enteroAcotado(valor, 7, 1, 30);
}

export function leerEscalamientoHabilitado(valor = process.env.SLA_ESCALATION_ENABLE) {
  return String(valor ?? 'true').trim().toLowerCase() !== 'false';
}

/**
 * Tickets que merecen aviso ahora mismo: abiertos, con fecha limite, aun no vencidos,
 * y a menos de `minutos` del vencimiento.
 */
export function ticketsPorVencer(tickets, ahoraMs, minutos = MINUTOS_DE_AVISO_POR_DEFECTO) {
  const ventanaMs = minutos * 60_000;
  return (Array.isArray(tickets) ? tickets : []).filter((ticket) => {
    if (!ticket || CLOSED_STATES.has(ticket.estado)) return false;
    if (!ticket.fechaLimite) return false;
    const vence = new Date(ticket.fechaLimite).getTime();
    if (!Number.isFinite(vence)) return false;
    const restante = vence - ahoraMs;
    // Los vencidos se procesan aparte, con destinatarios y límite de escalamiento propios.
    return restante > 0 && restante <= ventanaMs;
  });
}

/** Selección pura por reloj de pared; el rezago antiguo no se escala al desplegar. */
export function ticketsParaEscalar(tickets, ahoraMs, { graciaMin = 0, antiguedadMaxDias = 7 } = {}) {
  if (!Number.isFinite(ahoraMs)) return [];
  const graciaMs = enteroAcotado(graciaMin, 0, 0, 240) * 60_000;
  const antiguedadMaxMs = enteroAcotado(antiguedadMaxDias, 7, 1, 30) * 86_400_000;
  return (Array.isArray(tickets) ? tickets : []).filter((ticket) => {
    if (!ticket || CLOSED_STATES.has(ticket.estado) || !ticket.fechaLimite) return false;
    // La fecha se ajusta al terminar la espera; mientras está pausado no hay que
    // consumir el aviso del ciclo comparando contra ese vencimiento provisional.
    if (ticket.estado === 'En Espera' && ticket.esperaActual?.pausaSla === true && !ticket.esperaActual.fechaFin) return false;
    const vence = new Date(ticket.fechaLimite).getTime();
    if (!Number.isFinite(vence)) return false;
    const vencidoMs = ahoraMs - vence;
    return vencidoMs >= graciaMs && vencidoMs <= antiguedadMaxMs;
  });
}

function buscarResponsable(ticket, users) {
  const assigneeId = Math.trunc(Number(ticket?.asignadoAId));
  // La búsqueda legacy por nombre nunca debe entregar el ticket a un solicitante
  // homónimo. También por id se exige que siga activo y pueda atender tickets.
  return users.find((user) => user
    && user.email
    && esUsuarioDeAtencion(user)
    && (Number.isSafeInteger(assigneeId) && assigneeId > 0
      ? Number(user.id) === assigneeId
      : user.nombre === ticket.asignadoA));
}

/**
 * Una pasada del vigilante. Devuelve un resumen para que el llamador lo registre.
 * Nunca lanza: un fallo aqui no debe tumbar el proceso del API.
 */
export async function revisarSlaUnaVez({
  leerDb,
  ledger,
  ahoraMs = Date.now(),
  minutos = leerMinutosDeAviso(),
  graciaMin = leerMinutosDeGracia(),
  antiguedadMaxDias = leerAntiguedadMaxDias(),
  escalamientoHabilitado = leerEscalamientoHabilitado(),
  calendario = getSlaCalendar(),
  enviar = avisar,
  log = console.error,
}) {
  const resumen = { revisados: 0, avisados: 0, escalados: 0, pendientesDeEscalar: 0 };
  try {
    if (!isWithinBusinessHours(ahoraMs, calendario)) {
      return { ...resumen, motivo: 'fuera-de-jornada' };
    }

    const db = await leerDb();
    if (!isWithinBusinessHours(ahoraMs, withNonWorkingDays(calendario, db?.catalogos?.diasNoLaborables))) {
      return { ...resumen, motivo: 'fuera-de-jornada' };
    }
    const candidatos = ticketsPorVencer(db?.tickets, ahoraMs, minutos);
    const escalables = escalamientoHabilitado ? ticketsParaEscalar(db?.tickets, ahoraMs, { graciaMin, antiguedadMaxDias }) : [];
    resumen.revisados = candidatos.length + escalables.length;
    if (resumen.revisados === 0) return resumen;

    const users = Array.isArray(db?.users) ? db.users : [];
    const difusion = destinatariosDeDifusion(users);

    for (const ticket of candidatos) {
      const responsable = buscarResponsable(ticket, users);
      // Si tiene responsable, es asunto suyo. Si no lo tiene, que lo vea quien pueda tomarlo.
      const destinatarios = responsable ? [responsable.email] : difusion;
      const cycleKey = ticket.cicloActualId || ticket.fechaLimite || 'legacy';
      const delivery = await entregarNotificacion({
        ledger,
        ticketId: ticket.id,
        tipo: `${TIPO_AVISO_SLA}:${cycleKey}`,
        enviar: () => enviar({ ticket, destinatarios, motivo: MOTIVOS.POR_VENCER }),
        log,
      });
      if (delivery.sent) resumen.avisados += 1;
    }

    const admins = dedupeRecipients(users
      .filter((user) => user?.activo !== false && roleHasPermission(user?.rol, 'users.manage'))
      .map((user) => user.email));
    let intentados = 0;
    for (const ticket of escalables) {
      const cycleKey = ticket.cicloActualId || ticket.fechaLimite || 'legacy';
      const tipo = `${TIPO_ESCALAMIENTO_SLA}:${cycleKey}`;
      if (intentados >= MAX_ESCALAMIENTOS_POR_PASADA) {
        // Los ya enviados tampoco cuentan como pendientes. La reserva atómica del
        // ledger sigue siendo la autoridad cuando volvamos a intentar enviarlos.
        const record = await ledger.obtener(ticket.id, tipo);
        if (record?.status !== NOTIFICATION_STATES.SENT) resumen.pendientesDeEscalar += 1;
        continue;
      }
      const responsable = buscarResponsable(ticket, users);
      const destinatarios = dedupeRecipients([...(admins.length > 0 ? admins : difusion), responsable?.email]);
      const delivery = await entregarNotificacion({
        ledger,
        ticketId: ticket.id,
        tipo,
        enviar: () => enviar({ ticket, destinatarios, motivo: MOTIVOS.VENCIDO, ahoraMs }),
        log,
      });
      // Un envío fallido consume un lugar; un ciclo ya confirmado no impide avanzar
      // hacia el resto de la cola en la siguiente pasada.
      if (!delivery.skipped) intentados += 1;
      if (delivery.sent) resumen.escalados += 1;
      else {
        // En PostgreSQL una reserva rechazada puede no traer la fila del conflicto.
        const record = delivery.skipped ? delivery.record || await ledger.obtener(ticket.id, tipo) : null;
        if (record?.status !== NOTIFICATION_STATES.SENT) resumen.pendientesDeEscalar += 1;
      }
    }

    return resumen;
  } catch (error) {
    log('El vigilante de SLA fallo en esta vuelta:', error);
    return { ...resumen, error };
  }
}

/**
 * Arranca la revision periodica. `unref()` para que el temporizador no impida que el
 * proceso termine, igual que en keepAlive.
 */
export function iniciarVigilanteDeSla({
  leerDb,
  ledger,
  intervaloMs = 10 * 60_000,
  log = console.log,
}) {
  const minutos = leerMinutosDeAviso();
  const graciaMin = leerMinutosDeGracia();
  const antiguedadMaxDias = leerAntiguedadMaxDias();
  const escalamientoHabilitado = leerEscalamientoHabilitado();
  log(`[SLA] Vigilante activo: revision cada ${Math.round(intervaloMs / 60000)} min, `
    + `aviso a ${minutos} min del vencimiento y solo en jornada laboral. `
    + `Escalamiento ${escalamientoHabilitado ? 'activo' : 'desactivado'}: gracia ${graciaMin} min, `
    + `antigüedad máxima ${antiguedadMaxDias} días, hasta ${MAX_ESCALAMIENTOS_POR_PASADA} por pasada.`);

  const temporizador = setInterval(() => {
    revisarSlaUnaVez({ leerDb, ledger, minutos, graciaMin, antiguedadMaxDias, escalamientoHabilitado }).then((resumen) => {
      if (resumen.avisados > 0 || resumen.escalados > 0 || resumen.pendientesDeEscalar > 0) {
        log(`[SLA] ${resumen.avisados} aviso(s) por vencer, ${resumen.escalados} escalamiento(s) enviado(s), `
          + `${resumen.pendientesDeEscalar} pendiente(s) de escalar.`);
      }
    });
  }, intervaloMs);

  temporizador.unref();
  return temporizador;
}
