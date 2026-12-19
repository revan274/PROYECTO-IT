// Avisos por correo de tickets. Vive fuera de routes/tickets.js porque el armado del
// mensaje y la eleccion de destinatarios son decisiones propias, no parte del manejo
// de la peticion, y asi se pueden probar sin levantar el router.
//
// Regla que no se negocia: un fallo de correo NUNCA debe tumbar ni retrasar la
// operacion que lo dispara. Todo sale en fire-and-forget y el error solo se registra.
import { roleHasPermission } from '../../shared/permissions.js';
import { sendMail, getNotifyTicketEmail, dedupeRecipients } from './mailer.js';

/** Motivos de aviso. El motivo decide el asunto y la primera linea del cuerpo. */
export const MOTIVOS = Object.freeze({
  CRITICO: 'critico',
  SIN_ASIGNAR: 'sin-asignar',
  ASIGNADO: 'asignado',
  POR_VENCER: 'por-vencer',
  VENCIDO: 'vencido',
  NUEVO: 'nuevo',
  RESUELTO: 'resuelto',
  COMENTARIO_RESPUESTA: 'comentario-respuesta',
});

const ENCABEZADO_POR_MOTIVO = Object.freeze({
  [MOTIVOS.CRITICO]: {
    asunto: (t) => `[Mesa IT] CRITICO · Ticket #${t.id}`,
    entrada: 'Se registro un ticket de prioridad CRITICA.',
  },
  [MOTIVOS.SIN_ASIGNAR]: {
    asunto: (t) => `[Mesa IT] Sin asignar · Ticket #${t.id}`,
    entrada: 'Entro un ticket que todavia no tiene tecnico asignado.',
  },
  [MOTIVOS.ASIGNADO]: {
    asunto: (t) => `[Mesa IT] Te asignaron el ticket #${t.id}`,
    entrada: 'Se te asigno un ticket en Mesa IT.',
  },
  [MOTIVOS.POR_VENCER]: {
    asunto: (t) => `[Mesa IT] Por vencer · Ticket #${t.id}`,
    entrada: 'Este ticket esta por agotar su tiempo de atencion (SLA).',
  },
  [MOTIVOS.VENCIDO]: {
    asunto: (t) => `[Mesa IT] SLA vencido · Ticket #${t.id} — ${t.prioridad}`,
    entrada: 'Este ticket superó su tiempo de atención (SLA) y sigue abierto. Se escala a administración.',
  },
  [MOTIVOS.NUEVO]: {
    asunto: (t) => `[Mesa IT] Nuevo ticket #${t.id} — ${t.prioridad}`,
    entrada: 'Se registro un nuevo ticket en Mesa IT.',
  },
  [MOTIVOS.RESUELTO]: {
    asunto: (t) => `[Mesa IT] Resuelto · Ticket #${t.id}`,
    entrada: 'Tu solicitud fue resuelta por Mesa IT.',
  },
  [MOTIVOS.COMENTARIO_RESPUESTA]: {
    asunto: (t) => `[Mesa IT] Respuesta requerida · Ticket #${t.id}`,
    entrada: 'Hay un comentario que requiere tu respuesta.',
  },
});

export function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

const CARGOS_ADICIONALES_DE_ATENCION = new Set(['desarrollador']);

