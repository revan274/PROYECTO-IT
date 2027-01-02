import React from 'react';
import {
  Upload,
  Download,
  ScanLine,
  Trash2,
  Plus,
  ChevronDown,
  Search,
  X,
  SlidersHorizontal,
  MapPin,
  Tags,
} from 'lucide-react';
import { AssetFormModal } from '../modals/AssetFormModal';
import { AssetLabelBatchModal } from '../modals/AssetLabelBatchModal';
import { AssetSiteAssignmentModal } from '../modals/AssetSiteAssignmentModal';
import type { LabelBatchOptions } from '../../hooks/actions/useAssetLabelBatch';
import type { SiteAssignmentRow } from '../../hooks/actions/useAssetSiteAssignment';
import { AssetDetailModal } from '../modals/AssetDetailModal';
import { ImportPreviewModal } from '../modals/ImportPreviewModal';
import { QrScannerModal } from '../modals/QrScannerModal';
import { InventoryResults } from '../inventory/InventoryResults';
import { Field } from '../ui/Field';
import { PageHeading } from '../ui/PageHeading';
import { Panel } from '../ui/Panel';
import { Button } from '../ui/Button';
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
  searchTerm: string;
  setSearchTerm: (term: string) => void;
  applyInventoryFocus: (focus: InventoryRiskFilter | 'FALLA') => void;
  activosEnFalla: number;
  duplicateIpEntries: DuplicateRiskItem[];
  duplicateMacEntries: DuplicateRiskItem[];
  updateInventorySort: (field: InventorySortField) => void;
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
  searchTerm,
  setSearchTerm,
  applyInventoryFocus,
  activosEnFalla,
  duplicateIpEntries,
  duplicateMacEntries,
  updateInventorySort,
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
  const [showActions, setShowActions] = React.useState(false);
  const filtersId = React.useId();
  const actionsId = React.useId();
  const searchId = React.useId();
  const searchHintId = React.useId();
  const searchRef = React.useRef<HTMLInputElement>(null);
  const activeMoreFilters =
    (inventoryRiskFilter !== 'TODOS' ? 1 : 0) +
    (inventorySortField !== 'tag' ? 1 : 0) +
    (inventorySortDirection !== 'asc' ? 1 : 0);
  const activeFilters = [
    inventorySiteFilter,
    inventoryDepartmentFilter,
    inventoryEquipmentFilter,
    inventoryStatusFilter,
    inventoryRiskFilter,
  ].filter((value) => value !== 'TODOS').length;
  const hasActiveFilters = activeFilters > 0 || !!searchTerm.trim();
  const filterKey = JSON.stringify([
    searchTerm,
    inventorySiteFilter,
    inventoryDepartmentFilter,
    inventoryEquipmentFilter,
    inventoryStatusFilter,
    inventoryRiskFilter,
    inventorySortField,
    inventorySortDirection,
  ]);
  const resetFilters = () => {
    setInventoryDepartmentFilter('TODOS');
    setInventorySiteFilter('TODOS');
    setInventoryEquipmentFilter('TODOS');
    setInventoryStatusFilter('TODOS');
    setInventoryRiskFilter('TODOS');
    setInventorySortField('tag');
    setInventorySortDirection('asc');
    setSearchTerm('');
  };

  return (
    <>
      <Panel aria-label="Inventario de activos" className="min-w-0 overflow-hidden">
        <div className="p-4 sm:p-6 border-b border-border flex flex-col xl:flex-row xl:justify-between xl:items-center gap-4">
          <PageHeading eyebrow="Inventario de equipos" title="Activos IT" />
          <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-stretch xl:items-center gap-3 w-full xl:w-auto">
            <Input
              variant="plain"
              ref={inventoryImportInputRef}
              type="file"
              aria-label="Archivo de inventario para importar"
              accept=".xlsx,.xls,.csv"
              className="hidden"
              onChange={(event) => void handleImportInventory(event)}
            />
            <Button
              variant="primary"
              size="md"
              className="col-span-2 sm:col-span-1"
              disabled={!canEdit}
              onClick={() => openModal('activo')}
            >
              <Plus size={18} aria-hidden="true" /> Nuevo activo
            </Button>
            <Button
              variant="secondary"
              size="md"
              onClick={() => {
                setQrManualInput('');
                setQrScannerStatus('Escanea el QR, el tag o el número de serie.');
                setShowQrScanner(true);
              }}
            >
              <ScanLine size={16} aria-hidden="true" /> Escanear QR
            </Button>
            <Button
              className="xl:hidden"
              aria-expanded={showActions}
              aria-controls={actionsId}
              onClick={() => setShowActions((open) => !open)}
            >
              Más acciones <ChevronDown size={16} aria-hidden="true" />
            </Button>
          </div>
        </div>
        <div
          id={actionsId}
          className={
            showActions
              ? 'grid gap-3 border-b border-border p-4 sm:grid-cols-2 xl:flex xl:flex-wrap sm:px-6'
              : 'hidden gap-3 border-b border-border p-4 xl:flex xl:flex-wrap sm:px-6'
          }
        >
          <Button
            variant="secondary"
            size="toolbar"
            disabled={!canEdit || isImportingInventory}
            onClick={() => inventoryImportInputRef.current?.click()}
          >
            <Upload size={16} aria-hidden="true" /> {isImportingInventory ? 'Importando...' : 'Importar Excel'}
          </Button>
          <Button variant="secondary" size="toolbar" onClick={exportarInventarioFiltrado}>
            <Download size={16} aria-hidden="true" /> Exportar CSV
          </Button>
          <Button variant="secondary" size="toolbar" disabled={!canEdit} onClick={siteAssignment.open}>
            <MapPin size={16} aria-hidden="true" /> Asignar sitio/área
            {siteAssignment.rows.length > 0 ? ` (${siteAssignment.rows.length})` : ''}
          </Button>
          <Button variant="secondary" size="toolbar" disabled={!canEdit} onClick={labelBatch.open}>
            <Tags size={16} aria-hidden="true" /> Etiquetas por lote
          </Button>
          {canManageUsers && (
            <Button
              variant="quietDanger"
              size="toolbar"
              disabled={activos.length === 0}
              onClick={() => void eliminarTodosActivos()}
            >
              <Trash2 size={16} aria-hidden="true" /> Vaciar activos
            </Button>
          )}
        </div>

        <div className="p-4 sm:p-6 border-b border-border bg-surface-sunken space-y-4">
          <Field
            htmlFor={searchId}
            label="Buscar activos"
            hintId={searchHintId}
            hint="Busca por TAG, serie, ID interno, equipo, responsable, ubicación o datos de red."
          >
            <div className="flex min-w-0 items-center gap-2">
              <div className="relative min-w-0 flex-1">
                <Search
                  size={18}
                  aria-hidden="true"
                  className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-text-subtle"
                />
                <Input
                  id={searchId}
                  ref={searchRef}
                  type="search"
                  value={searchTerm}
                  aria-describedby={searchHintId}
                  placeholder="TAG, serie, responsable…"
                  className="w-full pl-10"
                  onChange={(event) => setSearchTerm(event.target.value)}
                />
              </div>
              {searchTerm && (
                <Button
                  size="icon"
                  className="min-w-11"
                  aria-label="Limpiar búsqueda de activos"
                  onClick={() => {
                    setSearchTerm('');
                    searchRef.current?.focus();
                  }}
                >
                  <X size={18} aria-hidden="true" />
                </Button>
              )}
            </div>
          </Field>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <Panel className="min-w-0 space-y-2 p-4 sm:p-5">
              <p className="text-xs font-medium tracking-wide text-text-subtle">Con IP</p>
              <p className="text-3xl font-semibold text-text tabular-nums">
                {activosConIp} <span className="text-sm text-text-subtle">/ {activosEvaluablesIp}</span>
              </p>
            </Panel>
            <Panel className="min-w-0 space-y-2 p-4 sm:p-5">
              <p className="text-xs font-medium tracking-wide text-text-subtle">Con MAC</p>
              <p className="text-3xl font-semibold text-text tabular-nums">
                {activosConMac} <span className="text-sm text-text-subtle">/ {activosEvaluablesMac}</span>
              </p>
            </Panel>
            <Panel className="min-w-0 space-y-2 p-4 sm:p-5">
              <p className="text-xs font-medium tracking-wide text-text-subtle">Sin responsable</p>
              <p
                className={`text-3xl font-semibold tabular-nums ${activosSinResponsable > 0 ? 'text-warning' : 'text-text'}`}
              >
                {activosSinResponsable}{' '}
                <span className="text-sm text-text-subtle">/ {activosEvaluablesResponsable}</span>
              </p>
            </Panel>
            <Panel className="min-w-0 space-y-2 p-4 sm:p-5">
              <p className="text-xs font-medium tracking-wide text-text-subtle">Vida útil alta (&gt;=4)</p>
              <p
                className={`text-3xl font-semibold tabular-nums ${activosVidaAlta > 0 ? 'text-warning' : 'text-text'}`}
              >
                {activosVidaAlta}
              </p>
            </Panel>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <h4 className="text-sm font-semibold text-text">Filtrar activos</h4>
            <span className="text-xs text-text-muted">
              {activeFilters ? `${activeFilters} filtros activos` : 'Todos los activos accesibles'}
            </span>
          </div>
          <div className="grid items-end gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <Field htmlFor={filtersId + '-inventorySiteFilter'} label="Sitio">
              <Select
                id={filtersId + '-inventorySiteFilter'}
                aria-label="Filtrar por sitio"
                value={inventorySiteFilter}
                onChange={(e) => setInventorySiteFilter(e.target.value)}
                variant="filter"
                className="w-full"
              >
                <option value="TODOS">Sitio: todos</option>
                <option value="SIN">Sin sitio</option>
                {assetFormModal.sitios
                  .filter((sitio) => sitio.activo !== false)
                  .map((sitio) => (
                    <option key={sitio.code} value={sitio.code}>{`${sitio.code} - ${sitio.name}`}</option>
                  ))}
              </Select>
            </Field>
            <Field htmlFor={filtersId + '-inventoryDepartmentFilter'} label="Departamento">
              <Select
                id={filtersId + '-inventoryDepartmentFilter'}
                value={inventoryDepartmentFilter}
                onChange={(e) => setInventoryDepartmentFilter(e.target.value)}
                variant="filter"
                className="w-full"
              >
                <option value="TODOS">Departamento: todos</option>
                {departamentoOptions.map((departamento) => (
                  <option key={departamento} value={departamento}>
                    {departamento}
                  </option>
                ))}
              </Select>
            </Field>
            <Field htmlFor={filtersId + '-inventoryEquipmentFilter'} label="Equipo">
              <Select
                id={filtersId + '-inventoryEquipmentFilter'}
                value={inventoryEquipmentFilter}
                onChange={(e) => setInventoryEquipmentFilter(e.target.value)}
                variant="filter"
                className="w-full"
              >
                <option value="TODOS">Equipo: todos</option>
                {equipoOptions.map((equipo) => (
                  <option key={equipo} value={equipo}>
                    {equipo}
                  </option>
                ))}
              </Select>
            </Field>
            <Field htmlFor={filtersId + '-inventoryStatusFilter'} label="Estado">
              <Select
                id={filtersId + '-inventoryStatusFilter'}
                value={inventoryStatusFilter}
                onChange={(e) => setInventoryStatusFilter(e.target.value as 'TODOS' | EstadoActivo)}
                variant="filter"
                className="w-full"
              >
                <option value="TODOS">Estado: todos</option>
                <option value="Operativo">Operativo</option>
                <option value="Falla">Falla</option>
              </Select>
            </Field>
            <Button
              variant="secondary"
              aria-expanded={showMoreFilters}
              aria-controls={filtersId}
              onClick={() => setShowMoreFilters((open) => !open)}
            >
              <SlidersHorizontal size={16} aria-hidden="true" /> Más filtros
              {activeMoreFilters > 0 ? ` (${activeMoreFilters})` : ''}
            </Button>
            <Button onClick={resetFilters}>Limpiar filtros</Button>
          </div>

          <div id={filtersId} hidden={!showMoreFilters}>
            <div className="grid gap-3 sm:grid-cols-3">
              <Field htmlFor={filtersId + '-inventoryRiskFilter'} label="Riesgo">
                <Select
                  id={filtersId + '-inventoryRiskFilter'}
                  value={inventoryRiskFilter}
                  onChange={(e) => setInventoryRiskFilter(e.target.value as InventoryRiskFilter)}
                  variant="filter"
                  className="w-full"
                >
                  <option value="TODOS">Riesgo: todos</option>
                  <option value="SIN_IP">Sin IP</option>
                  <option value="SIN_MAC">Sin MAC</option>
                  <option value="SIN_RESP">Sin responsable</option>
                  <option value="DUP_RED">Duplicado de red</option>
                  <option value="VIDA_ALTA">Vida útil &gt;= 4</option>
                </Select>
              </Field>
              <Field htmlFor={filtersId + '-inventorySortField'} label="Ordenar por">
                <Select
                  id={filtersId + '-inventorySortField'}
                  value={inventorySortField}
                  onChange={(e) => setInventorySortField(e.target.value as InventorySortField)}
                  variant="filter"
                  className="w-full"
                >
                  <option value="tag">Orden: Tag</option>
                  <option value="tipo">Orden: Equipo</option>
                  <option value="estado">Orden: Estado</option>
                  <option value="responsable">Orden: Responsable</option>
                  <option value="ubicacion">Orden: Ubicación</option>
                  <option value="aniosVida">Orden: Vida útil</option>
                </Select>
              </Field>
              <Field htmlFor={filtersId + '-inventorySortDirection'} label="Dirección del orden">
                <Select
                  id={filtersId + '-inventorySortDirection'}
                  value={inventorySortDirection}
                  onChange={(e) => setInventorySortDirection(e.target.value as InventorySortDirection)}
                  variant="filter"
                  className="w-full"
                >
                  <option value="asc">Ascendente</option>
                  <option value="desc">Descendente</option>
                </Select>
              </Field>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Filtros rápidos de inventario">
            <FilterChip
              active={inventoryStatusFilter === 'Falla' && inventoryRiskFilter === 'TODOS'}
              onClick={() => applyInventoryFocus('FALLA')}
            >
              Solo fallas ({activosEnFalla})
            </FilterChip>
            <FilterChip active={inventoryRiskFilter === 'SIN_RESP'} onClick={() => applyInventoryFocus('SIN_RESP')}>
              Sin responsable ({activosSinResponsable})
            </FilterChip>
            <FilterChip active={inventoryRiskFilter === 'DUP_RED'} onClick={() => applyInventoryFocus('DUP_RED')}>
              Duplicados de red ({duplicateIpEntries.length + duplicateMacEntries.length})
            </FilterChip>
            <FilterChip active={inventoryRiskFilter === 'VIDA_ALTA'} onClick={() => applyInventoryFocus('VIDA_ALTA')}>
              Vida &gt;=4 ({activosVidaAlta})
            </FilterChip>
          </div>
        </div>

        <InventoryResults
          assets={sortedFilteredActivos}
          totalAssets={activos.length}
          filterKey={filterKey}
          hasActiveFilters={hasActiveFilters}
          canEdit={canEdit}
          sortField={inventorySortField}
          sortDirection={inventorySortDirection}
          onSort={updateInventorySort}
          onView={setSelectedAsset}
          onDelete={eliminarActivo}
          onReset={resetFilters}
        />
      </Panel>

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
