import React from 'react';
import { PackageSearch, PlusCircle, Search, MinusCircle, History, Trash2, Download } from 'lucide-react';
import { downloadSuppliesExcel } from '../../exports/suppliesExcel';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { EmptyState } from '../ui/EmptyState';
import { ProgressBar } from '../ui/ProgressBar';
import { FilterChip } from '../ui/FilterChip';
import { Field } from '../ui/Field';
import { Input } from '../ui/Input';
import { Select } from '../ui/Select';
import { InsumoFormModal } from '../modals/InsumoFormModal';
import { SupplyHistoryModal } from '../modals/SupplyHistoryModal';
import type {
  FormDataState,
  Insumo,
  InsumoErrors,
  InsumoField,
  InsumoTouchedState,
  SupplyAuditMovement,
} from '../../types/app';

type ModalType = 'activo' | 'insumo' | 'ticket';
type SupplyStatusFilter = 'TODOS' | 'AGOTADO' | 'BAJO' | 'OK';

interface SupplySummary {
  totalInsumos: number;
  bajoMinimo: number;
  agotados: number;
  totalUnidades: number;
}

interface InsumoFormModalConfig {
  isOpen: boolean;
  title: string;
  submitLabel: string;
  formData: FormDataState;
  isSaving: boolean;
  canSubmit: boolean;
  insumoTouched: InsumoTouchedState;
  validationErrors: InsumoErrors;
  onClose: () => void;
  onSubmit: (event: React.FormEvent<HTMLFormElement>) => void | Promise<void>;
  onChange: (updates: Partial<FormDataState>) => void;
  onTouchField: (field: InsumoField) => void;
}

interface SuppliesViewProps {
  canEdit: boolean;
  openModal: (type: ModalType | string) => void;
  supplySummary: SupplySummary;
  supplySearchTerm: string;
  setSupplySearchTerm: (term: string) => void;
  supplyCategoryFilter: string;
  setSupplyCategoryFilter: React.Dispatch<React.SetStateAction<string>>;
  supplyCategoryOptions: string[];
  supplyStatusFilter: SupplyStatusFilter;
  setSupplyStatusFilter: React.Dispatch<React.SetStateAction<SupplyStatusFilter>>;
  filteredSupplies: Insumo[];
  insumos: Insumo[];
  reponerCriticos: (amount: number) => Promise<void>;
  getSupplyHealthStatus: (item: Insumo) => 'AGOTADO' | 'BAJO' | 'OK';
  supplyAuditMovementsByInsumoId: Record<number, SupplyAuditMovement[]>;
  openInsumoEditModal: (insumo: Insumo) => void;
  eliminarInsumo: (id: number, e: React.MouseEvent) => void;
  formatDateTime: (dateString?: string) => string;
  selectedSupplyHistoryItem: Insumo | null;
  setSelectedSupplyHistoryItem: React.Dispatch<React.SetStateAction<Insumo | null>>;
  selectedSupplyMovements: SupplyAuditMovement[];
  ajustarStock: (id: number, adjust: number) => void;
  supplyStockDrafts: Record<number, string>;
  setSupplyStockDrafts: React.Dispatch<React.SetStateAction<Record<number, string>>>;
  confirmarStockManual: (id: number) => Promise<void>;
  insumoFormModal: InsumoFormModalConfig;
  /**
   * Aviso de que la exportación a Excel falló. Hace falta porque el import de xlsx pasó a
   * ser dinámico: ahora la exportación puede fallar por red —o por un chunk con hash viejo
   * tras un despliegue— y sin esto el botón no haría nada visible. `App.tsx` lo cablea a
   * `showToast`, igual que ya hace con la exportación de reportes.
   */
  onExportError?: () => void;
}

