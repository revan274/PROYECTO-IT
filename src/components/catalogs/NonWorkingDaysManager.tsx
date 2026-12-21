import { useId, useState } from 'react';
import type { NonWorkingDay } from '../../../shared/non-working-days.js';
import { MAX_NON_WORKING_DAYS, formatNonWorkingDayDate, normalizeNonWorkingDays, validateNonWorkingDays } from '../../../shared/non-working-days.js';
import { Button } from '../ui/Button';
import { Input } from '../ui/Input';
import { Field } from '../ui/Field';
import { Panel } from '../ui/Panel';
import { EmptyState } from '../ui/EmptyState';
import { ConfirmDialog } from '../modals/ConfirmDialog';

interface Props {
  days: NonWorkingDay[];
  canManage: boolean;
  today: string;
  onSave: (days: NonWorkingDay[]) => Promise<boolean>;
}

export function NonWorkingDaysManager({ days, canManage, today, onSave }: Props) {
  const id = useId();
  const [fecha, setFecha] = useState('');
  const [nombre, setNombre] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [removing, setRemoving] = useState<NonWorkingDay | null>(null);
  if (!canManage) return null;
  const ordered = normalizeNonWorkingDays(days);
  const save = async (next: NonWorkingDay[], adding: boolean) => {
    if (saving) return;
    const result = validateNonWorkingDays(next);
    if (!result.ok) { setError(result.error); return; }
    setError('');
    setSaving(true);
    try {
      if (await onSave(result.days)) {
        if (adding) { setFecha(''); setNombre(''); }
        else setRemoving(null);
      }
    } finally { setSaving(false); }
  };
  const group = (title: string, list: NonWorkingDay[]) => list.length > 0 && <div className="space-y-3">
    <h3 className="font-semibold text-text">{title}</h3>
    <ul className="space-y-3">{list.map((day) => <li key={day.fecha} className="flex min-w-0 flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0 break-words text-text [overflow-wrap:anywhere]"><time dateTime={day.fecha}>{formatNonWorkingDayDate(day.fecha)}</time><p className="text-sm text-text-muted">{day.nombre}</p></div>
      <Button variant="danger" className="min-h-11 shrink-0" disabled={saving}
        aria-label={`Quitar ${formatNonWorkingDayDate(day.fecha)}, ${day.nombre}`} onClick={() => setRemoving(day)}>Quitar</Button>
    </li>)}</ul>
  </div>;
  return <Panel className="min-w-0 space-y-5 p-4 sm:p-6" aria-labelledby={`${id}-title`}>
    <div className="space-y-2">
      <h2 id={`${id}-title`} className="text-xl font-semibold text-text">Días no laborables</h2>
      <p className="text-sm text-text-muted">Aplica a los tickets nuevos, reabiertos o con cambio de prioridad. Los demás conservan su fecha límite.</p>
    </div>
    <form className="grid min-w-0 gap-3 sm:grid-cols-2" onSubmit={(event) => { event.preventDefault(); void save([...ordered, { fecha, nombre }], true); }}>
      <Field label="Fecha" htmlFor={`${id}-date`}><Input id={`${id}-date`} type="date" required value={fecha}
        className="w-full min-w-0" disabled={saving} onChange={(event) => setFecha(event.target.value)} /></Field>
      <Field label="Nombre" htmlFor={`${id}-name`}><Input id={`${id}-name`} required maxLength={80} value={nombre}
        className="w-full min-w-0" disabled={saving} onChange={(event) => setNombre(event.target.value)} /></Field>
      {error && <p role="alert" className="text-sm text-critical sm:col-span-2">{error}</p>}
      <Button type="submit" variant="primary" className="min-h-11 sm:col-span-2 sm:justify-self-start" disabled={saving || days.length >= MAX_NON_WORKING_DAYS}>
        {saving ? 'Guardando…' : 'Agregar día'}
      </Button>
    </form>
    {days.length === 0 && <EmptyState compact title="No hay días no laborables" description="Agrega las fechas que el negocio acuerde no trabajar." />}
    {group('Próximos', ordered.filter((day) => day.fecha >= today))}
    {group('Pasados', ordered.filter((day) => day.fecha < today))}
    {removing && <ConfirmDialog title="Quitar día no laborable" confirmLabel="Quitar" message={`¿Quitar ${formatNonWorkingDayDate(removing.fecha)}, ${removing.nombre}?`}
      onCancel={() => { if (!saving) setRemoving(null); }} onConfirm={() => { void save(ordered.filter((day) => day.fecha !== removing.fecha), false); }} />}
  </Panel>;
}
