import React, { useState } from 'react';
import { Archive, Download } from 'lucide-react';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { EmptyState } from '../ui/EmptyState';
import { Field } from '../ui/Field';
import { ScrollRegion } from '../ui/ScrollRegion';
import { Input } from '../ui/Input';
import { Select } from '../ui/Select';
import type {
  AuditAlertsState,
  AuditFiltersState,
  AuditIntegrityState,
  AuditModule,
  AuditPaginationState,
  RegistroAuditoria,
} from '../../types/app';

interface AuditViewProps {
  isAuditLoading: boolean;
  auditRowsForGrouping: RegistroAuditoria[];
  resetAuditFilters: () => void;
  fetchAuditHistory: () => Promise<void>;
  descargarAuditoria: (module?: AuditModule) => void;
  auditFilters: AuditFiltersState;
  updateAuditFilters: (filters: Partial<AuditFiltersState>) => void;
  auditModuleTotals: { tickets: number; insumos: number; activos: number; otros: number };
  auditResultTotals: { ok: number; error: number };
  auditIntegrity: AuditIntegrityState | null;
  auditAlerts: AuditAlertsState | null;
  auditByModule: {
    tickets: RegistroAuditoria[];
    insumos: RegistroAuditoria[];
    activos: RegistroAuditoria[];
    otros: RegistroAuditoria[];
  };
  backendConnected: boolean;
  isRestrictedUser?: boolean;
  setAuditPage: React.Dispatch<React.SetStateAction<number>>;
  auditPagination: AuditPaginationState;
  auditPageSize: number;
  setAuditPageSize: React.Dispatch<React.SetStateAction<number>>;
}

