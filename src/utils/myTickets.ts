import type { TicketItem } from '../types/app';
import { sortTicketHistory } from './ticketHistory';
import { isCommentHistoryEntry } from '../../shared/ticket-history.js';

/** Defensa de presentación: incluso un detalle recibido por error no muestra notas internas. */
export function publicTicket(ticket: TicketItem): TicketItem {
  const historial = (ticket.historial || []).filter((entry) => entry.interna !== true);
  const latestPublicComment = sortTicketHistory(historial).find((entry) => isCommentHistoryEntry(entry) && entry.comentario?.trim());
  return {
    ...ticket,
    historial,
    ultimoComentario: Array.isArray(ticket.historial)
      ? latestPublicComment?.comentario || ''
      : ticket.ultimoComentarioInterno === true ? '' : ticket.ultimoComentario,
    ultimoComentarioInterno: false,
  };
}

export function sortMyTickets(tickets: readonly TicketItem[]): TicketItem[] {
  const timestamp = (ticket: TicketItem) => Date.parse(ticket.fechaCreacion || ticket.fecha || '') || 0;
  return [...tickets].sort((a, b) => Number(b.respuestaPendiente === true) - Number(a.respuestaPendiente === true)
    || timestamp(b) - timestamp(a) || b.id - a.id);
}
