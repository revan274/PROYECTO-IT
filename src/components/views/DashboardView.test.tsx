import type { ComponentProps } from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { expect, test, vi } from 'vitest';
import { DashboardView } from './DashboardView';
import type { TicketItem } from '../../types/app';

const ticket: TicketItem = {
  id: 71,
  activoTag: 'POS-DEMO',
  descripcion: 'Reporte de prueba',
  estado: 'Abierto',
  prioridad: 'CRITICA',
  fecha: '2026-12-20',
  fechaCreacion: '2026-12-20T15:00:00Z',
};
function props(): ComponentProps<typeof DashboardView> {
  const trend = { label: 'Subió respecto al período anterior', toneClass: 'text-ok' };
  return {
    dashboardWindow: { label: '30 días' },
    dashboardRange: '30D',
    setDashboardRange: vi.fn(),
    systemHealth: 86,
    dashboardBacklogTickets: [ticket, { ...ticket, id: 72 }],
    dashboardBacklogCriticalTickets: [ticket],
    dashboardUnassignedCount: 1,
    insumos: [{ id: 1, nombre: 'Papel', unidad: 'Rollo', stock: 1, min: 5, categoria: 'Caja' }],
    activos: [
      {
        id: 1,
        tag: 'POS-DEMO',
        tipo: 'POS',
        marca: 'Demo',
        ubicacion: 'Caja',
        estado: 'Operativo',
        serial: 'DEMO',
        fechaCompra: '2026-01-01',
      },
    ],
    dashboardBacklogSlaExpiredCount: 1,
    setView: vi.fn(),
    applyTicketFocus: vi.fn(),
    dashboardRecentTickets: [ticket],
    dashboardPriorityTickets: [ticket],
    dashboardNow: Date.parse('2027-01-01T12:00:00Z'),
    onOpenTicket: vi.fn(),
    dashboardTopOwners: [['Técnico de prueba', 2]],
    dashboardOwnerMax: 2,
    dashboardInProcessCount: 1,
    applyInventoryFocus: vi.fn(),
    activosSinResponsable: 1,
    activosVidaAlta: 2,
    effectiveRiskSummary: { duplicateIpCount: 1, duplicateMacCount: 0 },
    dashboardStateBars: [{ label: 'Abierto', count: 2 }],
    dashboardStateMax: 2,
    dashboardBranchBars: [{ label: 'Sucursal de prueba', count: 2 }],
    dashboardBranchMax: 2,
    dashboardSlaCompliancePct: 75,
    dashboardSlaCompliantCount: 3,
    dashboardSlaTotalCount: 4,
    dashboardCreatedCount: 8,
    dashboardResolvedCount: 3,
    dashboardClosedCount: 2,
    dashboardCreatedTrend: trend,
    dashboardResolvedTrend: trend,
    dashboardClosedTrend: trend,
    dashboardSlaComplianceTrend: trend,
    dashboardAgingBars: [{ label: 'Más de 7 días', count: 1 }],
    dashboardAgingMax: 1,
  };
}

test('los indicadores priorizan críticos, vencidos y sin asignar y conservan sus filtros', () => {
  const p = props();
  render(<DashboardView {...p} />);
  const tiles = within(screen.getByRole('group', { name: 'Indicadores del sistema' })).getAllByRole('button');
  const labels = ['Críticos', 'SLA vencido', 'Sin asignar', 'Tickets abiertos'];
  labels.forEach((label, index) => expect(within(tiles[index]).getByText(label)).toBeTruthy());
  tiles.forEach((tile) => fireEvent.click(tile));
  expect(p.applyTicketFocus).toHaveBeenNthCalledWith(1, 'CRITICA');
  expect(p.applyTicketFocus).toHaveBeenNthCalledWith(2, 'SLA');
  expect(p.applyTicketFocus).toHaveBeenNthCalledWith(3, 'SIN_ASIGNAR');
  expect(p.applyTicketFocus).toHaveBeenNthCalledWith(4, 'ABIERTOS');
  within(screen.getByRole('group', { name: 'Recursos del sistema' }))
    .getAllByRole('button')
    .forEach((button) => fireEvent.click(button));
  expect(p.setView).toHaveBeenNthCalledWith(1, 'supplies');
  expect(p.setView).toHaveBeenNthCalledWith(2, 'inventory');
  expect(screen.getByText('2 tickets pendientes, 1 crítico y 1 sin asignar')).toBeTruthy();
});

