import { useEffect, useId, useRef, useState } from 'react';
import {
  confirmItamLabelPrint, issueItamLabels, loadItamLabelHistory, loadItamLabelPdf, previewItamLabels,
} from '../../api/itam';
import type { ItamLabelInput, ItamLabelIssue, ItamRow } from '../../api/itam';
import { getApiErrorMessage } from '../../utils/api';
import { normalizeLabelCode } from '../../../shared/itam-labels.js';
import { Button } from '../ui/Button';
import { Badge } from '../ui/Badge';
import { Field } from '../ui/Field';
import { Input } from '../ui/Input';
import { TextArea } from '../ui/TextArea';
import { ModalDialog } from '../ui/ModalDialog';
import { panelSkin } from '../ui/panelSkin';

interface Props {
  assets: ItamRow[];
  revision: number;
  canIssue: boolean;
  onClose: () => void;
  onChanged: () => void;
}

export function ItamLabelsDialog({ assets, revision, canIssue, onClose, onChanged }: Props) {
  const uid = useId();
  const [items, setItems] = useState(() => assets.map((asset) => ({ assetId: asset.id, code: asset.labelCode || '', previousReference: asset.tag || '' })));
  const [copies, setCopies] = useState(1);
  const [reason, setReason] = useState('Primera emisión');
  const [history, setHistory] = useState<ItamLabelIssue[]>([]);
  const [issued, setIssued] = useState<ItamLabelIssue>();
  const [pdfUrl, setPdfUrl] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const intent = useRef({ payload: '', key: '' });
  const singleId = assets.length === 1 ? assets[0].id : null;
  useEffect(() => {
    if (singleId === null) return;
    let ignore = false;
    void loadItamLabelHistory(singleId).then((result) => { if (!ignore) setHistory(result.items); })
      .catch((cause) => { if (!ignore) setError(getApiErrorMessage(cause) || 'No se pudo cargar el historial.'); });
    return () => { ignore = true; };
  }, [singleId]);
  useEffect(() => () => { if (pdfUrl) URL.revokeObjectURL(pdfUrl); }, [pdfUrl]);

  const input = (): ItamLabelInput => ({ items, copies, reason, revision });
  const run = async (action: () => Promise<void>) => {
    if (busy) return;
    setBusy(true); setError(''); setMessage('');
    try { await action(); } catch (cause) { setError(getApiErrorMessage(cause) || 'No se pudo completar la emisión.'); }
    finally { setBusy(false); }
  };
  const showPdf = async (id: string) => setPdfUrl(URL.createObjectURL(await loadItamLabelPdf(id)));
  const generate = () => void run(async () => {
    const payload = JSON.stringify(input());
    if (intent.current.payload !== payload) intent.current = { payload, key: crypto.randomUUID() };
    const result = await issueItamLabels(input(), intent.current.key);
    setIssued(result); onChanged();
    setMessage('PDF emitido. Confirma la impresión solo después de comprobar las etiquetas físicas.');
    if (singleId !== null) setHistory((await loadItamLabelHistory(singleId)).items);
    await showPdf(result.id);
  });
  const confirm = (entry: ItamLabelIssue) => void run(async () => {
    const result = await confirmItamLabelPrint(entry.id);
    setIssued((current) => current?.id === entry.id ? result : current);
    setHistory((current) => current.map((item) => item.id === entry.id ? { ...item, confirmedAt: result.confirmedAt, confirmedBy: result.confirmedBy } : item));
    setMessage('Impresión confirmada.'); onChanged();
  });

  return <ModalDialog open onClose={onClose} isBusy={busy} aria-labelledby={uid + '-title'}
    className={`${panelSkin.solid} max-h-[90dvh] w-full max-w-3xl space-y-4 overflow-y-auto p-5 [&_button]:min-h-11`}>
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h2 id={uid + '-title'} className="text-lg font-semibold">Etiquetado de activos</h2>
      <Button disabled={busy} onClick={onClose}>Cerrar etiquetado</Button>
    </div>
    {error && <p role="alert" className="text-sm text-critical">{error}</p>}
    {message && <p role="status" className="text-sm text-ok">{message}</p>}
    {canIssue && !issued && <form className="space-y-4" onSubmit={(event) => { event.preventDefault(); generate(); }}>
      <p className="text-sm text-text-muted">Etiqueta Code 128 de 60 × 40 mm. El identificador principal quedará fijo al emitir el PDF, incluso si el activo cambia de sucursal. Captúralo y revísalo antes de confirmar.</p>
      {items.map((item, index) => <fieldset key={item.assetId} className="grid min-w-0 gap-3 sm:grid-cols-2" disabled={busy}>
        <legend className="mb-2 break-words font-medium">{assets[index].nombreVisible || [assets[index].tipo, assets[index].marca].filter(Boolean).join(' ')} · {assets[index].sitio}</legend>
        <Field label="Identificador principal" htmlFor={uid + '-code-' + item.assetId}>
          <Input id={uid + '-code-' + item.assetId} value={item.code} required maxLength={32} readOnly={!!assets[index].labelCode}
            placeholder="TJ03-MON-C02" onChange={(event) => setItems(items.map((row) => row.assetId === item.assetId ? { ...row, code: normalizeLabelCode(event.target.value) } : row))} />
        </Field>
        <Field label="Referencia anterior" htmlFor={uid + '-previous-' + item.assetId}>
          <Input id={uid + '-previous-' + item.assetId} value={item.previousReference} maxLength={80}
            onChange={(event) => setItems(items.map((row) => row.assetId === item.assetId ? { ...row, previousReference: event.target.value } : row))} />
        </Field>
      </fieldset>)}
      <Field label="Copias por activo" htmlFor={uid + '-copies'}>
        <Input type="number" id={uid + '-copies'} min={1} max={10} required disabled={busy} value={copies} onChange={(event) => setCopies(Number(event.target.value))} />
      </Field>
      <Field label="Motivo de emisión o reimpresión" htmlFor={uid + '-reason'}>
        <TextArea id={uid + '-reason'} maxLength={500} required disabled={busy} value={reason} onChange={(event) => setReason(event.target.value)} />
      </Field>
      <p className="text-sm text-text-muted">Total: {items.length * copies} etiquetas (máximo 100). Vista previa no asigna códigos ni registra emisiones.</p>
      <div className="flex flex-wrap gap-2">
        <Button disabled={busy} onClick={() => void run(async () => setPdfUrl(URL.createObjectURL(await previewItamLabels(input()))))}>Vista previa PDF</Button>
        <Button type="submit" variant="primary" disabled={busy}>Confirmar código y generar PDF</Button>
      </div>
    </form>}
    {issued && <div className="flex flex-wrap items-center gap-2">
      <Badge>{issued.confirmedAt ? 'Impresión confirmada' : 'PDF generado'}</Badge>
      <Button disabled={busy} onClick={() => void run(() => showPdf(issued.id))}>Recuperar PDF emitido</Button>
      {!issued.confirmedAt && <Button disabled={busy} onClick={() => confirm(issued)}>Confirmar impresión física</Button>}
    </div>}
    {pdfUrl && <section className="space-y-2" aria-label="Documento de etiquetas">
      <a className="text-brand-text underline" href={pdfUrl} download="etiquetas-itam-60x40.pdf">Descargar PDF de etiquetas</a>
      <p className="text-sm text-text-muted">Imprime en papel de 60 × 40 mm a tamaño real (100 %), sin ajustar a página.</p>
      <a className="text-brand-text underline" href={pdfUrl} target="_blank" rel="noopener noreferrer">Abrir vista previa PDF</a>
    </section>}
    {singleId !== null && <section className="space-y-3" aria-label="Historial de etiquetas">
      <h3 className="font-semibold">Últimas 50 emisiones</h3>
      {!history.length && <p className="text-sm text-text-muted">Este activo todavía no tiene emisiones.</p>}
      {history.map((entry) => <article key={entry.id} className="space-y-2 border-t border-border pt-3">
        <p>{entry.snapshot?.code} · {entry.reprint ? 'Reimpresión' : 'Primera emisión'} · {entry.copies} copia(s)</p>
        <p className="text-sm text-text-muted">{new Date(entry.createdAt).toLocaleString()} · {entry.actorName} · {entry.reason}</p>
        <p className="text-sm">{entry.confirmedAt ? 'Impresión confirmada por ' + entry.confirmedBy : 'Impresión sin confirmar'}</p>
        <div className="flex flex-wrap gap-2">
          <Button disabled={busy} onClick={() => void run(() => showPdf(entry.id))}>Descargar emisión anterior</Button>
          {canIssue && !entry.confirmedAt && <Button disabled={busy} onClick={() => confirm(entry)}>Confirmar impresión física</Button>}
        </div>
      </article>)}
    </section>}
  </ModalDialog>;
}
