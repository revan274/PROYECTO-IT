import React from 'react';
import { ATTACHMENT_ACCEPT } from '../../../shared/attachment-types.js';
import { can } from '../../utils/roles';
import { formatHistoryValue, historyChangeValues, sortTicketHistory } from '../../utils/ticketHistory';
import type { TicketAttachment, TicketHistoryEntry, TicketItem, UserSession } from '../../types/app';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { EmptyState } from '../ui/EmptyState';
import { Input } from '../ui/Input';

function TicketCommentCheckbox({ id, children, ...props }: React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <label htmlFor={id} className="flex w-fit items-center gap-2 text-xs font-medium text-text-muted">
      <Input
        {...props}
        id={id}
        variant="plain"
        type="checkbox"
        className="h-4 w-4 rounded border-border-strong text-brand focus:ring-brand"
      />
      {children}
    </label>
  );
}

export interface TicketDetailProps {
  ticket: TicketItem;
  id?: string;
  sessionUser: UserSession | null;
  canCreateTickets: boolean;
  canCreateComments: boolean;
  canEdit: boolean;
  ticketAttachmentLoadingId: number | null;
  ticketCommentDrafts: Record<number, string>;
  ticketCommentResponseRequests: Record<number, boolean>;
  ticketInternalNotes: Record<number, boolean>;
  formatDateTime: (value?: string | null) => string;
  formatBytes: (value?: number) => string;
  onUploadAttachment: (ticketId: number, files: FileList | null) => void;
  onDownloadAttachment: (ticketId: number, attachment: TicketAttachment) => void;
  onDeleteAttachment: (ticketId: number, attachment: TicketAttachment) => void;
  onCommentDraftChange: (ticketId: number, value: string) => void;
  onCommentResponseRequestChange: (ticketId: number, value: boolean) => void;
  onInternalNoteChange: (ticketId: number, value: boolean) => void;
  onSaveComment: (ticketId: number) => void;
}

