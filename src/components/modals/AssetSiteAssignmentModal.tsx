import { ASSET_AREAS } from '../../../shared/asset-identity.js';
import type { SiteAssignmentRow } from '../../hooks/actions/useAssetSiteAssignment';
import type { CatalogBranch } from '../../types/app';
import { Button } from '../ui/Button';
import { EmptyState } from '../ui/EmptyState';
import { Select } from '../ui/Select';
import { ModalLayout } from './ModalLayout';

interface AssetSiteAssignmentModalProps {
  isOpen: boolean;
  rows: SiteAssignmentRow[];
  sitios: CatalogBranch[];
  isApplying: boolean;
  onClose: () => void;
  onRowChange: (id: number, patch: Partial<SiteAssignmentRow>) => void;
  onApply: () => void | Promise<unknown>;
}

export function AssetSiteAssignmentModal({
  isOpen, rows, sitios, isApplying, onClose, onRowChange, onApply,
}: AssetSiteAssignmentModalProps) {
  const selected = rows.filter((row) => row.incluir && row.sitio && row.area).length;
  const activeSites = sitios.filter((sitio) => sitio.activo !== false);

  return (
    <ModalLayout isOpen={isOpen} title="Asignar sitio y área" onClose={onClose} isBusy={isApplying} widthClassName="max-w-5xl">
      <div className="p-6 space-y-4">
        <p className="text-sm text-text-muted">
          Propuesta a partir de la ubicación y el departamento. Revisa, corrige y aplica en bloque.
        </p>
        {rows.length === 0 ? (
          <EmptyState title="Todo el inventario tiene sitio y área" />
        ) : (
          <div className="max-h-[60vh] overflow-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-text-subtle">
                  <th scope="col" className="p-2">Aplicar</th>
                  <th scope="col" className="p-2">Activo</th>
                  <th scope="col" className="p-2">Ubicación actual</th>
                  <th scope="col" className="p-2">Sitio</th>
                  <th scope="col" className="p-2">Área</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.id} className="border-t border-border">
                    <td className="p-2">
                      <input
                        type="checkbox"
                        aria-label={`Aplicar ${row.tag}`}
                        checked={row.incluir}
                        onChange={(event) => onRowChange(row.id, { incluir: event.target.checked })}
                      />
                    </td>
                    <td className="p-2">
                      <p className="font-semibold text-text">{row.tag}</p>
                      <p className="text-xs text-text-subtle">{row.descripcion}</p>
                    </td>
                    <td className="p-2 text-text-muted">{row.ubicacion || '—'}</td>
                    <td className="p-2">
                      <Select
                        aria-label={`Sitio de ${row.tag}`}
                        value={row.sitio}
                        onChange={(event) => onRowChange(row.id, {
                          sitio: event.target.value,
                          incluir: Boolean(event.target.value && row.area),
                        })}
                      >
                        <option value="">Elegir…</option>
                        {activeSites.map((sitio) => <option key={sitio.code} value={sitio.code}>{sitio.code}</option>)}
                      </Select>
                    </td>
                    <td className="p-2">
                      <Select
                        aria-label={`Área de ${row.tag}`}
                        value={row.area}
                        onChange={(event) => onRowChange(row.id, {
                          area: event.target.value,
                          incluir: Boolean(row.sitio && event.target.value),
                        })}
                      >
                        <option value="">Elegir…</option>
                        {ASSET_AREAS.map((area) => <option key={area} value={area}>{area}</option>)}
                      </Select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <div className="flex justify-end gap-3">
          <Button variant="secondary" onClick={onClose} disabled={isApplying}>Cerrar</Button>
          <Button variant="primary" onClick={() => void onApply()} disabled={isApplying || selected === 0}>
            {isApplying ? 'Aplicando…' : `Aplicar a ${selected} activos`}
          </Button>
        </div>
      </div>
    </ModalLayout>
  );
}
