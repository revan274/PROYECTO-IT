import { describe, expect, test } from 'vitest';
import type { Activo } from '../../types/app';
import { buildSiteAssignmentRows } from './useAssetSiteAssignment';

// La migración propone sitio y área a partir del texto libre de hoy. Una propuesta
// incompleta debe quedar desmarcada: aplicar a ciegas mandaría equipos al sitio equivocado.

const codes = new Set(['TJ01', 'CEDIS', 'CORP']);
const base: Activo = {
  id: 1, tag: 'POS-001', tipo: 'POS', marca: 'IBM', ubicacion: 'TJ01 Caja Rápida 1',
  estado: 'Operativo', serial: 'S1', fechaCompra: '2022-01-01',
};

describe('buildSiteAssignmentRows', () => {
  test('propone sitio por código en la ubicación y área por palabras clave', () => {
    const [row] = buildSiteAssignmentRows([base], codes);
    expect(row).toMatchObject({ id: 1, sitio: 'TJ01', area: 'Cajas', incluir: true });
  });

  test('usa el departamento como sitio si es un código válido', () => {
    const [row] = buildSiteAssignmentRows([{ ...base, ubicacion: 'Site', departamento: 'cedis' }], codes);
    expect(row).toMatchObject({ sitio: 'CEDIS', area: 'Site/Rack', incluir: true });
  });

  test('sin propuesta completa queda desmarcado para revisión manual', () => {
    const [row] = buildSiteAssignmentRows([{ ...base, ubicacion: 'Frutas y Verduras' }], codes);
    expect(row).toMatchObject({ sitio: '', area: 'Piso de venta', incluir: false });
  });

  test('omite los activos que ya tienen sitio y área', () => {
    expect(buildSiteAssignmentRows([{ ...base, sitio: 'TJ01', area: 'Cajas' }], codes)).toEqual([]);
  });
});
