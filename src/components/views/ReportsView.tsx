import React, { useState } from 'react';
import { BarChart3, Bookmark, Inbox } from 'lucide-react';
import { Button } from '../ui/Button';
import { EmptyState } from '../ui/EmptyState';
import { trendTone } from '../ui/trendSkin';
import { ProgressBar } from '../ui/ProgressBar';
import { Field } from '../ui/Field';
import { Input } from '../ui/Input';
import { Select } from '../ui/Select';
import type {
  PrioridadTicket,
  ReportAttentionFilter,
  ReportFilterPreset,
  ReportPriorityFilter,
  ReportStateFilter,
  TicketAttentionType,
  TicketEstado,
  TravelDestinationRule,
} from '../../types/app';

type Trend = {
  label: string;
  toneClass: string;
};

type CountBarItem = {
  label: string;
  count: number;
};

type BranchBarItem = CountBarItem & {
  code: string;
};

type LifecycleTrendItem = {
  key: string | number;
  label: string;
  created: number;
  closed: number;
};

type AuditModuleBarItem = {
  module: string;
  label: string;
  count: number;
};

type IncidentCauseBarItem = {
  key: string;
  area: string;
  cause: string;
  count: number;
};

type InventorySnapshot = {
  totalActivos: number;
  activosEnFalla: number;
  sinResponsable: number;
};

type SupplySnapshot = {
  total: number;
  agotados: number;
  bajoMinimo: number;
};

interface ReportsViewProps {
  openReportExecutivePresentation: () => void;
  exportReportExcel: () => void;
  exportReportCsv: () => void;
  exportReportPdf: () => void;
  reportDateFrom: string;
  setReportDateFrom: React.Dispatch<React.SetStateAction<string>>;
  reportDateTo: string;
  setReportDateTo: React.Dispatch<React.SetStateAction<string>>;
  reportBranchFilter: string;
  setReportBranchFilter: React.Dispatch<React.SetStateAction<string>>;
  reportBranchOptions: readonly string[];
  formatTicketBranchFromCatalog: (value?: string) => string;
  reportAreaFilter: string;
  setReportAreaFilter: React.Dispatch<React.SetStateAction<string>>;
  reportAreaOptions: readonly string[];
  reportStateFilter: ReportStateFilter;
  setReportStateFilter: React.Dispatch<React.SetStateAction<ReportStateFilter>>;
  ticketStates: readonly TicketEstado[];
  reportPriorityFilter: ReportPriorityFilter;
  setReportPriorityFilter: React.Dispatch<React.SetStateAction<ReportPriorityFilter>>;
  reportAttentionFilter: ReportAttentionFilter;
  setReportAttentionFilter: React.Dispatch<React.SetStateAction<ReportAttentionFilter>>;
  ticketAttentionTypes: readonly TicketAttentionType[];
  formatTicketAttentionType: (value: unknown) => string;
  reportTechnicianFilter: string;
  setReportTechnicianFilter: React.Dispatch<React.SetStateAction<string>>;
  reportTechnicianOptions: readonly string[];
  resetReportFilters: () => void;
  reportPresetName: string;
  setReportPresetName: React.Dispatch<React.SetStateAction<string>>;
  saveCurrentReportFilterPreset: () => void;
  reportFilterPresets: readonly ReportFilterPreset[];
  applyReportFilterPreset: (preset: ReportFilterPreset) => void;
  deleteReportFilterPreset: (preset: ReportFilterPreset) => void;
  openTravelMovementSheet: () => void;
  printTravelMovementSheet: () => void;
  travelReportMonth: string;
  setTravelReportMonth: React.Dispatch<React.SetStateAction<string>>;
  travelReportTechnician: string;
  setTravelReportTechnician: React.Dispatch<React.SetStateAction<string>>;
  travelTechnicianOptions: readonly string[];
  travelReportName: string;
  setTravelReportName: React.Dispatch<React.SetStateAction<string>>;
  travelReportDepartment: string;
  setTravelReportDepartment: React.Dispatch<React.SetStateAction<string>>;
  travelReportFuelEfficiency: string;
  setTravelReportFuelEfficiency: React.Dispatch<React.SetStateAction<string>>;
  travelReportAuthorizer: string;
  setTravelReportAuthorizer: React.Dispatch<React.SetStateAction<string>>;
  travelReportFinance: string;
  setTravelReportFinance: React.Dispatch<React.SetStateAction<string>>;
  travelDestinationRules: readonly TravelDestinationRule[];
  travelSuggestedTripsByCode: ReadonlyMap<string, number>;
  travelMonthLabel: string;
  effectiveTravelReporterName: string;
  travelTotalTrips: number;
  travelTotalKms: number;
  formatTravelNumber: (value: number) => string;
  travelFuelEfficiencyValue: number;
  travelFuelLiters: number;
  reportTicketsCount: number;
  hasReportComparison: boolean;
  reportTicketsTrend: Trend;
  reportOpenCount: number;
  reportOpenTrend: Trend;
  reportClosedCount: number;
  reportSlaCompliancePct: number | null;
  reportSlaCompliantCount: number;
  reportSlaTotalCount: number;
  reportSlaComplianceTrend: Trend;
  reportSlaExpiredCount: number;
  reportAvgFirstResponseHours: number | null;
  reportMedianFirstResponseHours: number | null;
  reportP90FirstResponseHours: number | null;
  reportFirstResponseMedianTrend: Trend;
  reportAvgResolutionHours: number | null;
  reportMedianResolutionHours: number | null;
  reportP90ResolutionHours: number | null;
  reportMttrMedianTrend: Trend;
  reportTrendMode: 'DIARIA' | 'SEMANAL';
  reportCreatedInPeriodCount: number;
  reportClosedInPeriodCount: number;
  reportLifecycleTrend: readonly LifecycleTrendItem[];
  reportLifecycleTrendMax: number;
  reportStateBars: readonly CountBarItem[];
  applyReportDrillDown: (filters: {
    estado?: TicketEstado;
    prioridad?: PrioridadTicket;
    sucursalCode?: string;
    area?: string;
    asignadoA?: string;
  }) => void;
  reportStateMax: number;
  reportBranchBars: readonly BranchBarItem[];
  reportBranchMax: number;
  reportAreaBars: readonly CountBarItem[];
  reportAreaMax: number;
  reportTechBars: readonly CountBarItem[];
  reportTechMax: number;
  reportAuditModuleBars: readonly AuditModuleBarItem[];
  reportAuditMax: number;
  reportAuditRowsCount: number;
  reportAuditTotalCount: number;
  reportIncidentCauseBars: readonly IncidentCauseBarItem[];
  applyReportIncidentCauseDrillDown: (area: string, cause: string) => void;
  reportIncidentCauseMax: number;
  reportTravelCount: number;
  reportAttentionBars: readonly CountBarItem[];
  reportAttentionMax: number;
  reportInventorySnapshot: InventorySnapshot;
  reportSupplySnapshot: SupplySnapshot;
}

