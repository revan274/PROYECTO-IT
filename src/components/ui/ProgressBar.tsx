import type { HTMLAttributes } from 'react';

export type ProgressBarTone = 'brand' | 'neutral' | 'ok' | 'warning' | 'critical';

export interface ProgressBarProps extends Omit<HTMLAttributes<HTMLDivElement>, 'children'> {
  value: number;
  /** Por defecto 100. */
  max?: number;
  tone?: ProgressBarTone;
  className?: string;
}

const FILL: Record<ProgressBarTone, string> = {
  brand: 'bg-brand',
  neutral: 'bg-text-muted',
  ok: 'bg-ok',
  warning: 'bg-warning',
  critical: 'bg-critical',
};

/** Porcentaje acotado a 0..100; protege contra max 0, negativo o NaN. */
function toPercent(value: number, max: number): number {
  if (!Number.isFinite(value) || !Number.isFinite(max) || max <= 0) return 0;
  return Math.min(100, Math.max(0, (value / max) * 100));
}

export function ProgressBar({ value, max = 100, tone = 'neutral', className, ...rest }: ProgressBarProps) {
  const percent = toPercent(value, max);
  const classes = ['h-1.5 w-full rounded-full bg-surface-sunken overflow-hidden', className]
    .filter(Boolean)
    .join(' ');
  return (
    <div
      {...rest}
      role="progressbar"
      aria-valuenow={Number.isFinite(value) ? value : 0}
      aria-valuemin={0}
      aria-valuemax={Number.isFinite(max) ? max : 100}
      className={classes}
    >
      <div className={`progress-fill h-full rounded-full ${FILL[tone]}`} style={{ width: `${percent}%` }} />
    </div>
  );
}
