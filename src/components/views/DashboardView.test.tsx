import type { ComponentProps } from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { expect, test, vi } from 'vitest';
import { DashboardView } from './DashboardView';
import type { TicketItem } from '../../types/app';

const ticket: TicketItem = { id: 71, activoTag: 'POS-DEMO', descripcion: 'Reporte de prueba', estado: 'Abierto', prioridad: 'CRITICA', fecha: '2026-12-20', fechaCreacion: '2026-12-20T15:00:00Z' };
function props(): ComponentProps<typeof DashboardView> {
  const trend = { label: 'Subió respecto al período anterior', toneClass: 'text-ok' };
  return {
    dashboardWindow: { label: '30 días' }, dashboardRange: '30D', setDashboardRange: vi.fn(), systemHealth: 86,
    dashboardBacklogTickets: [ticket, { ...ticket, id: 72 }], dashboardBacklogCriticalTickets: [ticket], dashboardUnassignedCount: 1,
    insumos: [{ id: 1, nombre: 'Papel', unidad: 'Rollo', stock: 1, min: 5, categoria: 'Caja' }],
    activos: [{ id: 1, tag: 'POS-DEMO', tipo: 'POS', marca: 'Demo', ubicacion: 'Caja', estado: 'Operativo', serial: 'DEMO', fechaCompra: '2026-01-01' }],
    dashboardBacklogSlaExpiredCount: 1, setView: vi.fn(), applyTicketFocus: vi.fn(), dashboardRecentTickets: [ticket], setSearchTerm: vi.fn(),
    dashboardTopOwners: [['Técnico de prueba', 2]], dashboardOwnerMax: 2, dashboardInProcessCount: 1, applyInventoryFocus: vi.fn(),
    activosSinResponsable: 1, activosVidaAlta: 2, effectiveRiskSummary: { duplicateIpCount: 1, duplicateMacCount: 0 },
    dashboardStateBars: [{ label: 'Abierto', count: 2 }], dashboardStateMax: 2,
    dashboardBranchBars: [{ label: 'Sucursal de prueba', count: 2 }], dashboardBranchMax: 2,
    dashboardSlaCompliancePct: 75, dashboardSlaCompliantCount: 3, dashboardSlaTotalCount: 4,
    dashboardCreatedCount: 8, dashboardResolvedCount: 3, dashboardClosedCount: 2,
    dashboardCreatedTrend: trend, dashboardResolvedTrend: trend, dashboardClosedTrend: trend, dashboardSlaComplianceTrend: trend,
    dashboardAgingBars: [{ label: 'Más de 7 días', count: 1 }], dashboardAgingMax: 1,
  };
}

test('indicadores en el orden solicitado y cada clic conserva su acción', () => {
  const p = props();
  render(<DashboardView {...p} />);
  const tiles = within(screen.getByRole('group', { name: 'Indicadores del sistema' })).getAllByRole('button');
  const labels = ['Tickets abiertos', 'Críticos', 'SLA vencido', 'Stock bajo', 'Activos'];
  labels.forEach((label, index) => expect(within(tiles[index]).getByText(label)).toBeTruthy());
  tiles.forEach((tile) => fireEvent.click(tile));
  expect(p.applyTicketFocus).toHaveBeenNthCalledWith(1, 'ABIERTOS');
  expect(p.applyTicketFocus).toHaveBeenNthCalledWith(2, 'CRITICA');
  expect(p.applyTicketFocus).toHaveBeenNthCalledWith(3, 'SLA');
  expect(p.setView).toHaveBeenNthCalledWith(1, 'supplies');
  expect(p.setView).toHaveBeenNthCalledWith(2, 'inventory');
  expect(tiles[0].className).toContain('col-span-2 xl:col-span-1');
  expect(screen.getByText('2 tickets pendientes, 1 crítico y 1 sin asignar')).toBeTruthy();
});

test.each([[0, 0, 'text-critical'], [86, 86, 'text-warning'], [120, 100, 'text-ok'], [-5, 0, 'text-critical'], [NaN, 0, 'text-critical']])('anillo accesible y limitado para salud %s', (value, expected, tone) => {
  render(<DashboardView {...props()} systemHealth={value} />);
  const ring = screen.getByRole('img', { name: 'Salud IT: ' + expected + ' %' });
  expect(ring.getAttribute('class')).toContain(tone);
  expect(ring.querySelector('[pathLength="100"]')?.getAttribute('stroke-dasharray')).toBe(expected + ' 100');
});

test('mantiene métricas sólidas, tendencias, gráficas, SLA y navegación secundaria', () => {
  const p = props();
  render(<DashboardView {...p} />);
  const metrics = screen.getByRole('region', { name: 'Actividad histórica · 30 días' });
  expect(metrics.className).toContain('bg-surface');
  for (const label of ['Creados', 'Resueltos', 'Cerrados', 'Cumplimiento SLA']) expect(within(metrics).getByText(label)).toBeTruthy();
  expect(within(metrics).getAllByText('Subió respecto al período anterior')).toHaveLength(4);
  for (const label of ['Por estado', 'Por sucursal', 'Sucursal de prueba', 'SLA cumplido', 'Cumplidos: 3', 'Incumplidos: 1', 'Evaluables: 4', 'Antigüedad de tickets abiertos', 'Más de 7 días']) expect(screen.getByText(label)).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: '7 días' }));
  expect(p.setDashboardRange).toHaveBeenCalledWith('7D');
  fireEvent.click(screen.getByRole('button', { name: 'Ver todo' }));
  expect(p.setView).toHaveBeenCalledWith('tickets');
  fireEvent.click(screen.getByRole('button', { name: /POS-DEMO.*Reporte de prueba/ }));
  expect(p.setSearchTerm).toHaveBeenCalledWith('POS-DEMO');
  fireEvent.click(screen.getByRole('button', { name: 'Sin asignar: 1' }));
  fireEvent.click(screen.getByRole('button', { name: 'En proceso: 1' }));
  expect(p.applyTicketFocus).toHaveBeenCalledWith('SIN_ASIGNAR');
  expect(p.applyTicketFocus).toHaveBeenCalledWith('EN_PROCESO');
  fireEvent.click(screen.getByRole('button', { name: /Sin responsable/ }));
  expect(p.applyInventoryFocus).toHaveBeenCalledWith('SIN_RESP');
});

test('resumen en singular y plural, estados vacíos y SLA no evaluable', () => {
  render(<DashboardView {...props()} dashboardBacklogTickets={[ticket]} dashboardBacklogCriticalTickets={[]} dashboardUnassignedCount={0}
    dashboardRecentTickets={[]} dashboardTopOwners={[]} dashboardBranchBars={[]} dashboardSlaCompliancePct={null} />);
  expect(screen.getByText('1 ticket pendiente, 0 críticos y 0 sin asignar')).toBeTruthy();
  expect(screen.getAllByText('Sin tickets')).toHaveLength(2);
  expect(screen.getByText('Sin tickets asignados.')).toBeTruthy();
  expect(screen.getAllByText('N/D')).toHaveLength(2);
});
