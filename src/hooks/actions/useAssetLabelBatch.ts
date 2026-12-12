import { useCallback, useState } from 'react';
import type { Activo, ToastType } from '../../types/app';
import { buildAssetLabelSheetHtml, type LabelSheetFormat } from '../../reports/assetLabelSheet';
import { apiRequest, getApiErrorMessage } from '../../utils/api';

interface Deps {
  activos: Activo[];
  showToast: (message: string, type?: ToastType) => void;
  refreshData: () => Promise<void>;
  openPrintWindow: (html: string) => boolean;
  sitioNombre: (code: string) => string;
}

export interface LabelBatchOptions {
  sitio: string;
  soloSinEtiqueta: boolean;
  format: LabelSheetFormat;
}

const BATCH_MAX = 500;

export function selectAssetsForLabels(
  activos: Activo[],
  { sitio, soloSinEtiqueta }: Pick<LabelBatchOptions, 'sitio' | 'soloSinEtiqueta'>,
): Activo[] {
  return activos
    .filter((asset) => asset.sitio === sitio && (!soloSinEtiqueta || asset.etiquetaImpresa !== true))
    .sort((left, right) => `${left.area || ''}${left.tag}`.localeCompare(`${right.area || ''}${right.tag}`));
}

async function renderQrSvgs(tokens: Array<{ id: number; token: string }>): Promise<Map<number, string>> {
  const [{ createElement }, { renderToStaticMarkup }, { QRCodeSVG }] = await Promise.all([
    import('react'),
    import('react-dom/server'),
    import('qrcode.react'),
  ]);
  return new Map(tokens.map(({ id, token }) => [
    id,
    renderToStaticMarkup(createElement(QRCodeSVG, { value: token, size: 96, level: 'L', marginSize: 1 })),
  ]));
}

export function useAssetLabelBatch({ activos, showToast, refreshData, openPrintWindow, sitioNombre }: Deps) {
  const [isPrinting, setIsPrinting] = useState(false);
  const [lastPrintedIds, setLastPrintedIds] = useState<number[]>([]);

  const printBatch = useCallback(async (options: LabelBatchOptions): Promise<boolean> => {
    const selected = selectAssetsForLabels(activos, options).slice(0, BATCH_MAX);
    if (selected.length === 0) {
      showToast('No hay activos para etiquetar con ese filtro.', 'warning');
      return false;
    }
    setIsPrinting(true);
    try {
      const { tokens } = await apiRequest<{ tokens: Array<{ id: number; token: string }> }>('/activos/qr-tokens', {
        method: 'POST',
        body: JSON.stringify({ ids: selected.map((asset) => asset.id) }),
      });
      const svgs = await renderQrSvgs(tokens);
      const printable = selected.filter((asset) => svgs.has(asset.id));
      const items = printable.map((asset) => ({
        tag: asset.tag,
        sitio: asset.sitio || '',
        area: asset.area || '',
        ubicacion: asset.ubicacion || '',
        descripcion: [asset.tipo, asset.marca, asset.modelo].filter(Boolean).join(' '),
        qrSvg: svgs.get(asset.id) || '',
      }));
      const html = buildAssetLabelSheetHtml(items, options.format, sitioNombre(options.sitio));
      if (!openPrintWindow(html)) {
        showToast('Permite ventanas emergentes para imprimir etiquetas', 'warning');
        return false;
      }
      setLastPrintedIds(printable.map((asset) => asset.id));
      return true;
    } catch (error) {
      showToast(getApiErrorMessage(error) || 'No se pudieron preparar las etiquetas', 'error');
      return false;
    } finally {
      setIsPrinting(false);
    }
  }, [activos, openPrintWindow, showToast, sitioNombre]);

  const markPrinted = useCallback(async () => {
    if (lastPrintedIds.length === 0) return;
    try {
      await apiRequest('/activos/etiquetas/impresas', {
        method: 'POST',
        body: JSON.stringify({ ids: lastPrintedIds }),
      });
      setLastPrintedIds([]);
      await refreshData();
      showToast('Etiquetas marcadas como impresas', 'success');
    } catch (error) {
      showToast(getApiErrorMessage(error) || 'No se pudieron marcar las etiquetas', 'error');
    }
  }, [lastPrintedIds, refreshData, showToast]);

  return { printBatch, markPrinted, lastPrintedIds, isPrinting };
}
