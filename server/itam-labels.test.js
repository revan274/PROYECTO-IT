import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildItamLabelPdf, LABEL_PAGE_SIZE, labelBarcode } from '../src/reports/itamLabelPdf.js';
import { normalizeLabelCode, validLabelCode } from '../shared/itam-labels.js';

test('la etiqueta codifica el identificador completo y conserva módulos de dos puntos y zonas de silencio', () => {
  const code = normalizeLabelCode(' tj03-mon-c02 ');
  assert.equal(code, 'TJ03-MON-C02');
  assert.equal(validLabelCode(code), true);
  const barcode = labelBarcode(code);
  assert.equal(barcode.module, 2 * 72 / 203);
  assert.equal(barcode.quietZone, barcode.module * 10);
  assert.ok(barcode.width <= 56 * 72 / 25.4);
  assert.throws(() => labelBarcode('X'.repeat(31) + '-Y'), /mayúsculas|ancho/);
  assert.throws(() => labelBarcode('ABC-ABCDEFGHIJKLMNOPQRSTUVWXYZ'), /ancho/);
  for (const value of ['<script>', 'TJ03 MON C02', 'x-y', '', null, 4]) assert.equal(validLabelCode(value), false);
});

test('PDF vectorial de 60x40 mm: una página por copia, sin PDF activo ni recursos externos', async () => {
  const pdf = await buildItamLabelPdf([{ code: 'TJ03-MON-C02', equipment: 'MONITOR HP', site: 'TJ03', branchName: 'SOR JUANA', previousReference: 'C02' }], 2);
  assert.equal(pdf.subarray(0, 5).toString(), '%PDF-');
  const text = pdf.toString('latin1');
  assert.equal((text.match(/\/Type \/Page\b/g) || []).length, 2);
  assert.match(text, /\/MediaBox \[0 0 170\.07874\d* 113\.38582\d*\]/);
  assert.equal(LABEL_PAGE_SIZE[0], 60 * 72 / 25.4);
  assert.doesNotMatch(text, /\/JavaScript|\/OpenAction|\/URI|\/Subtype \/Image/);
  await assert.rejects(buildItamLabelPdf([], 1));
  await assert.rejects(buildItamLabelPdf([{}], 0));
  await assert.rejects(buildItamLabelPdf(Array(11).fill({ code: 'A-1' }), 10));
});