const CARD = 'bg-surface border border-border rounded-(--radius-card) shadow-(--shadow-card)';

function DistBar({ count, max, className, label }: { count: number; max: number; className?: string; label: string }) {
  return <ProgressBar aria-label={label} value={count} max={max} tone="neutral" className={className} />;
}

export function ReportsView({
  openReportExecutivePresentation,
  exportReportExcel,
  exportReportCsv,
  exportReportPdf,
  reportDateFrom,
  setReportDateFrom,
  reportDateTo,
  setReportDateTo,
  reportBranchFilter,
  setReportBranchFilter,
  reportBranchOptions,
  formatTicketBranchFromCatalog,
  reportAreaFilter,
  setReportAreaFilter,
  reportAreaOptions,
  reportStateFilter,
  setReportStateFilter,
  ticketStates,
  reportPriorityFilter,
  setReportPriorityFilter,
  reportAttentionFilter,
  setReportAttentionFilter,
  ticketAttentionTypes,
  formatTicketAttentionType,
  reportTechnicianFilter,
  setReportTechnicianFilter,
  reportTechnicianOptions,
  resetReportFilters,
  reportPresetName,
  setReportPresetName,
  saveCurrentReportFilterPreset,
  reportFilterPresets,
  applyReportFilterPreset,
  deleteReportFilterPreset,
  openTravelMovementSheet,
  printTravelMovementSheet,
  travelReportMonth,
  setTravelReportMonth,
  travelReportTechnician,
  setTravelReportTechnician,
  travelTechnicianOptions,
  travelReportName,
  setTravelReportName,
  travelReportDepartment,
  setTravelReportDepartment,
  travelReportFuelEfficiency,
  setTravelReportFuelEfficiency,
  travelReportAuthorizer,
  setTravelReportAuthorizer,
  travelReportFinance,
  setTravelReportFinance,
  travelDestinationRules,
  travelSuggestedTripsByCode,
  travelMonthLabel,
  effectiveTravelReporterName,
  travelTotalTrips,
  travelTotalKms,
  formatTravelNumber,
  travelFuelEfficiencyValue,
  travelFuelLiters,
  reportTicketsCount,
  hasReportComparison,
  reportTicketsTrend,
  reportOpenCount,
  reportOpenTrend,
  reportClosedCount,
  reportSlaCompliancePct,
  reportSlaCompliantCount,
  reportSlaTotalCount,
  reportSlaComplianceTrend,
  reportSlaExpiredCount,
  reportAvgFirstResponseHours,
  reportMedianFirstResponseHours,
  reportP90FirstResponseHours,
  reportFirstResponseMedianTrend,
  reportAvgResolutionHours,
  reportMedianResolutionHours,
  reportP90ResolutionHours,
  reportMttrMedianTrend,
  reportTrendMode,
  reportCreatedInPeriodCount,
  reportClosedInPeriodCount,
  reportLifecycleTrend,
  reportLifecycleTrendMax,
  reportStateBars,
  applyReportDrillDown,
  reportStateMax,
  reportBranchBars,
  reportBranchMax,
  reportAreaBars,
  reportAreaMax,
  reportTechBars,
  reportTechMax,
  reportAuditModuleBars,
  reportAuditMax,
  reportAuditRowsCount,
  reportAuditTotalCount,
  reportIncidentCauseBars,
  applyReportIncidentCauseDrillDown,
  reportIncidentCauseMax,
  reportTravelCount,
  reportAttentionBars,
  reportAttentionMax,
  reportInventorySnapshot,
  reportSupplySnapshot,
}: ReportsViewProps) {
  const [showMoreFilters, setShowMoreFilters] = useState(false);
  const hiddenActiveFilters = [
    reportAreaFilter !== 'TODAS',
    reportPriorityFilter !== 'TODAS',
    reportAttentionFilter !== 'TODAS',
    reportTechnicianFilter !== 'TODOS',
  ].filter(Boolean).length;

  return (
    <div className="space-y-6">
      <div className={`${CARD} overflow-hidden`}>
        <div className="p-4 sm:p-6 border-b border-border flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="min-w-0">
            <p className="text-xs font-medium tracking-wide text-text-subtle">Analítica operativa</p>
            <h3 className="break-words text-lg font-semibold text-text">Reportería ejecutiva</h3>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="primary" onClick={openReportExecutivePresentation}>
              Abrir presentación
            </Button>
            <Button variant="secondary" onClick={exportReportExcel}>
              Exportar Excel
            </Button>
            <Button variant="secondary" onClick={exportReportCsv}>
              Exportar CSV
            </Button>
            <Button variant="secondary" onClick={exportReportPdf}>
              Exportar PDF
            </Button>
          </div>
          <p className="text-xs text-text-muted" aria-live="polite">
            Exportando {reportTicketsCount} registros según los filtros de Reportería
          </p>
        </div>

        <div className="p-4 sm:p-6 space-y-4">
          {/* Con auto-fit cada filtro reclama el ancho que necesita y la fila se parte cuando toca. */}
          <div className="grid gap-3 [grid-template-columns:repeat(auto-fit,minmax(12rem,1fr))]">
            <Field htmlFor="filter-reportDateFrom" label="Fecha inicial del reporte" className="min-w-0 flex-1">
              <Input
                id="filter-reportDateFrom"
                type="date"
                value={reportDateFrom}
                onChange={(event) => setReportDateFrom(event.target.value)}
                variant="filter"
                className="w-full"
              />
            </Field>
            <Field htmlFor="filter-reportDateTo" label="Fecha final del reporte" className="min-w-0 flex-1">
              <Input
                id="filter-reportDateTo"
                type="date"
                value={reportDateTo}
                onChange={(event) => setReportDateTo(event.target.value)}
                variant="filter"
                className="w-full"
              />
            </Field>
            <Field htmlFor="filter-reportBranchFilter" label="Sucursal del reporte" className="min-w-0 flex-1">
              <Select
                id="filter-reportBranchFilter"
                value={reportBranchFilter}
                onChange={(event) => setReportBranchFilter(event.target.value)}
                variant="filter"
                className="w-full"
              >
                <option value="TODAS">Sucursal: todas</option>
                {reportBranchOptions.map((code) => (
                  <option key={`rep-branch-${code}`} value={code}>
                    {formatTicketBranchFromCatalog(code)}
                  </option>
                ))}
              </Select>
            </Field>
            <Field htmlFor="filter-reportStateFilter" label="Estado del ticket" className="min-w-0 flex-1">
              <Select
                id="filter-reportStateFilter"
                value={reportStateFilter}
                onChange={(event) => setReportStateFilter(event.target.value as ReportStateFilter)}
                variant="filter"
                className="w-full"
              >
                <option value="TODOS">Estado: todos</option>
                {ticketStates.map((state) => (
                  <option key={`rep-state-${state}`} value={state}>
                    {state}
                  </option>
                ))}
              </Select>
            </Field>
          </div>

          <div className="flex flex-wrap gap-2">
            <Button
              className="text-xs"
              aria-expanded={showMoreFilters}
              onClick={() => setShowMoreFilters((prev) => !prev)}
            >
              {showMoreFilters ? 'Menos filtros' : 'Más filtros'}
              {hiddenActiveFilters > 0 ? ` (${hiddenActiveFilters})` : ''}
            </Button>
            <Button className="text-xs" onClick={resetReportFilters}>
              Limpiar
            </Button>
          </div>

          {showMoreFilters && (
            <div className="space-y-4">
              <div className="grid gap-3 [grid-template-columns:repeat(auto-fit,minmax(12rem,1fr))]">
                <Field htmlFor="filter-reportAreaFilter" label="Área" className="min-w-0 flex-1">
                  <Select
                    id="filter-reportAreaFilter"
                    value={reportAreaFilter}
                    onChange={(event) => setReportAreaFilter(event.target.value)}
                    variant="filter"
                    className="w-full"
                  >
                    <option value="TODAS">Area: todas</option>
                    {reportAreaOptions.map((area) => (
                      <option key={`rep-area-${area}`} value={area}>
                        {area}
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field htmlFor="filter-reportPriorityFilter" label="Prioridad" className="min-w-0 flex-1">
                  <Select
                    id="filter-reportPriorityFilter"
                    value={reportPriorityFilter}
                    onChange={(event) => setReportPriorityFilter(event.target.value as ReportPriorityFilter)}
                    variant="filter"
                    className="w-full"
                  >
                    <option value="TODAS">Prioridad: todas</option>
                    <option value="MEDIA">Media</option>
                    <option value="ALTA">Alta</option>
                    <option value="CRITICA">Critica</option>
                  </Select>
                </Field>
                <Field htmlFor="filter-reportAttentionFilter" label="Tipo de atención" className="min-w-0 flex-1">
                  <Select
                    id="filter-reportAttentionFilter"
                    value={reportAttentionFilter}
                    onChange={(event) => setReportAttentionFilter(event.target.value as ReportAttentionFilter)}
                    variant="filter"
                    className="w-full"
                  >
                    <option value="TODAS">Atención: todas</option>
                    {ticketAttentionTypes.map((type) => (
                      <option key={`rep-attention-${type}`} value={type}>
                        {formatTicketAttentionType(type)}
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field htmlFor="filter-reportTechnicianFilter" label="Técnico del reporte" className="min-w-0 flex-1">
                  <Select
                    id="filter-reportTechnicianFilter"
                    value={reportTechnicianFilter}
                    onChange={(event) => setReportTechnicianFilter(event.target.value)}
                    variant="filter"
                    className="w-full"
                  >
                    <option value="TODOS">Técnico: todos</option>
                    <option value="SIN_ASIGNAR">Técnico: sin asignar</option>
                    {reportTechnicianOptions.map((name) => (
                      <option key={`rep-tech-${name}`} value={name}>
                        {name}
                      </option>
                    ))}
                  </Select>
                </Field>
              </div>

              <div className="flex flex-col lg:flex-row gap-3">
                <div className="flex-1 flex flex-col sm:flex-row gap-2">
                  <Field htmlFor="filter-reportPresetName" label="Nombre del preset" className="min-w-0 flex-1">
                    <Input
                      id="filter-reportPresetName"
                      type="text"
                      value={reportPresetName}
                      onChange={(event) => setReportPresetName(event.target.value)}
                      placeholder="Nombre del preset"
                      variant="filter"
                      className="w-full flex-1"
                    />
                  </Field>
                  <Button onClick={saveCurrentReportFilterPreset}>Guardar preset</Button>
                </div>
                <div className="text-xs text-text-subtle self-center tabular-nums">
                  Presets guardados: {reportFilterPresets.length}
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                {reportFilterPresets.map((preset) => (
                  <div
                    key={preset.id}
                    className="flex items-center rounded-(--radius-control) border border-border overflow-hidden bg-surface"
                  >
                    <Button
                      variant="plain"
                      size="bare"
                      onClick={() => applyReportFilterPreset(preset)}
                      className="px-3 py-2 text-xs font-medium text-text hover:bg-surface-hover"
                    >
                      {preset.name}
                    </Button>
                    <Button
                      variant="plain"
                      size="bare"
                      onClick={() => deleteReportFilterPreset(preset)}
                      className="px-3 py-2 text-xs font-medium text-critical border-l border-border hover:bg-critical-soft"
                    >
                      Eliminar
                    </Button>
                  </div>
                ))}
                {reportFilterPresets.length === 0 && (
                  <EmptyState
                    icon={<Bookmark size={20} />}
                    title="Sin presets"
                    description="No hay presets guardados para este usuario."
                  />
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      <div>
        <div className="mb-3 flex flex-col lg:flex-row lg:items-end lg:justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs font-medium tracking-wide text-text-subtle">Movilidad y combustible</p>
            <h3 className="break-words text-lg font-semibold text-text">Formato mensual de viajes IT</h3>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button onClick={openTravelMovementSheet}>Abrir formato</Button>
            <Button onClick={printTravelMovementSheet}>Imprimir formato</Button>
          </div>
        </div>
        <div className={`${CARD} p-4 sm:p-6 space-y-6`}>
          <div className="grid gap-3 [grid-template-columns:repeat(auto-fit,minmax(12rem,1fr))]">
            <Field htmlFor="filter-travelReportMonth" label="Mes de traslados" className="min-w-0 flex-1">
              <Input
                id="filter-travelReportMonth"
                type="month"
                value={travelReportMonth}
                onChange={(event) => setTravelReportMonth(event.target.value)}
                variant="filter"
                className="w-full"
              />
            </Field>
            <Field htmlFor="filter-travelReportTechnician" label="Técnico de traslados" className="min-w-0 flex-1">
              <Select
                id="filter-travelReportTechnician"
                value={travelReportTechnician}
                onChange={(event) => setTravelReportTechnician(event.target.value)}
                variant="filter"
                className="w-full"
              >
                <option value="TODOS">Técnico: todos</option>
                <option value="SIN_ASIGNAR">Técnico: sin asignar</option>
                {travelTechnicianOptions.map((name) => (
                  <option key={`travel-tech-${name}`} value={name}>
                    {name}
                  </option>
                ))}
              </Select>
            </Field>
            <Field htmlFor="filter-travelReportName" label="Nombre en formato" className="min-w-0 flex-1">
              <Input
                id="filter-travelReportName"
                type="text"
                value={travelReportName}
                onChange={(event) => setTravelReportName(event.target.value)}
                placeholder="Nombre en formato"
                variant="filter"
                className="w-full"
              />
            </Field>
            <Field htmlFor="filter-travelReportDepartment" label="Departamento" className="min-w-0 flex-1">
              <Input
                id="filter-travelReportDepartment"
                type="text"
                value={travelReportDepartment}
                onChange={(event) => setTravelReportDepartment(event.target.value.toUpperCase())}
                placeholder="Departamento"
                variant="filter"
                className="w-full"
              />
            </Field>
            <Field htmlFor="filter-travelReportFuelEfficiency" label="Rendimiento (km/l)" className="min-w-0 flex-1">
              <Input
                id="filter-travelReportFuelEfficiency"
                type="text"
                value={travelReportFuelEfficiency}
                onChange={(event) => setTravelReportFuelEfficiency(event.target.value)}
                placeholder="Rendimiento km/l"
                variant="filter"
                className="w-full"
              />
            </Field>
            <Field htmlFor="filter-travelReportAuthorizer" label="Autoriza" className="min-w-0 flex-1">
              <Input
                id="filter-travelReportAuthorizer"
                type="text"
                value={travelReportAuthorizer}
                onChange={(event) => setTravelReportAuthorizer(event.target.value.toUpperCase())}
                placeholder="Autoriza"
                variant="filter"
                className="w-full"
              />
            </Field>
            <Field htmlFor="filter-travelReportFinance" label="Finanzas" className="min-w-0 flex-1">
              <Input
                id="filter-travelReportFinance"
                type="text"
                value={travelReportFinance}
                onChange={(event) => setTravelReportFinance(event.target.value.toUpperCase())}
                placeholder="Finanzas"
                variant="filter"
                className="w-full"
              />
            </Field>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="rounded-(--radius-control) border border-border bg-surface-sunken p-4 space-y-3">
              <p className="text-xs font-medium tracking-wide text-text-subtle">Tabla de rutas / kms base</p>
              <div className="space-y-2">
                {travelDestinationRules.map((row) => (
                  <div
                    key={`travel-kms-${row.code}`}
                    className="grid grid-cols-1 gap-2 rounded-(--radius-control) border border-border bg-surface p-3 sm:grid-cols-[42px_minmax(0,1fr)_88px_76px] sm:items-center"
                  >
                    <div className="text-xs font-medium text-text-subtle text-center tabular-nums">#{row.index}</div>
                    <div className="text-xs font-medium text-text">{row.label}</div>
                    <div className="px-3 py-2 text-xs font-medium text-text text-center tabular-nums">{row.kms} km</div>
                    <div className="text-xs text-text-subtle text-left sm:text-right tabular-nums">
                      {travelSuggestedTripsByCode.get(row.code) || 0} viajes
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-(--radius-control) border border-border bg-surface-sunken p-4 space-y-3">
              <p className="text-xs font-medium tracking-wide text-text-subtle">Resumen del formato</p>
              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-(--radius-control) bg-surface border border-border px-4 py-3">
                  <p className="text-xs font-medium tracking-wide text-text-subtle">Mes</p>
                  <p className="text-sm font-semibold text-text">{travelMonthLabel}</p>
                </div>
                <div className="rounded-(--radius-control) bg-surface border border-border px-4 py-3">
                  <p className="text-xs font-medium tracking-wide text-text-subtle">Reporta</p>
                  <p className="text-sm font-semibold text-text">{effectiveTravelReporterName}</p>
                </div>
                <div className="rounded-(--radius-control) bg-surface border border-border px-4 py-3">
                  <p className="text-xs font-medium tracking-wide text-text-subtle">Total viajes</p>
                  <p className="text-xl font-semibold tabular-nums text-text">{travelTotalTrips}</p>
                </div>
                <div className="rounded-(--radius-control) bg-surface border border-border px-4 py-3">
                  <p className="text-xs font-medium tracking-wide text-text-subtle">Total kms</p>
                  <p className="text-xl font-semibold tabular-nums text-text">{formatTravelNumber(travelTotalKms)}</p>
                </div>
                <div className="rounded-(--radius-control) bg-surface border border-border px-4 py-3">
                  <p className="text-xs font-medium tracking-wide text-text-subtle">Rendimiento</p>
                  <p className="text-sm font-semibold tabular-nums text-text">{travelFuelEfficiencyValue} km/l</p>
                </div>
                <div className="rounded-(--radius-control) bg-surface border border-border px-4 py-3">
                  <p className="text-xs font-medium tracking-wide text-text-subtle">Litros</p>
                  <p className="text-xl font-semibold tabular-nums text-text">
                    {travelFuelEfficiencyValue > 0 ? travelFuelLiters.toFixed(1) : 'N/D'}
                  </p>
                </div>
              </div>
              <p className="text-xs text-text-subtle">
                El formato toma tickets del mes seleccionado y respeta filtros de sucursal, área, estado y prioridad.
              </p>
            </div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6 gap-4">
        <div className={`${CARD} p-4 sm:p-6`}>
          <p className="text-xs font-medium tracking-wide text-text-subtle">Tickets</p>
          <p className="text-3xl font-semibold tabular-nums text-text">{reportTicketsCount}</p>
          {hasReportComparison && (
            <p className={`text-xs mt-2 ${trendTone(reportTicketsTrend.toneClass)}`}>{reportTicketsTrend.label}</p>
          )}
        </div>
        <div className={`${CARD} p-4 sm:p-6`}>
          <p className="text-xs font-medium tracking-wide text-text-subtle">Abiertos</p>
          <p className="text-3xl font-semibold tabular-nums text-text">{reportOpenCount}</p>
          {hasReportComparison && (
            <p className={`text-xs mt-2 ${trendTone(reportOpenTrend.toneClass)}`}>{reportOpenTrend.label}</p>
          )}
        </div>
        <div className={`${CARD} p-4 sm:p-6`}>
          <p className="text-xs font-medium tracking-wide text-text-subtle">Cerrados</p>
          <p className="text-3xl font-semibold tabular-nums text-text">{reportClosedCount}</p>
        </div>
        <div className={`${CARD} p-4 sm:p-6`}>
          <p className="text-xs font-medium tracking-wide text-text-subtle">Cumplimiento SLA</p>
          <p className="text-3xl font-semibold tabular-nums text-text">
            {reportSlaCompliancePct === null ? 'N/D' : `${reportSlaCompliancePct}%`}
          </p>
          <p className="text-xs text-text-subtle">
            {reportSlaTotalCount > 0
              ? `${reportSlaCompliantCount}/${reportSlaTotalCount} resueltos en tiempo`
              : 'Sin resoluciones evaluables'}
          </p>
          {hasReportComparison && (
            <p className={`text-xs mt-2 ${trendTone(reportSlaComplianceTrend.toneClass)}`}>
              {reportSlaComplianceTrend.label}
            </p>
          )}
        </div>
        <div className={`${CARD} p-4 sm:p-6`}>
          <p className="text-xs font-medium tracking-wide text-text-subtle">SLA vencido</p>
          <p
            className={`text-3xl font-semibold tabular-nums ${reportSlaExpiredCount > 0 ? 'text-critical' : 'text-text'}`}
          >
            {reportSlaExpiredCount}
          </p>
        </div>
        <div className={`${CARD} p-4 sm:p-6`}>
          <p className="text-xs font-medium tracking-wide text-text-subtle">Traslados req.</p>
          <p className="text-3xl font-semibold tabular-nums text-text">{reportTravelCount}</p>
        </div>
      </div>

      <section className={`${CARD} p-4 sm:p-6`} aria-labelledby="first-response-title">
        <div className="mb-5">
          <p className="text-xs font-medium tracking-wide text-text-subtle">Atención inicial</p>
          <h4 id="first-response-title" className="text-lg font-semibold text-text">
            Tiempo de primera respuesta
          </h4>
          <p className="mt-1 text-xs text-text-muted">
            Desde la creación hasta la primera atención. No es tiempo de resolución.
          </p>
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          {[
            { label: 'Promedio', value: reportAvgFirstResponseHours },
            { label: 'Mediana', value: reportMedianFirstResponseHours },
            { label: 'P90', value: reportP90FirstResponseHours },
          ].map((metric) => (
            <div key={metric.label} className="rounded-(--radius-control) border border-border bg-surface-sunken p-4">
              <p className="text-xs font-medium tracking-wide text-text-subtle">{metric.label}</p>
              <p className="mt-2 text-xl font-semibold tabular-nums text-text">
                {metric.value === null ? 'N/D' : `${metric.value} h`}
              </p>
              {metric.label === 'Mediana' && hasReportComparison && (
                <p className={`mt-2 text-xs ${trendTone(reportFirstResponseMedianTrend.toneClass)}`}>
                  {reportFirstResponseMedianTrend.label}
                </p>
              )}
            </div>
          ))}
        </div>
      </section>

      <section className={`${CARD} p-4 sm:p-6`} aria-labelledby="resolution-time-title">
        <div className="mb-5">
          <p className="text-xs font-medium tracking-wide text-text-subtle">Resolución técnica</p>
          <h4 id="resolution-time-title" className="text-lg font-semibold text-text">
            MTTR por ciclo resuelto
          </h4>
          <p className="mt-1 text-xs text-text-muted">
            Inicio del ciclo → resolución. El cierre administrativo no interviene.
          </p>
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          {[
            { label: 'Promedio', value: reportAvgResolutionHours },
            { label: 'Mediana', value: reportMedianResolutionHours },
            { label: 'P90', value: reportP90ResolutionHours },
          ].map((metric) => (
            <div key={metric.label} className="rounded-(--radius-control) border border-border bg-surface-sunken p-4">
              <p className="text-xs font-medium tracking-wide text-text-subtle">{metric.label}</p>
              <p className="mt-2 text-xl font-semibold tabular-nums text-text">
                {metric.value === null ? 'N/D' : `${metric.value} h`}
              </p>
              {metric.label === 'Mediana' && hasReportComparison && (
                <p className={`mt-2 text-xs ${trendTone(reportMttrMedianTrend.toneClass)}`}>
                  {reportMttrMedianTrend.label}
                </p>
              )}
            </div>
          ))}
        </div>
      </section>

      <div className={`${CARD} p-4 sm:p-6 space-y-5`}>
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-2">
          <div>
            <h4 className="text-lg font-semibold text-text">
              Tendencia {reportTrendMode === 'SEMANAL' ? 'semanal' : 'diaria'}: creados vs cerrados
            </h4>
            <p className="text-xs text-text-subtle">Creado por fecha de alta y cerrado por fecha de cierre</p>
          </div>
          <div className="text-xs text-text-muted tabular-nums">
            Creados: {reportCreatedInPeriodCount} | Cerrados: {reportClosedInPeriodCount}
          </div>
        </div>
        <div className="space-y-4">
          {reportLifecycleTrend.map((item) => (
            <div key={`report-trend-${item.key}`} className="space-y-2">
              <div className="flex items-center justify-between text-xs text-text-muted">
                <span>{item.label}</span>
                <span className="tabular-nums">
                  Cre: {item.created} | Cer: {item.closed}
                </span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                <div className="rounded-(--radius-control) border border-border p-2">
                  <div className="flex items-center justify-between text-xs text-text-muted">
                    <span>Creados</span>
                    <span className="tabular-nums text-text">{item.created}</span>
                  </div>
                  <DistBar
                    label={`Creados: ${item.label}`}
                    count={item.created}
                    max={reportLifecycleTrendMax}
                    className="mt-1"
                  />
                </div>
                <div className="rounded-(--radius-control) border border-border p-2">
                  <div className="flex items-center justify-between text-xs text-text-muted">
                    <span>Cerrados</span>
                    <span className="tabular-nums text-text">{item.closed}</span>
                  </div>
                  <DistBar
                    label={`Cerrados: ${item.label}`}
                    count={item.closed}
                    max={reportLifecycleTrendMax}
                    className="mt-1"
                  />
                </div>
              </div>
            </div>
          ))}
          {reportLifecycleTrend.length === 0 && (
            <EmptyState
              icon={<BarChart3 size={20} />}
              title="Sin datos de tendencia"
              description="No hay datos para la tendencia en este período."
            />
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className={`${CARD} p-4 sm:p-6 space-y-5`}>
          <div className="flex items-center justify-between">
            <h4 className="text-lg font-semibold text-text">Tickets por estado</h4>
            <span className="text-xs text-text-subtle">Drill-down</span>
          </div>
          {reportStateBars.map((item) => (
            <Button
              variant="plain"
              size="bare"
              key={`report-state-${item.label}`}
              onClick={() => applyReportDrillDown({ estado: item.label as TicketEstado })}
              className="w-full flex-col items-stretch text-left space-y-1"
            >
              <div className="flex items-center justify-between text-sm text-text-muted">
                <span>{item.label}</span>
                <span className="tabular-nums text-text">{item.count}</span>
              </div>
              <DistBar label={item.label} count={item.count} max={reportStateMax} />
            </Button>
          ))}
        </div>

        <div className={`${CARD} p-4 sm:p-6 space-y-5`}>
          <div className="flex items-center justify-between">
            <h4 className="text-lg font-semibold text-text">Tickets por sucursal</h4>
            <span className="text-xs text-text-subtle">Drill-down</span>
          </div>
          {reportBranchBars.map((item) => (
            <Button
              variant="plain"
              size="bare"
              key={`report-branch-${item.code}`}
              onClick={() => applyReportDrillDown({ sucursalCode: item.code })}
              className="w-full flex-col items-stretch text-left space-y-1"
            >
              <div className="flex items-center justify-between text-sm text-text-muted">
                <span>{item.label}</span>
                <span className="tabular-nums text-text">{item.count}</span>
              </div>
              <DistBar label={item.label} count={item.count} max={reportBranchMax} />
            </Button>
          ))}
          {reportBranchBars.length === 0 && (
            <EmptyState
              icon={<Inbox size={20} />}
              title="Sin datos de sucursal"
              description="No hay datos de sucursal para este período."
            />
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className={`${CARD} p-4 sm:p-6 space-y-4`}>
          <h4 className="text-lg font-semibold text-text">Top áreas</h4>
          {reportAreaBars.slice(0, 8).map((item) => (
            <Button
              variant="plain"
              size="bare"
              key={`report-area-${item.label}`}
              onClick={() => applyReportDrillDown({ area: item.label })}
              className="w-full flex-col items-stretch text-left space-y-1"
            >
              <div className="flex items-center justify-between text-sm text-text-muted">
                <span>{item.label}</span>
                <span className="tabular-nums text-text">{item.count}</span>
              </div>
              <DistBar label={item.label} count={item.count} max={reportAreaMax} />
            </Button>
          ))}
        </div>

        <div className={`${CARD} p-4 sm:p-6 space-y-4`}>
          <h4 className="text-lg font-semibold text-text">Carga por técnico</h4>
          {reportTechBars.slice(0, 8).map((item) => (
            <Button
              variant="plain"
              size="bare"
              key={`report-tech-${item.label}`}
              onClick={() => item.label !== 'SIN ASIGNAR' && applyReportDrillDown({ asignadoA: item.label })}
              className="w-full flex-col items-stretch text-left space-y-1 disabled:cursor-not-allowed"
              disabled={item.label === 'SIN ASIGNAR'}
            >
              <div className="flex items-center justify-between text-sm text-text-muted">
                <span>{item.label}</span>
                <span className="tabular-nums text-text">{item.count}</span>
              </div>
              <DistBar label={item.label} count={item.count} max={reportTechMax} />
            </Button>
          ))}
        </div>

        <div className={`${CARD} p-4 sm:p-6 space-y-4`}>
          <h4 className="text-lg font-semibold text-text">Auditoría por módulo</h4>
          {reportAuditModuleBars.map((item) => (
            <div key={`report-audit-${item.module}`} className="space-y-1">
              <div className="flex items-center justify-between text-sm text-text-muted">
                <span>{item.label}</span>
                <span className="tabular-nums text-text">{item.count}</span>
              </div>
              <DistBar label={item.label} count={item.count} max={reportAuditMax} />
            </div>
          ))}
          <div className="pt-2 text-xs text-text-subtle tabular-nums">
            Logs filtrados: {reportAuditRowsCount} | Total auditoría: {reportAuditTotalCount}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className={`${CARD} p-4 sm:p-6 space-y-4`}>
          <div className="flex items-center justify-between">
            <h4 className="text-lg font-semibold text-text">Top causas recurrentes</h4>
            <span className="text-xs text-text-subtle">Area + falla</span>
          </div>
          {reportIncidentCauseBars.map((item) => (
            <Button
              variant="plain"
              size="bare"
              key={`report-cause-${item.key}`}
              onClick={() => applyReportIncidentCauseDrillDown(item.area, item.cause)}
              className="w-full flex-col items-stretch text-left space-y-1"
            >
              <p className="text-xs text-text-subtle">{item.area}</p>
              <div className="flex items-center justify-between gap-3 text-sm text-text-muted">
                <span>{item.cause}</span>
                <span className="tabular-nums text-text">{item.count}</span>
              </div>
              <DistBar label={`${item.area}: ${item.cause}`} count={item.count} max={reportIncidentCauseMax} />
            </Button>
          ))}
          {reportIncidentCauseBars.length === 0 && (
            <EmptyState
              icon={<Inbox size={20} />}
              title="Sin incidencias recurrentes"
              description="No hay incidencias recurrentes en este período."
            />
          )}
        </div>

        <div className={`${CARD} p-4 sm:p-6 space-y-4`}>
          <h4 className="text-lg font-semibold text-text">Tipos de atención</h4>
          {reportAttentionBars.map((item) => (
            <div key={`report-attention-${item.label}`} className="w-full text-left space-y-1">
              <div className="flex items-center justify-between text-sm text-text-muted">
                <span>{item.label}</span>
                <span className="tabular-nums text-text">{item.count}</span>
              </div>
              <DistBar label={item.label} count={item.count} max={reportAttentionMax} />
            </div>
          ))}
          {reportAttentionBars.length === 0 && (
            <EmptyState
              icon={<Inbox size={20} />}
              title="Sin datos de atención"
              description="No hay datos de atención para este período."
            />
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className={`${CARD} p-4 sm:p-6`}>
          <p className="text-xs font-medium tracking-wide text-text-subtle">Inventario</p>
          <p className="text-sm font-medium text-text tabular-nums">
            Activos: {reportInventorySnapshot.totalActivos} | En falla: {reportInventorySnapshot.activosEnFalla} | Sin
            responsable: {reportInventorySnapshot.sinResponsable}
          </p>
        </div>
        <div className={`${CARD} p-4 sm:p-6`}>
          <p className="text-xs font-medium tracking-wide text-text-subtle">Insumos</p>
          <p className="text-sm font-medium text-text tabular-nums">
            Total: {reportSupplySnapshot.total} | Agotados: {reportSupplySnapshot.agotados} | Bajo mínimo:{' '}
            {reportSupplySnapshot.bajoMinimo}
          </p>
        </div>
      </div>
    </div>
  );
}

export default ReportsView;