export const SuppliesView: React.FC<SuppliesViewProps> = ({
  canEdit,
  openModal,
  supplySummary,
  supplySearchTerm,
  setSupplySearchTerm,
  supplyCategoryFilter,
  setSupplyCategoryFilter,
  supplyCategoryOptions,
  supplyStatusFilter,
  setSupplyStatusFilter,
  filteredSupplies,
  insumos,
  reponerCriticos,
  getSupplyHealthStatus,
  supplyAuditMovementsByInsumoId,
  openInsumoEditModal,
  eliminarInsumo,
  formatDateTime,
  selectedSupplyHistoryItem,
  setSelectedSupplyHistoryItem,
  selectedSupplyMovements,
  ajustarStock,
  supplyStockDrafts,
  setSupplyStockDrafts,
  confirmarStockManual,
  insumoFormModal,
  onExportError,
}) => {
  // La promesa se atrapa, no se descarta con `void`: el import dinámico de xlsx puede
  // rechazar y un rechazo sin manejar deja al usuario con un botón que no hace nada.
  // Es el mismo patrón que App.tsx ya usa para la exportación de reportes.
  const handleExportExcel = () => {
    downloadSuppliesExcel(filteredSupplies).catch(() => {
      onExportError?.();
    });
  };

  return (
    <>
      <div className="space-y-6">
        <div className="flex flex-col lg:flex-row lg:justify-between lg:items-center gap-4">
          <div className="min-w-0">
            <p className="text-xs font-medium tracking-wide text-text-subtle">Control de consumibles</p>
            <h3 className="truncate text-lg font-semibold text-text">Gestión de stock</h3>
          </div>
          <div className="flex items-center gap-2">
            <Button variant="secondary" onClick={handleExportExcel}>
              <Download size={18} /> Exportar
            </Button>
            {/* Crear un registro es la acción principal en todas las vistas: mismo color en
                todas, para que el usuario aprenda un solo lenguaje. */}
            <Button variant="primary" size="md" disabled={!canEdit} onClick={() => openModal('insumo')}>
              <PlusCircle size={18} /> Registrar insumo
            </Button>
          </div>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <div className="bg-surface border border-border rounded-(--radius-card) shadow-(--shadow-card) p-4 sm:p-6">
            <p className="text-xs font-medium tracking-wide text-text-subtle">Total de insumos</p>
            <p className="text-3xl font-semibold text-text tabular-nums">{supplySummary.totalInsumos}</p>
          </div>
          <div className="bg-surface border border-border rounded-(--radius-card) shadow-(--shadow-card) p-4 sm:p-6">
            <p className="text-xs font-medium tracking-wide text-text-subtle">Bajo mínimo</p>
            <p
              className={`text-3xl font-semibold tabular-nums ${supplySummary.bajoMinimo > 0 ? 'text-warning' : 'text-text'}`}
            >
              {supplySummary.bajoMinimo}
            </p>
          </div>
          <div className="bg-surface border border-border rounded-(--radius-card) shadow-(--shadow-card) p-4 sm:p-6">
            <p className="text-xs font-medium tracking-wide text-text-subtle">Agotados</p>
            <p
              className={`text-3xl font-semibold tabular-nums ${supplySummary.agotados > 0 ? 'text-critical' : 'text-text'}`}
            >
              {supplySummary.agotados}
            </p>
          </div>
          <div className="bg-surface border border-border rounded-(--radius-card) shadow-(--shadow-card) p-4 sm:p-6">
            <p className="text-xs font-medium tracking-wide text-text-subtle">Unidades totales</p>
            <p className="text-3xl font-semibold text-text tabular-nums">{supplySummary.totalUnidades}</p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
          <Field label="Buscar insumos" htmlFor="supply-search" className="md:col-span-2">
            <div className="relative">
              <Search
                aria-hidden="true"
                className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-text-subtle"
              />
              <Input
                variant="filter"
                id="supply-search"
                value={supplySearchTerm}
                onChange={(e) => setSupplySearchTerm(e.target.value)}
                placeholder="Buscar insumo..."
                className="w-full pl-11 pr-4"
              />
            </div>
          </Field>
          <Field htmlFor="filter-supplyCategoryFilter" label="Categoría del insumo" className="min-w-0 flex-1">
            <Select
              id="filter-supplyCategoryFilter"
              value={supplyCategoryFilter}
              onChange={(e) => setSupplyCategoryFilter(e.target.value)}
              variant="filter"
              className="w-full"
            >
              <option value="TODAS">Todas las categorías</option>
              {supplyCategoryOptions.map((categoria) => (
                <option key={categoria} value={categoria}>
                  {categoria}
                </option>
              ))}
            </Select>
          </Field>
          <div className="flex min-w-0 flex-wrap gap-2">
            <Field htmlFor="filter-supplyStatusFilter" label="Estado del stock" className="min-w-0 flex-1">
              <Select
                id="filter-supplyStatusFilter"
                value={supplyStatusFilter}
                onChange={(e) => setSupplyStatusFilter(e.target.value as SupplyStatusFilter)}
                variant="filter"
                className="w-full min-w-0 flex-1"
              >
                <option value="TODOS">Todos</option>
                <option value="AGOTADO">Agotado</option>
                <option value="BAJO">Bajo</option>
                <option value="OK">OK</option>
              </Select>
            </Field>
            <Button
              variant="secondary"
              onClick={() => {
                setSupplySearchTerm('');
                setSupplyCategoryFilter('TODAS');
                setSupplyStatusFilter('TODOS');
              }}
            >
              Limpiar
            </Button>
          </div>
        </div>

        <div className="flex items-center justify-between px-1">
          <p className="text-xs font-medium text-text-subtle tabular-nums">
            Mostrando: {filteredSupplies.length} / {insumos.length}
          </p>
          <p className="text-xs text-text-subtle">Orden: agotado &gt; bajo &gt; OK</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <FilterChip
            tone="critical"
            active={supplyStatusFilter === 'AGOTADO'}
            onClick={() => setSupplyStatusFilter('AGOTADO')}
          >
            Ver agotados ({supplySummary.agotados})
          </FilterChip>
          <FilterChip
            tone="warning"
            active={supplyStatusFilter === 'BAJO'}
            onClick={() => setSupplyStatusFilter('BAJO')}
          >
            Ver bajo mínimo ({supplySummary.bajoMinimo})
          </FilterChip>
          <FilterChip active={supplyStatusFilter === 'TODOS'} onClick={() => setSupplyStatusFilter('TODOS')}>
            Ver todos
          </FilterChip>
          <Button variant="quietSuccess" disabled={!canEdit} onClick={() => void reponerCriticos(5)}>
            Reponer críticos +5
          </Button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredSupplies.map((item) => {
            const supplyStatus = getSupplyHealthStatus(item);
            const isLow = supplyStatus === 'BAJO' || supplyStatus === 'AGOTADO';
            const progress =
              item.min > 0
                ? Math.max(0, Math.min(100, Math.round((item.stock / item.min) * 100)))
                : item.stock > 0
                  ? 100
                  : 0;
            const statusTone =
              supplyStatus === 'AGOTADO' ? 'text-critical' : supplyStatus === 'BAJO' ? 'text-warning' : 'text-ok';
            const barTone = supplyStatus === 'AGOTADO' ? 'critical' : supplyStatus === 'BAJO' ? 'warning' : 'ok';
            const badgeVariant = supplyStatus;
            const supplyMovements = supplyAuditMovementsByInsumoId[item.id] || [];
            const latestMovement = supplyMovements[0];

            return (
              <div
                key={item.id}
                className={`bg-surface p-4 sm:p-6 rounded-(--radius-card) border ${isLow ? 'border-critical' : 'border-border'} shadow-(--shadow-card) relative`}
              >
                <div className="flex justify-between items-start mb-4">
                  <span className="px-3 py-1 bg-surface-sunken rounded-(--radius-control) text-xs font-medium text-text-subtle">
                    {item.categoria}
                  </span>
                  <div className="flex items-center gap-2">
                    <Button
                      variant="secondary"
                      size="bare"
                      disabled={!canEdit}
                      onClick={() => openInsumoEditModal(item)}
                      className="px-3 py-1 rounded-(--radius-control) text-xs"
                      title="Editar insumo"
                    >
                      Editar
                    </Button>
                    <Button
                      variant="quietDanger"
                      size="icon"
                      disabled={!canEdit}
                      onClick={(e) => eliminarInsumo(item.id, e)}
                      aria-label={`Eliminar insumo ${item.nombre}`}
                      title="Eliminar insumo"
                    >
                      <Trash2 size={18} />
                    </Button>
                  </div>
                </div>

                <h4 className="font-semibold text-text text-sm mb-2 line-clamp-2 h-10">{item.nombre}</h4>
                <div className="flex flex-col gap-1 mb-4 h-8">
                  {item.ubicacion && <p className="text-xs text-text-subtle truncate">Ubic: {item.ubicacion}</p>}
                  {item.proveedor && <p className="text-xs text-text-subtle truncate">Prov: {item.proveedor}</p>}
                </div>

                <div className="mb-4 rounded-(--radius-control) border border-border bg-surface-sunken px-4 py-3">
                  <p className="text-xs font-medium tracking-wide text-text-subtle">Último movimiento</p>
                  {latestMovement ? (
                    <>
                      <p className="mt-1 text-xs font-medium text-text">
                        {latestMovement.accion} {latestMovement.cantidad > 0 ? `(${latestMovement.cantidad})` : ''}
                      </p>
                      <p className="text-xs text-text-subtle">
                        {latestMovement.usuario} | {formatDateTime(latestMovement.fecha)}
                      </p>
                    </>
                  ) : (
                    <EmptyState title="Sin movimientos registrados" compact />
                  )}
                  <Button
                    variant="plain"
                    size="bare"
                    type="button"
                    onClick={() => setSelectedSupplyHistoryItem(item)}
                    className="mt-2 gap-1 text-xs text-brand-text hover:text-brand-strong"
                  >
                    <History size={12} /> Historial ({supplyMovements.length})
                  </Button>
                </div>

                <div className="mb-3">
                  <Badge variant={badgeVariant}>{supplyStatus}</Badge>
                </div>

                <div className="mb-6">
                  <ProgressBar
                    aria-label={`Cobertura del mínimo de ${item.nombre}`}
                    value={progress}
                    max={100}
                    tone={barTone}
                  />
                  <p className="mt-2 text-xs text-text-subtle tabular-nums">
                    Cobertura mín: {progress}% | Estado: {supplyStatus}
                  </p>
                </div>

                <div className="flex items-center justify-center gap-3 mb-2 h-16">
                  <Button
                    variant="secondary"
                    size="bare"
                    disabled={!canEdit}
                    onClick={() => ajustarStock(item.id, -1)}
                    title="Reducir stock (-1)"
                    aria-label={`Reducir stock de ${item.nombre} en una unidad`}
                    className="w-12 h-12 rounded-(--radius-control)"
                  >
                    <MinusCircle size={24} />
                  </Button>

                  <div className="flex flex-col items-center">
                    <Input
                      aria-label={`Stock actual de ${item.nombre}`}
                      variant="plain"
                      type="number"
                      disabled={!canEdit}
                      className={`w-24 text-center text-4xl font-semibold tabular-nums bg-transparent outline-none ${statusTone}`}
                      value={supplyStockDrafts[item.id] ?? String(item.stock)}
                      onChange={(e) =>
                        setSupplyStockDrafts((prev) => ({
                          ...prev,
                          [item.id]: e.target.value,
                        }))
                      }
                      onBlur={() => void confirmarStockManual(item.id)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          e.currentTarget.blur();
                        }
                        if (e.key === 'Escape') {
                          setSupplyStockDrafts((prev) => {
                            if (!(item.id in prev)) return prev;
                            const next = { ...prev };
                            delete next[item.id];
                            return next;
                          });
                          e.currentTarget.blur();
                        }
                      }}
                    />
                    <span className="text-xs text-text-subtle -mt-1 tabular-nums">
                      Mín: {item.min} | Unidad: {item.unidad || 'Piezas'}
                    </span>
                  </div>

                  <Button
                    variant="secondary"
                    size="bare"
                    disabled={!canEdit}
                    onClick={() => ajustarStock(item.id, 1)}
                    title="Incrementar stock (+1)"
                    className="w-12 h-12 rounded-(--radius-control)"
                  >
                    <PlusCircle size={24} />
                  </Button>
                </div>

                <div className="flex justify-center gap-2">
                  <Button
                    variant="secondary"
                    size="bare"
                    disabled={!canEdit}
                    onClick={() => ajustarStock(item.id, -5)}
                    className="px-3 py-1 rounded-(--radius-control) text-xs tabular-nums"
                    title="Reducir stock (-5)"
                  >
                    -5
                  </Button>
                  <Button
                    variant="secondary"
                    size="bare"
                    disabled={!canEdit}
                    onClick={() => ajustarStock(item.id, 5)}
                    className="px-3 py-1 rounded-(--radius-control) text-xs tabular-nums"
                    title="Incrementar stock (+5)"
                  >
                    +5
                  </Button>
                </div>
              </div>
            );
          })}
        </div>

        {filteredSupplies.length === 0 && (
          <div className="bg-surface border border-border rounded-(--radius-card) shadow-(--shadow-card) p-4 sm:p-6">
            <EmptyState
              title="No hay insumos con los filtros actuales"
              description="Ajusta o limpia los filtros para ver más resultados."
              icon={<PackageSearch size={20} />}
            />
          </div>
        )}
      </div>

      <InsumoFormModal
        isOpen={insumoFormModal.isOpen}
        title={insumoFormModal.title}
        submitLabel={insumoFormModal.submitLabel}
        formData={insumoFormModal.formData}
        isSaving={insumoFormModal.isSaving}
        canSubmit={insumoFormModal.canSubmit}
        insumoTouched={insumoFormModal.insumoTouched}
        validationErrors={insumoFormModal.validationErrors}
        supplyCategoryOptions={supplyCategoryOptions}
        onClose={insumoFormModal.onClose}
        onSubmit={insumoFormModal.onSubmit}
        onChange={insumoFormModal.onChange}
        onTouchField={insumoFormModal.onTouchField}
      />
      <SupplyHistoryModal
        item={selectedSupplyHistoryItem}
        movements={selectedSupplyMovements}
        formatDateTime={formatDateTime}
        onClose={() => setSelectedSupplyHistoryItem(null)}
      />
    </>
  );
};

export default SuppliesView;
