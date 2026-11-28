import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { ComponentProps } from 'react';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';

import type { FormDataState, Insumo, InsumoErrors, InsumoTouchedState } from '../../types/app';
import { SuppliesView } from './SuppliesView';

// Prueba de caracterización de la exportación de insumos a Excel. Fija el comportamiento
// ACTUAL de handleExportExcel para que mover ese código a src/exports/ no cambie nada
// observable. Se monta la vista real y solo se sustituye 'xlsx': XLSX.writeFile no pasa por
// URL.createObjectURL, así que el patrón de mocks de los exports CSV no sirve aquí.
// Las aserciones esperan con waitFor para seguir válidas cuando el export pase a ser
// asíncrono (await import('xlsx')): se fija QUÉ se exporta, no CUÁNDO.

const xlsx = vi.hoisted(() => {
  const hoja = { __tipo: 'hoja' };
  const libro = { __tipo: 'libro' };
  return {
    hoja,
    libro,
    json_to_sheet: vi.fn<(filas: Array<Record<string, unknown>>) => unknown>(() => hoja),
    book_new: vi.fn(() => libro),
    book_append_sheet: vi.fn(),
    writeFile: vi.fn(),
  };
});

vi.mock('xlsx', () => {
  const utils = {
    json_to_sheet: xlsx.json_to_sheet,
    book_new: xlsx.book_new,
    book_append_sheet: xlsx.book_append_sheet,
  };
  return { utils, writeFile: xlsx.writeFile, default: { utils, writeFile: xlsx.writeFile } };
});

beforeEach(() => {
  vi.clearAllMocks();
  // Solo se congela Date: con timers falsos completos waitFor no avanzaría.
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-09-21T12:00:00.000Z'));
});

afterEach(() => {
  vi.useRealTimers();
});

function insumo(id: number, overrides: Partial<Insumo> = {}): Insumo {
  return {
    id,
    nombre: `Toner ${id}`,
    unidad: 'Piezas',
    stock: 7,
    min: 3,
    categoria: 'Impresión',
    ubicacion: 'Bodega Peñón',
    proveedor: 'Papelería Núñez',
    ...overrides,
  };
}

function montar(
  filteredSupplies: Insumo[],
  insumos: Insumo[] = filteredSupplies,
  overrides: Partial<ComponentProps<typeof SuppliesView>> = {},
) {
  const noop = vi.fn();
  const props: ComponentProps<typeof SuppliesView> = {
    canEdit: true,
    openModal: noop,
    supplySummary: { totalInsumos: insumos.length, bajoMinimo: 0, agotados: 0, totalUnidades: 0 },
    supplySearchTerm: '',
    setSupplySearchTerm: noop,
    supplyCategoryFilter: 'TODAS',
    setSupplyCategoryFilter: noop,
    supplyCategoryOptions: [],
    supplyStatusFilter: 'TODOS',
    setSupplyStatusFilter: noop,
    filteredSupplies,
    insumos,
    reponerCriticos: vi.fn(async () => undefined),
    getSupplyHealthStatus: () => 'OK',
    supplyAuditMovementsByInsumoId: {},
    openInsumoEditModal: noop,
    eliminarInsumo: noop,
    formatDateTime: (fecha) => fecha ?? '',
    selectedSupplyHistoryItem: null,
    setSelectedSupplyHistoryItem: noop,
    selectedSupplyMovements: [],
    ajustarStock: noop,
    supplyStockDrafts: {},
    setSupplyStockDrafts: noop,
    confirmarStockManual: vi.fn(async () => undefined),
    insumoFormModal: {
      isOpen: false,
      title: '',
      submitLabel: '',
      formData: {} as FormDataState,
      isSaving: false,
      canSubmit: false,
      insumoTouched: {} as InsumoTouchedState,
      validationErrors: {} as InsumoErrors,
      onClose: noop,
      onSubmit: noop,
      onChange: noop,
      onTouchField: noop,
    },
  };
  return render(<SuppliesView {...props} {...overrides} />);
}

async function exportar() {
  fireEvent.click(screen.getByRole('button', { name: /exportar/i }));
  await waitFor(() => expect(xlsx.writeFile).toHaveBeenCalledTimes(1));
}

function filasEnviadas(): Array<Record<string, unknown>> {
  return xlsx.json_to_sheet.mock.calls[0][0];
}

