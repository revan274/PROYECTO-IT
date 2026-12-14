import { useRef } from 'react';
import { ATTACHMENT_ACCEPT } from '../../../shared/attachment-types.js';
import { isCommentHistoryEntry } from '../../../shared/ticket-history.js';
import type { TicketHistoryEntry, UserSession } from '../../types/app';
import { sortTicketHistory } from '../../utils/ticketHistory';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { EmptyState } from '../ui/EmptyState';
import { Field } from '../ui/Field';
import { Input } from '../ui/Input';
import type { TicketDetailProps } from './TicketDetail';

export type RequesterTicketDetailProps = Pick<TicketDetailProps,
  'ticket' | 'sessionUser' | 'canCreateTickets' | 'canCreateComments' | 'ticketAttachmentLoadingId'
  | 'ticketCommentDrafts' | 'formatDateTime' | 'formatBytes' | 'onUploadAttachment'
  | 'onDownloadAttachment' | 'onCommentDraftChange' | 'onSaveComment'
> & {
  formatTicketBranch: (value?: string) => string;
  onCancelTicket?: (ticketId: number) => Promise<boolean>;
  isCancelling?: boolean;
};

function isOwnComment(entry: TicketHistoryEntry, user: UserSession | null) {
  if (!user) return false;
  if (entry.actorId != null) return entry.actorId === user.id;
  const author = (entry.nombreMostrado || entry.usuario).trim().toLowerCase();
  return Boolean(author && [user.nombre, user.username].some((value) => value?.trim().toLowerCase() === author));
}

/** Solo estos hitos tienen sentido en la conversación del solicitante. */
function systemMessage(entry: TicketHistoryEntry, author: string): string | null {
  const type = entry.tipo || ({
    'Ticket Creado': 'creacion', 'Adjunto agregado': 'adjunto', 'Adjunto eliminado': 'adjunto',
    'Ticket Resuelto': 'solucion', 'Ticket Cerrado': 'cierre', 'Ticket En Proceso': 'estado',
    'Ticket En Espera': 'estado', 'Ticket Reabierto': 'reapertura', 'Ticket Cancelado': 'cancelacion',
  } as Record<string, string>)[entry.accion];
  if (type === 'creacion') return 'Reportaste el problema';
  if (['estado', 'solucion', 'cierre', 'reapertura', 'cancelacion'].includes(type)) return `El ticket pasó a ${entry.estado}`;
  if (type === 'adjunto') {
    const values = entry.after ?? entry.before;
    const fileName = values && typeof values === 'object' && 'fileName' in values && typeof values.fileName === 'string'
      ? values.fileName : entry.comentario || 'un archivo';
    return `${author} ${entry.accion === 'Adjunto eliminado' ? 'eliminó' : 'adjuntó'} ${fileName}`;
  }
  return null;
}

