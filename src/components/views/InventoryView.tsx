import React from 'react';
import { Upload, Download, ScanLine, Trash2, Plus, ChevronRight, Inbox, SlidersHorizontal, MapPin, Tags } from 'lucide-react';
import { AssetFormModal } from '../modals/AssetFormModal';
import { AssetLabelBatchModal } from '../modals/AssetLabelBatchModal';
import { AssetSiteAssignmentModal } from '../modals/AssetSiteAssignmentModal';
import type { LabelBatchOptions } from '../../hooks/actions/useAssetLabelBatch';
import type { SiteAssignmentRow } from '../../hooks/actions/useAssetSiteAssignment';
import { AssetDetailModal } from '../modals/AssetDetailModal';
import { ImportPreviewModal } from '../modals/ImportPreviewModal';
import { QrScannerModal } from '../modals/QrScannerModal';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { EmptyState } from '../ui/EmptyState';
import { FilterChip } from '../ui/FilterChip';
import { Input } from '../ui/Input';
import { Select } from '../ui/Select';
import type {
  Activo,
  CatalogBranch,
  DuplicateRiskItem,
  EstadoActivo,
  FormDataState,
  InventoryRiskFilter,
  InventorySortDirection,
  InventorySortField,
  ModalType,
  TicketItem,
} from '../../types/app';

interface ImportPreviewSummary {
  totalRows: number;
  created: number;
  updated: number;
  skipped: number;
  invalid: number;
}

