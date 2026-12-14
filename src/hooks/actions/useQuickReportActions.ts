import { useRef, useState } from 'react';
import { createQuickReport, uploadQuickReportPhoto } from '../../api/tickets';
import type { QuickReportDraft } from '../../api/tickets';
import type { TicketItem } from '../../types/app';
import type { RefreshAppData, SetTickets, ShowToast } from '../../types/actionDependencies';
import { getApiErrorMessage } from '../../utils/api';

export interface QuickReportResult { ticket: TicketItem; failedPhotos: number }

export function useQuickReportActions({ backendConnected, refreshAppData, setTickets, showToast }: {
  backendConnected: boolean;
  refreshAppData: RefreshAppData;
  setTickets: SetTickets;
  showToast: ShowToast;
}) {
  const [isSending, setIsSending] = useState(false);
  const inFlight = useRef(false);
  const intent = useRef<{ signature: string; key: string } | null>(null);

  const submitQuickReport = async (draft: QuickReportDraft, photos: readonly Blob[]): Promise<QuickReportResult | null> => {
    if (inFlight.current) return null;
    if (!backendConnected) {
      showToast('Enviar el reporte requiere conexión con el backend.', 'warning');
      return null;
    }
    inFlight.current = true;
    setIsSending(true);
    try {
      const signature = JSON.stringify(draft);
      if (intent.current?.signature !== signature) {
        intent.current = { signature, key: typeof crypto.randomUUID === 'function' ? crypto.randomUUID() : `quick-${Date.now()}-${Math.random().toString(36).slice(2)}` };
      }
      let ticket: TicketItem;
      try {
        ticket = await createQuickReport(draft, intent.current.key);
      } catch (error) {
        showToast(getApiErrorMessage(error) || 'No se pudo enviar el reporte. Intenta de nuevo.', 'error');
        return null;
      }
      intent.current = null;
      setTickets((current) => [ticket, ...current.filter((item) => item.id !== ticket.id)]);
      let failedPhotos = 0;
      for (const [index, photo] of photos.entries()) {
        try {
          const result = await uploadQuickReportPhoto(ticket.id, photo, index + 1);
          if (result?.ticket?.id === ticket.id) ticket = result.ticket;
        } catch {
          failedPhotos += 1;
        }
      }
      setTickets((current) => current.map((item) => item.id === ticket.id ? ticket : item));
      try {
        await refreshAppData({ silent: true, force: true });
      } catch {
        // El ticket ya existe: conservarlo localmente aunque falle la actualización de la lista.
      }
      showToast(failedPhotos
        ? `Tu reporte #${ticket.id} se creó, pero ${failedPhotos} foto(s) no se pudieron subir. Puedes adjuntarlas desde el detalle.`
        : `Reporte #${ticket.id} enviado`, failedPhotos ? 'warning' : 'success');
      return { ticket, failedPhotos };
    } finally {
      inFlight.current = false;
      setIsSending(false);
    }
  };

  return { isSending, submitQuickReport };
}