export const AuditView: React.FC<AuditViewProps> = ({
  isAuditLoading,
  auditRowsForGrouping,
  resetAuditFilters,
  fetchAuditHistory,
  descargarAuditoria,
  auditFilters,
  updateAuditFilters,
  auditModuleTotals,
  auditResultTotals,
  auditIntegrity,
  auditAlerts,
  auditByModule,
  backendConnected,
  isRestrictedUser,
  setAuditPage,
  auditPagination,
  auditPageSize,
  setAuditPageSize,
}) => {
  const [showMoreFilters, setShowMoreFilters] = useState(false);
  const hiddenActiveFilters = [auditFilters.user, auditFilters.action, auditFilters.entity, auditFilters.q].filter(
    (value) => value.trim() !== '',
  ).length;

  const KICKER = 'text-xs font-medium tracking-wide text-text-subtle';
  const CARD = 'bg-surface border border-border rounded-(--radius-card) shadow-(--shadow-card)';
  const integrityFailed = auditIntegrity?.ok === false;
  const moduleCards = [
    { label: 'Tickets', value: auditModuleTotals.tickets },
    { label: 'Insumos', value: auditModuleTotals.insumos },
    { label: 'Activos IT', value: auditModuleTotals.activos },
    { label: 'Otros', value: auditModuleTotals.otros },
  ];

  return (
    <div className="space-y-6">
      <div className={`${CARD} overflow-hidden`}>
        <div className="p-4 sm:p-6 border-b border-border flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div className="min-w-0">
            <p className={KICKER}>Trazabilidad</p>
            <h3 className="truncate text-lg font-semibold text-text">Auditoría ejecutiva</h3>
            <p className="text-xs text-text-subtle mt-1">
              {isAuditLoading ? 'Consultando registros...' : `Registros mostrados: ${auditRowsForGrouping.length}`}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button onClick={resetAuditFilters}>Limpiar filtros</Button>
            <Button onClick={() => void fetchAuditHistory()}>Actualizar</Button>
            <Button variant="primary" onClick={() => descargarAuditoria()}>
              <Download size={16} /> Exportar
            </Button>
          </div>
        </div>
        <div className="p-4 sm:p-6 space-y-4">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <Field htmlFor="filter-auditFilters-module" label="Módulo" className="min-w-0 flex-1">
              <Select
                id="filter-auditFilters-module"
                value={auditFilters.module}
                onChange={(e) => updateAuditFilters({ module: (e.target.value || '') as '' | AuditModule })}
                variant="filter"
                className="w-full"
              >
                <option value="">Módulo: todos</option>
                <option value="tickets">Tickets</option>
                <option value="insumos">Insumos</option>
                <option value="activos">Activos</option>
                <option value="otros">Otros</option>
              </Select>
            </Field>
            <Field htmlFor="filter-auditFilters-result" label="Resultado" className="min-w-0 flex-1">
              <Select
                id="filter-auditFilters-result"
                value={auditFilters.result}
                onChange={(e) => updateAuditFilters({ result: (e.target.value || '') as '' | 'ok' | 'error' })}
                variant="filter"
                className="w-full"
              >
                <option value="">Resultado: todos</option>
                <option value="ok">OK</option>
                <option value="error">Error</option>
              </Select>
            </Field>
            <Field htmlFor="filter-auditFilters-from" label="Fecha inicial de auditoría" className="min-w-0 flex-1">
              <Input
                id="filter-auditFilters-from"
                type="date"
                value={auditFilters.from}
                onChange={(e) => updateAuditFilters({ from: e.target.value })}
                variant="filter"
                className="w-full"
              />
            </Field>
            <Field htmlFor="filter-auditFilters-to" label="Fecha final de auditoría" className="min-w-0 flex-1">
              <Input
                id="filter-auditFilters-to"
                type="date"
                value={auditFilters.to}
                onChange={(e) => updateAuditFilters({ to: e.target.value })}
                variant="filter"
                className="w-full"
              />
            </Field>
          </div>
          <div>
            <Button
              className="text-xs"
              aria-expanded={showMoreFilters}
              onClick={() => setShowMoreFilters((prev) => !prev)}
            >
              {showMoreFilters ? 'Menos filtros' : 'Más filtros'}
              {hiddenActiveFilters > 0 ? ` (${hiddenActiveFilters})` : ''}
            </Button>
          </div>
          {showMoreFilters && (
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <Field htmlFor="filter-auditFilters-user" label="Usuario, rol o departamento" className="min-w-0 flex-1">
                <Input
                  id="filter-auditFilters-user"
                  value={auditFilters.user}
                  onChange={(e) => updateAuditFilters({ user: e.target.value })}
                  placeholder="Usuario / rol / depto"
                  variant="filter"
                  className="w-full"
                />
              </Field>
              <Field htmlFor="filter-auditFilters-action" label="Acción" className="min-w-0 flex-1">
                <Input
                  id="filter-auditFilters-action"
                  value={auditFilters.action}
                  onChange={(e) => updateAuditFilters({ action: e.target.value })}
                  placeholder="Acción"
                  variant="filter"
                  className="w-full"
                />
              </Field>
              <Field htmlFor="filter-auditFilters-entity" label="Entidad" className="min-w-0 flex-1">
                <Input
                  id="filter-auditFilters-entity"
                  value={auditFilters.entity}
                  onChange={(e) => updateAuditFilters({ entity: e.target.value })}
                  placeholder="Entidad"
                  variant="filter"
                  className="w-full"
                />
              </Field>
              <Field htmlFor="filter-auditFilters-q" label="Búsqueda libre" className="min-w-0 flex-1">
                <Input
                  id="filter-auditFilters-q"
                  value={auditFilters.q}
                  onChange={(e) => updateAuditFilters({ q: e.target.value })}
                  placeholder="Búsqueda libre"
                  variant="filter"
                  className="w-full"
                />
              </Field>
            </div>
          )}
        </div>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-4">
        {moduleCards.map((card) => (
          <div key={card.label} className={`${CARD} p-4 sm:p-6 hover-lift`}>
            <p className={KICKER}>{card.label}</p>
            <p className="text-3xl font-semibold tabular-nums text-text">{card.value}</p>
          </div>
        ))}
        <div className={`${CARD} p-4 sm:p-6`}>
          <p className={KICKER}>OK / error</p>
          <p className="text-3xl font-semibold tabular-nums text-text">
            {auditResultTotals.ok} /{' '}
            <span className={auditResultTotals.error > 0 ? 'text-critical' : undefined}>{auditResultTotals.error}</span>
          </p>
        </div>
        <div className={`${CARD} p-4 sm:p-6`}>
          <p className={KICKER}>Integridad</p>
          <p className={`text-sm font-semibold ${integrityFailed ? 'text-critical' : 'text-text'}`}>
            {integrityFailed ? `Incidencias: ${auditIntegrity.invalid}` : 'Cadena OK'}
          </p>
          <p className="text-xs text-text-subtle mt-1 tabular-nums">Alertas 24h: {auditAlerts?.errorCount24h || 0}</p>
        </div>
      </div>

      {[
        { module: 'tickets' as AuditModule, title: 'Auditoría Tickets', rows: auditByModule.tickets },
        { module: 'insumos' as AuditModule, title: 'Auditoría Insumos', rows: auditByModule.insumos },
        { module: 'activos' as AuditModule, title: 'Auditoría Activos IT', rows: auditByModule.activos },
        { module: 'otros' as AuditModule, title: 'Auditoría Otros', rows: auditByModule.otros },
      ].map((section) => (
        <div key={`audit-${section.module}`} className={`${CARD} overflow-hidden`}>
          <div className="px-4 py-4 sm:px-6 border-b border-border flex justify-between items-center gap-3">
            <div className="flex min-w-0 items-center gap-3">
              <h4 className="truncate text-lg font-semibold text-text">{section.title}</h4>
              <span className="shrink-0 text-xs text-text-subtle tabular-nums">{section.rows.length} registros</span>
            </div>
            <Button onClick={() => descargarAuditoria(section.module)}>
              <Download size={14} /> CSV
            </Button>
          </div>
          <ScrollRegion aria-label={section.title}>
            <table className="w-full text-left min-w-[820px]">
              <thead className="text-xs font-medium text-text-subtle">
                <tr className="border-b border-border">
                  <th className="px-6 py-3 font-medium">Fecha</th>
                  <th className="px-6 py-3 font-medium">Usuario</th>
                  <th className="px-6 py-3 font-medium">Acción</th>
                  <th className="px-6 py-3 font-medium">Item</th>
                  <th className="px-6 py-3 font-medium">Resultado</th>
                  <th className="px-6 py-3 font-medium text-right">Cant.</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {section.rows.map((log) => (
                  <tr key={`${section.module}-${log.id}`} className="hover:bg-surface-hover">
                    <td className="px-6 py-3 text-xs text-text-muted tabular-nums">{log.fecha}</td>
                    <td className="px-6 py-3 text-xs font-medium text-text-muted">{log.usuario}</td>
                    <td className="px-6 py-3">
                      <Badge variant={log.accion}>{log.accion}</Badge>
                    </td>
                    <td className="px-6 py-3 text-xs font-medium text-text">{log.item}</td>
                    <td className="px-6 py-3">
                      <Badge variant={(log.resultado || 'ok') === 'error' ? 'error' : 'ok'}>
                        {(log.resultado || 'ok') === 'error' ? 'Error' : 'OK'}
                      </Badge>
                    </td>
                    <td className="px-6 py-3 text-sm font-semibold tabular-nums text-text text-right">
                      {log.cantidad}
                    </td>
                  </tr>
                ))}
                {section.rows.length === 0 && (
                  <tr>
                    <td colSpan={6}>
                      <EmptyState
                        icon={<Archive size={20} />}
                        title="Historial vacío"
                        description={`Sin movimientos registrados para ${section.title.toLowerCase()}.`}
                      />
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </ScrollRegion>
        </div>
      ))}

      {backendConnected && !isRestrictedUser && (
        <div className={`${CARD} p-4 sm:p-6 flex flex-col md:flex-row md:items-center md:justify-between gap-4`}>
          <div className="flex items-center gap-2">
            <Button
              onClick={() => setAuditPage((prev: number) => Math.max(1, prev - 1))}
              disabled={isAuditLoading || auditPagination.page <= 1}
            >
              Anterior
            </Button>
            <Button
              onClick={() => setAuditPage((prev: number) => Math.min(auditPagination.totalPages || 1, prev + 1))}
              disabled={isAuditLoading || auditPagination.page >= (auditPagination.totalPages || 1)}
            >
              Siguiente
            </Button>
            <span className="text-xs text-text-subtle tabular-nums">
              Página {auditPagination.page} de {auditPagination.totalPages} | Total {auditPagination.total}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-xs text-text-subtle">Tamaño</span>
            <Select
              variant="filter"
              aria-label="Registros por página"
              value={String(auditPageSize)}
              onChange={(e) => {
                const size = Number(e.target.value) || 25;
                setAuditPageSize(size);
                setAuditPage(1);
              }}
            >
              <option value="25">25</option>
              <option value="50">50</option>
              <option value="100">100</option>
            </Select>
          </div>
        </div>
      )}
    </div>
  );
};

export default AuditView;
