import { apiRequest } from '../utils/api';

export type ItamCatalogKind = 'category' | 'department' | 'location' | 'status';
export interface ItamCatalogEntry {
  id: number;
  kind: ItamCatalogKind;
  site: string;
  code: string;
  name: string;
  active: boolean;
  parent_id: number | null;
}

export interface ItamCatalogs {
  branches: { code: string; name: string; activo: boolean }[];
  entries: ItamCatalogEntry[];
}

export interface ItamRow {
  id: number;
  code: string | null;
  tag: string;
  tipo: string;
  marca: string;
  modelo: string;
  serial: string;
  sitio: string;
  ubicacion: string;
  departamento: string;
  responsable: string;
  estado: string;
  nombreVisible: string;
  categoryId: number | null;
  locationId: number | null;
  departmentId: number | null;
  statusId: number | null;
  issues?: string[];
}

export interface ItamDetail extends ItamRow {
  revision: number;
  fechaCompra: string;
  garantia: string;
  previousIdentifiers: string[];
  comentarios?: string;
  valorAdquisicion?: string | null;
  moneda?: string;
}

export interface ItamPage {
  items: ItamRow[];
  nextCursor: number | null;
  revision: number;
  canWrite: boolean;
  canManage: boolean;
}

export const loadItamCatalogs = () => apiRequest<ItamCatalogs>('/itam/catalogs');

export function loadItamPage(params: Record<string, string>, signal: AbortSignal) {
  return apiRequest<ItamPage>('/itam/assets?' + new URLSearchParams(params), { signal });
}

export const loadItamAsset = (id: number) => apiRequest<ItamDetail>('/itam/assets/' + id);
export const scanItamAsset = (code: string) => apiRequest<ItamDetail>('/itam/assets/scan/' + encodeURIComponent(code));

export function saveItamAsset(fields: Record<string, string | number | null>, current?: ItamDetail) {
  return apiRequest<ItamDetail>('/itam/assets' + (current ? '/' + current.id : ''), {
    method: current ? 'PATCH' : 'POST',
    headers: current ? { 'If-Match': '"' + current.revision + '"' } : undefined,
    body: JSON.stringify(fields),
  });
}

export function adoptItamAssets(ids: number[], revision: number) {
  return apiRequest<{ items: { id: number; issues: string[]; code: string | null }[] }>('/itam/assets/adopt', {
    method: 'POST', body: JSON.stringify({ ids, revision }),
  });
}

export function saveItamCatalog(kind: ItamCatalogKind, entry: { site: string; code: string; name: string; active: boolean; parentId: number | null }) {
  return apiRequest<ItamCatalogEntry>('/itam/catalogs/' + kind, { method: 'PATCH', body: JSON.stringify(entry) });
}
