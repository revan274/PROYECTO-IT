import React from 'react';
import { ArrowRight, ChevronRight, Clock3, Inbox, TriangleAlert, UserRoundX } from 'lucide-react';
import type { ReactNode } from 'react';
import type { Activo, DashboardRange, Insumo, InventoryRiskFilter, TicketItem, ViewType } from '../../types/app';
import { DASHBOARD_RANGES } from '../../constants/app';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { EmptyState } from '../ui/EmptyState';
import { FilterChip } from '../ui/FilterChip';
import { PageHeading } from '../ui/PageHeading';
import { Panel } from '../ui/Panel';
import { panelSkin } from '../ui/panelSkin';
import { ProgressBar } from '../ui/ProgressBar';
import type { ProgressBarTone } from '../ui/ProgressBar';
import { getSupplyHealthStatus } from '../../utils/appHelpers';
import { formatTicketAttentionType, getSlaStatus, ticketRequiresTravel } from '../../utils/tickets';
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
  dashboardPriorityTickets: TicketItem[];
  dashboardNow: number;
  onOpenTicket: (ticketId: number) => void;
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
  description?: ReactNode;
  className?: string;
  children: ReactNode;
}

function DashboardPanel({ kicker, title, action, description, className = '', children }: DashboardPanelProps) {
  const titleId = React.useId();
  return (
    <Panel aria-labelledby={titleId} className={`min-w-0 p-4 sm:p-6 ${className}`}>
      <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <p className={KICKER}>{kicker}</p>
          <h3 id={titleId} className="[overflow-wrap:anywhere] text-lg font-semibold text-text">
            {title}
          </h3>
          {description && <p className="mt-2 text-sm text-text-muted">{description}</p>}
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
      <div className="flex items-start justify-between gap-3 text-sm text-text-muted">
        <span className="min-w-0 [overflow-wrap:anywhere]">{label}</span>
        <span className="shrink-0 tabular-nums">{count}</span>
      </div>
      <ProgressBar value={count} max={max} tone={tone} aria-label={label} />
    </div>
  );
}

function DashboardTicketCard({ ticket, now, onOpen }: { ticket: TicketItem; now: number; onOpen: () => void }) {
  const sla = getSlaStatus(ticket, now);
  return (
    <Button
      size="md"
      onClick={onOpen}
      className="w-full min-w-0 flex-col items-stretch gap-3 text-left [overflow-wrap:anywhere]"
    >
      <div className="flex flex-wrap items-center gap-2">
        <Badge variant={ticket.prioridad}>{ticket.prioridad}</Badge>
        <Badge variant={sla.label}>{sla.label}</Badge>
        <Badge variant={ticket.estado}>{ticket.estado}</Badge>
      </div>
      <p className="text-base font-semibold text-text">
        {ticket.activoTag || 'Solicitud de servicio'} · {ticket.descripcion}
      </p>
      <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-text-muted">
        <span>Asignado: {ticket.asignadoA || 'Sin asignar'}</span>
        <span>
          Atención: {formatTicketAttentionType(ticket.atencionTipo)}
          {ticketRequiresTravel(ticket) ? ' · Traslado' : ''}
        </span>
      </div>
      <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-text-subtle">
        <span>Creado: {formatDateTime(ticket.fechaCreacion || ticket.fecha)}</span>
        <span>Límite: {formatDateTime(ticket.fechaLimite)}</span>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-text-muted">
        <span>Ver ticket #{ticket.id}</span>
        <ChevronRight size={16} aria-hidden="true" className="shrink-0" />
      </div>
    </Button>
  );
}

