import { describe, expect, test } from 'vitest';
import { selectAssetsForLabels } from '../hooks/actions/useAssetLabelBatch';
import { buildAssetLabelSheetHtml } from './assetLabelSheet';

const item = {
  tag: 'CPU-00042',
  sitio: 'TJ01',
  area: 'Cajas',
  ubicacion: 'Caja Rápida 1',
  descripcion: 'Dell OptiPlex <3000>',
  qrSvg: '<svg data-test="qr"></svg>',
};

describe('buildAssetLabelSheetHtml', () => {
  test('carta: 50x25 mm, tag, sitio · área, franja de color y QR', () => {
    const html = buildAssetLabelSheetHtml([item, { ...item, tag: 'POS-00007' }], 'carta', 'Sucursal Estrella');
    expect(html).toContain('size: letter');
    expect(html).toContain('width: 50mm');
    expect(html).toContain('height: 25mm');
    expect(html).toContain('CPU-00042');
    expect(html).toContain('TJ01 · Cajas');
    expect(html).toContain('#2563EB');
    expect(html).toContain('#F58220');
    expect(html).toContain('<svg data-test="qr"></svg>');
    expect(html.match(/class="label"/g)).toHaveLength(2);
  });

  test('muestra la ubicación exacta en su propia línea y la omite si no hay', () => {
    const html = buildAssetLabelSheetHtml([item, { ...item, tag: 'CPU-00043', ubicacion: '' }], 'carta', 'TJ01');
    expect(html.match(/class="place"/g)).toHaveLength(1);
    expect(html).toContain('<p class="place">Caja Rápida 1</p>');
  });

  test('térmica: una etiqueta por página', () => {
    const html = buildAssetLabelSheetHtml([item], 'termica', 'Sucursal Estrella');
    expect(html).toContain('size: 50mm 25mm');
    expect(html).toContain('page-break-after: always');
  });

  test('escapa el texto pero no el SVG del QR', () => {
    const html = buildAssetLabelSheetHtml([item], 'carta', 'A&B');
    expect(html).toContain('Dell OptiPlex &lt;3000&gt;');
    expect(html).toContain('A&amp;B');
  });

  test('un tag legacy usa el color del prefijo inferido del tipo en la descripción', () => {
    const html = buildAssetLabelSheetHtml([{ ...item, tag: 'POS-001', descripcion: 'POS IBM' }], 'carta', 'X');
    expect(html).toContain('#F58220');
  });
});

describe('selectAssetsForLabels', () => {
  test('filtra por sitio y, opcionalmente, solo sin etiqueta', () => {
    const base = { tipo: 'CPU', marca: 'X', ubicacion: '', estado: 'Operativo' as const, serial: '', fechaCompra: '' };
    const activos = [
      { ...base, id: 1, tag: 'CPU-00002', sitio: 'TJ01', area: 'Cajas' },
      { ...base, id: 2, tag: 'CPU-00001', sitio: 'TJ01', area: 'Cajas', etiquetaImpresa: true },
      { ...base, id: 3, tag: 'CPU-00003', sitio: 'CEDIS', area: 'Bodega' },
    ];
    expect(selectAssetsForLabels(activos, { sitio: 'TJ01', soloSinEtiqueta: true }).map((a) => a.id)).toEqual([1]);
    expect(selectAssetsForLabels(activos, { sitio: 'TJ01', soloSinEtiqueta: false }).map((a) => a.id)).toEqual([2, 1]);
  });
});
