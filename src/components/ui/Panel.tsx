import type { ComponentProps } from 'react';

/** Superficie compartida; el espaciado y la distribución pertenecen al consumidor. */
export function Panel({ className = '', ...props }: ComponentProps<'section'>) {
  return <section className={`rounded-(--radius-card) border border-border bg-surface shadow-(--shadow-card) ${className}`} {...props} />;
}
