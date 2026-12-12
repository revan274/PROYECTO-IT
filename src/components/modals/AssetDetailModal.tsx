import { Download, ExternalLink, Pencil, Printer, QrCode, TicketCheck, Trash2, X } from 'lucide-react';
import { Suspense, useId } from 'react';
import type { ComponentType, MouseEvent } from 'react';
import type { TicketItem } from '../../types/app';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { ModalDialog } from '../ui/ModalDialog';

interface AssetDetail {
  id: number;
  tag: string;
  tipo: string;
  marca: string;
  modelo?: string;
  estado: 'Operativo' | 'Falla';
  fechaCompra: string;
  serial?: string;
  idInterno?: string;
  equipo?: string;
  ubicacion?: string;
  sitio?: string;
  area?: string;
  departamento?: string;
  responsable?: string;
  ipAddress?: string;
  macAddress?: string;
  anydesk?: string;
  cpu?: string;
  ram?: string;
  ramTipo?: string;
  disco?: string;
  tipoDisco?: string;
  aniosVida?: string;
  comentarios?: string;
}

interface LazyQrCanvasLikeProps {
  id: string;
  value: string;
  size: number;
  includeMargin: boolean;
  level: 'L' | 'M' | 'Q' | 'H';
  bgColor: string;
  fgColor: string;
}

interface AssetDetailModalProps {
  asset: AssetDetail | null;
  canEdit: boolean;
  selectedAssetQrLoading: boolean;
  selectedAssetQrMode: 'signed' | 'unavailable';
  selectedAssetQrIssuedAt: string | null;
  effectiveSelectedAssetQrValue: string;
  LazyQRCodeCanvas: ComponentType<LazyQrCanvasLikeProps>;
  buildAssetQrCanvasId: (assetId: number) => string;
  formatDateTime: (value?: string) => string;
  assetTickets: TicketItem[];
  incidentsLast90Days: number;
  onClose: () => void;
  onOpenTicket: (ticketId: number) => void;
  onEdit: () => void;
  onDownloadQr: () => void;
  onPrintQr: () => void;
  onDeleteAsset: (assetId: number, event: MouseEvent<HTMLButtonElement>) => Promise<boolean>;
}