describe('exportación de insumos a Excel', () => {
  test('exporta solo los insumos filtrados, no todo el inventario', async () => {
    // Quien filtra por categoría espera que el archivo contenga lo que ve en pantalla.
    // Si se exportara `insumos` se filtraría de más sin que nadie lo note.
    montar([insumo(2), insumo(5)], [insumo(1), insumo(2), insumo(3), insumo(4), insumo(5)]);
    await exportar();

    expect(filasEnviadas().map((fila) => fila.ID)).toEqual([2, 5]);
  });

  test('si la exportación falla, avisa en lugar de dejar el botón sin efecto', async () => {
    // Camino de fallo que el import estático no tenía: ahora xlsx se descarga al hacer
    // click, así que la exportación puede fallar por red, o por un chunk con hash viejo que
    // el hosting ya no sirve después de un despliegue. Antes de este aviso la promesa
    // rechazaba sin que nadie la atrapara: el usuario apretaba "Exportar" y no pasaba nada.
    xlsx.writeFile.mockImplementationOnce(() => {
      throw new Error('chunk de xlsx no disponible');
    });
    const onExportError = vi.fn();
    montar([insumo(1)], [insumo(1)], { onExportError });

    fireEvent.click(screen.getByRole('button', { name: /exportar/i }));

    await waitFor(() => expect(onExportError).toHaveBeenCalledTimes(1));
  });

  test('las columnas salen con estos nombres exactos y en este orden', async () => {
    // El orden de las claves define el orden de las columnas en la hoja y los nombres son los
    // encabezados que ve el usuario (con acentos). Quien consume el archivo depende de ambos.
    montar([insumo(1)]);
    await exportar();

    expect(Object.keys(filasEnviadas()[0])).toEqual([
      'ID',
      'Nombre',
      'Unidad',
      'Categoría',
      'Stock',
      'Mínimo',
      'Ubicación',
      'Proveedor',
    ]);
  });

  test('cada columna toma el campo correcto y conserva números y UTF-8', async () => {
    // Stock y Mínimo deben seguir siendo números (no texto) para poder sumar en Excel;
    // Mínimo viene de `min`, que es el mapeo más fácil de cruzar por error.
    montar([insumo(9, { nombre: 'Cartucho ñandú', unidad: 'Caja', stock: 12, min: 4, categoria: 'Papelería' })]);
    await exportar();

    expect(filasEnviadas()[0]).toEqual({
      ID: 9,
      Nombre: 'Cartucho ñandú',
      Unidad: 'Caja',
      Categoría: 'Papelería',
      Stock: 12,
      Mínimo: 4,
      Ubicación: 'Bodega Peñón',
      Proveedor: 'Papelería Núñez',
    });
  });

  test('ubicación y proveedor ausentes salen como cadena vacía, no undefined', async () => {
    // Con undefined la celda se omite y la fila queda con menos columnas que el resto.
    montar([insumo(1, { ubicacion: undefined, proveedor: undefined }), insumo(2, { ubicacion: '', proveedor: '' })]);
    await exportar();

    for (const fila of filasEnviadas()) {
      expect(fila.Ubicación).toBe('');
      expect(fila.Proveedor).toBe('');
    }
  });

  test('stock en cero se exporta como 0 y no se pierde', async () => {
    // Un insumo agotado es justo el que más importa reportar.
    montar([insumo(1, { stock: 0, min: 0 })]);
    await exportar();

    expect(filasEnviadas()[0].Stock).toBe(0);
    expect(filasEnviadas()[0].Mínimo).toBe(0);
  });

  test('arma el libro con una sola hoja llamada Insumos con las filas generadas', async () => {
    // Verifica la cadena completa: filas -> hoja -> libro -> hoja "Insumos" en ese libro.
    montar([insumo(1)]);
    await exportar();

    expect(xlsx.json_to_sheet).toHaveBeenCalledTimes(1);
    expect(xlsx.book_new).toHaveBeenCalledTimes(1);
    expect(xlsx.book_append_sheet).toHaveBeenCalledTimes(1);
    expect(xlsx.book_append_sheet).toHaveBeenCalledWith(xlsx.libro, xlsx.hoja, 'Insumos');
  });

  test('escribe el libro con el nombre Insumos_MesaIT_AAAA-MM-DD.xlsx', async () => {
    // El nombre es lo único que el usuario ve al descargar; el formato de fecha ISO permite
    // ordenar los archivos por nombre.
    montar([insumo(1)]);
    await exportar();

    expect(xlsx.writeFile).toHaveBeenCalledWith(xlsx.libro, 'Insumos_MesaIT_2026-09-21.xlsx');
  });

  test('la fecha del nombre es la fecha UTC, no la local', async () => {
    // Caracteriza un comportamiento actual: usa toISOString(), por lo que de noche en México
    // (UTC-6) el archivo ya lleva el día siguiente. Si el refactor lo "corrige" a hora local,
    // esta prueba falla a propósito para que se decida de forma explícita.
    vi.setSystemTime(new Date('2026-09-21T23:30:00-06:00'));
    montar([insumo(1)]);
    await exportar();

    expect(xlsx.writeFile).toHaveBeenCalledWith(xlsx.libro, 'Insumos_MesaIT_2026-09-22.xlsx');
  });

  test('con la lista filtrada vacía igual escribe un archivo con cero filas', async () => {
    // Hoy no hay guardia: exportar sin resultados genera un archivo vacío en vez de avisar.
    montar([], [insumo(1)]);
    await exportar();

    expect(filasEnviadas()).toEqual([]);
    expect(xlsx.writeFile).toHaveBeenCalledTimes(1);
  });
});