test.each([
  [0, 0, 'text-critical'],
  [86, 86, 'text-warning'],
  [120, 100, 'text-ok'],
  [-5, 0, 'text-critical'],
  [NaN, 0, 'text-critical'],
])('anillo accesible y limitado para salud %s', (value, expected, tone) => {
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
  for (const label of ['Creados', 'Resueltos', 'Cerrados', 'Cumplimiento SLA'])
    expect(within(metrics).getByText(label)).toBeTruthy();
  expect(within(metrics).getAllByText('Subió respecto al período anterior')).toHaveLength(4);
  for (const label of [
    'Por estado',
    'Por sucursal',
    'Sucursal de prueba',
    'SLA cumplido',
    'Cumplidos: 3',
    'Incumplidos: 1',
    'Evaluables: 4',
    'Antigüedad de pendientes',
    'Más de 7 días',
  ])
    expect(screen.getByText(label)).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: '7 días' }));
  expect(p.setDashboardRange).toHaveBeenCalledWith('7D');
  fireEvent.click(screen.getByRole('button', { name: 'Ver todo' }));
  expect(p.setView).toHaveBeenCalledWith('tickets');
  fireEvent.click(
    within(screen.getByRole('region', { name: 'Últimos tickets del período' })).getByRole('button', {
      name: /Reporte de prueba/,
    }),
  );
  expect(p.onOpenTicket).toHaveBeenCalledWith(71);
  fireEvent.click(screen.getByRole('button', { name: 'Sin asignar: 1' }));
  fireEvent.click(screen.getByRole('button', { name: 'En proceso: 1' }));
  expect(p.applyTicketFocus).toHaveBeenCalledWith('SIN_ASIGNAR');
  expect(p.applyTicketFocus).toHaveBeenCalledWith('EN_PROCESO');
  fireEvent.click(screen.getByRole('button', { name: /Sin responsable/ }));
  expect(p.applyInventoryFocus).toHaveBeenCalledWith('SIN_RESP');
});

test('resumen en singular y plural, estados vacíos y SLA no evaluable', () => {
  render(
    <DashboardView
      {...props()}
      dashboardBacklogTickets={[ticket]}
      dashboardBacklogCriticalTickets={[]}
      dashboardUnassignedCount={0}
      dashboardRecentTickets={[]}
      dashboardTopOwners={[]}
      dashboardBranchBars={[]}
      dashboardSlaCompliancePct={null}
    />,
  );
  expect(screen.getByText('1 ticket pendiente, 0 críticos y 0 sin asignar')).toBeTruthy();
  expect(screen.getAllByText('Sin tickets')).toHaveLength(2);
  expect(screen.getByText('Sin tickets asignados.')).toBeTruthy();
  expect(screen.getAllByText('N/D')).toHaveLength(2);
});

test('los pendientes se abren por id incluso sin activo y las barras tienen nombre accesible', () => {
  const p = props();
  render(<DashboardView {...p} dashboardPriorityTickets={[{ ...ticket, activoTag: '' }]} />);
  const queue = within(screen.getByRole('region', { name: 'Atender primero' }));
  expect(queue.getByText(/Solicitud de servicio/)).toBeTruthy();
  fireEvent.click(queue.getByRole('button', { name: /Ver ticket #71/ }));
  expect(p.onOpenTicket).toHaveBeenCalledExactlyOnceWith(71);
  for (const bar of screen.getAllByRole('progressbar')) expect(bar.getAttribute('aria-label')).toBeTruthy();
  expect(screen.getByText('Salud IT: porcentaje de activos operativos.')).toBeTruthy();
});

test('los vacíos no afirman salud operativa cuando no hay activos para evaluar', () => {
  render(
    <DashboardView
      {...props()}
      activos={[]}
      dashboardBacklogTickets={[]}
      dashboardBacklogCriticalTickets={[]}
      dashboardPriorityTickets={[]}
      dashboardUnassignedCount={0}
      dashboardBacklogSlaExpiredCount={0}
    />,
  );
  expect(screen.getByText('Sin tickets pendientes')).toBeTruthy();
  expect(screen.getByText('Sin activos para evaluar Salud IT.')).toBeTruthy();
  expect(screen.queryByRole('img', { name: /Salud IT/ })).toBeNull();
});

test('el período histórico conserva su control y las tendencias usan tokens de contraste', () => {
  const p = props();
  render(
    <DashboardView
      {...p}
      dashboardCreatedTrend={{ label: 'Sin cambio', toneClass: 'text-slate-400' }}
      dashboardResolvedTrend={{ label: 'Mejora', toneClass: 'text-green-500' }}
      dashboardClosedTrend={{ label: 'Caída', toneClass: 'text-red-500' }}
    />,
  );
  expect(screen.getByText('Sin cambio').className).toContain('text-text-subtle');
  expect(screen.getByText('Mejora').className).toContain('text-ok');
  expect(screen.getByText('Caída').className).toContain('text-critical');
  fireEvent.click(
    within(screen.getByRole('group', { name: 'Período de actividad histórica' })).getByRole('button', { name: 'Hoy' }),
  );
  expect(p.setDashboardRange).toHaveBeenCalledWith('TODAY');
  expect(screen.getByRole('region', { name: 'Atender primero' })).toBeTruthy();
});