export function RequesterTicketDetail({
  ticket, sessionUser, canCreateTickets, canCreateComments, ticketAttachmentLoadingId, ticketCommentDrafts,
  formatDateTime, formatBytes, formatTicketBranch, onUploadAttachment, onDownloadAttachment, onCommentDraftChange, onSaveComment,
  onCancelTicket, isCancelling = false,
}: RequesterTicketDetailProps) {
  const fileInput = useRef<HTMLInputElement>(null);
  // Defensa adicional de presentación, incluso si una nota interna llega por error.
  const events = sortTicketHistory((ticket.historial || []).filter((entry) => entry.interna !== true)).reverse();
  const attachments = ticket.attachments || [];
  const uploading = ticketAttachmentLoadingId === ticket.id;
  const conversation = events.flatMap((entry, index) => {
    const author = entry.nombreMostrado || entry.usuario || 'Equipo IT';
    const date = formatDateTime(entry.fecha);
    if (isCommentHistoryEntry(entry)) {
      if (!entry.comentario?.trim()) return [];
      const own = isOwnComment(entry, sessionUser);
      return [<li key={index} className={`flex ${own ? 'justify-end' : 'justify-start'}`}>
        <article aria-label={`Comentario de ${author}`} className={`max-w-[90%] space-y-2 rounded-card p-3 text-text ${own ? 'bg-brand-soft' : 'bg-surface-sunken'}`}>
          <p className="break-words text-sm font-semibold [overflow-wrap:anywhere]">{author}{own ? ' (tú)' : ''}</p>
          <p className="whitespace-pre-wrap break-words text-sm [overflow-wrap:anywhere]">{entry.comentario}</p>
          <p className="text-xs text-text-subtle">{date}</p>
        </article>
      </li>];
    }
    const message = systemMessage(entry, author);
    if (!message) return [];
    const resolution = ['solucion', 'cierre'].includes(entry.tipo || '') || ['Ticket Resuelto', 'Ticket Cerrado'].includes(entry.accion);
    const cancellation = entry.tipo === 'cancelacion' || entry.accion === 'Ticket Cancelado';
    const explanation = cancellation ? entry.comentario || entry.motivo : resolution ? entry.solucionAplicada || entry.comentario : null;
    return [<li key={index} className="space-y-1 text-center text-sm text-text-muted">
      <p className="break-words [overflow-wrap:anywhere]">{message}</p>
      {explanation && <p className="whitespace-pre-wrap break-words [overflow-wrap:anywhere]">{explanation}</p>}
      <p className="text-xs text-text-subtle">{date}</p>
    </li>];
  });

  return <div className="min-w-0 space-y-6 text-text">
    <section aria-label="Resumen" className="space-y-3">
      <h2 className="text-lg font-semibold">Resumen</h2>
      <Badge variant={ticket.estado}>{ticket.estado}</Badge>
      <dl className="grid gap-3 text-sm sm:grid-cols-2">
        <div><dt className="font-medium">Sucursal</dt><dd>{formatTicketBranch(ticket.sucursal)}</dd></div>
        <div><dt className="font-medium">Creación</dt><dd>{formatDateTime(ticket.fechaCreacion || ticket.fecha)}</dd></div>
        {ticket.fechaResolucion && <div><dt className="font-medium">Resolución</dt><dd>{formatDateTime(ticket.fechaResolucion)}</dd></div>}
        {ticket.solucionAplicada && <div className="sm:col-span-2"><dt className="font-medium">Solución aplicada</dt><dd className="whitespace-pre-wrap break-words [overflow-wrap:anywhere]">{ticket.solucionAplicada}</dd></div>}
      </dl>
    </section>
    <section aria-label="Conversación" className="space-y-3">
      <h2 className="text-lg font-semibold">Conversación</h2>
      {conversation.length ? <ol className="space-y-4">{conversation}</ol> : <EmptyState compact title="Aún no hay mensajes" />}
    </section>
    <section aria-label="Adjuntos" className="space-y-3">
      <h2 className="text-lg font-semibold">Adjuntos ({attachments.length})</h2>
      {attachments.length ? <ul className="space-y-3">{attachments.map((attachment) => <li key={attachment.id} className="flex min-w-0 flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <p className="break-words text-sm [overflow-wrap:anywhere]">{attachment.fileName}</p>
          <p className="text-xs text-text-subtle">{formatBytes(attachment.size)} · {formatDateTime(attachment.uploadedAt)}</p>
        </div>
        <Button className="min-h-11 sm:shrink-0" onClick={() => onDownloadAttachment(ticket.id, attachment)}>Descargar</Button>
      </li>)}</ul> : <EmptyState compact title="Sin adjuntos registrados" />}
      <Button className="min-h-11 w-full sm:w-auto" disabled={!canCreateTickets || uploading} onClick={() => fileInput.current?.click()}>{uploading ? 'Subiendo...' : 'Adjuntar archivo'}</Button>
      <Input ref={fileInput} variant="plain" type="file" accept={ATTACHMENT_ACCEPT} aria-label="Adjuntar archivo" tabIndex={-1} className="sr-only" disabled={!canCreateTickets || uploading}
        onChange={(event) => { onUploadAttachment(ticket.id, event.target.files); event.currentTarget.value = ''; }} />
    </section>
    <section aria-label="Responder" className="space-y-3">
      <h2 className="text-lg font-semibold">Responder</h2>
      {ticket.respuestaPendiente === true && <p role="status" className="text-sm font-medium text-brand-text">IT te hizo una pregunta. Respóndela aquí.</p>}
      <form className="space-y-3" onSubmit={(event) => { event.preventDefault(); if (canCreateComments) onSaveComment(ticket.id); }}>
        <Field label="Tu respuesta" htmlFor={`requester-reply-${ticket.id}`}>
          <Input id={`requester-reply-${ticket.id}`} className="min-h-11 w-full" placeholder="Agregar comentario..." value={ticketCommentDrafts[ticket.id] || ''} disabled={!canCreateComments}
            onChange={(event) => onCommentDraftChange(ticket.id, event.target.value)} />
        </Field>
        <Button type="submit" variant="primary" className="min-h-11 w-full sm:w-auto" disabled={!canCreateComments}>Enviar</Button>
      </form>
    </section>
    {ticket.estado === 'Abierto' && !ticket.archivo && onCancelTicket && <section aria-label="Cancelar reporte" className="space-y-3">
      <p className="text-sm text-text-muted">Solo puedes cancelarlo mientras nadie lo haya empezado a atender.</p>
      <Button variant="danger" className="min-h-11 w-full sm:w-auto" disabled={isCancelling}
        onClick={() => { void onCancelTicket(ticket.id); }}>Cancelar reporte</Button>
    </section>}
  </div>;
}
