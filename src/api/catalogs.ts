import type { CatalogState, TicketAreaCatalogItem, TicketCategoryCatalogItem } from '../types/app';
import { apiRequest } from '../utils/api';

export function applyRetailTicketCatalogs() {
  return apiRequest<{ agregadas: { areas: string[]; categorias: string[] }; catalogos: CatalogState }>('/catalogos/clasificacion/retail', {
    method: 'POST',
  });
}

export function updateTicketClassificationCatalogs(
  areas: TicketAreaCatalogItem[],
  categorias: TicketCategoryCatalogItem[],
) {
  return apiRequest<CatalogState & { updatedAt: string }>('/catalogos', {
    method: 'PATCH',
    body: JSON.stringify({ areas, categorias }),
  });
}
