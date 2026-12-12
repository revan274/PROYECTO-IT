import { useState } from 'react';
import type { LabelBatchOptions } from '../../hooks/actions/useAssetLabelBatch';
import type { CatalogBranch } from '../../types/app';
import { Button } from '../ui/Button';
import { Select } from '../ui/Select';
import { ModalLayout } from './ModalLayout';

interface AssetLabelBatchModalProps {
  isOpen: boolean;
  sitios: CatalogBranch[];
  isPrinting: boolean;
  pendingToMark: number;
  countFor: (options: Pick<LabelBatchOptions, 'sitio' | 'soloSinEtiqueta'>) => number;
  onClose: () => void;
  onPrint: (options: LabelBatchOptions) => void | Promise<unknown>;
  onMarkPrinted: () => void | Promise<unknown>;
}

export function AssetLabelBatchModal({
  isOpen, sitios, isPrinting, pendingToMark, countFor, onClose, onPrint, onMarkPrinted,
}: AssetLabelBatchModalProps) {
  const activeSites = sitios.filter((sitio) => sitio.activo !== false);
  const [sitio, setSitio] = useState(activeSites[0]?.code || '');
  const [soloSinEtiqueta, setSoloSinEtiqueta] = useState(true);
  const [format, setFormat] = useState<LabelBatchOptions['format']>('carta');
  const total = sitio ? countFor({ sitio, soloSinEtiqueta }) : 0;

  return (
    <ModalLayout isOpen={isOpen} title="Etiquetas por lote" onClose={onClose} isBusy={isPrinting}>
      <div className="p-6 space-y-4">
        <Select aria-label="Sitio a etiquetar" value={sitio} onChange={(event) => setSitio(event.target.value)}>
          {activeSites.map((item) => <option key={item.code} value={item.code}>{`${item.code} - ${item.name}`}</option>)}
        </Select>
        <Select
          aria-label="Formato de etiqueta"
          value={format}
          onChange={(event) => setFormat(event.target.value as LabelBatchOptions['format'])}
        >
          <option value="carta">Hoja carta de etiquetas</option>
          <option value="termica">Impresora térmica 50×25 mm</option>
        </Select>
        <label className="flex items-center gap-2 text-sm text-text">
          <input type="checkbox" checked={soloSinEtiqueta} onChange={(event) => setSoloSinEtiqueta(event.target.checked)} />
          Solo activos sin etiqueta
        </label>
        <p className="text-sm text-text-muted">{total} etiquetas (máximo 500 por lote).</p>
        <div className="flex flex-wrap justify-end gap-3">
          {pendingToMark > 0 && (
            <Button variant="secondary" onClick={() => void onMarkPrinted()}>
              {`Marcar ${pendingToMark} como impresas`}
            </Button>
          )}
          <Button variant="primary" onClick={() => void onPrint({ sitio, soloSinEtiqueta, format })} disabled={isPrinting || total === 0}>
            {isPrinting ? 'Preparando…' : 'Imprimir'}
          </Button>
        </div>
      </div>
    </ModalLayout>
  );
}
