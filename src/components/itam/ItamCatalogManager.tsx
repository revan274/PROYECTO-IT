import { useId, useState } from 'react';
import type { FormEvent } from 'react';
import { saveItamCatalog } from '../../api/itam';
import type { ItamCatalogs, ItamCatalogEntry, ItamCatalogKind } from '../../api/itam';
import { getApiErrorMessage } from '../../utils/api';
import { Button } from '../ui/Button';
import { Field } from '../ui/Field';
import { Select } from '../ui/Select';
import { Input } from '../ui/Input';
import { panelSkin } from '../ui/panelSkin';

const kinds = { category: 'Categorías', department: 'Departamentos', location: 'Ubicaciones', status: 'Estados operativos' };

export function ItamCatalogManager({ catalogs, onSaved }: { catalogs: ItamCatalogs; onSaved: () => Promise<void> }) {
  const uid = useId();
  const [kind, setKind] = useState<ItamCatalogKind>('category');
  const [site, setSite] = useState('');
  const [entry, setEntry] = useState<ItamCatalogEntry>();
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const scoped = kind === 'department' || kind === 'location';
  const rows = catalogs.entries.filter((item) => item.kind === kind && item.site === (scoped ? site : ''));
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy) return;
    const form = new FormData(event.currentTarget);
    const parent = form.get('parent');
    setBusy(true);
    setError('');
    setStatus('');
    try {
      const result = await saveItamCatalog(kind, {
        site: scoped ? site : '', code: entry?.code || String(form.get('code')),
        name: String(form.get('name')), active: form.get('active') === 'true', parentId: parent ? Number(parent) : null,
      });
      await onSaved();
      setEntry(result);
      setStatus('Catálogo guardado.');
    } catch (cause) {
      setError(getApiErrorMessage(cause) || 'No se pudo guardar el catálogo.');
    } finally {
      setBusy(false);
    }
  };
  return <section className={`${panelSkin.solid} space-y-4 p-4`} aria-labelledby={uid + '-title'}>
    <h2 id={uid + '-title'} className="font-semibold">Catálogos de activos</h2>
    <div className="flex flex-wrap gap-3">
      <Field label="Catálogo" htmlFor={uid + '-kind'}>
        <Select disabled={busy} id={uid + '-kind'} value={kind} onChange={(event) => { setKind(event.target.value as ItamCatalogKind); setEntry(undefined); }}>
          {Object.entries(kinds).map(([value, name]) => <option key={value} value={value}>{name}</option>)}
        </Select>
      </Field>
      {scoped && <Field label="Sucursal del catálogo" htmlFor={uid + '-site'}>
        <Select disabled={busy} id={uid + '-site'} value={site} onChange={(event) => { setSite(event.target.value); setEntry(undefined); }}>
          <option value="">Selecciona sucursal</option>
          {catalogs.branches.filter((branch) => branch.activo).map((branch) => <option key={branch.code} value={branch.code}>{branch.name}</option>)}
        </Select>
      </Field>}
    </div>
    {(!scoped || site) && <>
      <Field label="Registro" htmlFor={uid + '-entry'}>
        <Select id={uid + '-entry'} disabled={busy} value={entry?.id ?? ''} onChange={(event) => setEntry(rows.find((item) => item.id === Number(event.target.value)))}>
          <option value="">Nuevo registro</option>
          {rows.map((item) => <option key={item.id} value={item.id}>{item.name}{item.active ? '' : ' (inactivo)'}</option>)}
        </Select>
      </Field>
      <form key={kind + site + (entry?.id ?? '')} className="flex flex-wrap items-end gap-3" onSubmit={(event) => void submit(event)}>
        <Field label="Código" htmlFor={uid + '-code'}><Input id={uid + '-code'} name="code" readOnly={!!entry} defaultValue={entry?.code} required maxLength={32} /></Field>
        <Field label="Nombre" htmlFor={uid + '-name'}><Input id={uid + '-name'} name="name" defaultValue={entry?.name} required maxLength={100} /></Field>
        {['category', 'location'].includes(kind) && <Field label="Registro superior" htmlFor={uid + '-parent'}>
          <Select id={uid + '-parent'} name="parent" defaultValue={entry?.parent_id ?? ''}>
            <option value="">Ninguno</option>
            {rows.filter((item) => item.active && !item.parent_id && item.id !== entry?.id).map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
          </Select>
        </Field>}
        <Field label="Disponibilidad" htmlFor={uid + '-active'}>
          <Select id={uid + '-active'} name="active" defaultValue={String(entry?.active ?? true)}>
            <option value="true">Activo</option><option value="false">Inactivo</option>
          </Select>
        </Field>
        <Button type="submit" variant="primary" disabled={busy}>Guardar catálogo</Button>
      </form>
    </>}
    {error && <p className="text-sm text-critical" role="alert">{error}</p>}
    {status && <p className="text-sm text-ok" role="status">{status}</p>}
  </section>;
}
