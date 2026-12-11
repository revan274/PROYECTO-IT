import { LOGO_GIGANTES_DATA_URI } from '../assets/logoGigantes';
import {
  TRAVEL_DEFAULT_AUTHORIZER,
  TRAVEL_DEFAULT_DEPARTMENT,
  TRAVEL_DEFAULT_FINANCE,
  TRAVEL_REPORT_MIN_ROWS,
} from '../constants/app';
import type { TravelDestinationRule, TravelReportRow } from '../types/app';
import { formatTravelNumber } from '../utils/appHelpers';
import { escapeHtml, safeNumber } from '../utils/format';

export interface TravelSheetData {
  department: string;
  monthLabel: string;
  reporterName: string;
  authorizer: string;
  finance: string;
  fuelEfficiencyValue: number;
  fuelLiters: number;
  rows: TravelReportRow[];
  destinationRules: TravelDestinationRule[];
  suggestedTripsByCode: ReadonlyMap<string, number>;
  totalTrips: number;
  totalKms: number;
}

/**
 * Genera el HTML del Formato Mensual de Movilidad IT imprimible (Carta vertical, formato anterior).
 * Función pura: datos → string HTML.
 */
export function buildTravelSheetHtml(data: TravelSheetData): string {
  const safeDepartment = escapeHtml(String(data.department || TRAVEL_DEFAULT_DEPARTMENT).trim().toUpperCase());
  const safeMonth = escapeHtml(data.monthLabel);
  const safeReporter = escapeHtml(String(data.reporterName || 'SIN NOMBRE').trim().toUpperCase());
  const safeAuthorizer = escapeHtml(String(data.authorizer || TRAVEL_DEFAULT_AUTHORIZER).trim().toUpperCase());
  const safeFinance = escapeHtml(String(data.finance || TRAVEL_DEFAULT_FINANCE).trim().toUpperCase());
  const safeGeneratedAt = escapeHtml(new Date().toLocaleString('es-MX'));
  const litersLabel = data.fuelEfficiencyValue > 0 ? data.fuelLiters.toFixed(1) : 'N/D';

  const rowHtml = data.rows.map((row) => `
      <tr>
        <td>${escapeHtml(row.nombre.toUpperCase())}</td>
        <td class="center">${row.routeIndex ? safeNumber(row.routeIndex) : ''}</td>
        <td>${escapeHtml(row.destinationLabel)}</td>
        <td class="center">${formatTravelNumber(row.kms)}</td>
        <td class="center">${escapeHtml(row.fecha)}</td>
        <td>${escapeHtml(row.motivo)}</td>
      </tr>
    `).join('');
  const blankRowHtml = Array.from({ length: Math.max(0, TRAVEL_REPORT_MIN_ROWS - data.rows.length) })
    .map(() => `
        <tr class="blank" aria-hidden="true">
          <td>&nbsp;</td>
          <td>&nbsp;</td>
          <td>&nbsp;</td>
          <td>&nbsp;</td>
          <td>&nbsp;</td>
          <td>&nbsp;</td>
        </tr>
      `)
    .join('');
  const routeRowsHtml = data.destinationRules.map((row) => `
      <tr>
        <td class="center">${safeNumber(row.index)}</td>
        <td>${escapeHtml(row.label)}</td>
        <td class="center">${formatTravelNumber(row.kms)}</td>
        <td class="center">${safeNumber(data.suggestedTripsByCode.get(row.code) || 0)}</td>
      </tr>
    `).join('');

  return `<!doctype html>
<html lang="es">
<head>
  <meta charset="utf-8" />
  <title>Formato Mensual Movilidad IT</title>
  <style>
    @page { size: Letter portrait; margin: 8mm 16mm; }
    * { box-sizing: border-box; }
    body { margin: 0; font-family: Arial, sans-serif; background: #fff; color: #111827; }
    .sheet {
      width: 100%;
      min-height: 0;
      padding: 8px;
      background: #fff;
    }
    .header {
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      gap: 16px;
      margin-bottom: 6px;
    }
    .logo-box {
      height: 72px;
      width: auto;
      max-width: 150px;
      object-fit: contain;
      display: block;
    }
    .header-main { min-width: 0; }
    .header-main h1 {
      margin: 0;
      font-size: 38px;
      line-height: 1.05;
      font-weight: 900;
      letter-spacing: .02em;
      text-transform: uppercase;
    }
    .meta {
      margin-top: 8px;
      display: grid;
      grid-template-columns: auto auto;
      gap: 4px 12px;
      font-size: 13px;
      text-transform: uppercase;
      font-weight: 700;
    }
    .meta .label { color: #374151; }
    .meta .value { color: #111827; }
    table {
      width: 100%;
      border-collapse: collapse;
      table-layout: fixed;
      font-size: 11px;
      background: #fff;
    }
    th, td {
      border: 1px solid #111827;
      padding: 2px 5px;
      overflow-wrap: anywhere;
      vertical-align: middle;
      line-height: 1.15;
    }
    thead th {
      background: #fff;
      color: #111827;
      text-align: left;
      font-size: 10px;
      letter-spacing: .05em;
      text-transform: uppercase;
      padding-top: 4px;
      padding-bottom: 4px;
    }
    .main-table tbody tr:nth-child(odd) td {
      background: #fff;
    }
    .main-table tbody tr.blank td {
      color: transparent;
    }
    .main-table .center,
    .route-table .center {
      text-align: center;
    }
    .main-table tfoot td {
      background: #fff;
      font-weight: 900;
      text-transform: uppercase;
      font-size: 13px;
      padding-left: 2px;
      padding-right: 2px;
    }
    .main-table tfoot td.label {
      text-align: left;
    }
    .subgrid {
      margin-top: 10px;
      display: grid;
      grid-template-columns: 39% minmax(0, 1fr);
      gap: 16px;
      align-items: start;
      break-inside: avoid-page;
      page-break-inside: avoid;
    }
    .route-table {
      font-size: 10px;
      break-inside: avoid-page;
      page-break-inside: avoid;
    }
    .route-table th {
      background: #fff;
      font-size: 10px;
    }
    .signatures {
      display: flex;
      flex-direction: column;
      gap: 10px;
      margin-top: 4px;
      break-inside: avoid-page;
      page-break-inside: avoid;
    }
    .signature-row {
      display: grid;
      grid-template-columns: 140px minmax(0, 1fr);
      align-items: end;
      gap: 10px;
      text-transform: uppercase;
      font-size: 16px;
      font-weight: 800;
      line-height: 1;
      break-inside: avoid-page;
      page-break-inside: avoid;
    }
    .signature-row .label {
      white-space: nowrap;
      letter-spacing: .04em;
    }
    .signature-row .line {
      border-bottom: 1px solid #111827;
      min-height: 24px;
      padding: 0 6px 2px;
      display: flex;
      align-items: flex-end;
      overflow-wrap: anywhere;
      font-weight: 500;
      font-size: 14px;
    }
    .generated {
      margin-top: 10px;
      font-size: 11px;
      text-transform: uppercase;
      color: #4b5563;
      letter-spacing: .04em;
    }
    thead { display: table-header-group; }
    tfoot { display: table-row-group; }
    tr { break-inside: avoid; page-break-inside: avoid; }
    @media screen {
      .sheet { max-width: 184mm; margin: 24px auto; }
    }
  </style>
</head>
<body>
  <div class="sheet">
    <div class="header">
      <img class="logo-box" src="${LOGO_GIGANTES_DATA_URI}" alt="Supermercado Los Gigantes" />
      <div class="header-main">
        <h1>Formato Mensual · Movilidad IT</h1>
        <div class="meta">
          <span class="label">Departamento:</span><span class="value">${safeDepartment}</span>
          <span class="label">Reporte del mes:</span><span class="value">${safeMonth}</span>
        </div>
      </div>
    </div>

    <table class="main-table">
      <colgroup>
        <col style="width: 28%;" />
        <col style="width: 4%;" />
        <col style="width: 12%;" />
        <col style="width: 8%;" />
        <col style="width: 12%;" />
        <col style="width: 36%;" />
      </colgroup>
      <thead>
        <tr>
          <th>NOMBRE</th>
          <th>#</th>
          <th>DESTINO</th>
          <th>KMS</th>
          <th>FECHA</th>
          <th>MOTIVO</th>
        </tr>
      </thead>
      <tbody>
        ${rowHtml || ''}
        ${blankRowHtml}
      </tbody>
      <tfoot>
        <tr>
          <td class="label">TOTAL DE VIAJES</td>
          <td class="center">${safeNumber(data.totalTrips)}</td>
          <td class="label">KMS</td>
          <td class="center">${formatTravelNumber(data.totalKms)}</td>
          <td class="label">LITROS</td>
          <td class="center">${escapeHtml(litersLabel)}</td>
        </tr>
      </tfoot>
    </table>

    <div class="subgrid">
      <table class="route-table">
        <thead>
          <tr>
            <th>#</th>
            <th>DESTINO</th>
            <th>KMS</th>
            <th>VIAJES</th>
          </tr>
        </thead>
        <tbody>
          ${routeRowsHtml}
        </tbody>
      </table>
      <div class="signatures">
        <div class="signature-row">
          <div class="label">PRESENTA</div>
          <div class="line">${safeReporter}</div>
        </div>
        <div class="signature-row">
          <div class="label">AUTORIZA</div>
          <div class="line">${safeAuthorizer}</div>
        </div>
        <div class="signature-row">
          <div class="label">FINANZAS</div>
          <div class="line">${safeFinance}</div>
        </div>
      </div>
    </div>

    <div class="generated">Generado: ${safeGeneratedAt}</div>
  </div>
</body>
</html>`;
}
