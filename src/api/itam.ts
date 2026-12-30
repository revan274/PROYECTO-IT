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
  labelCode?: string | null;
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
  labelsAvailable?: boolean;
  canIssueLabels?: boolean;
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

export interface ItamLabelInput {
  items: { assetId: number; code: string; previousReference: string }[];
  copies: number;
  reason: string;
  revision: number;
}

export interface ItamLabelIssue {
  id: string;
  actorName: string;
  createdAt: string;
  copies: number;
  reason: string;
  template: string;
  confirmedAt: string | null;
  confirmedBy: string | null;
  reprint?: boolean;
  snapshot?: { code: string; equipment: string; site: string; previousReference: string };
}

async function requestLabelPdf(path: string, init?: RequestInit): Promise<Blob> {
  let content: Promise<Blob> | undefined;
  await apiRequest<void>(path, init, { onResponse: (response) => {
    if (response.ok && response.headers.get('content-type')?.includes('application/pdf')) content = response.blob();
  } });
  if (!content) throw new Error('El servidor no devolvió un PDF de etiquetas.');
  return content;
}

export const previewItamLabels = (input: ItamLabelInput) => requestLabelPdf('/itam/labels/preview', {
  method: 'POST', body: JSON.stringify(input),
});
export const issueItamLabels = (input: ItamLabelInput, key: string) => apiRequest<ItamLabelIssue>('/itam/labels/batches', {
  method: 'POST', headers: { 'Idempotency-Key': key }, body: JSON.stringify(input),
});
export const loadItamLabelPdf = (id: string) => requestLabelPdf('/itam/labels/batches/' + encodeURIComponent(id) + '/pdf');
export const loadItamLabelHistory = (id: number) => apiRequest<{ items: ItamLabelIssue[] }>('/itam/assets/' + id + '/labels');
export const confirmItamLabelPrint = (id: string) => apiRequest<ItamLabelIssue>('/itam/labels/batches/' + encodeURIComponent(id) + '/confirm', { method: 'POST' });
