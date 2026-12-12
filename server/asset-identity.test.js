import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  ASSET_AREAS,
  ASSET_TAG_PREFIXES,
  allocateAssetTag,
  assetPrefixColor,
  formatAssetTag,
  normalizeAssetArea,
  parseAssetTagNumber,
  suggestAssetArea,
  tagPrefixForTipo,
} from '../shared/asset-identity.js';

test('los prefijos son exactamente los del spec', () => {
  assert.deepEqual(
    ASSET_TAG_PREFIXES.map((item) => item.prefix),
    ['CPU', 'LAP', 'MON', 'IMP', 'POS', 'BAS', 'SRV', 'RED', 'UPS', 'TEL', 'HH', 'OTR'],
  );
  assert.deepEqual(ASSET_AREAS, ['Cajas', 'Gerencia', 'Site/Rack', 'Recibo', 'Bodega', 'Oficinas', 'Piso de venta']);
});

test('tagPrefixForTipo reconoce tipos comunes sin acentos ni mayúsculas', () => {
  assert.equal(tagPrefixForTipo('Laptop'), 'LAP');
  assert.equal(tagPrefixForTipo('PC Escritorio'), 'CPU');
  assert.equal(tagPrefixForTipo('Báscula'), 'BAS');
  assert.equal(tagPrefixForTipo('Impresora de tickets'), 'IMP');
  assert.equal(tagPrefixForTipo('Handheld Urovo'), 'HH');
  assert.equal(tagPrefixForTipo('Switch'), 'RED');
  assert.equal(tagPrefixForTipo('No Break'), 'UPS');
  assert.equal(tagPrefixForTipo('POS'), 'POS');
  assert.equal(tagPrefixForTipo('Servidor'), 'SRV');
  assert.equal(tagPrefixForTipo('Teléfono IP'), 'TEL');
  assert.equal(tagPrefixForTipo('Monitor'), 'MON');
  assert.equal(tagPrefixForTipo('Proyector'), 'OTR');
  assert.equal(tagPrefixForTipo(''), 'OTR');
});

test('formatAssetTag y parseAssetTagNumber son inversos y rechazan tags legacy', () => {
  assert.equal(formatAssetTag('CPU', 42), 'CPU-00042');
  assert.equal(parseAssetTagNumber('CPU-00042'), 42);
  assert.equal(parseAssetTagNumber('hh-00007'), 7);
  assert.equal(parseAssetTagNumber('POS-001'), null);
  assert.equal(parseAssetTagNumber('LAP-INT-900'), null);
  assert.equal(parseAssetTagNumber('XYZ-00001'), null);
});

test('allocateAssetTag es consecutivo global y nunca reutiliza un número', () => {
  const db = { meta: { nextId: 10 }, activos: [{ tag: 'POS-001' }, { tag: 'MON-00009' }] };
  assert.equal(allocateAssetTag(db, 'Laptop'), 'LAP-00010');
  assert.equal(allocateAssetTag(db, 'Monitor'), 'MON-00011');
  db.activos = [];
  assert.equal(allocateAssetTag(db, 'POS'), 'POS-00012');
  assert.equal(db.meta.nextAssetTagNumber, 13);
});

test('normalizeAssetArea y suggestAssetArea devuelven áreas canónicas', () => {
  assert.equal(normalizeAssetArea('site/rack'), 'Site/Rack');
  assert.equal(normalizeAssetArea('PISO DE VENTA'), 'Piso de venta');
  assert.equal(normalizeAssetArea('Azotea'), '');
  assert.equal(suggestAssetArea('Caja Rápida 1'), 'Cajas');
  assert.equal(suggestAssetArea('Frutas y Verduras'), 'Piso de venta');
  assert.equal(suggestAssetArea('Site'), 'Site/Rack');
  assert.equal(suggestAssetArea('Almacén general'), 'Bodega');
  assert.equal(suggestAssetArea('Recepción de mercancía'), 'Recibo');
  assert.equal(suggestAssetArea('Oficina de Gerencia'), 'Gerencia');
  assert.equal(suggestAssetArea('Contabilidad'), 'Oficinas');
  assert.equal(suggestAssetArea('???'), '');
});

test('assetPrefixColor devuelve un color por prefijo y uno neutro por defecto', () => {
  assert.match(assetPrefixColor('CPU'), /^#[0-9A-F]{6}$/);
  assert.equal(assetPrefixColor('ZZZ'), assetPrefixColor('OTR'));
});