export function TicketDetail({
  ticket, id, sessionUser, canCreateTickets, canCreateComments, canEdit,
  ticketAttachmentLoadingId, ticketCommentDrafts, ticketCommentResponseRequests, ticketInternalNotes,
  formatDateTime, formatBytes, onUploadAttachment, onDownloadAttachment, onDeleteAttachment,
  onCommentDraftChange, onCommentResponseRequestChange, onInternalNoteChange, onSaveComment,
}: TicketDetailProps) {
  const detailTicket = ticket;
  const attachments = Array.isArray(ticket.attachments) ? ticket.attachments : [];
  const timelineEntries = sortTicketHistory((ticket.historial || [])
    .filter((entry) => entry.interna !== true || can(sessionUser?.rol, 'tickets.internalNotes')));
  const [visibleEventCount, setVisibleEventCount] = React.useState(10);
  const visibleEvents = timelineEntries.slice(0, visibleEventCount);
  return (
    <div id={id} className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      <dl className="grid grid-cols-1 gap-3 text-xs sm:grid-cols-2 lg:col-span-2">
        {[
          ['Creación', detailTicket.fechaCreacion],
          ['Primera atención', detailTicket.fechaPrimeraAtencion],
          ['Resolución', detailTicket.fechaResolucion],
          ['Cierre', detailTicket.fechaCierre],
        ].map(([label, value]) => (
          <div key={label}>
            <dt className="font-medium">{label}</dt>
            <dd>{formatDateTime(value)}</dd>
          </div>
        ))}
        {detailTicket.fechaTerminalLegacy && (
          <div className="sm:col-span-2">
            <dt className="font-medium">Fecha terminal anterior sin hito confirmado</dt>
            <dd>{detailTicket.fechaTerminalLegacy}</dd>
          </div>
        )}
      </dl>
      {!!detailTicket.ciclos?.length && (
        <details className="text-sm lg:col-span-2">
          <summary className="cursor-pointer font-medium">Ciclos de atención ({detailTicket.ciclos.length})</summary>
          <ol className="mt-3 space-y-4">
            {detailTicket.ciclos.map((cycle) => (
              <li key={cycle.id} className="space-y-1">
                <p className="font-medium">Ciclo {cycle.numero} · {cycle.estado} · {cycle.asignadoA || 'Sin asignar'}</p>
                <p>Inicio: {formatDateTime(cycle.fechaInicio)} · Primera atención: {formatDateTime(cycle.fechaPrimeraAtencion)}</p>
                <p>Resolución: {formatDateTime(cycle.fechaResolucion)} · Cierre: {formatDateTime(cycle.fechaCierre)}</p>
                <p>Vencimiento comprometido: {formatDateTime(cycle.fechaLimite)} · Prioridad: {cycle.prioridad}</p>
                {cycle.slaAsignado && (
                  <p>
                    SLA asignado: {cycle.slaAsignado.horasAsignadas ?? 'N/D'} h · Política: {cycle.slaAsignado.versionPolitica || 'N/D'}
                    {cycle.slaAsignado.calendario?.zonaHoraria ? ` · Zona: ${cycle.slaAsignado.calendario.zonaHoraria}` : ''}
                  </p>
                )}
                {cycle.slaResultado && <p>Resultado SLA: {cycle.slaResultado.estado} · Evaluado: {formatDateTime(cycle.slaResultado.evaluadoEn)}</p>}
                {!!cycle.slaRevisiones?.length && <p>Revisiones de SLA en el ciclo: {cycle.slaRevisiones.length}</p>}
                {!!cycle.esperas?.length && cycle.esperas.map((wait) => (
                  <p key={wait.id}>
                    {wait.etiqueta}: {formatDateTime(wait.fechaInicio)} → {formatDateTime(wait.fechaFin)} · {wait.pausaSla ? `SLA pausado ${wait.minutosPausados ?? 0} min hábiles` : 'SLA sin pausa'}
                  </p>
                ))}
                {cycle.solucionAplicada && <p className="whitespace-pre-wrap">Solución: {cycle.solucionAplicada}</p>}
                {cycle.reapertura && <p>Reabrió {cycle.reapertura.usuario}: {cycle.reapertura.motivo}</p>}
                {cycle.reconstruccionLegacy && <p>Registro anterior: hitos desconocidos conservados como N/D.</p>}
              </li>
            ))}
          </ol>
        </details>
      )}
      {(detailTicket.solucionAplicada || detailTicket.diagnostico) && (
        <dl className="space-y-3 text-sm lg:col-span-2">
          {detailTicket.diagnostico && <div><dt className="font-medium">Diagnóstico</dt><dd className="whitespace-pre-wrap">{detailTicket.diagnostico}</dd></div>}
          {detailTicket.solucionAplicada && <div><dt className="font-medium">Solución aplicada</dt><dd className="whitespace-pre-wrap">{detailTicket.solucionAplicada}</dd></div>}
        </dl>
      )}
      <div className="space-y-3 rounded-(--radius-control) border border-border bg-surface-sunken p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs font-medium tracking-wide text-text-subtle">
            Adjuntos ({attachments.length})
          </p>
          <label className={`rounded-(--radius-control) border px-3 py-2 text-xs font-semibold focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-focus ${canCreateTickets ? 'cursor-pointer border-border bg-surface text-text-muted hover:bg-surface-hover' : 'cursor-not-allowed border-border bg-surface-sunken text-text-subtle'}`}>
            {ticketAttachmentLoadingId === ticket.id ? 'Subiendo...' : 'Adjuntar archivo'}
            <Input variant="plain"
              type="file"
              accept={ATTACHMENT_ACCEPT}
              disabled={!canCreateTickets || ticketAttachmentLoadingId === ticket.id}
              className="sr-only"
              onChange={(event) => {
                onUploadAttachment(ticket.id, event.target.files);
                event.currentTarget.value = '';
              }}
            />
          </label>
        </div>
        <div className="space-y-2">
          {attachments.map((attachment) => (
            <div
              key={`attachment-${ticket.id}-${attachment.id}`}
              className="flex flex-col gap-2 rounded-(--radius-control) border border-border bg-surface px-3 py-2 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="min-w-0">
                <p className="truncate text-xs font-semibold text-text">{attachment.fileName}</p>
                <p className="text-xs font-medium text-text-subtle">
                  {formatBytes(attachment.size)} | {formatDateTime(attachment.uploadedAt)}
                </p>
              </div>
              <div className="flex items-center gap-2 self-end sm:self-auto">
                <Button variant="secondary" size="bare"
                  type="button"
                  onClick={() => onDownloadAttachment(ticket.id, attachment)}
                  className="rounded-(--radius-control) px-2 py-1 text-xs"
                >
                  Descargar
                </Button>
                <Button variant="quietDanger" size="bare"
                  type="button"
                  disabled={!canEdit || ticket.estado === 'Cerrado' || ticket.estado === 'Cancelado' || !!ticket.archivo}
                  onClick={() => onDeleteAttachment(ticket.id, attachment)}
                  className="rounded-(--radius-control) px-2 py-1 text-xs"
                >
                  Eliminar
                </Button>
              </div>
            </div>
          ))}
          {attachments.length === 0 && (
            <EmptyState title="Sin adjuntos registrados" />
          )}
        </div>
      </div>

      <div className="space-y-3 rounded-(--radius-control) border border-border bg-surface-sunken p-4">
        <p className="text-xs font-medium tracking-wide text-text-subtle">Agregar comentario</p>
        <div className="flex flex-col gap-2 sm:flex-row">
          <Input variant="plain"
            type="text"
            value={ticketCommentDrafts[ticket.id] || ''}
            disabled={!canCreateComments}
            onChange={(event) => onCommentDraftChange(ticket.id, event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault();
                onSaveComment(ticket.id);
              }
            }}
            placeholder="Agregar comentario..."
            className="flex-1 rounded-(--radius-control) border border-border bg-surface px-3 py-2 text-xs font-medium text-text-muted outline-none disabled:opacity-50"
          />
          <Button variant="secondary" size="sm"
            type="button"
            disabled={!canCreateComments}
            onClick={() => onSaveComment(ticket.id)}
            className="w-full sm:w-auto"
          >
            Guardar
          </Button>
        </div>
        {can(sessionUser?.rol, 'tickets.internalNotes') && (
          <TicketCommentCheckbox
            id={`ticket-internal-note-${ticket.id}`}
            checked={ticketInternalNotes[ticket.id] === true}
            disabled={!canCreateComments}
            onChange={(event) => {
              onInternalNoteChange(ticket.id, event.target.checked);
              if (event.target.checked) onCommentResponseRequestChange(ticket.id, false);
            }}
          >
            Nota interna (solo la ve el equipo de IT)
          </TicketCommentCheckbox>
        )}
        <TicketCommentCheckbox
          id={`ticket-comment-response-${ticket.id}`}
          checked={ticketCommentResponseRequests[ticket.id] === true}
          disabled={!canCreateComments || ticketInternalNotes[ticket.id] === true}
          onChange={(event) => onCommentResponseRequestChange(ticket.id, event.target.checked)}
        >
          Este comentario requiere respuesta y debe notificar al otro participante
        </TicketCommentCheckbox>
      </div>

      <section className="space-y-3 rounded-(--radius-control) border border-border bg-surface-sunken p-4 lg:col-span-2" aria-label={`Cronología del ticket ${ticket.id}`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs font-medium tracking-wide text-text-subtle">Cronología completa ({timelineEntries.length})</p>
          <p className="text-xs font-medium text-text-muted">Más reciente primero</p>
        </div>
        <ol className="space-y-3">
          {visibleEvents.map((entry: TicketHistoryEntry, index) => {
            const changes = historyChangeValues(entry);
            return (
              <li key={`timeline-${ticket.id}-${entry.fecha || entry.fechaLegacy || 'sin-fecha'}-${index}`} className="rounded-(--radius-control) border border-border bg-surface px-4 py-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="text-xs font-semibold text-text">{entry.accion}</p>
                    {entry.interna === true && <Badge>Interna</Badge>}
                    <p className="text-xs font-semibold text-brand-text">{entry.tipo || 'evento'}</p>
                  </div>
                  <p className="text-right text-xs font-medium text-text-muted">
                    {entry.nombreMostrado || entry.usuario} · Actor {entry.actorId ?? 'legacy/sistema'}
                  </p>
                </div>
                <p className="mt-2 break-all font-mono text-xs text-text-muted">
                  {entry.fecha || `Fecha legacy sin confirmar: ${entry.fechaLegacy || 'N/D'}`}
                </p>
                {entry.comentario && <p className="mt-2 whitespace-pre-wrap text-xs font-semibold text-text">{entry.comentario}</p>}
                {entry.diagnostico && <p className="mt-2 whitespace-pre-wrap text-xs text-text-muted"><strong>Diagnóstico:</strong> {entry.diagnostico}</p>}
                {entry.solucionAplicada && <p className="mt-2 whitespace-pre-wrap text-xs text-text-muted"><strong>Solución:</strong> {entry.solucionAplicada}</p>}
                {(changes.before !== null && changes.before !== undefined) && (
                  <p className="mt-2 text-xs text-text-muted"><strong>Antes:</strong> {formatHistoryValue(changes.before)}</p>
                )}
                {(changes.after !== null && changes.after !== undefined) && (
                  <p className="mt-1 text-xs text-text-muted"><strong>Después:</strong> {formatHistoryValue(changes.after)}</p>
                )}
              </li>
            );
          })}
        </ol>
        {timelineEntries.length === 0 && <EmptyState title="Sin eventos registrados" />}
        {visibleEvents.length < timelineEntries.length && (
          <Button
            variant="plain"
            type="button"
            onClick={() => setVisibleEventCount((current) => current + 10)}
            className="w-full"
          >
            Mostrar 10 eventos más
          </Button>
        )}
      </section>
    </div>
  );
}