export function AssetDetailModal({
  asset,
  canEdit,
  selectedAssetQrLoading,
  selectedAssetQrMode,
  selectedAssetQrIssuedAt,
  effectiveSelectedAssetQrValue,
  LazyQRCodeCanvas,
  buildAssetQrCanvasId,
  formatDateTime,
  assetTickets,
  incidentsLast90Days,
  onClose,
  onOpenTicket,
  onEdit,
  onDownloadQr,
  onPrintQr,
  onDeleteAsset,
}: AssetDetailModalProps) {
  const titleId = useId();
  if (!asset) return null;
  const hasSignedQr = selectedAssetQrMode === 'signed' && Boolean(effectiveSelectedAssetQrValue);

  return (
    <ModalDialog
      open={Boolean(asset)}
      onClose={onClose}
      aria-labelledby={titleId}
      className="bg-surface w-full max-w-4xl rounded-(--radius-card) border border-border shadow-(--shadow-raised) overflow-hidden max-h-[86vh] flex flex-col"
    >
        <div className="bg-surface-sunken text-text border-b border-border p-6 flex justify-between items-start">
          <div>
            <h2 id={titleId} className="text-3xl font-semibold leading-none">{asset.tag}</h2>
            <p className="opacity-70 font-medium mt-2 text-sm">
              {asset.tipo} | {asset.marca}
              {asset.modelo ? ` | ${asset.modelo}` : ''}
            </p>
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <Badge variant={asset.estado}>{asset.estado}</Badge>
              <Badge variant="default">
                Compra: {asset.fechaCompra || 'N/D'}
              </Badge>
            </div>
          </div>
          <Button
            variant="close"
            size="bare"
            onClick={onClose}
            className="p-2"
            aria-label={`Cerrar detalles de ${asset.tag}`}
          >
            <X />
          </Button>
        </div>

        <div className="p-6 overflow-y-auto space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5 text-text">
            <div className="rounded-(--radius-card) bg-surface-sunken border border-border p-5 space-y-3">
              <p className="text-xs font-semibold text-text-subtle">Identificación</p>
              <div className="text-sm">
                <p className="font-semibold text-text-muted">Serial</p>
                <p className="font-semibold">{asset.serial || 'N/D'}</p>
              </div>
              <div className="text-sm">
                <p className="font-semibold text-text-muted">ID Interno</p>
                <p className="font-semibold">{asset.idInterno || 'N/D'}</p>
              </div>
              <div className="text-sm">
                <p className="font-semibold text-text-muted">Equipo</p>
                <p className="font-semibold">{asset.equipo || asset.tipo || 'N/D'}</p>
              </div>
            </div>

            <div className="rounded-(--radius-card) bg-surface-sunken border border-border p-5 space-y-3">
              <p className="text-xs font-semibold text-text-subtle">Ubicación y responsable</p>
              <div className="text-sm">
                <p className="font-semibold text-text-muted">Sitio · Área</p>
                <p className="font-semibold">{[asset.sitio, asset.area].filter(Boolean).join(' · ') || 'Sin asignar'}</p>
              </div>
              <div className="text-sm">
                <p className="font-semibold text-text-muted">Ubicación</p>
                <p className="font-semibold">{asset.ubicacion || 'N/D'}</p>
              </div>
              <div className="text-sm">
                <p className="font-semibold text-text-muted">Departamento</p>
                <p className="font-semibold">{asset.departamento || 'N/D'}</p>
              </div>
              <div className="text-sm">
                <p className="font-semibold text-text-muted">Responsable</p>
                <p className="font-semibold">{asset.responsable || 'N/D'}</p>
              </div>
            </div>

            <div className="rounded-(--radius-card) bg-surface-sunken border border-border p-5 space-y-3">
              <p className="text-xs font-semibold text-text-subtle">Red y acceso</p>
              <div className="text-sm">
                <p className="font-semibold text-text-muted">IP</p>
                <p className="font-semibold">{asset.ipAddress || 'N/D'}</p>
              </div>
              <div className="text-sm">
                <p className="font-semibold text-text-muted">MAC</p>
                <p className="font-semibold">{asset.macAddress || 'N/D'}</p>
              </div>
              <div className="text-sm">
                <p className="font-semibold text-text-muted">Anydesk</p>
                <p className="font-semibold">{asset.anydesk || 'N/D'}</p>
              </div>
            </div>

            <div className="rounded-(--radius-card) bg-surface-sunken border border-border p-5 space-y-3">
              <p className="text-xs font-semibold text-text-subtle">Hardware</p>
              <div className="text-sm">
                <p className="font-semibold text-text-muted">CPU</p>
                <p className="font-semibold">{asset.cpu || 'N/D'}</p>
              </div>
              <div className="text-sm">
                <p className="font-semibold text-text-muted">RAM</p>
                <p className="font-semibold">
                  {asset.ram || 'N/D'}
                  {asset.ramTipo ? ` ${asset.ramTipo}` : ''}
                </p>
              </div>
              <div className="text-sm">
                <p className="font-semibold text-text-muted">Disco</p>
                <p className="font-semibold">
                  {asset.disco || 'N/D'}
                  {asset.tipoDisco ? ` ${asset.tipoDisco}` : ''}
                </p>
              </div>
              <div className="text-sm">
                <p className="font-semibold text-text-muted">Anios de Vida</p>
                <p className="font-semibold">{asset.aniosVida || 'N/D'}</p>
              </div>
            </div>
          </div>

          <div className="rounded-(--radius-card) bg-surface-sunken border border-border p-5">
            <p className="text-xs font-semibold text-text-subtle mb-2">Comentarios</p>
            <p className="text-sm font-semibold text-text-muted">{asset.comentarios || 'Sin comentarios.'}</p>
          </div>

          <section className="rounded-(--radius-card) bg-surface-sunken border border-border p-5" aria-labelledby={`${titleId}-tickets`}>
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p id={`${titleId}-tickets`} className="text-xs font-semibold text-text-subtle">
                  Incidencias y tickets
                </p>
                <p className="mt-1 text-xs font-medium text-text-muted">
                  {incidentsLast90Days} {incidentsLast90Days === 1 ? 'incidencia' : 'incidencias'} en los últimos 90 días
                </p>
              </div>
              <Badge variant="ticket creado">{assetTickets.length} en el historial</Badge>
            </div>

            {assetTickets.length === 0 ? (
              <div className="mt-4 rounded-(--radius-control) border border-dashed border-border bg-surface p-5 text-center">
                <TicketCheck className="mx-auto text-text-subtle" size={24} aria-hidden="true" />
                <p className="mt-2 text-xs font-semibold text-text-muted">Sin tickets relacionados</p>
              </div>
            ) : (
              <ul className="mt-4 space-y-3">
                {assetTickets.map((ticket) => (
                  <li key={ticket.id} className="rounded-(--radius-control) border border-border bg-surface p-4">
                    <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-semibold text-text">Ticket #{ticket.id}</span>
                          <Badge variant={ticket.estado}>{ticket.estado}</Badge>
                          <Badge variant={ticket.prioridad}>{ticket.prioridad}</Badge>
                        </div>
                        <p className="mt-2 text-xs font-medium text-text-muted">
                          {formatDateTime(ticket.fechaCreacion || ticket.fecha || undefined)} · {ticket.categoriaNombre || 'Sin categoría'}
                        </p>
                        <p className="mt-2 text-sm font-semibold text-text break-words">{ticket.descripcion || 'Sin descripción.'}</p>
                        <dl className="mt-3 grid gap-2 text-xs sm:grid-cols-2">
                          <div>
                            <dt className="font-semibold text-text-subtle">Técnico</dt>
                            <dd className="font-semibold text-text-muted">{ticket.asignadoA || 'Sin asignar'}</dd>
                          </div>
                          <div>
                            <dt className="font-semibold text-text-subtle">Solución</dt>
                            <dd className="font-semibold text-text-muted break-words">{ticket.solucionAplicada || 'Pendiente'}</dd>
                          </div>
                        </dl>
                      </div>
                      <Button
                        variant="secondary"
                        type="button"
                        onClick={() => onOpenTicket(ticket.id)}
                        className="shrink-0"
                        aria-label={`Abrir ticket ${ticket.id}`}
                      >
                        <ExternalLink size={14} /> Abrir ticket
                      </Button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <div className="rounded-(--radius-card) bg-surface-sunken border border-border p-5">
            <div className="flex flex-col lg:flex-row gap-6">
              <div className="w-fit rounded-(--radius-card) bg-surface border border-border p-3 shadow-sm mx-auto lg:mx-0">
                {hasSignedQr ? (
                  <Suspense fallback={<div className="w-[220px] h-[220px] grid place-items-center text-xs font-semibold text-text-subtle">Generando QR...</div>}>
                    <LazyQRCodeCanvas
                      id={buildAssetQrCanvasId(asset.id)}
                      value={effectiveSelectedAssetQrValue}
                      size={220}
                      includeMargin
                      level="L"
                      bgColor="#ffffff"
                      fgColor="#0f172a"
                    />
                  </Suspense>
                ) : (
                  <div className="w-[220px] h-[220px] grid place-items-center text-center text-xs font-semibold text-text-subtle">
                    {selectedAssetQrLoading ? 'Firmando QR...' : 'QR firmado no disponible'}
                  </div>
                )}
              </div>
              <div className="flex-1 space-y-3">
                <div>
                  <p className="text-xs font-semibold text-text-subtle">Código QR del activo</p>
                  <h4 className="text-sm font-semibold text-text flex items-center gap-2">
                    <QrCode size={16} /> {asset.tag}
                  </h4>
                  <Badge
                    className="mt-2 inline-flex"
                    variant={selectedAssetQrLoading ? 'baja' : hasSignedQr ? 'operativo' : 'en espera'}
                  >
                    {selectedAssetQrLoading
                      ? 'Firmando QR...'
                      : hasSignedQr
                        ? 'QR firmado (HMAC)'
                        : 'QR no disponible'}
                  </Badge>
                  <p className="text-xs font-semibold text-text-muted mt-1">
                    {hasSignedQr
                      ? 'El QR contiene un token firmado por backend. No expone detalles sensibles en claro.'
                      : 'Se requiere backend online para generar y validar el QR firmado de este activo.'}
                  </p>
                  {hasSignedQr && selectedAssetQrIssuedAt && (
                    <p className="text-xs font-semibold text-text-subtle mt-1">
                      Firmado: {formatDateTime(selectedAssetQrIssuedAt)}
                    </p>
                  )}
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button
                    variant="secondary"
                    type="button"
                    disabled={selectedAssetQrLoading || !hasSignedQr}
                    onClick={onDownloadQr}
                  >
                    <Download size={14} /> Descargar QR
                  </Button>
                  <Button
                    variant="secondary"
                    type="button"
                    disabled={selectedAssetQrLoading || !hasSignedQr}
                    onClick={onPrintQr}
                  >
                    <Printer size={14} /> Imprimir etiqueta
                  </Button>
                </div>
                <p className="text-xs font-semibold text-text-subtle">
                  Formato sugerido para Zebra GK420t: 55 x 35 mm.
                </p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <Button
              variant="secondary"
              size="lg"
              disabled={!canEdit}
              onClick={onEdit}
              className="w-full"
            >
              <Pencil size={16} /> Editar activo
            </Button>
            <Button
              variant="danger"
              size="lg"
              disabled={!canEdit}
              onClick={async (e) => {
                const removed = await onDeleteAsset(asset.id, e);
                if (removed) onClose();
              }}
              className="w-full"
            >
              <Trash2 size={16} /> Dar de baja definitivamente
            </Button>
          </div>
        </div>
    </ModalDialog>
  );
}