function trendTone(value: string) {
  if (value === 'text-green-500') return 'text-ok';
  if (value === 'text-red-500') return 'text-critical';
  if (value === 'text-slate-400') return 'text-text-subtle';
  return value;
}
export const DashboardView: React.FC<DashboardViewProps> = ({
  dashboardWindow,
  dashboardBacklogTickets,
  dashboardPriorityTickets,
  dashboardNow,
  onOpenTicket,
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
    {
      key: 'criticos',
      label: 'Críticos',
      value: dashboardBacklogCriticalTickets.length,
      note: 'Revisar impacto y atención',
      icon: TriangleAlert,
      tone: 'text-critical',
      focus: 'CRITICA' as const,
    },
    {
      key: 'sla',
      label: 'SLA vencido',
      value: dashboardBacklogSlaExpiredCount,
      note: 'Revisar compromisos vencidos',
      icon: Clock3,
      tone: 'text-critical',
      focus: 'SLA' as const,
    },
    {
      key: 'sin-asignar',
      label: 'Sin asignar',
      value: dashboardUnassignedCount,
      note: 'Definir quién lo atiende',
      icon: UserRoundX,
      tone: 'text-warning',
      focus: 'SIN_ASIGNAR' as const,
    },
    {
      key: 'abiertos',
      label: 'Tickets abiertos',
      value: dashboardBacklogTickets.length,
      note: 'Todos los pendientes',
      icon: Inbox,
      tone: 'text-text',
      focus: 'ABIERTOS' as const,
    },
  ];
  const risks = [
    { label: 'Sin responsable', value: activosSinResponsable, tone: 'text-critical', focus: 'SIN_RESP' as const },
    { label: 'Vida útil alta', value: activosVidaAlta, tone: 'text-warning', focus: 'VIDA_ALTA' as const },
    {
      label: 'Duplicados de red',
      value: effectiveRiskSummary.duplicateIpCount + effectiveRiskSummary.duplicateMacCount,
      tone: 'text-text',
      focus: 'DUP_RED' as const,
    },
  ];

  return (
    <section aria-label="Dashboard de Mesa IT" className="min-w-0 space-y-6 sm:space-y-8">
      <Panel variant="glass" className="flex flex-col gap-4 p-4 sm:p-6 lg:flex-row lg:items-center lg:justify-between">
        <div className="min-w-0">
          <PageHeading eyebrow="Operación actual · todos los períodos" title="Prioridades de atención" />
          <p className="mt-2 text-sm text-text-muted">
            {dashboardBacklogTickets.length}{' '}
            {dashboardBacklogTickets.length === 1 ? 'ticket pendiente' : 'tickets pendientes'},{' '}
            {dashboardBacklogCriticalTickets.length}{' '}
            {dashboardBacklogCriticalTickets.length === 1 ? 'crítico' : 'críticos'} y {dashboardUnassignedCount} sin
            asignar
          </p>
          <p className="mt-2 text-xs text-text-subtle">
            Un ticket puede ser crítico, estar vencido y sin asignar a la vez.
          </p>
        </div>
        <Button variant="primary" size="md" className="shrink-0" onClick={() => applyTicketFocus('ABIERTOS')}>
          Ir a pendientes <ArrowRight size={16} aria-hidden="true" />
        </Button>
      </Panel>

      <div
        role="group"
        aria-label="Indicadores del sistema"
        className="grid min-w-0 grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4"
      >
        {tiles.map((tile) => (
          <Button
            key={tile.key}
            variant="plain"
            size="bare"
            onClick={() => applyTicketFocus(tile.focus)}
            className={`${panelSkin.solid} min-w-0 w-full flex-col items-stretch justify-start gap-2 p-4 text-left sm:p-5 hover:border-border-strong`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className={KICKER}>{tile.label}</span>
              <tile.icon size={18} aria-hidden="true" className={tile.value > 0 ? tile.tone : 'text-text-subtle'} />
            </div>
            <p className={`text-3xl font-semibold tabular-nums ${tile.value > 0 ? tile.tone : 'text-text'}`}>
              {tile.value}
            </p>
            <p className="text-xs text-text-subtle">{tile.note}</p>
          </Button>
        ))}
      </div>

      <div className="grid min-w-0 gap-6 xl:grid-cols-3">
        <DashboardPanel
          className="xl:col-span-2"
          kicker="Pendientes de todos los períodos"
          title="Atender primero"
          description="Primero críticos; después SLA vencido y sin asignar. A igual condición, prioridad, límite más cercano y antigüedad."
          action={<Button onClick={() => applyTicketFocus('ABIERTOS')}>Ver pendientes</Button>}
        >
          <p className="mb-4 text-sm text-text-muted">
            {dashboardPriorityTickets.length} de {dashboardBacklogTickets.length} pendientes visibles en esta lista.
          </p>
          <div className="space-y-3">
            {dashboardPriorityTickets.map((ticket) => (
              <DashboardTicketCard
                key={ticket.id}
                ticket={ticket}
                now={dashboardNow}
                onOpen={() => onOpenTicket(ticket.id)}
              />
            ))}
            {dashboardPriorityTickets.length === 0 && (
              <EmptyState
                icon={<Inbox size={20} aria-hidden="true" />}
                title="Sin tickets pendientes"
                description="Los tickets abiertos que puedas consultar aparecerán aquí."
                action={<Button onClick={() => applyTicketFocus('ABIERTOS')}>Ver tickets</Button>}
              />
            )}
          </div>
        </DashboardPanel>
        <div className="min-w-0 space-y-6">
          <DashboardPanel kicker="Pendientes de todos los períodos" title="Carga por responsable">
            <div className="space-y-3">
              {dashboardTopOwners.map(([owner, count]) => (
                <div
                  key={`owner-${owner}`}
                  className="rounded-(--radius-control) border border-border bg-surface-sunken px-4 py-3"
                >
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
          <DashboardPanel kicker="Pendientes de todos los períodos" title="Antigüedad de pendientes">
            <div className="space-y-3">
              {dashboardAgingBars.map((item) => (
                <BarRow
                  key={item.label}
                  label={item.label}
                  count={item.count}
                  max={dashboardAgingMax}
                  tone="critical"
                />
              ))}
            </div>
          </DashboardPanel>
        </div>
      </div>

      <div className="grid min-w-0 gap-6 xl:grid-cols-3">
        <DashboardPanel kicker="Situación actual" title="Activos e insumos" className="xl:col-span-2">
          <div className="flex min-w-0 flex-col gap-6 sm:flex-row sm:items-center">
            <div className="grid min-w-0 flex-1 gap-3 sm:grid-cols-2" role="group" aria-label="Recursos del sistema">
              <Button
                className="min-w-0 flex-col items-start gap-2 p-4 text-left"
                size="md"
                onClick={() => setView('supplies')}
              >
                <span className={KICKER}>Stock bajo</span>
                <span
                  className={`text-3xl font-semibold tabular-nums ${stockLowCount > 0 ? 'text-warning' : 'text-text'}`}
                >
                  {stockLowCount}
                </span>
              </Button>
              <Button
                className="min-w-0 flex-col items-start gap-2 p-4 text-left"
                size="md"
                onClick={() => setView('inventory')}
              >
                <span className={KICKER}>Activos</span>
                <span className="text-3xl font-semibold tabular-nums text-text">{activos.length}</span>
              </Button>
            </div>
            <div className="flex shrink-0 flex-col items-center gap-3">
              {activos.length > 0 ? (
                <>
                  <div className="relative size-32 shrink-0 self-center">
                    <svg
                      viewBox="0 0 120 120"
                      role="img"
                      aria-label={`Salud IT: ${health} %`}
                      className={`size-full -rotate-90 ${healthTone(health)}`}
                    >
                      <circle
                        cx="60"
                        cy="60"
                        r="52"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="7"
                        className="text-border"
                      />
                      <circle
                        cx="60"
                        cy="60"
                        r="52"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="7"
                        strokeLinecap="round"
                        pathLength="100"
                        strokeDasharray={`${health} 100`}
                      />
                    </svg>
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center"
                    >
                      <p className={`text-3xl font-semibold tabular-nums ${healthTone(health)}`}>{health}%</p>
                      <p className="text-xs text-text-subtle">Salud IT</p>
                    </div>
                  </div>

                  <p className="max-w-48 text-center text-xs text-text-subtle">
                    Salud IT: porcentaje de activos operativos.
                  </p>
                </>
              ) : (
                <p className="text-sm text-text-muted">Sin activos para evaluar Salud IT.</p>
              )}
            </div>
          </div>
        </DashboardPanel>
        <DashboardPanel kicker="Activos · situación actual" title="Riesgos de inventario">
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
                <p className={`text-xl font-semibold tabular-nums ${risk.value > 0 ? risk.tone : 'text-text'}`}>
                  {risk.value}
                </p>
              </Button>
            ))}
          </div>
        </DashboardPanel>
      </div>

      <Panel className="space-y-4 p-4 sm:p-6" aria-labelledby="period-metrics-title">
        <div>
          <p className={KICKER}>Métricas del período</p>
          <h3 id="period-metrics-title" className="text-lg font-semibold text-text">
            Actividad histórica · {dashboardWindow.label}
          </h3>
        </div>
        <p className="text-sm text-text-muted">
          Este período cambia las métricas y los tickets recientes de abajo. Los pendientes de arriba incluyen todos los
          períodos.
        </p>
        <div role="group" aria-label="Período de actividad histórica" className="flex flex-wrap gap-2">
          {DASHBOARD_RANGES.map((range) => (
            <FilterChip
              key={range.value}
              tone="brand"
              active={dashboardRange === range.value}
              onClick={() => setDashboardRange(range.value)}
            >
              {range.label}
            </FilterChip>
          ))}
        </div>
        <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
          {[
            { label: 'Creados', value: dashboardCreatedCount, trend: dashboardCreatedTrend },
            { label: 'Resueltos', value: dashboardResolvedCount, trend: dashboardResolvedTrend },
            { label: 'Cerrados', value: dashboardClosedCount, trend: dashboardClosedTrend },
            {
              label: 'Cumplimiento SLA',
              value: dashboardSlaCompliancePct === null ? 'N/D' : `${dashboardSlaCompliancePct}%`,
              trend: dashboardSlaComplianceTrend,
            },
          ].map((metric) => (
            <div key={metric.label} className="min-w-0">
              <p className={KICKER}>{metric.label}</p>
              <p className="mt-2 text-3xl font-semibold tabular-nums text-text">{metric.value}</p>
              <p className={`mt-2 text-xs font-medium ${trendTone(metric.trend.toneClass)}`}>{metric.trend.label}</p>
            </div>
          ))}
        </div>
      </Panel>

      <div className="grid min-w-0 gap-6 lg:grid-cols-3">
        <DashboardPanel
          className="lg:col-span-2"
          kicker={`Actividad reciente | ${dashboardWindow.label}`}
          title="Últimos tickets del período"
          action={
            <Button size="sm" onClick={() => setView('tickets')}>
              Ver todo
            </Button>
          }
        >
          <div className="space-y-3">
            {dashboardRecentTickets.map((ticket) => (
              <DashboardTicketCard
                key={ticket.id}
                ticket={ticket}
                now={dashboardNow}
                onOpen={() => onOpenTicket(ticket.id)}
              />
            ))}
            {dashboardRecentTickets.length === 0 && (
              <EmptyState
                icon={<Inbox size={20} aria-hidden="true" />}
                title="Sin tickets"
                description="No hay tickets en el período seleccionado."
              />
            )}
          </div>
        </DashboardPanel>
        <DashboardPanel
          kicker="Tickets resueltos · período seleccionado"
          title={`Cumplimiento SLA (${dashboardWindow.label})`}
        >
          <div className="space-y-6">
            <div className="space-y-3 rounded-(--radius-control) border border-border bg-surface-sunken p-4">
              <div className="flex items-center justify-between">
                <p className="text-xs font-medium text-text-muted">SLA cumplido</p>
                <p className="text-xl font-semibold tabular-nums text-ok">{slaPct === null ? 'N/D' : `${slaPct}%`}</p>
              </div>
              {slaPct !== null && <ProgressBar value={slaPct} tone="ok" aria-label="Porcentaje de SLA cumplido" />}
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-medium text-text-subtle">
                <span>Cumplidos: {dashboardSlaCompliantCount}</span>
                <span>Incumplidos: {dashboardSlaTotalCount - dashboardSlaCompliantCount}</span>
                <span>Evaluables: {dashboardSlaTotalCount}</span>
              </div>
            </div>
          </div>
        </DashboardPanel>
      </div>
      <DashboardPanel kicker="Distribución de tickets" title={`Estado y sucursal (${dashboardWindow.label})`}>
        <div className="space-y-6">
          <div className="space-y-3">
            <p className={KICKER}>Por estado</p>
            {dashboardStateBars.map((item) => (
              <BarRow
                key={`state-${item.label}`}
                label={item.label}
                count={item.count}
                max={dashboardStateMax}
                tone="neutral"
              />
            ))}
          </div>
          <div className="space-y-3">
            <p className={KICKER}>Por sucursal</p>
            {dashboardBranchBars.map((item) => (
              <BarRow
                key={`branch-${item.label}`}
                label={item.label}
                count={item.count}
                max={dashboardBranchMax}
                tone="neutral"
              />
            ))}
            {dashboardBranchBars.length === 0 && (
              <EmptyState icon={<Inbox size={20} />} title="Sin tickets" description="No hay tickets en el período." />
            )}
          </div>
        </div>
      </DashboardPanel>
    </section>
  );
};
export default DashboardView;