function normalizeAttentionValue(value) {
  return String(value || '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

/**
 * Identifica al equipo que debe enterarse de los tickets nuevos. Administracion y
 * técnicos entran por su permiso operativo. Desarrollador es un cargo del catálogo,
 * no un rol; se admite con acceso de consulta para que reciba el aviso sin ampliar
 * sus permisos de escritura.
 */
export function esUsuarioDeAtencion(user) {
  if (!user || user.activo === false) return false;
  if (roleHasPermission(user.rol, 'tickets.update')) return true;
  const rol = normalizeAttentionValue(user.rol);
  const cargo = normalizeAttentionValue(user.cargo || user.departamento);
  return rol === 'consulta' && CARGOS_ADICIONALES_DE_ATENCION.has(cargo);
}

/** Usuarios activos del equipo de atención que además tienen correo. */
export function destinatariosDeDifusion(users) {
  return (Array.isArray(users) ? users : [])
    .filter((user) => esUsuarioDeAtencion(user) && user.email)
    .map((user) => user.email);
}

export function construirCorreoDeTicket(ticket, motivo = MOTIVOS.NUEVO, ahoraMs = Date.now()) {
  const encabezado = ENCABEZADO_POR_MOTIVO[motivo] || ENCABEZADO_POR_MOTIVO[MOTIVOS.NUEVO];
  const filas = motivo === MOTIVOS.RESUELTO
    ? [
        ['Ticket', `#${ticket.id}`],
        ['Resumen', ticket.descripcion],
        ['Solución', ticket.solucionAplicada],
        ['Técnico', ticket.asignadoA || 'Mesa IT'],
        ['Fecha', ticket.fechaResolucion],
      ]
    : motivo === MOTIVOS.COMENTARIO_RESPUESTA
      ? [
          ['Ticket', `#${ticket.id}`],
          ['Comentario', ticket.comentarioRelevante],
          ['Autor', ticket.comentarioAutor],
          ['Fecha', ticket.comentarioFecha],
        ]
      : [
        ['Ticket', `#${ticket.id}`],
        ['Prioridad', ticket.prioridad],
        ['Activo', ticket.activoTag],
        ['Sucursal', ticket.sucursal],
        ['Tipo de atención', ticket.atencionTipo || 'Sin definir'],
        ['Descripción', ticket.descripcion],
        ['Solicitado por', ticket.solicitadoPor],
        ['Asignado a', ticket.asignadoA || 'Sin asignar'],
        ['Fecha límite (SLA)', ticket.fechaLimite],
      ];
  if (motivo === MOTIVOS.VENCIDO) {
    const vence = new Date(ticket.fechaLimite).getTime();
    const horas = Number.isFinite(vence) && Number.isFinite(ahoraMs)
      ? Math.max(0, (ahoraMs - vence) / 3_600_000).toFixed(1) : 'Sin dato';
    filas.push(['Tiempo vencido (horas)', horas]);
  }
  const subject = encabezado.asunto(ticket);
  const text = [encabezado.entrada, '', ...filas.map(([k, v]) => `${k}: ${v}`)].join('\n');
  const html = `
      <div style="font-family:Arial,sans-serif;font-size:14px;color:#1f2937;">
        <p>${escapeHtml(encabezado.entrada)}</p>
        <table cellpadding="6" cellspacing="0" style="border-collapse:collapse;">
          ${filas.map(([label, value]) => `
            <tr>
              <td style="font-weight:bold;border-bottom:1px solid #e5e7eb;">${escapeHtml(label)}</td>
              <td style="border-bottom:1px solid #e5e7eb;">${escapeHtml(value)}</td>
            </tr>`).join('')}
        </table>
      </div>`;
  return { subject, text, html };
}

/**
 * Decide motivo y destinatarios para un ticket recien creado, en UN solo correo.
 * Un critico sin asignar cumple dos condiciones a la vez; mandar dos mensajes por
 * el mismo ticket es la via rapida a que dejen de leerlos.
 */
export function planDeAvisoAlCrear(ticket, users, buzonGeneral = getNotifyTicketEmail()) {
  const esCritico = String(ticket?.prioridad || '').trim().toUpperCase() === 'CRITICA';
  const sinAsignar = !String(ticket?.asignadoA || '').trim();
  const assigneeId = Math.trunc(Number(ticket?.asignadoAId));
  const asignado = (Array.isArray(users) ? users : [])
    .find((user) => user
      && user.email
      && (Number.isSafeInteger(assigneeId) && assigneeId > 0
        ? Number(user.id) === assigneeId
        : user.nombre === ticket?.asignadoA));

  let motivo = MOTIVOS.NUEVO;
  if (esCritico) motivo = MOTIVOS.CRITICO;
  else if (sinAsignar) motivo = MOTIVOS.SIN_ASIGNAR;
  else if (asignado) motivo = MOTIVOS.ASIGNADO;

  // Todo ticket nuevo se comunica al equipo de atención. El responsable y el buzón
  // general pueden pertenecer también a ese grupo, por eso se deduplica el plan.
  const destinatarios = dedupeRecipients([
    buzonGeneral,
    ...destinatariosDeDifusion(users),
    asignado?.email,
  ].filter(Boolean));

  return { motivo, destinatarios };
}

export function planDeAvisoAlResolver(ticket, users) {
  const requesterId = Math.trunc(Number(ticket?.requesterUserId || ticket?.solicitadoPorId));
  if (!Number.isSafeInteger(requesterId) || requesterId <= 0) {
    return { motivo: MOTIVOS.RESUELTO, destinatarios: [] };
  }
  const requester = (Array.isArray(users) ? users : [])
    .find((user) => Number(user?.id) === requesterId && user?.activo !== false && user?.email);
  return {
    motivo: MOTIVOS.RESUELTO,
    destinatarios: dedupeRecipients([requester?.email].filter(Boolean)),
  };
}

export function planDeAvisoDeComentario(ticket, users, actor, buzonGeneral = getNotifyTicketEmail()) {
  const actorId = Math.trunc(Number(actor?.id));
  const requesterId = Math.trunc(Number(ticket?.requesterUserId || ticket?.solicitadoPorId));
  const assigneeId = Math.trunc(Number(ticket?.asignadoAId));
  const actorIsRequester = Number.isSafeInteger(requesterId) && requesterId > 0 && actorId === requesterId;
  const targetId = actorIsRequester ? assigneeId : requesterId;
  const target = (Array.isArray(users) ? users : [])
    .find((user) => Number(user?.id) === targetId && user?.activo !== false && user?.email && Number(user.id) !== actorId);
  const fallback = actorIsRequester && (!Number.isSafeInteger(assigneeId) || assigneeId <= 0)
    ? buzonGeneral
    : '';
  return {
    motivo: MOTIVOS.COMENTARIO_RESPUESTA,
    destinatarios: dedupeRecipients([target?.email, fallback].filter(Boolean)),
  };
}

/** Envia sin esperar. Devuelve la promesa solo para que las pruebas puedan aguardarla. */
export function avisar({ ticket, destinatarios, motivo, ahoraMs = Date.now(), log = console.error }) {
  const finales = dedupeRecipients(destinatarios);
  if (finales.length === 0) return Promise.resolve({ sent: false, reason: 'SIN_DESTINATARIOS' });

  const { subject, text, html } = construirCorreoDeTicket(ticket, motivo, ahoraMs);
  return sendMail({ to: finales, subject, text, html })
    .then((resultado) => {
      if (!resultado.sent && resultado.reason === 'SEND_ERROR') {
        log(`No se pudo avisar del ticket #${ticket.id} por correo:`, resultado.error);
      }
      return resultado;
    })
    .catch((error) => {
      log(`No se pudo avisar del ticket #${ticket.id} por correo:`, error);
      return { sent: false, reason: 'SEND_ERROR', error };
    });
}
