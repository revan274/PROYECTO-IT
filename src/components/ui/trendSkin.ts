/** Traduce los tonos de métricas heredados a los tokens accesibles de ambos temas. */
export function trendTone(value: string) {
  if (value === 'text-green-500') return 'text-ok';
  if (value === 'text-red-500') return 'text-critical';
  if (value === 'text-slate-400') return 'text-text-subtle';
  return value;
}
