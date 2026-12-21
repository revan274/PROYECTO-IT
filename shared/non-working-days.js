export const MAX_NON_WORKING_DAYS = 200;

export function isRealCalendarDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function validateNonWorkingDays(value) {
  if (!Array.isArray(value)) return { ok: false, error: 'Los días no laborables deben ser una lista.' };
  if (value.length > MAX_NON_WORKING_DAYS) return { ok: false, error: 'Se permiten como máximo 200 días no laborables.' };
  const seen = new Set();
  const days = [];
  for (const entry of value) {
    if (!isRealCalendarDate(entry?.fecha)) return { ok: false, error: 'Cada día no laborable necesita una fecha real en formato YYYY-MM-DD.' };
    const nombre = typeof entry.nombre === 'string' ? entry.nombre.trim() : '';
    if (!nombre || nombre.length > 80) return { ok: false, error: 'El nombre del día no laborable es obligatorio y debe tener hasta 80 caracteres.' };
    if (seen.has(entry.fecha)) return { ok: false, error: `La fecha ${entry.fecha} está repetida.` };
    seen.add(entry.fecha);
    days.push({ fecha: entry.fecha, nombre });
  }
  return { ok: true, days: days.sort((a, b) => a.fecha.localeCompare(b.fecha)) };
}

/** Lectura tolerante: omite entradas inválidas, conserva la primera fecha válida y limita a 200.
 * La escritura debe usar validateNonWorkingDays para rechazar el conjunto completo si es inválido.
 */
export function normalizeNonWorkingDays(value) {
  if (!Array.isArray(value)) return [];
  const seen = new Set();
  const days = [];
  for (const entry of value) {
    if (!isRealCalendarDate(entry?.fecha)) continue;
    const nombre = typeof entry.nombre === 'string' ? entry.nombre.trim() : '';
    if (!nombre || nombre.length > 80 || seen.has(entry.fecha)) continue;
    seen.add(entry.fecha);
    days.push({ fecha: entry.fecha, nombre });
    if (days.length === MAX_NON_WORKING_DAYS) break;
  }
  return days.sort((a, b) => a.fecha.localeCompare(b.fecha));
}

export function formatNonWorkingDayDate(fecha) {
  return new Intl.DateTimeFormat('es-MX', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })
    .format(new Date(`${fecha}T12:00:00.000Z`));
}
