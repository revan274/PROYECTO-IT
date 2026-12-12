import { useCallback, useMemo, useState } from 'react';
import { suggestAssetArea } from '../../../shared/asset-identity.js';
import type { Activo, ToastType } from '../../types/app';
import { apiRequest, getApiErrorMessage } from '../../utils/api';
import { resolveAssetBranchCode } from '../../utils/assets';

export interface SiteAssignmentRow {
  id: number;
  tag: string;
  descripcion: string;
  ubicacion: string;
  sitio: string;
  area: string;
  incluir: boolean;
}

/** Propuesta pura: solo activos sin sitio o sin área; marcada solo si trae ambos. */
export function buildSiteAssignmentRows(activos: Activo[], branchCodes: ReadonlySet<string>): SiteAssignmentRow[] {
  return activos
    .filter((asset) => !asset.sitio || !asset.area)
    .map((asset) => {
      const sitio = asset.sitio || resolveAssetBranchCode(asset, branchCodes);
      const area = asset.area || suggestAssetArea(`${asset.ubicacion || ''} ${asset.departamento || ''}`);
      return {
        id: asset.id,
        tag: asset.tag,
        descripcion: [asset.tipo, asset.marca, asset.modelo].filter(Boolean).join(' '),
        ubicacion: asset.ubicacion || '',
        sitio,
        area,
        incluir: Boolean(sitio && area),
      };
    });
}

interface Deps {
  activos: Activo[];
  branchCodes: ReadonlySet<string>;
  showToast: (message: string, type?: ToastType) => void;
  refreshData: () => Promise<void>;
}

const BULK_MAX = 500;

export function useAssetSiteAssignment({ activos, branchCodes, showToast, refreshData }: Deps) {
  const proposed = useMemo(() => buildSiteAssignmentRows(activos, branchCodes), [activos, branchCodes]);
  const [edits, setEdits] = useState<Record<number, Partial<SiteAssignmentRow>>>({});
  const [isApplying, setIsApplying] = useState(false);

  const rows = useMemo(
    () => proposed.map((row) => ({ ...row, ...edits[row.id] })),
    [proposed, edits],
  );

  const setRow = useCallback((id: number, patch: Partial<SiteAssignmentRow>) => {
    setEdits((current) => ({ ...current, [id]: { ...current[id], ...patch } }));
  }, []);

  const applyAssignment = useCallback(async (): Promise<boolean> => {
    const items = rows
      .filter((row) => row.incluir && row.sitio && row.area)
      .map(({ id, sitio, area }) => ({ id, sitio, area }));
    if (items.length === 0) {
      showToast('Marca al menos un activo con sitio y área.', 'warning');
      return false;
    }
    setIsApplying(true);
    try {
      for (let start = 0; start < items.length; start += BULK_MAX) {
        await apiRequest('/activos/ubicaciones', {
          method: 'POST',
          body: JSON.stringify({ items: items.slice(start, start + BULK_MAX) }),
        });
      }
      setEdits({});
      await refreshData();
      showToast(`${items.length} activos con sitio y área asignados`, 'success');
      return true;
    } catch (error) {
      showToast(getApiErrorMessage(error) || 'No se pudo asignar sitio y área', 'error');
      return false;
    } finally {
      setIsApplying(false);
    }
  }, [refreshData, rows, showToast]);

  return { rows, setRow, applyAssignment, isApplying };
}
