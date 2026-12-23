import React from 'react';
import { Inbox } from 'lucide-react';
import type { ReactNode } from 'react';
import type {
  Activo,
  DashboardRange,
  Insumo,
  InventoryRiskFilter,
  TicketItem,
  ViewType,
} from '../../types/app';
import { DASHBOARD_RANGES } from '../../constants/app';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { EmptyState } from '../ui/EmptyState';
import { FilterChip } from '../ui/FilterChip';
import { Panel } from '../ui/Panel';
import { panelSkin } from '../ui/panelSkin';
import { ProgressBar } from '../ui/ProgressBar';
import type { ProgressBarTone } from '../ui/ProgressBar';
import { getSupplyHealthStatus } from '../../utils/appHelpers';
import {
  normalizeTicketAttentionType,
  formatTicketAttentionType,
  getSlaStatus,
  ticketRequiresTravel,
} from '../../utils/tickets';
import { formatDateTime } from '../../utils/format';

interface Trend {
  label: string;
  toneClass: string;
}

interface BarChartItem {
  label: string;
  count: number;
}

type TicketFocusAction = 'ABIERTOS' | 'CRITICA' | 'SIN_ASIGNAR' | 'SLA' | 'EN_PROCESO';
type InventoryFocusAction = InventoryRiskFilter | 'FALLA';

interface DashboardViewProps {
  dashboardWindow: { label: string };
  dashboardBacklogTickets: TicketItem[];
  dashboardBacklogCriticalTickets: TicketItem[];
  dashboardUnassignedCount: number;
  dashboardRange: DashboardRange;
  setDashboardRange: (val: DashboardRange) => void;
  systemHealth: number;
  insumos: Insumo[];
  activos: Activo[];
  dashboardBacklogSlaExpiredCount: number;
  setView: (view: ViewType) => void;
  applyTicketFocus: (focus: TicketFocusAction) => void;
  dashboardRecentTickets: TicketItem[];
  setSearchTerm: (term: string) => void;
  dashboardTopOwners: Array<[string, number]>;
  dashboardOwnerMax: number;
  dashboardInProcessCount: number;
  applyInventoryFocus: (focus: InventoryFocusAction) => void;
  activosSinResponsable: number;
  activosVidaAlta: number;
  effectiveRiskSummary: { duplicateIpCount: number; duplicateMacCount: number };
  dashboardStateBars: BarChartItem[];
  dashboardStateMax: number;
  dashboardBranchBars: BarChartItem[];
  dashboardBranchMax: number;
  dashboardSlaCompliancePct: number | null;
  dashboardSlaCompliantCount: number;
  dashboardSlaTotalCount: number;
  dashboardCreatedCount: number;
  dashboardResolvedCount: number;
  dashboardClosedCount: number;
  dashboardCreatedTrend: Trend;
  dashboardResolvedTrend: Trend;
  dashboardClosedTrend: Trend;
  dashboardSlaComplianceTrend: Trend;
  dashboardAgingBars: BarChartItem[];
  dashboardAgingMax: number;
}

const KICKER = 'text-xs font-medium tracking-wide text-text-subtle';

const healthTone = (health: number): string =>
  health >= 90 ? 'text-ok' : health >= 70 ? 'text-warning' : 'text-critical';

interface DashboardPanelProps {
  kicker: string;
  title: string;
  action?: ReactNode;
  className?: string;
  children: ReactNode;
}

function DashboardPanel({ kicker, title, action, className = '', children }: DashboardPanelProps) {
  return (
    <Panel className={`min-w-0 p-4 sm:p-6 ${className}`}>
      <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <p className={KICKER}>{kicker}</p>
          <h3 className="break-words text-lg font-semibold text-text">{title}</h3>
        </div>
        {action}
      </div>
      {children}
    </Panel>
  );
}

interface BarRowProps {
  label: string;
  count: number;
  max: number;
  tone: ProgressBarTone;
}

