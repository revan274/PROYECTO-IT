import { useId, useState } from 'react';
import type { MouseEvent } from 'react';
import { ArrowDown, ArrowUp, ArrowUpDown, ChevronDown, ChevronRight, Inbox, Trash2 } from 'lucide-react';
import type { Activo, InventorySortDirection, InventorySortField } from '../../types/app';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { EmptyState } from '../ui/EmptyState';
import { Panel } from '../ui/Panel';
import { Pagination } from '../ui/Pagination';

interface InventoryResultsProps {
  assets: Activo[];
  totalAssets: number;
  filterKey: string;
  hasActiveFilters: boolean;
  canEdit: boolean;
  sortField: InventorySortField;
  sortDirection: InventorySortDirection;
  onSort: (field: InventorySortField) => void;
  onView: (asset: Activo) => void;
  onDelete: (id: number, event?: MouseEvent<HTMLElement>) => Promise<boolean>;
  onReset: () => void;
}

function AssetActions({
  asset,
  canEdit,
  onView,
  onDelete,
}: Pick<InventoryResultsProps, 'canEdit' | 'onView' | 'onDelete'> & { asset: Activo }) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button
        className="lg:whitespace-nowrap"
        onClick={(event) => {
          event.stopPropagation();
          onView(asset);
        }}
        aria-label={`Ver detalle de ${asset.tag}`}
      >
        Ver detalle <ChevronRight size={16} aria-hidden="true" />
      </Button>
      <Button
        variant="quietDanger"
        className="relative"
        disabled={!canEdit}
        aria-label={`Eliminar activo ${asset.tag}`}
        onClick={(event) => {
          event.stopPropagation();
          void onDelete(asset.id, event);
        }}
      >
        <Trash2 size={16} aria-hidden="true" />
        <span className="lg:sr-only">Eliminar</span>
      </Button>
    </div>
  );
}

function Hardware({ asset }: { asset: Activo }) {
  return (
    <>
      <p>
        {asset.cpu || 'CPU N/D'} · {asset.ram ? `${asset.ram}${asset.ramTipo ? ` ${asset.ramTipo}` : ''}` : 'RAM N/D'}
      </p>
      <p>{asset.disco ? `${asset.disco}${asset.tipoDisco ? ` ${asset.tipoDisco}` : ''}` : 'Disco N/D'}</p>
    </>
  );
}