interface ImportIssueRow {
  rowNumber: number;
  status: string;
  tag?: string;
  reason?: string;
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

interface AssetFormModalConfig {
  isOpen: boolean;
  title: string;
  submitLabel: string;
  formData: FormDataState;
  isSaving: boolean;
  canSubmit: boolean;
  onClose: () => void;
  onSubmit: (event: React.FormEvent<HTMLFormElement>) => void | Promise<void>;
  onChange: (updates: Partial<FormDataState>) => void;
  sitios: CatalogBranch[];
}

interface SiteAssignmentConfig {
  isOpen: boolean;
  rows: SiteAssignmentRow[];
  isApplying: boolean;
  open: () => void;
  onClose: () => void;
  onRowChange: (id: number, patch: Partial<SiteAssignmentRow>) => void;
  onApply: () => Promise<boolean>;
}

interface LabelBatchConfig {
  isOpen: boolean;
  isPrinting: boolean;
  pendingToMark: number;
  open: () => void;
  onClose: () => void;
  countFor: (options: Pick<LabelBatchOptions, 'sitio' | 'soloSinEtiqueta'>) => number;
  onPrint: (options: LabelBatchOptions) => Promise<boolean>;
  onMarkPrinted: () => Promise<void>;
}

interface InventoryViewProps {
  inventoryImportInputRef: React.RefObject<HTMLInputElement | null>;
  handleImportInventory: (event: React.ChangeEvent<HTMLInputElement>) => Promise<void>;
  canEdit: boolean;
  isImportingInventory: boolean;
  exportarInventarioFiltrado: () => void;
  setQrManualInput: React.Dispatch<React.SetStateAction<string>>;
  setQrScannerStatus: React.Dispatch<React.SetStateAction<string>>;
  setShowQrScanner: React.Dispatch<React.SetStateAction<boolean>>;
  canManageUsers: boolean;
  activos: Activo[];
  eliminarTodosActivos: () => Promise<boolean>;
  openModal: (type: ModalType | string) => void;
  activosConIp: number;
  activosEvaluablesIp: number;
  activosConMac: number;
  activosEvaluablesMac: number;
  activosSinResponsable: number;
  activosEvaluablesResponsable: number;
  activosVidaAlta: number;
  inventoryDepartmentFilter: string;
  setInventoryDepartmentFilter: React.Dispatch<React.SetStateAction<string>>;
  inventorySiteFilter: string;
  setInventorySiteFilter: React.Dispatch<React.SetStateAction<string>>;
  siteAssignment: SiteAssignmentConfig;
  labelBatch: LabelBatchConfig;
  departamentoOptions: string[];
  inventoryEquipmentFilter: string;
  setInventoryEquipmentFilter: React.Dispatch<React.SetStateAction<string>>;
  equipoOptions: string[];
  inventoryStatusFilter: string | EstadoActivo;
  setInventoryStatusFilter: React.Dispatch<React.SetStateAction<'TODOS' | EstadoActivo>>;
  inventoryRiskFilter: InventoryRiskFilter;
  setInventoryRiskFilter: React.Dispatch<React.SetStateAction<InventoryRiskFilter>>;
  inventorySortField: InventorySortField;
  setInventorySortField: React.Dispatch<React.SetStateAction<InventorySortField>>;
  inventorySortDirection: InventorySortDirection;
  setInventorySortDirection: React.Dispatch<React.SetStateAction<InventorySortDirection>>;
  setSearchTerm: (term: string) => void;
  applyInventoryFocus: (focus: InventoryRiskFilter | 'FALLA') => void;
  activosEnFalla: number;
  duplicateIpEntries: DuplicateRiskItem[];
  duplicateMacEntries: DuplicateRiskItem[];
  updateInventorySort: (field: InventorySortField) => void;
  getInventorySortIndicator: (field: InventorySortField) => React.ReactNode;
  sortedFilteredActivos: Activo[];
  selectedAsset: Activo | null;
  setSelectedAsset: (asset: Activo | null) => void;
  selectedAssetQrLoading: boolean;
  selectedAssetQrMode: 'signed' | 'unavailable';
  selectedAssetQrIssuedAt: string;
  effectiveSelectedAssetQrValue: string;
  LazyQRCodeCanvas: React.ComponentType<LazyQrCanvasLikeProps>;
  buildAssetQrCanvasId: (assetId: number) => string;
  formatDateTime: (value?: string) => string;
  selectedAssetTickets: TicketItem[];
  selectedAssetIncidentsLast90Days: number;
  openTicketFromAsset: (ticketId: number) => void;
  openAssetEditModal: () => void;
  descargarQrActivoSeleccionado: () => void;
  imprimirEtiquetaQrActivoSeleccionado: () => void;
  eliminarActivo: (id: number, e?: React.MouseEvent<HTMLElement>) => Promise<boolean>;
  showQrScanner: boolean;
  qrScannerVideoRef: React.MutableRefObject<HTMLVideoElement | null>;
  isQrScannerActive: boolean;
  isQrCameraSupported: boolean;
  qrScannerStatus: string;
  qrManualInput: string;
  isResolvingQr: boolean;
  resolveQrFromManualInput: () => void | Promise<void>;
  importPreviewOpen: boolean;
  importPreviewFileName: string;
  importPreviewSummary: ImportPreviewSummary;
  importPreviewLocalInvalidCount: number;
  importIssueRows: ImportIssueRow[];
  isApplyingImport: boolean;
  closeImportPreview: () => void;
  exportImportIssuesCsv: () => void;
  applyImportDraft: () => void;
  assetFormModal: AssetFormModalConfig;
}

export const InventoryView: React.FC<InventoryViewProps> = ({
  inventoryImportInputRef,
  handleImportInventory,
  canEdit,
  isImportingInventory,
  exportarInventarioFiltrado,
  setQrManualInput,
  setQrScannerStatus,
  setShowQrScanner,
  canManageUsers,
  activos,
  eliminarTodosActivos,
  openModal,
  activosConIp,
  activosEvaluablesIp,
  activosConMac,
  activosEvaluablesMac,
  activosSinResponsable,
  activosEvaluablesResponsable,
  activosVidaAlta,
  inventoryDepartmentFilter,
  setInventoryDepartmentFilter,
  inventorySiteFilter,
  setInventorySiteFilter,
  siteAssignment,
  labelBatch,
  departamentoOptions,
  inventoryEquipmentFilter,
  setInventoryEquipmentFilter,
  equipoOptions,
  inventoryStatusFilter,
  setInventoryStatusFilter,
  inventoryRiskFilter,
  setInventoryRiskFilter,
  inventorySortField,
  setInventorySortField,
  inventorySortDirection,
  setInventorySortDirection,
  setSearchTerm,
  applyInventoryFocus,
  activosEnFalla,
  duplicateIpEntries,
  duplicateMacEntries,
  updateInventorySort,
  getInventorySortIndicator,
  sortedFilteredActivos,
  selectedAsset,
  setSelectedAsset,
  selectedAssetQrLoading,
  selectedAssetQrMode,
  selectedAssetQrIssuedAt,
  effectiveSelectedAssetQrValue,
  LazyQRCodeCanvas,
  buildAssetQrCanvasId,
  formatDateTime,
  selectedAssetTickets,
  selectedAssetIncidentsLast90Days,
  openTicketFromAsset,
  openAssetEditModal,
  descargarQrActivoSeleccionado,
  imprimirEtiquetaQrActivoSeleccionado,
  eliminarActivo,
  showQrScanner,
  qrScannerVideoRef,
  isQrScannerActive,
  isQrCameraSupported,
  qrScannerStatus,
  qrManualInput,
  isResolvingQr,
  resolveQrFromManualInput,
  importPreviewOpen,
  importPreviewFileName,
  importPreviewSummary,
  importPreviewLocalInvalidCount,
  importIssueRows,
  isApplyingImport,
  closeImportPreview,
  exportImportIssuesCsv,
  applyImportDraft,
  assetFormModal,
}) => {
  const [showMoreFilters, setShowMoreFilters] = React.useState(false);
  const activeMoreFilters =
    (inventoryRiskFilter !== 'TODOS' ? 1 : 0) +
    (inventorySortField !== 'tag' ? 1 : 0) +
    (inventorySortDirection !== 'asc' ? 1 : 0);

  return (
    <>
      <div className="bg-surface rounded-(--radius-card) shadow-(--shadow-card) border border-border overflow-hidden">
        <div className="p-4 sm:p-6 border-b border-border flex flex-col xl:flex-row xl:justify-between xl:items-center gap-4">
          <div className="min-w-0">
            <p className="text-xs font-medium tracking-wide text-text-subtle">Inventario de equipos</p>
            <h3 className="truncate text-lg font-semibold text-text">Activos IT</h3>
          </div>
          <div className="grid grid-cols-1 min-[460px]:grid-cols-2 xl:flex xl:flex-wrap items-stretch xl:items-center gap-3 w-full xl:w-auto">
            <Input
              variant="plain"
              ref={inventoryImportInputRef}
              type="file"
              aria-label="Archivo de inventario para importar"
              accept=".xlsx,.xls,.csv"
              className="hidden"
              onChange={(event) => void handleImportInventory(event)}
            />
            {/* Jerarquía: "Nuevo activo" es la única acción primaria. */}
            <Button
              variant="secondary"
              size="toolbar"
              disabled={!canEdit || isImportingInventory}
              onClick={() => inventoryImportInputRef.current?.click()}
            >
              <Upload size={16} /> {isImportingInventory ? 'Importando...' : 'Importar Excel'}
            </Button>
            <Button variant="secondary" size="toolbar" onClick={exportarInventarioFiltrado}>
              <Download size={16} /> Exportar CSV
            </Button>
            <Button
              variant="secondary"
              size="toolbar"
              onClick={() => {
                setQrManualInput('');
                setQrScannerStatus('Escanea el QR, el tag o el número de serie.');
                setShowQrScanner(true);
              }}
            >
              <ScanLine size={16} /> Escanear QR
            </Button>
            <Button variant="secondary" size="toolbar" disabled={!canEdit} onClick={siteAssignment.open}>
              <MapPin size={16} /> Asignar sitio/área{siteAssignment.rows.length > 0 ? ` (${siteAssignment.rows.length})` : ''}
            </Button>
            <Button variant="secondary" size="toolbar" disabled={!canEdit} onClick={labelBatch.open}>
              <Tags size={16} /> Etiquetas por lote
            </Button>
            {canManageUsers && (
              <Button
                variant="quietDanger"
                size="toolbar"
                disabled={activos.length === 0}
                onClick={() => void eliminarTodosActivos()}
              >
                <Trash2 size={16} /> Vaciar activos
              </Button>
            )}
            <Button
              variant="primary"
              size="md"
              disabled={!canEdit}
              onClick={() => openModal('activo')}
            >
              <Plus size={18} /> Nuevo activo
            </Button>
          </div>
        </div>

        <div className="p-4 sm:p-6 border-b border-border bg-surface-sunken space-y-6">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div className="bg-surface border border-border rounded-(--radius-card) shadow-(--shadow-card) p-4 sm:p-6">
              <p className="text-xs font-medium tracking-wide text-text-subtle">Con IP</p>
              <p className="text-3xl font-semibold text-text tabular-nums">{activosConIp} <span className="text-sm text-text-subtle">/ {activosEvaluablesIp}</span></p>
            </div>
            <div className="bg-surface border border-border rounded-(--radius-card) shadow-(--shadow-card) p-4 sm:p-6">
              <p className="text-xs font-medium tracking-wide text-text-subtle">Con MAC</p>
              <p className="text-3xl font-semibold text-text tabular-nums">{activosConMac} <span className="text-sm text-text-subtle">/ {activosEvaluablesMac}</span></p>
            </div>
            <div className="bg-surface border border-border rounded-(--radius-card) shadow-(--shadow-card) p-4 sm:p-6">
              <p className="text-xs font-medium tracking-wide text-text-subtle">Sin responsable</p>
              <p className={`text-3xl font-semibold tabular-nums ${activosSinResponsable > 0 ? 'text-warning' : 'text-text'}`}>{activosSinResponsable} <span className="text-sm text-text-subtle">/ {activosEvaluablesResponsable}</span></p>
            </div>
            <div className="bg-surface border border-border rounded-(--radius-card) shadow-(--shadow-card) p-4 sm:p-6">
              <p className="text-xs font-medium tracking-wide text-text-subtle">Vida útil alta (&gt;=4)</p>
              <p className={`text-3xl font-semibold tabular-nums ${activosVidaAlta > 0 ? 'text-warning' : 'text-text'}`}>{activosVidaAlta}</p>
            </div>
          </div>

          <div className="grid gap-4 [grid-template-columns:repeat(auto-fit,minmax(12rem,1fr))]">
            <Select
              aria-label="Filtrar por sitio"
              value={inventorySiteFilter}
              onChange={(e) => setInventorySiteFilter(e.target.value)}
              variant="filter"
            >
              <option value="TODOS">Sitio: todos</option>
              <option value="SIN">Sin sitio</option>
              {assetFormModal.sitios.filter((sitio) => sitio.activo !== false).map((sitio) => (
                <option key={sitio.code} value={sitio.code}>{`${sitio.code} - ${sitio.name}`}</option>
              ))}
            </Select>
            <Select
              value={inventoryDepartmentFilter}
              onChange={(e) => setInventoryDepartmentFilter(e.target.value)}
              variant="filter"
            >
              <option value="TODOS">Departamento: todos</option>
              {departamentoOptions.map((departamento) => (
                <option key={departamento} value={departamento}>{departamento}</option>
              ))}
            </Select>
            <Select
              value={inventoryEquipmentFilter}
              onChange={(e) => setInventoryEquipmentFilter(e.target.value)}
              variant="filter"
            >
              <option value="TODOS">Equipo: todos</option>
              {equipoOptions.map((equipo) => (
                <option key={equipo} value={equipo}>{equipo}</option>
              ))}
            </Select>
            <Select
              value={inventoryStatusFilter}
              onChange={(e) => setInventoryStatusFilter(e.target.value as 'TODOS' | EstadoActivo)}
              variant="filter"
            >
              <option value="TODOS">Estado: todos</option>
              <option value="Operativo">Operativo</option>
              <option value="Falla">Falla</option>
            </Select>
            <Button
              variant="secondary"
              aria-expanded={showMoreFilters}
              onClick={() => setShowMoreFilters((open) => !open)}
            >
              <SlidersHorizontal size={16} /> Más filtros{activeMoreFilters > 0 ? ` (${activeMoreFilters})` : ''}
            </Button>
            <Button
              variant="secondary"
              onClick={() => {
                setInventoryDepartmentFilter('TODOS');
                setInventorySiteFilter('TODOS');
                setInventoryEquipmentFilter('TODOS');
                setInventoryStatusFilter('TODOS');
                setInventoryRiskFilter('TODOS');
                setInventorySortField('tag');
                setInventorySortDirection('asc');
                setSearchTerm('');
              }}
            >
              Limpiar filtros
            </Button>
          </div>

          {showMoreFilters && (
            <div className="grid gap-4 [grid-template-columns:repeat(auto-fit,minmax(12rem,1fr))]">
              <Select
                value={inventoryRiskFilter}
                onChange={(e) => setInventoryRiskFilter(e.target.value as InventoryRiskFilter)}
                variant="filter"
              >
                <option value="TODOS">Riesgo: todos</option>
                <option value="SIN_IP">Sin IP</option>
                <option value="SIN_MAC">Sin MAC</option>
                <option value="SIN_RESP">Sin responsable</option>
                <option value="DUP_RED">Duplicado de red</option>
                <option value="VIDA_ALTA">Vida útil &gt;= 4</option>
              </Select>
              <Select
                value={inventorySortField}
                onChange={(e) => setInventorySortField(e.target.value as InventorySortField)}
                variant="filter"
              >
                <option value="tag">Orden: Tag</option>
                <option value="tipo">Orden: Equipo</option>
                <option value="estado">Orden: Estado</option>
                <option value="responsable">Orden: Responsable</option>
                <option value="ubicacion">Orden: Ubicación</option>
                <option value="aniosVida">Orden: Vida útil</option>
              </Select>
              <Select
                value={inventorySortDirection}
                onChange={(e) => setInventorySortDirection(e.target.value as InventorySortDirection)}
                variant="filter"
              >
                <option value="asc">Ascendente</option>
                <option value="desc">Descendente</option>
              </Select>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2">
            <FilterChip
              active={inventoryStatusFilter === 'Falla' && inventoryRiskFilter === 'TODOS'}
              onClick={() => applyInventoryFocus('FALLA')}
            >
              Solo fallas ({activosEnFalla})
            </FilterChip>
            <FilterChip
              active={inventoryRiskFilter === 'SIN_RESP'}
              onClick={() => applyInventoryFocus('SIN_RESP')}
            >
              Sin responsable ({activosSinResponsable})
            </FilterChip>
            <FilterChip
              active={inventoryRiskFilter === 'DUP_RED'}
              onClick={() => applyInventoryFocus('DUP_RED')}
            >
              Duplicados de red ({duplicateIpEntries.length + duplicateMacEntries.length})
            </FilterChip>
            <FilterChip
              active={inventoryRiskFilter === 'VIDA_ALTA'}
              onClick={() => applyInventoryFocus('VIDA_ALTA')}
            >
              Vida &gt;=4 ({activosVidaAlta})
            </FilterChip>
          </div>
        </div>

        <div className="-mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
          <table className="w-full text-left min-w-[1200px]">
            <thead className="bg-surface-sunken text-xs font-medium text-text-subtle">
              <tr>
                <th className="px-6 py-4">
                  <Button variant="plain" size="bare"
                    onClick={() => updateInventorySort('tag')}
                    className="flex items-center gap-1 hover:text-text transition-colors"
                  >
                    TAG / SERIAL <span>{getInventorySortIndicator('tag')}</span>
                  </Button>
                </th>
                <th className="px-6 py-4">
                  <Button variant="plain" size="bare"
                    onClick={() => updateInventorySort('tipo')}
                    className="flex items-center gap-1 hover:text-text transition-colors"
                  >
                    Equipo <span>{getInventorySortIndicator('tipo')}</span>
                  </Button>
                </th>
                <th className="px-6 py-4">Hardware</th>
                <th className="px-6 py-4">
                  <Button variant="plain" size="bare"
                    onClick={() => updateInventorySort('responsable')}
                    className="flex items-center gap-1 hover:text-text transition-colors"
                  >
                    Red / Responsable <span>{getInventorySortIndicator('responsable')}</span>
                  </Button>
                </th>
                <th className="px-6 py-4">
                  <Button variant="plain" size="bare"
                    onClick={() => updateInventorySort('ubicacion')}
                    className="flex items-center gap-1 hover:text-text transition-colors"
                  >
                    Ubicación <span>{getInventorySortIndicator('ubicacion')}</span>
                  </Button>
                </th>
                <th className="px-6 py-4">
                  <Button variant="plain" size="bare"
                    onClick={() => updateInventorySort('estado')}
                    className="flex items-center gap-1 hover:text-text transition-colors"
                  >
                    Estado <span>{getInventorySortIndicator('estado')}</span>
                  </Button>
                </th>
                <th className="px-6 py-4 text-right">Acción</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {sortedFilteredActivos.map((asset) => (
                <tr key={asset.id} onClick={() => setSelectedAsset(asset)} className="hover:bg-surface-hover transition-colors cursor-pointer group">
                  <td className="px-6 py-4">
                    <p className="font-semibold text-text text-sm">{asset.tag}</p>
                    <p className="text-xs text-text-subtle">{asset.serial}</p>
                    <p className="text-xs text-text-subtle">{asset.idInterno || 'Sin ID interno'}</p>
                  </td>
                  <td className="px-6 py-4 text-xs">
                    <p className="font-medium text-text">{asset.tipo}</p>
                    <p className="text-text-muted">
                      {asset.marca}
                      {asset.modelo ? ` | ${asset.modelo}` : ''}
                    </p>
                  </td>
                  <td className="px-6 py-4 text-xs">
                    <p className="font-medium text-text">
                      {asset.cpu || <span className="text-text-subtle">CPU N/D</span>} | {asset.ram ? `${asset.ram}${asset.ramTipo ? ` ${asset.ramTipo}` : ''}` : <span className="text-text-subtle">RAM N/D</span>}
                    </p>
                    <p className="text-text-muted">
                      {asset.disco ? `${asset.disco}${asset.tipoDisco ? ` ${asset.tipoDisco}` : ''}` : <span className="text-text-subtle">Disco N/D</span>}
                    </p>
                  </td>
                  <td className="px-6 py-4 text-xs">
                    <p className="font-medium text-text">
                      {asset.ipAddress || <span className="text-text-subtle">IP N/D</span>} | {asset.macAddress || <span className="text-text-subtle">MAC N/D</span>}
                    </p>
                    <p className="text-text-muted">
                      {asset.responsable || <span className="text-text-subtle">Sin responsable</span>}
                      {asset.departamento ? ` | ${asset.departamento}` : ''}
                    </p>
                  </td>
                  <td className="px-6 py-4 text-xs text-text-muted">{asset.ubicacion}</td>
                  <td className="px-6 py-4">
                    <Badge variant={asset.estado}>{asset.estado}</Badge>
                    <p className="text-xs mt-2 text-text-subtle tabular-nums">{asset.aniosVida || 'N/D'}</p>
                  </td>
                  <td className="px-6 py-4 text-right">
                    <div className="flex justify-end gap-3 items-center">
                      <Button variant="quietDanger" size="icon"
                        aria-label={`Eliminar activo ${asset.tag}`}
                        disabled={!canEdit}
                        onClick={(event) => eliminarActivo(asset.id, event)}
                      >
                        <Trash2 size={18} />
                      </Button>
                      <ChevronRight className="text-text-subtle" />
                    </div>
                  </td>
                </tr>
              ))}
              {sortedFilteredActivos.length === 0 && (
                <tr>
                  <td colSpan={7}>
                    <EmptyState
                      title="El inventario se encuentra vacío"
                      description="Intenta modificar o limpiar los filtros de búsqueda superior."
                      icon={<Inbox size={20} />}
                    />
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      <AssetFormModal
        isOpen={assetFormModal.isOpen}
        title={assetFormModal.title}
        submitLabel={assetFormModal.submitLabel}
        formData={assetFormModal.formData}
        isSaving={assetFormModal.isSaving}
        canSubmit={assetFormModal.canSubmit}
        onClose={assetFormModal.onClose}
        onSubmit={assetFormModal.onSubmit}
        onChange={assetFormModal.onChange}
        sitios={assetFormModal.sitios}
      />
      <AssetSiteAssignmentModal
        isOpen={siteAssignment.isOpen}
        rows={siteAssignment.rows}
        sitios={assetFormModal.sitios}
        isApplying={siteAssignment.isApplying}
        onClose={siteAssignment.onClose}
        onRowChange={siteAssignment.onRowChange}
        onApply={async () => {
          if (await siteAssignment.onApply()) siteAssignment.onClose();
        }}
      />
      {labelBatch.isOpen && (
        <AssetLabelBatchModal
          isOpen
          sitios={assetFormModal.sitios}
          isPrinting={labelBatch.isPrinting}
          pendingToMark={labelBatch.pendingToMark}
          countFor={labelBatch.countFor}
          onClose={labelBatch.onClose}
          onPrint={labelBatch.onPrint}
          onMarkPrinted={labelBatch.onMarkPrinted}
        />
      )}
      <ImportPreviewModal
        open={importPreviewOpen}
        fileName={importPreviewFileName}
        preview={importPreviewSummary}
        localInvalidCount={importPreviewLocalInvalidCount}
        issues={importIssueRows}
        isApplying={isApplyingImport}
        onClose={closeImportPreview}
        onExportIssues={exportImportIssuesCsv}
        onConfirm={applyImportDraft}
      />

      <QrScannerModal
        open={showQrScanner}
        videoRef={qrScannerVideoRef}
        isScannerActive={isQrScannerActive}
        isCameraSupported={isQrCameraSupported}
        scannerStatus={qrScannerStatus}
        manualInput={qrManualInput}
        isResolving={isResolvingQr}
        onClose={() => setShowQrScanner(false)}
        onManualInputChange={setQrManualInput}
        onResolve={resolveQrFromManualInput}
        onClear={() => setQrManualInput('')}
      />

      <AssetDetailModal
        asset={selectedAsset}
        canEdit={canEdit}
        selectedAssetQrLoading={selectedAssetQrLoading}
        selectedAssetQrMode={selectedAssetQrMode}
        selectedAssetQrIssuedAt={selectedAssetQrIssuedAt}
        effectiveSelectedAssetQrValue={effectiveSelectedAssetQrValue}
        LazyQRCodeCanvas={LazyQRCodeCanvas}
        buildAssetQrCanvasId={buildAssetQrCanvasId}
        formatDateTime={formatDateTime}
        assetTickets={selectedAssetTickets}
        incidentsLast90Days={selectedAssetIncidentsLast90Days}
        onClose={() => setSelectedAsset(null)}
        onOpenTicket={openTicketFromAsset}
        onEdit={openAssetEditModal}
        onDownloadQr={descargarQrActivoSeleccionado}
        onPrintQr={imprimirEtiquetaQrActivoSeleccionado}
        onDeleteAsset={eliminarActivo}
      />
    </>
  );
};

export default InventoryView;