function BarRow({ label, count, max, tone }: BarRowProps) {
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between text-xs font-medium text-text-muted">
        <span>{label}</span>
        <span className="tabular-nums">{count}</span>
      </div>
      <ProgressBar value={count} max={max} tone={tone} />
    </div>
  );
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  dashboardWindow,
  dashboardBacklogTickets,
  dashboardBacklogCriticalTickets,
  dashboardUnassignedCount,
  dashboardRange,
  setDashboardRange,
  systemHealth,
  insumos,
  activos,
  dashboardBacklogSlaExpiredCount,
  setView,
  applyTicketFocus,
  dashboardRecentTickets,
  setSearchTerm,
  dashboardTopOwners,
  dashboardOwnerMax,
  dashboardInProcessCount,
  applyInventoryFocus,
  activosSinResponsable,
  activosVidaAlta,
  effectiveRiskSummary,
  dashboardStateBars,
  dashboardStateMax,
  dashboardBranchBars,
  dashboardBranchMax,
  dashboardSlaCompliancePct,
  dashboardSlaCompliantCount,
  dashboardSlaTotalCount,
  dashboardCreatedCount,
  dashboardResolvedCount,
  dashboardClosedCount,
  dashboardCreatedTrend,
  dashboardResolvedTrend,
  dashboardClosedTrend,
  dashboardSlaComplianceTrend,
  dashboardAgingBars,
  dashboardAgingMax,
}) => {
  const stockLowCount = insumos.filter((i) => getSupplyHealthStatus(i) !== 'OK').length;
  const slaPct = dashboardSlaCompliancePct === null ? null : Math.min(100, Math.max(0, dashboardSlaCompliancePct));
  // El color significa estado: solo se aplica cuando el valor lo merece (tone) y es > 0.
  const health = Number.isFinite(systemHealth) ? Math.min(100, Math.max(0, systemHealth)) : 0;
  const tiles = [
    { key: 'abiertos', label: 'Tickets abiertos', value: dashboardBacklogTickets.length, note: 'Todos los períodos', dot: 'bg-info', tone: '', onClick: () => applyTicketFocus('ABIERTOS') },
    { key: 'criticos', label: 'Críticos', value: dashboardBacklogCriticalTickets.length, note: 'Todos los períodos', dot: 'bg-critical', tone: 'text-critical', onClick: () => applyTicketFocus('CRITICA') },
    { key: 'sla', label: 'SLA vencido', value: dashboardBacklogSlaExpiredCount, note: 'Todos los períodos', dot: 'bg-critical', tone: 'text-critical', onClick: () => applyTicketFocus('SLA') },
    { key: 'stock', label: 'Stock bajo', value: stockLowCount, note: 'Situación actual', dot: 'bg-warning', tone: 'text-warning', onClick: () => setView('supplies') },
    { key: 'activos', label: 'Activos', value: activos.length, note: 'Situación actual', dot: 'bg-text-subtle', tone: '', onClick: () => setView('inventory') },
  ];
  const risks = [
    { label: 'Sin responsable', value: activosSinResponsable, tone: 'text-critical', focus: 'SIN_RESP' as const },
    { label: 'Vida útil alta', value: activosVidaAlta, tone: 'text-warning', focus: 'VIDA_ALTA' as const },
    { label: 'Duplicados de red', value: effectiveRiskSummary.duplicateIpCount + effectiveRiskSummary.duplicateMacCount, tone: 'text-text', focus: 'DUP_RED' as const },
  ];

  return (
    <div className="space-y-8">
      <Panel variant="glass" className="flex flex-col gap-6 p-4 sm:p-6 md:flex-row md:items-center md:justify-between">
        <div className="min-w-0">
          <h2 className="mb-2 break-words text-xl font-semibold text-text">Estado del sistema</h2>
          <p className="text-sm font-medium text-text-muted">Período: {dashboardWindow.label}</p>
          <p className={`mt-3 ${KICKER}`}>
            {dashboardBacklogTickets.length} {dashboardBacklogTickets.length === 1 ? 'ticket pendiente' : 'tickets pendientes'}, {dashboardBacklogCriticalTickets.length} {dashboardBacklogCriticalTickets.length === 1 ? 'crítico' : 'críticos'} y {dashboardUnassignedCount} sin asignar
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            {DASHBOARD_RANGES.map((range) => (
              <FilterChip
                key={`dash-range-${range.value}`}
                tone="brand"
                active={dashboardRange === range.value}
                onClick={() => setDashboardRange(range.value)}
              >
                {range.label}
              </FilterChip>
            ))}
          </div>
        </div>
        <div className="relative size-32 shrink-0 self-center">
          <svg viewBox="0 0 120 120" role="img" aria-label={`Salud IT: ${health} %`} className={`size-full -rotate-90 ${healthTone(health)}`}>
            <circle cx="60" cy="60" r="52" fill="none" stroke="currentColor" strokeWidth="7" className="text-border" />
            <circle cx="60" cy="60" r="52" fill="none" stroke="currentColor" strokeWidth="7" strokeLinecap="round" pathLength="100" strokeDasharray={`${health} 100`} />
          </svg>
          <div aria-hidden="true" className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
            <p className={`text-3xl font-semibold tabular-nums ${healthTone(health)}`}>{health}%</p>
            <p className="text-xs text-text-subtle">Salud IT</p>
          </div>
        </div>
      </Panel>

      <div role="group" aria-label="Indicadores del sistema" className="grid grid-cols-2 gap-4 sm:gap-6 xl:grid-cols-5">
        {tiles.map((tile) => (
          <Button
            key={tile.key}
            variant="plain"
            size="bare"
            onClick={tile.onClick}
            className={`hover-lift ${panelSkin.glass} ${tile.key === 'abiertos' ? 'col-span-2 xl:col-span-1' : ''} min-w-0 w-full flex-col items-stretch justify-start p-4 text-left sm:p-6 transition-colors hover:border-border-strong focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand`}
          >
            <p className={`flex min-h-[2.5em] items-start gap-2 ${KICKER}`}>
              {tile.value !== 0 && <span aria-hidden="true" className={`mt-1 size-1.5 shrink-0 rounded-full ${tile.dot}`} />}
              <span>{tile.label}</span>
            </p>
            <h2 className={`text-3xl font-semibold tabular-nums ${tile.value > 0 && tile.tone ? tile.tone : 'text-text'}`}>{tile.value}</h2>
            <p className={`mt-3 ${KICKER}`}>{tile.note}</p>
          </Button>
        ))}
      </div>

      <Panel className="space-y-4 p-4 sm:p-6" aria-labelledby="period-metrics-title">
        <div>
          <p className={KICKER}>Métricas del período</p>
          <h3 id="period-metrics-title" className="text-lg font-semibold text-text">Actividad histórica · {dashboardWindow.label}</h3>
        </div>
        <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
          {[
            { label: 'Creados', value: dashboardCreatedCount, trend: dashboardCreatedTrend },
            { label: 'Resueltos', value: dashboardResolvedCount, trend: dashboardResolvedTrend },
            { label: 'Cerrados', value: dashboardClosedCount, trend: dashboardClosedTrend },
            { label: 'Cumplimiento SLA', value: dashboardSlaCompliancePct === null ? 'N/D' : `${dashboardSlaCompliancePct}%`, trend: dashboardSlaComplianceTrend },
          ].map((metric) => (
            <div key={metric.label} className="min-w-0">
              <p className={KICKER}>{metric.label}</p>
              <p className="mt-2 text-3xl font-semibold tabular-nums text-text">{metric.value}</p>
              <p className={`mt-2 text-xs font-medium ${metric.trend.toneClass}`}>{metric.trend.label}</p>
            </div>
          ))}
        </div>
      </Panel>

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-3">
        <DashboardPanel
          className="lg:col-span-2"
          kicker={`Actividad reciente | ${dashboardWindow.label}`}
          title="Últimos tickets del período"
          action={
            <Button
              size="bare"
              onClick={() => setView('tickets')}
              className="rounded-(--radius-control) border border-border px-5 py-2 text-xs font-medium text-text-muted hover:bg-surface-hover"
            >
              Ver todo
            </Button>
          }
        >
          <div className="space-y-3">
            {dashboardRecentTickets.map((ticket) => (
              <Button
                variant="plain"
                size="bare"
                key={`recent-${ticket.id}`}
                onClick={() => {
                  setView('tickets');
                  setSearchTerm(ticket.activoTag);
                }}
                className="dashboard-press w-full flex-col items-stretch justify-start rounded-(--radius-control) border border-border p-4 text-left transition-colors hover:border-border-strong hover:bg-surface-hover"
              >
                <div className="mb-2 flex flex-wrap items-center gap-2">
                  <Badge variant={ticket.prioridad}>{ticket.prioridad}</Badge>
                  <Badge variant={ticket.estado}>{ticket.estado}</Badge>
                  <Badge variant={normalizeTicketAttentionType(ticket.atencionTipo) || 'sin definir'}>
                    {formatTicketAttentionType(ticket.atencionTipo)}
                  </Badge>
                  {ticketRequiresTravel(ticket) && (
                    <Badge variant="traslado">Traslado</Badge>
                  )}
                  <Badge variant={getSlaStatus(ticket).label}>{getSlaStatus(ticket).label}</Badge>
                  <span className={KICKER}>#{ticket.id}</span>
                </div>
                <p className="text-sm font-semibold text-text">{ticket.activoTag} | {ticket.descripcion}</p>
                <p className={`mt-2 ${KICKER}`}>
                  Asignado: {ticket.asignadoA || 'Sin asignar'} | Creado: {formatDateTime(ticket.fechaCreacion || ticket.fecha)}
                </p>
              </Button>
            ))}
            {dashboardRecentTickets.length === 0 && (
              <EmptyState icon={<Inbox size={20} />} title="Sin tickets" description="No hay tickets en el período seleccionado." />
            )}
          </div>
        </DashboardPanel>

        <div className="space-y-6">
          <DashboardPanel kicker="Carga operativa" title="Tickets por técnico">
            <div className="space-y-3">
              {dashboardTopOwners.map(([owner, count]) => (
                <div key={`owner-${owner}`} className="rounded-(--radius-control) border border-border bg-surface-sunken px-4 py-3">
                  <BarRow label={owner} count={count} max={dashboardOwnerMax} tone="brand" />
                </div>
              ))}
              {dashboardTopOwners.length === 0 && (
                <div className="rounded-(--radius-control) border border-border bg-surface-sunken px-4 py-3 text-xs font-medium text-text-subtle">
                  Sin tickets asignados.
                </div>
              )}
              <Button
                variant="plain"
                size="bare"
                onClick={() => applyTicketFocus('SIN_ASIGNAR')}
                className="w-full rounded-(--radius-control) border border-border bg-warning-soft px-4 py-3 text-left text-xs font-medium text-warning"
              >
                Sin asignar: {dashboardUnassignedCount}
              </Button>
              <Button
                variant="plain"
                size="bare"
                onClick={() => applyTicketFocus('EN_PROCESO')}
                className="w-full rounded-(--radius-control) border border-border bg-info-soft px-4 py-3 text-left text-xs font-medium text-info"
              >
                En proceso: {dashboardInProcessCount}
              </Button>
            </div>
          </DashboardPanel>

          <DashboardPanel kicker="Riesgos inventario" title="Atención prioritaria">
            <div className="space-y-3">
              {risks.map((risk) => (
                <Button
                  key={risk.focus}
                  variant="plain"
                  size="bare"
                  onClick={() => {
                    setView('inventory');
                    applyInventoryFocus(risk.focus);
                  }}
                  className="dashboard-press w-full flex-col items-stretch gap-1 rounded-(--radius-control) border border-border px-4 py-3 text-left hover:bg-surface-hover"
                >
                  <p className={KICKER}>{risk.label}</p>
                  <p className={`text-xl font-semibold tabular-nums ${risk.tone}`}>{risk.value}</p>
                </Button>
              ))}
            </div>
          </DashboardPanel>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-2">
        <DashboardPanel kicker="Distribución de tickets" title={`Estado y sucursal (${dashboardWindow.label})`}>
          <div className="space-y-6">
            <div className="space-y-3">
              <p className={KICKER}>Por estado</p>
              {dashboardStateBars.map((item) => (
                <BarRow key={`state-${item.label}`} label={item.label} count={item.count} max={dashboardStateMax} tone="neutral" />
              ))}
            </div>
            <div className="space-y-3">
              <p className={KICKER}>Por sucursal</p>
              {dashboardBranchBars.map((item) => (
                <BarRow key={`branch-${item.label}`} label={item.label} count={item.count} max={dashboardBranchMax} tone="neutral" />
              ))}
              {dashboardBranchBars.length === 0 && (
                <EmptyState icon={<Inbox size={20} />} title="Sin tickets" description="No hay tickets en el período." />
              )}
            </div>
          </div>
        </DashboardPanel>

        <DashboardPanel kicker="SLA y antigüedad" title={`Cumplimiento y antigüedad (${dashboardWindow.label})`}>
          <div className="space-y-6">
            <div className="space-y-3 rounded-(--radius-control) border border-border bg-surface-sunken p-4">
              <div className="flex items-center justify-between">
                <p className="text-xs font-medium text-text-muted">SLA cumplido</p>
                <p className="text-xl font-semibold tabular-nums text-ok">{slaPct === null ? 'N/D' : `${slaPct}%`}</p>
              </div>
              <ProgressBar value={slaPct ?? 0} tone="ok" />
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-medium text-text-subtle">
                <span>Cumplidos: {dashboardSlaCompliantCount}</span>
                <span>Incumplidos: {dashboardSlaTotalCount - dashboardSlaCompliantCount}</span>
                <span>Evaluables: {dashboardSlaTotalCount}</span>
              </div>
            </div>
            <div className="space-y-3">
              <p className={KICKER}>Antigüedad de tickets abiertos</p>
              {dashboardAgingBars.map((item) => (
                <BarRow key={`aging-${item.label}`} label={item.label} count={item.count} max={dashboardAgingMax} tone="critical" />
              ))}
            </div>
          </div>
        </DashboardPanel>
      </div>
    </div>
  );
};
export default DashboardView;