export function InventoryResults({
  assets,
  totalAssets,
  filterKey,
  hasActiveFilters,
  canEdit,
  sortField,
  sortDirection,
  onSort,
  onView,
  onDelete,
  onReset,
}: InventoryResultsProps) {
  const tableHintId = useId();
  const [pagination, setPagination] = useState({ page: 1, size: 20, key: filterKey });
  const totalPages = Math.max(1, Math.ceil(assets.length / pagination.size));
  // Un cambio de criterios vuelve a la primera página sin desmontar el control enfocado.
  const page = pagination.key === filterKey ? Math.min(pagination.page, totalPages) : 1;
  // Confirmar el reinicio evita recuperar una página antigua al limpiar la búsqueda.
  if (pagination.key !== filterKey || pagination.page !== page) {
    setPagination({ ...pagination, page, key: filterKey });
  }
  const offset = (page - 1) * pagination.size;
  const visibleAssets = assets.slice(offset, offset + pagination.size);
  const sortState = (field: InventorySortField) =>
    sortField === field ? (sortDirection === 'asc' ? ('ascending' as const) : ('descending' as const)) : undefined;
  const sortableHeader = (field: InventorySortField, label: string) => (
    <th scope="col" className="px-4 py-3" aria-sort={sortState(field)}>
      <Button
        variant="plain"
        size="bare"
        onClick={() => onSort(field)}
        className="gap-1 text-left"
        aria-label={`Ordenar por ${label}`}
      >
        {label}
        {sortField !== field ? (
          <ArrowUpDown size={14} aria-hidden="true" className="shrink-0" />
        ) : sortDirection === 'asc' ? (
          <ArrowUp size={14} aria-hidden="true" className="shrink-0" />
        ) : (
          <ArrowDown size={14} aria-hidden="true" className="shrink-0" />
        )}
      </Button>
    </th>
  );

  return (
    <div className="min-w-0">
      <p
        role="status"
        aria-live="polite"
        aria-atomic="true"
        className="border-b border-border px-4 py-4 text-sm text-text-muted tabular-nums sm:px-6"
      >
        Mostrando {assets.length ? offset + 1 : 0}–{Math.min(offset + pagination.size, assets.length)} de{' '}
        {assets.length} resultados · {totalAssets} activos en total
      </p>
      {assets.length === 0 ? (
        <div className="p-4 sm:p-6">
          <EmptyState
            title={totalAssets === 0 ? 'Aún no hay activos' : 'Sin coincidencias'}
            description={
              totalAssets === 0
                ? 'Los activos registrados aparecerán aquí.'
                : 'Prueba otra búsqueda o limpia los filtros para ver los activos disponibles.'
            }
            icon={<Inbox size={20} aria-hidden="true" />}
            action={hasActiveFilters ? <Button onClick={onReset}>Limpiar búsqueda y filtros</Button> : undefined}
          />
        </div>
      ) : (
        <>
          <ul
            aria-label="Activos del inventario"
            className="grid min-w-0 gap-4 bg-surface-sunken p-4 sm:grid-cols-2 lg:hidden"
          >
            {visibleAssets.map((asset) => (
              <li key={asset.id} className="min-w-0">
                <Panel className="h-full space-y-4 p-4 [overflow-wrap:anywhere]">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <h4 className="min-w-0 text-base font-semibold text-text">{asset.tag}</h4>
                    <Badge variant={asset.estado}>{asset.estado}</Badge>
                  </div>
                  <p className="text-sm text-text-muted">
                    {asset.tipo} · {asset.marca}
                    {asset.modelo ? ` · ${asset.modelo}` : ''}
                  </p>
                  <dl className="grid gap-3 text-sm text-text">
                    <div>
                      <dt className="text-xs text-text-subtle">Serie / ID interno</dt>
                      <dd>
                        {asset.serial || 'Sin serie'} · {asset.idInterno || 'Sin ID interno'}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs text-text-subtle">Responsable / Departamento</dt>
                      <dd>
                        {asset.responsable || 'Sin responsable'}
                        {asset.departamento ? ` · ${asset.departamento}` : ''}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs text-text-subtle">Ubicación</dt>
                      <dd>{asset.ubicacion || 'Sin ubicación'}</dd>
                    </div>
                    <div>
                      <dt className="text-xs text-text-subtle">Vida útil (años)</dt>
                      <dd>{asset.aniosVida || 'N/D'}</dd>
                    </div>
                  </dl>
                  <details className="group text-sm text-text-muted">
                    <summary className="flex min-h-11 cursor-pointer items-center justify-between gap-2 font-medium text-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus">
                      Hardware y red{' '}
                      <ChevronDown size={16} aria-hidden="true" className="shrink-0 group-open:rotate-180" />
                    </summary>
                    <div className="space-y-2 pb-2">
                      <Hardware asset={asset} />
                      <p>IP: {asset.ipAddress || 'N/D'}</p>
                      <p>MAC: {asset.macAddress || 'N/D'}</p>
                    </div>
                  </details>
                  <AssetActions asset={asset} canEdit={canEdit} onView={onView} onDelete={onDelete} />
                </Panel>
              </li>
            ))}
          </ul>
          <div className="hidden lg:block">
            <p id={tableHintId} className="px-6 pt-4 text-xs text-text-subtle">
              Ordena desde las cabeceras. Si la tabla no cabe, puedes desplazarla horizontalmente.
            </p>
            {/* eslint-disable jsx-a11y/no-noninteractive-tabindex -- La región con desplazamiento horizontal debe poder recorrerse con teclado. */}
            <div
              role="region"
              aria-label="Tabla de activos"
              aria-describedby={tableHintId}
              tabIndex={0}
              className="relative overflow-x-auto"
            >
              <table className="w-full min-w-[68rem] text-left text-sm [&_td]:max-w-56 [&_td]:[overflow-wrap:anywhere]">
                <caption className="sr-only">
                  Inventario de activos, página {page} de {totalPages}
                </caption>
                <thead className="bg-surface-sunken text-xs font-medium text-text-subtle">
                  <tr>
                    {sortableHeader('tag', 'TAG / Serial')}
                    {sortableHeader('tipo', 'Equipo')}
                    <th scope="col" className="px-4 py-3">
                      Hardware
                    </th>
                    {sortableHeader('responsable', 'Red / Responsable')}
                    {sortableHeader('ubicacion', 'Ubicación')}
                    {sortableHeader('estado', 'Estado')}
                    {sortableHeader('aniosVida', 'Vida útil (años)')}
                    <th scope="col" className="px-4 py-3">
                      Acciones
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {visibleAssets.map((asset) => (
                    <tr
                      key={asset.id}
                      onClick={() => onView(asset)}
                      className="cursor-pointer transition-colors hover:bg-surface-hover focus-within:bg-surface-hover"
                    >
                      <td className="px-4 py-4">
                        <p className="font-semibold text-text">{asset.tag}</p>
                        <p className="text-xs text-text-muted">{asset.serial || 'Sin serie'}</p>
                        <p className="text-xs text-text-subtle">{asset.idInterno || 'Sin ID interno'}</p>
                      </td>
                      <td className="px-4 py-4">
                        <p className="font-medium text-text">{asset.tipo}</p>
                        <p className="text-xs text-text-muted">
                          {asset.marca}
                          {asset.modelo ? ` · ${asset.modelo}` : ''}
                        </p>
                      </td>
                      <td className="px-4 py-4 text-xs text-text-muted">
                        <Hardware asset={asset} />
                      </td>
                      <td className="px-4 py-4 text-xs text-text-muted">
                        <p>IP: {asset.ipAddress || 'N/D'}</p>
                        <p>MAC: {asset.macAddress || 'N/D'}</p>
                        <p>
                          {asset.responsable || 'Sin responsable'}
                          {asset.departamento ? ` · ${asset.departamento}` : ''}
                        </p>
                      </td>
                      <td className="px-4 py-4 text-xs text-text-muted">{asset.ubicacion || 'Sin ubicación'}</td>
                      <td className="px-4 py-4">
                        <Badge variant={asset.estado}>{asset.estado}</Badge>
                      </td>
                      <td className="px-4 py-4 text-text-muted tabular-nums">{asset.aniosVida || 'N/D'}</td>
                      <td className="px-4 py-4">
                        <AssetActions asset={asset} canEdit={canEdit} onView={onView} onDelete={onDelete} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {/* eslint-enable jsx-a11y/no-noninteractive-tabindex */}
          </div>
          <Pagination
            label="Paginación de inventario"
            pageSizeLabel="Activos por página"
            className="border-t border-border p-4 sm:px-6"
            page={page}
            totalPages={totalPages}
            pageSize={pagination.size}
            pageSizes={[20, 50, 100]}
            onPageChange={(next) => setPagination({ ...pagination, page: next, key: filterKey })}
            onPageSizeChange={(size) => setPagination({ page: 1, size, key: filterKey })}
          />
        </>
      )}
    </div>
  );
}
