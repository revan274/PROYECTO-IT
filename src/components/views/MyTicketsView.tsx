import { useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { Inbox, Plus } from 'lucide-react';
import type { TicketItem } from '../../types/app';
import { isTicketClosed } from '../../utils/tickets';
import { publicTicket, sortMyTickets } from '../../utils/myTickets';
import { ticketBelongsToSessionUser } from '../../utils/appHelpers';
import { getTicketScope } from '../../utils/roles';
import { ModalLayout } from '../modals/ModalLayout';
import { RequesterTicketDetail } from '../tickets/RequesterTicketDetail';
import { QuickReportModal } from '../tickets/QuickReportModal';
import type { QuickReportModalProps } from '../tickets/QuickReportModal';
import type { TicketDetailProps } from '../tickets/TicketDetail';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { FilterChip } from '../ui/FilterChip';
import { EmptyState } from '../ui/EmptyState';

interface MyTicketsViewProps {
  tickets: TicketItem[];
  onOpenTicketModal: () => void;
  onLoadTicketDetail: (ticketId: number) => Promise<TicketItem>;
  onCancelTicket?: (ticketId: number) => Promise<boolean>;
  formatTicketBranch: (value?: string) => string;
  detailProps: Omit<TicketDetailProps, 'ticket'>;
  ticketFormModal: ReactNode;
  quickReport: Omit<QuickReportModalProps, 'onClose' | 'onUseFullForm' | 'onComplete'>;
}

function TicketCard({ ticket, onOpen, formatBranch, formatDate, showRequester }: {
  ticket: TicketItem;
  onOpen: () => void;
  formatBranch: (value?: string) => string;
  formatDate: (value?: string | null) => string;
  showRequester: boolean;
}) {
  const requester = ticket.solicitadoPor || ticket.solicitadoPorUsername || 'Solicitante';
  return (
    <Button variant="secondary" size="md" onClick={onOpen}
      aria-label={`Ver detalle del ticket #${ticket.id}: ${ticket.descripcion}${showRequester ? `. Reportó: ${requester}` : ''}`}
      className="w-full min-w-0 flex-col items-stretch gap-3 p-4 text-left"
    >
      <span className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-semibold tabular-nums">#{ticket.id}</span>
        <Badge variant={ticket.estado}>{ticket.estado}</Badge>
      </span>
      {ticket.respuestaPendiente === true && <span><Badge variant="En Espera">Te pidieron una respuesta</Badge></span>}
      <span className="line-clamp-2 break-words font-semibold text-text [overflow-wrap:anywhere]">{ticket.descripcion}</span>
      {showRequester && <span className="text-sm text-text-muted">Reportó: {requester}</span>}
      <span className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-text-subtle">
        <time>{formatDate(ticket.fechaCreacion || ticket.fecha)}</time>
        <span className="break-words">{formatBranch(ticket.sucursal)}</span>
      </span>
      {ticket.ultimoComentario && <span className="line-clamp-2 break-words text-sm [overflow-wrap:anywhere]">Último comentario: {ticket.ultimoComentario}</span>}
    </Button>
  );
}

export function MyTicketsView({ tickets, onOpenTicketModal, onLoadTicketDetail, onCancelTicket, formatTicketBranch, detailProps, ticketFormModal, quickReport }: MyTicketsViewProps) {
  const publicTickets = useMemo(() => sortMyTickets(tickets.map(publicTicket)), [tickets]);
  const isManager = getTicketScope(detailProps.sessionUser?.rol) === 'branch';
  // Un rol restringido sin permiso de autoría (p. ej. desconocido) solo consulta: sin acciones que la API rechazaría.
  const canReport = detailProps.canCreateTickets;
  const [managerFilter, setManagerFilter] = useState<'all' | 'own'>('all');
  const shownTickets = isManager && managerFilter === 'own'
    ? publicTickets.filter((ticket) => ticketBelongsToSessionUser(ticket, detailProps.sessionUser)) : publicTickets;
  const inProgress = shownTickets.filter((ticket) => !isTicketClosed(ticket));
  const closed = shownTickets.filter(isTicketClosed);
  const [closedLimit, setClosedLimit] = useState(10);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [cancellingId, setCancellingId] = useState<number | null>(null);
  const [quickReportOpen, setQuickReportOpen] = useState(false);
  const [detailResult, setDetailResult] = useState<{ key: string; ticket?: TicketItem; error?: string } | null>(null);
  const [retry, setRetry] = useState(0);
  const selected = publicTickets.find((ticket) => ticket.id === selectedId);
  const revision = selected ? JSON.stringify([selected.historialCount, selected.attachmentCount, selected.ultimoComentario, selected.respuestaPendiente, selected.estado]) : '';
  const requestKey = `${selectedId}:${revision}:${retry}`;
  const detail = detailResult?.key === requestKey ? detailResult.ticket : undefined;
  const error = detailResult?.key === requestKey ? detailResult.error : undefined;
  const loading = Boolean(selected && detailResult?.key !== requestKey);

  useEffect(() => {
    if (selectedId === null || !revision) return;
    let cancelled = false;
    void onLoadTicketDetail(selectedId).then((ticket) => {
      if (!cancelled) setDetailResult({ key: requestKey, ticket: publicTicket(ticket) });
    }).catch(() => {
      if (!cancelled) setDetailResult({ key: requestKey, error: 'No se pudo cargar el detalle. Inténtalo de nuevo.' });
    });
    return () => { cancelled = true; };
  }, [onLoadTicketDetail, revision, selectedId, requestKey]);

  const reportButton = (
    <Button variant="primary" size="md" onClick={() => setQuickReportOpen(true)} className="w-full min-h-11 sm:w-auto">
      <Plus size={18} aria-hidden="true" /> Reportar un problema
    </Button>
  );
  const cards = (items: TicketItem[]) => items.map((ticket) => (
    <TicketCard key={ticket.id} ticket={ticket} onOpen={() => setSelectedId(ticket.id)}
      showRequester={isManager && managerFilter === 'all'}
      formatBranch={formatTicketBranch} formatDate={detailProps.formatDateTime} />
  ));

  return (
    <div className="min-w-0 space-y-6">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div><h1 className="text-2xl font-semibold text-text">Mis tickets</h1><p className="mt-1 text-sm text-text-muted">Consulta tus reportes y conversa con el equipo de IT.</p></div>
        {canReport && publicTickets.length > 0 && reportButton}
      </header>
      {isManager && <div role="group" aria-label="Alcance de los reportes" className="flex flex-wrap gap-2">
        <FilterChip className="min-h-11" active={managerFilter === 'own'} onClick={() => setManagerFilter('own')}>Mis reportes</FilterChip>
        <FilterChip className="min-h-11" active={managerFilter === 'all'} onClick={() => setManagerFilter('all')}>Toda la sucursal</FilterChip>
      </div>}
      {publicTickets.length === 0 ? (
        <div className="space-y-3">
          <EmptyState title="Aún no has reportado nada" description="Cuando necesites ayuda, cuéntanos qué está pasando. Aquí podrás darle seguimiento." icon={<Inbox size={22} />} />
          {canReport && reportButton}
        </div>
      ) : (
        <>
          <section aria-label="En curso" className="space-y-3">
            <h2 className="text-lg font-semibold text-text">En curso <Badge>{inProgress.length}</Badge></h2>
            {inProgress.length ? <div className="grid min-w-0 gap-3 md:grid-cols-2">{cards(inProgress)}</div> : <EmptyState compact title={isManager ? 'No hay reportes en curso en este filtro' : 'No tienes reportes en curso'} />}
          </section>
          <section aria-label="Cerrados" className="space-y-3">
            <h2 className="text-lg font-semibold text-text">Cerrados <Badge>{closed.length}</Badge></h2>
            {closed.length ? <div className="grid min-w-0 gap-3 md:grid-cols-2">{cards(closed.slice(0, closedLimit))}</div> : <EmptyState compact title="Aún no hay reportes cerrados" />}
            {closed.length > closedLimit && <Button onClick={() => setClosedLimit((limit) => limit + 10)} className="w-full sm:w-auto">Ver más</Button>}
          </section>
        </>
      )}
      <ModalLayout isOpen={Boolean(selected)} title={`Ticket #${selectedId}`} onClose={() => setSelectedId(null)} isBusy={cancellingId !== null} widthClassName="max-w-5xl max-h-[calc(100dvh-3rem)] overflow-y-auto" closeButtonClassName="min-h-11 min-w-11">
        <div className="space-y-4 p-4 text-text sm:p-6">
          <p className="break-words font-semibold [overflow-wrap:anywhere]">{selected?.descripcion}</p>
          {loading && <p role="status">Cargando detalle completo...</p>}
          {error && <div role="alert"><p>{error}</p><Button onClick={() => setRetry((value) => value + 1)}>Reintentar</Button></div>}
          {detail && detail.id === selectedId && <RequesterTicketDetail key={detail.id} {...detailProps}
            isCancelling={cancellingId === detail.id} onCancelTicket={canReport && onCancelTicket && ticketBelongsToSessionUser(detail, detailProps.sessionUser) ? async (ticketId) => {
              if (cancellingId !== null) return false;
              setCancellingId(ticketId);
              try {
                const cancelled = await onCancelTicket(ticketId);
                if (cancelled) setSelectedId(null);
                return cancelled;
              } finally {
                setCancellingId(null);
              }
            } : undefined}
            ticket={{ ...detail, respuestaPendiente: selected?.respuestaPendiente }} formatTicketBranch={formatTicketBranch} />}
        </div>
      </ModalLayout>
      {ticketFormModal}
      {canReport && quickReportOpen && <QuickReportModal {...quickReport} onClose={() => setQuickReportOpen(false)}
        onUseFullForm={() => { setQuickReportOpen(false); onOpenTicketModal(); }}
        onComplete={(result) => { setQuickReportOpen(false); if (result.failedPhotos > 0) setSelectedId(result.ticket.id); }} />}
    </div>
  );
}
