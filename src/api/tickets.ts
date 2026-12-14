import { apiRequest } from '../utils/api';
import type { TicketItem } from '../types/app';

export function retainTicket(id: number, accion: 'cancelar' | 'archivar', motivo: string) {
  return apiRequest<TicketItem>(`/tickets/${id}/retention`, {
    method: 'POST',
    body: JSON.stringify({ accion, motivo }),
  });
}

export function fetchTicketDetail(id: number) {
  return apiRequest<TicketItem>(`/tickets/${id}`);
}

export interface QuickReportDraft {
  descripcion: string;
  areaId: string;
  categoriaId: string;
  sucursal: string;
}

export function createQuickReport(draft: QuickReportDraft, idempotencyKey: string) {
  return apiRequest<TicketItem>('/tickets', {
    method: 'POST', headers: { 'Idempotency-Key': idempotencyKey },
    body: JSON.stringify({ ...draft, tipoSolicitud: 'SOLICITUD_SERVICIO' }),
  });
}

export async function uploadQuickReportPhoto(ticketId: number, photo: Blob, number: number) {
  const contentBase64 = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const content = typeof reader.result === 'string' ? reader.result.split(',')[1] : '';
      if (content) resolve(content);
      else reject(new Error('No se pudo leer la foto.'));
    };
    reader.onerror = () => reject(new Error('No se pudo leer la foto.'));
    reader.onabort = () => reject(new Error('No se pudo leer la foto.'));
    reader.readAsDataURL(photo);
  });
  return apiRequest<{ ticket: TicketItem }>(`/tickets/${ticketId}/attachments`, {
    method: 'POST', body: JSON.stringify({ fileName: `foto-${number}.jpg`, mimeType: 'image/jpeg', contentBase64 }),
  });
}
