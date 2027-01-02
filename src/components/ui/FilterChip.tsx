import type { ButtonHTMLAttributes } from 'react';

export type FilterChipTone = 'neutral' | 'critical' | 'warning' | 'brand';

const BASE = 'min-h-11 min-w-11 px-3 py-2 rounded-control text-sm font-medium border transition-colors';

/** Par activo/inactivo por tono. Todos funcionan sobre superficies claras y oscuras. */
const TONES: Record<FilterChipTone, { active: string; inactive: string }> = {
  neutral: {
    active: 'bg-brand-soft text-brand-text border-brand',
    inactive: 'bg-surface text-text-muted border-border-strong hover:bg-surface-hover',
  },
  critical: {
    active: 'bg-critical text-on-state border-critical',
    inactive: 'bg-surface text-critical border-border-strong hover:bg-critical-soft',
  },
  warning: {
    active: 'bg-warning text-on-state border-warning',
    inactive: 'bg-surface text-warning border-border-strong hover:bg-warning-soft',
  },
  brand: {
    active: 'bg-brand text-on-brand border-brand',
    inactive: 'bg-surface text-text-muted border-border-strong hover:bg-brand-soft hover:text-brand-text',
  },
};

export interface FilterChipProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  /** Estado de selección del filtro (obligatorio: un chip ES una selección). */
  active: boolean;
  tone?: FilterChipTone;
}

export function FilterChip({
  active,
  tone = 'neutral',
  className,
  type = 'button',
  children,
  ...rest
}: FilterChipProps) {
  const toneClasses = TONES[tone][active ? 'active' : 'inactive'];
  const classes = [BASE, toneClasses, className].filter(Boolean).join(' ');
  return (
    <button type={type} className={classes} aria-pressed={active} {...rest}>
      {children}
    </button>
  );
}
