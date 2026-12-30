import { useId, useState } from 'react';
import type { FormEvent } from 'react';
import { saveItamAsset } from '../../api/itam';
import type { ItamCatalogs, ItamDetail } from '../../api/itam';
import { getApiErrorMessage } from '../../utils/api';
import { Button } from '../ui/Button';
import { Field } from '../ui/Field';
import { Input } from '../ui/Input';
import { ModalDialog } from '../ui/ModalDialog';
import { Select } from '../ui/Select';
import { TextArea } from '../ui/TextArea';
import { panelSkin } from '../ui/panelSkin';

interface Props {
  asset?: ItamDetail;
  catalogs: ItamCatalogs;
  onClose: () => void;
  onSaved: (asset: ItamDetail) => void;
}

const textFields = [
  ['tipo', 'Tipo de equipo', 80, true], ['nombreVisible', 'Nombre del equipo', 120, false],
  ['marca', 'Marca', 100, true], ['modelo', 'Modelo', 100, false], ['serial', 'Número de serie', 160, false],
  ['ubicacion', 'Detalle de ubicación', 160, true], ['responsable', 'Responsable', 120, false],
  ['garantia', 'Garantía', 200, false], ['previousIdentifier', 'Referencia anterior adicional', 160, false],
] as const;
const selectors = [
  ['categoryId', 'category', 'Categoría o subcategoría'], ['departmentId', 'department', 'Departamento'],
  ['locationId', 'location', 'Ubicación física'], ['statusId', 'status', 'Estado operativo'],
] as const;

export function ItamAssetDialog({ asset, catalogs, onClose, onSaved }: Props) {
  const uid = useId();
  const [site, setSite] = useState(asset?.sitio || '');
  const initialCatalog = () => Object.fromEntries(selectors.map(([key]) => [key, asset?.[key]?.toString() || '']));
  const [catalog, setCatalog] = useState(initialCatalog);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy) return;
    const form = new FormData(event.currentTarget);
    const fields: Record<string, string | number | null> = {};
    if (!asset || site !== (asset.sitio || '')) fields.sitio = site;
    for (const [name] of textFields) {
      if (!form.has(name)) continue;
      const value = String(form.get(name) ?? '').trim();
      if (name === 'previousIdentifier' ? value : !asset || value !== (asset[name] ?? '')) fields[name] = value;
    }
    for (const [name] of selectors) {
      const value = catalog[name] ? Number(catalog[name]) : null;
      if (!asset || value !== asset[name]) fields[name] = value;
    }
    for (const name of ['fechaCompra', 'moneda', 'comentarios', 'valorAdquisicion'] as const) {
      const value = String(form.get(name) ?? '').trim();
      if (!asset || value !== (asset[name] ?? '')) fields[name] = name === 'valorAdquisicion' && !value ? null : value;
    }
    if (!Object.keys(fields).length) { onClose(); return; }
    setBusy(true);
    setError('');
    try { onSaved(await saveItamAsset(fields, asset)); }
    catch (cause) { setError(getApiErrorMessage(cause) || 'No se pudo guardar el activo.'); }
    finally { setBusy(false); }
  };
  return (
    <ModalDialog open onClose={onClose} isBusy={busy} aria-labelledby={uid + '-title'}
      className={`${panelSkin.solid} w-full max-w-3xl max-h-[90dvh] overflow-y-auto p-5 sm:p-6`}>
      <h2 id={uid + '-title'} className="mb-4 text-lg font-semibold">{asset ? 'Editar activo' : 'Registrar activo'}</h2>
      <form onSubmit={(event) => void submit(event)} className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Sucursal" htmlFor={uid + '-site'}>
            <Select id={uid + '-site'} className="w-full" value={site} required={!asset} onChange={(event) => {
              const value = event.target.value;
              setSite(value);
              setCatalog((previous) => ({ ...previous, locationId: '', departmentId: '' }));
            }}>
              <option value="">Selecciona sucursal</option>
              {catalogs.branches.filter((branch) => branch.activo || branch.code === site).map((branch) =>
                <option key={branch.code} value={branch.code}>{branch.name} ({branch.code})</option>)}
            </Select>
          </Field>
          {selectors.map(([key, kind, label]) => (
            <Field label={label} key={key} htmlFor={uid + key}>
              <Select id={uid + key} className="w-full" required={!asset || (site !== (asset.sitio || '') && (kind === 'location' || kind === 'department'))}
                value={catalog[key]} onChange={(event) => setCatalog({ ...catalog, [key]: event.target.value })}>
                <option value="">Selecciona</option>
                {catalogs.entries.filter((entry) => entry.kind === kind && (!entry.site || entry.site === site)
                  && (entry.active || String(entry.id) === catalog[key])).map((entry) => {
                  const parent = catalogs.entries.find((candidate) => candidate.id === entry.parent_id);
                  return <option value={entry.id} key={entry.id}>{parent ? parent.name + ' / ' : ''}{entry.name}{entry.active ? '' : ' (inactivo)'}</option>;
                })}
              </Select>
            </Field>
          ))}
          {textFields.filter(([name]) => name !== 'previousIdentifier' || !asset || asset.code).map(([name, label, max, required]) => (
            <Field label={label} key={name} htmlFor={uid + name}>
              <Input id={uid + name} name={name} className="w-full" maxLength={max} required={required}
                defaultValue={name === 'previousIdentifier' ? '' : asset?.[name] || ''} />
            </Field>
          ))}
          <Field label="Fecha de adquisición" htmlFor={uid + '-date'}>
            <Input id={uid + '-date'} name="fechaCompra" className="w-full" type="date" defaultValue={asset?.fechaCompra} />
          </Field>
          <Field label="Valor de adquisición" htmlFor={uid + '-value'}>
            <Input id={uid + '-value'} name="valorAdquisicion" className="w-full" inputMode="decimal" maxLength={13} defaultValue={asset?.valorAdquisicion ?? ''} />
          </Field>
          <Field label="Moneda" htmlFor={uid + '-currency'}>
            <Input id={uid + '-currency'} name="moneda" className="w-full" maxLength={3} placeholder="MXN" defaultValue={asset?.moneda} />
          </Field>
        </div>
        <Field label="Observaciones" htmlFor={uid + '-notes'}>
          <TextArea id={uid + '-notes'} name="comentarios" className="w-full" maxLength={2000} defaultValue={asset?.comentarios} />
        </Field>
        {error && <p role="alert" className="text-sm text-critical">{error}</p>}
        <div className="flex flex-wrap justify-end gap-2">
          <Button disabled={busy} onClick={onClose}>Cancelar</Button>
          <Button disabled={busy} variant="primary" type="submit">{busy ? 'Guardando…' : 'Guardar activo'}</Button>
        </div>
      </form>
    </ModalDialog>
  );
}
