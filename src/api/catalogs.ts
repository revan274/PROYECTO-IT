import type { CatalogState, TicketAreaCatalogItem, TicketCategoryCatalogItem } from '../types/app';
import { apiRequest } from '../utils/api';
import type { NonWorkingDay } from '../../shared/non-working-days.js';

export function updateNonWorkingDays(diasNoLaborables: NonWorkingDay[]) {
  return apiRequest<CatalogState & { updatedAt: string }>('/catalogos', {
    method: 'PATCH', body: JSON.stringify({ diasNoLaborables }),
  });
}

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
