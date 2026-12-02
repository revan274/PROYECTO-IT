import type { HTMLAttributes } from 'react';
import { normalizeForCompare } from '../../utils/format';

type Tone = 'neutral' | 'ok' | 'warning' | 'critical' | 'info';

export interface BadgeProps extends HTMLAttributes<HTMLSpanElement> {
  variant?: string;
}

const TONES: Record<Tone, string> = {
  neutral: 'bg-surface-sunken text-text-muted border-transparent',
  ok: 'bg-ok-soft text-ok border-transparent',
  warning: 'bg-warning-soft text-warning border-transparent',
  critical: 'bg-critical-soft text-critical border-transparent',
  info: 'bg-info-soft text-info border-transparent',
};

const STATE_TONES: Record<string, Tone> = {
  // Niveles de stock de insumos
  agotado: 'critical',
  bajo: 'warning',
  ok: 'ok',
  critica: 'critical',
  operativo: 'ok',
  falla: 'critical',
  abierto: 'info',
  'en proceso': 'info',
  'en espera': 'warning',
  resuelto: 'ok',
  cerrado: 'neutral',
  presencial: 'info',
  presencial_fuera_de_horario: 'info',
  remoto: 'info',
  remoto_fuera_de_horario: 'info',
  traslado: 'ok',
  entrada: 'ok',
  salida: 'warning',
  baja: 'neutral',
  'baja logica': 'neutral',
  'baja activo': 'neutral',
  'baja usuario': 'neutral',
  'alta activo': 'ok',
  'alta usuario': 'ok',
  'registro nuevo': 'ok',
  'nuevo ticket': 'info',
  'ticket creado': 'info',
  'ticket en proceso': 'info',
  'ticket en espera': 'warning',
  'ticket resuelto': 'ok',
  'ticket cerrado': 'neutral',
  'ticket eliminado': 'critical',
  'asignacion ticket': 'info',
  'comentario ticket': 'info',
  'adjunto ticket': 'info',
  'catalogos actualizados': 'info',
  'importacion activos': 'info',
  'importacion inventario': 'info',
};

function inferTone(key: string): Tone {
  // Etiquetas de SLA: "SLA VENCIDO", "SLA 30 MIN", "SLA 2 H", "SLA CERRADO".
  if (key.startsWith('sla ') || key.includes('sin sla')) {
    if (key.includes('vencido')) return 'critical';
    if (key.includes('min')) return 'warning';
    if (/\d+\s*h$/.test(key)) return 'ok';
    return 'neutral';
  }
  if (key.includes('baja')) return 'neutral';
  if (key.includes('error') || key.includes('elimin')) return 'critical';
  if (key.includes('entrada') || key.includes('alta') || key.includes('resuelto')) return 'ok';
  if (key.includes('salida') || key.includes('espera')) return 'warning';
  if (key.includes('proceso') || key.includes('asign')) return 'info';
  return 'neutral';
}

export function Badge({ children, variant, className, ...rest }: BadgeProps) {
  const key = normalizeForCompare(String(variant || 'default'));
  const tone = STATE_TONES[key] ?? inferTone(key);

  return (
    <span
      className={['px-2.5 py-0.5 rounded-pill text-xs font-medium border', TONES[tone], className].filter(Boolean).join(' ')}
      {...rest}
    >
      {children}
    </span>
  );
}
