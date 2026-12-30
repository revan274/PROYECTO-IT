import { lazy, Suspense, useCallback, useEffect, useId, useState } from 'react';
import type { FormEvent } from 'react';
import { adoptItamAssets, loadItamAsset, loadItamCatalogs, loadItamPage, scanItamAsset } from '../../api/itam';
import type { ItamCatalogs, ItamDetail, ItamPage, ItamRow } from '../../api/itam';
import { ApiError, getApiErrorMessage } from '../../utils/api';
import { ItamAssetDialog } from '../itam/ItamAssetDialog';
import { ItamCatalogManager } from '../itam/ItamCatalogManager';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { EmptyState } from '../ui/EmptyState';
import { Field } from '../ui/Field';
import { Input } from '../ui/Input';
import { Select } from '../ui/Select';
import { panelSkin } from '../ui/panelSkin';

const filtersInitial = { q: '', sitio: '', categoryId: '', statusId: '', adoption: '' };
const ItamLabelsDialog = lazy(() => import('../itam/ItamLabelsDialog').then((module) => ({ default: module.ItamLabelsDialog })));

export default function ItamView({ onInventoryChanged }: { onInventoryChanged: () => Promise<void> }) {
  const uid = useId();
  const [filters, setFilters] = useState(filtersInitial);
  const [cursors, setCursors] = useState([0]);
  const [refresh, setRefresh] = useState(0);
  const [catalogs, setCatalogs] = useState<ItamCatalogs>();
  const [page, setPage] = useState<ItamPage>();
  const [detail, setDetail] = useState<ItamDetail>();
  const [dialog, setDialog] = useState<'new' | 'edit'>();
  const [showCatalogs, setShowCatalogs] = useState(false);
  const [labelSelection, setLabelSelection] = useState<{ assets: ItamRow[]; revision: number }>();
  const [chosen, setChosen] = useState<number[]>([]);
  const [ambiguous, setAmbiguous] = useState<ItamRow[]>([]);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [acting, setActing] = useState(false);
  const cursor = cursors.at(-1) ?? 0;
  const refreshCatalogs = useCallback(async () => setCatalogs(await loadItamCatalogs()), []);

  useEffect(() => {
    let ignore = false;
    void loadItamCatalogs().then((value) => {
      if (!ignore) setCatalogs(value);
    }).catch((cause) => { if (!ignore) setError(getApiErrorMessage(cause) || 'No se pudieron cargar los catálogos.'); });
    return () => { ignore = true; };
  }, [refresh]);

  useEffect(() => {
    const controller = new AbortController();
    const params = Object.fromEntries(Object.entries(filters).filter(([, value]) => value));
    if (cursor) params.after = String(cursor);
    // Diferir el inicio permite cancelar la navegación antes de enviar la petición.
    void Promise.resolve().then(async () => {
      if (controller.signal.aborted) return;
      setLoading(true);
      try {
        const result = await loadItamPage(params, controller.signal);
        if (!controller.signal.aborted) setPage(result);
      } catch (cause) {
        if (!controller.signal.aborted) {
          setPage(undefined);
          setError(getApiErrorMessage(cause) || 'No se pudo cargar el inventario.');
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    });
    return () => controller.abort();
  }, [cursor, filters, refresh]);

  function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    setChosen([]);
    setError('');
    setCursors([0]);
    setFilters({
      q: String(values.get('q') || '').trim(), sitio: String(values.get('sitio') || ''),
      categoryId: String(values.get('categoryId') || ''), statusId: String(values.get('statusId') || ''),
      adoption: filters.adoption,
    });
  }

  async function run(action: () => Promise<void>) {
    if (acting) return;
    setActing(true);
    setError('');
    setMessage('');
    try { await action(); }
    catch (cause) { setError(getApiErrorMessage(cause) || 'No se pudo completar la operación.'); }
    finally { setActing(false); }
  }

  const changed = () => {
    setRefresh((value) => value + 1);
    void onInventoryChanged();
  };
  const showDetail = async (id: number) => {
    setAmbiguous([]);
    setDetail(await loadItamAsset(id));
  };
  const scan = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const code = String(new FormData(event.currentTarget).get('code') || '').trim();
    if (!code) return;
    void run(async () => {
      setAmbiguous([]);
      try {
        const asset = await scanItamAsset(code);
        await showDetail(asset.id);
      } catch (cause) {
        if (cause instanceof ApiError && cause.status === 409) {
          let result: { matches?: ItamRow[] } | undefined;
          try { result = JSON.parse(cause.message); } catch { /* Mostrar el error original si no es JSON. */ }
          if (Array.isArray(result?.matches) && result.matches.length) { setAmbiguous(result.matches); return; }
        }
        throw cause;
      }
    });
  };

  const adopt = () => page && void run(async () => {
    const result = await adoptItamAssets(chosen, page.revision);
    const unresolved = result.items.filter((item) => item.issues.length);
    setMessage(`${result.items.length - unresolved.length} activos incorporados.${unresolved.length ? ' Pendientes de revisión: ' + unresolved.length + '.' : ''}`);
    setChosen([]);
    setCursors([0]);
    changed();
  });
  const catalogName = (id: number | null) => catalogs?.entries.find((entry) => entry.id === id)?.name;
  const awaiting = filters.adoption === 'pending';

  return (
    <section className="min-w-0 space-y-4" aria-labelledby={uid + '-title'}>
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 id={uid + '-title'} className="text-2xl font-semibold">Gestión de activos</h1>
        <div className="flex flex-wrap gap-2">
          {page?.canManage && <>
            <Button onClick={() => setShowCatalogs(!showCatalogs)} aria-expanded={showCatalogs}>Catálogos de activos</Button>
            <Button aria-pressed={awaiting} onClick={() => {
              setChosen([]); setCursors([0]); setFilters({ ...filters, adoption: awaiting ? '' : 'pending' });
            }}>{awaiting ? 'Ver todo el inventario' : 'Revisar inventario anterior'}</Button>
          </>}
          {page?.canWrite && catalogs && <Button variant="primary" onClick={() => setDialog('new')}>Registrar activo</Button>}
        </div>
      </header>

      {showCatalogs && catalogs && page?.canManage && <ItamCatalogManager catalogs={catalogs} onSaved={refreshCatalogs} />}

      <div className={`${panelSkin.solid} space-y-3 p-4`}>
        <form className="flex flex-wrap items-end gap-3" onSubmit={search}>
          <Field label="Buscar inventario" htmlFor={uid + '-q'}>
            <Input id={uid + '-q'} name="q" type="search" maxLength={160} placeholder="Código, serie o equipo" />
          </Field>
          <Field label="Sucursal" htmlFor={uid + '-site'}>
            <Select id={uid + '-site'} name="sitio"><option value="">Todas</option>
              {catalogs?.branches.map((branch) => <option key={branch.code} value={branch.code}>{branch.name}</option>)}
            </Select>
          </Field>
          <Field label="Categoría" htmlFor={uid + '-category'}>
            <Select id={uid + '-category'} name="categoryId"><option value="">Todas</option>
              {catalogs?.entries.filter((row) => row.kind === 'category').map((row) => <option key={row.id} value={row.id}>{row.name}</option>)}
            </Select>
          </Field>
          <Field label="Estado" htmlFor={uid + '-status'}>
            <Select id={uid + '-status'} name="statusId"><option value="">Todos</option>
              {catalogs?.entries.filter((row) => row.kind === 'status').map((row) => <option key={row.id} value={row.id}>{row.name}</option>)}
            </Select>
          </Field>
          <Button type="submit">Buscar</Button>
        </form>
        <form className="flex flex-wrap items-end gap-3" onSubmit={scan}>
          <Field label="Escanear o escribir identificador" htmlFor={uid + '-scan'}>
            <Input id={uid + '-scan'} name="code" autoComplete="off" maxLength={320} required />
          </Field>
          <Button disabled={acting} type="submit">Consultar código</Button>
        </form>
        {!!ambiguous.length && <div className="space-y-2" role="status">
          <p>El código coincide con varios activos. Selecciona el equipo.</p>
          <div className="flex flex-wrap gap-2">{ambiguous.map((item) => <Button key={item.id} disabled={acting}
            onClick={() => void run(() => showDetail(item.id))}>{item.labelCode || item.code || item.tag} · {item.tipo} · {item.sitio || 'Sin sucursal'}</Button>)}</div>
        </div>}
      </div>

      {error && <p role="alert" className="text-sm text-critical">{error}</p>}
      {message && <p role="status" className="text-sm text-ok">{message}</p>}

      {detail && <section className={`${panelSkin.solid} space-y-3 p-4`} aria-label="Ficha del activo">
        <div className="flex flex-wrap justify-between gap-2">
          <h2 className="font-semibold">{detail.nombreVisible || [detail.tipo, detail.marca, detail.modelo].filter(Boolean).join(' ')} · {detail.labelCode || detail.code || detail.tag}</h2>
          <div className="flex flex-wrap gap-2">
            {page?.canWrite && catalogs && <Button onClick={() => setDialog('edit')}>Editar ficha</Button>}
            {page?.labelsAvailable && <Button onClick={() => setLabelSelection({ assets: [detail], revision: detail.revision })}>
              {page.canIssueLabels ? 'Etiquetas e historial' : 'Historial de etiquetas'}
            </Button>}
            <Button onClick={() => setDetail(undefined)}>Cerrar ficha</Button>
          </div>
        </div>
        <dl className="grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-3">
          {[
            ['Identidad técnica', detail.code], ['Etiqueta anterior', detail.tag], ['Otras referencias', detail.previousIdentifiers.join(', ')],
            ['Serie', detail.serial], ['Sucursal', detail.sitio], ['Categoría', catalogName(detail.categoryId)],
            ['Departamento', catalogName(detail.departmentId) || detail.departamento],
            ['Ubicación', [catalogName(detail.locationId), detail.ubicacion].filter(Boolean).join(' · ')],
            ['Estado', catalogName(detail.statusId) || detail.estado], ['Responsable', detail.responsable],
            ['Fecha de adquisición', detail.fechaCompra], ['Garantía', detail.garantia],
            ...(detail.valorAdquisicion ? [['Valor', detail.valorAdquisicion + ' ' + detail.moneda]] : []),
            ...(detail.comentarios ? [['Observaciones', detail.comentarios]] : []),
          ].map(([label, value]) => <div key={label} className="min-w-0 break-words"><dt className="text-text-muted">{label}</dt><dd>{value || '—'}</dd></div>)}
        </dl>
      </section>}

      <section className={`${panelSkin.solid} space-y-3 p-4`} aria-label={awaiting ? 'Activos pendientes de incorporación' : 'Inventario ITAM'} aria-busy={loading}>
        {!awaiting && page?.canIssueLabels && <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm">Selecciona activos incorporados para emitir etiquetas de 60 × 40 mm.</p>
          <Button disabled={loading || acting || !chosen.length} onClick={() => setLabelSelection({ assets: page.items.filter((item) => chosen.includes(item.id)), revision: page.revision })}>
            Etiquetar seleccionados ({chosen.length})
          </Button>
        </div>}
        {awaiting && <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm">Selecciona los activos revisados para asignarles un código permanente.</p>
          <Button variant="primary" disabled={loading || acting || !chosen.length} onClick={adopt}>Incorporar seleccionados ({chosen.length})</Button>
        </div>}
        {loading && <p role="status">Cargando inventario…</p>}
        {!loading && page && !page.items.length && <EmptyState title="No hay activos con estos filtros" compact />}
        {!loading && page?.items.map((item) => <div key={item.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-border py-3 last:border-b-0">
          <div className="min-w-0 flex-1 break-words">
            <p className="font-medium">{item.nombreVisible || [item.tipo, item.marca, item.modelo].filter(Boolean).join(' ')}</p>
            <p className="text-sm text-text-muted">{[item.labelCode || item.code || item.tag, item.sitio || 'Sin sucursal', item.serial].filter(Boolean).join(' · ')}</p>
            {!!item.issues?.length && <p className="text-sm text-warning">{item.issues.join(' · ')}</p>}
          </div>
          <Badge variant={item.estado}>{catalogName(item.statusId) || item.estado}</Badge>
          {(awaiting || page.canIssueLabels) && <label className="flex min-h-11 items-center gap-2 text-sm">
            <Input variant="plain" type="checkbox" disabled={acting || !!item.issues?.length || (!awaiting && !item.code)} checked={chosen.includes(item.id)}
              onChange={(event) => setChosen(event.target.checked ? [...chosen, item.id] : chosen.filter((id) => id !== item.id))} />
            Seleccionar {item.tag}
          </label>}
          <Button disabled={acting} aria-label={'Ver ficha ' + (item.labelCode || item.tag)} onClick={() => void run(() => showDetail(item.id))}>Ver ficha<span className="sr-only"> {item.tag}</span></Button>
        </div>)}
        <div className="flex flex-wrap justify-end gap-2">
          <Button disabled={loading || acting || cursors.length <= 1} onClick={() => { setChosen([]); setCursors(cursors.slice(0, -1)); }}>Anterior</Button>
          <Button disabled={loading || acting || !page?.nextCursor} onClick={() => { if (page?.nextCursor) { setChosen([]); setCursors([...cursors, page.nextCursor]); } }}>Siguiente</Button>
        </div>
      </section>
      {labelSelection && <Suspense fallback={<p role="status">Cargando etiquetado…</p>}><ItamLabelsDialog assets={labelSelection.assets} revision={labelSelection.revision} canIssue={!!page?.canIssueLabels}
        onClose={() => setLabelSelection(undefined)} onChanged={() => {
          changed();
          if (detail) void loadItamAsset(detail.id).then(setDetail).catch(() => setError('Vuelve a abrir la ficha para actualizar su revisión.'));
        }} /></Suspense>}
      {dialog && catalogs && <ItamAssetDialog asset={dialog === 'edit' ? detail : undefined}
        catalogs={catalogs} onClose={() => setDialog(undefined)} onSaved={(asset) => {
          setDialog(undefined); setDetail(asset); setMessage('Activo guardado.'); changed();
        }} />}
    </section>
  );
}
