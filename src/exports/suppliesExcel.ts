import type { Insumo } from '../types/app';

/**
 * Genera y descarga el Excel de insumos (una hoja "Insumos").
 * Recibe los insumos ya filtrados; sin estado React.
 * El import de xlsx es dinámico a propósito: SheetJS pesa ~162.649 B gzip y
 * con import estático se descargaba al abrir la vista, sin exportar nada.
 */
export async function downloadSuppliesExcel(supplies: Insumo[]): Promise<void> {
  const XLSX = await import('xlsx');
  const data = supplies.map(item => ({
    ID: item.id,
    Nombre: item.nombre,
    Unidad: item.unidad,
    Categoría: item.categoria,
    Stock: item.stock,
    Mínimo: item.min,
    Ubicación: item.ubicacion || '',
    Proveedor: item.proveedor || '',
  }));
  const worksheet = XLSX.utils.json_to_sheet(data);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Insumos');
  XLSX.writeFile(workbook, `Insumos_MesaIT_${new Date().toISOString().split('T')[0]}.xlsx`);
}
