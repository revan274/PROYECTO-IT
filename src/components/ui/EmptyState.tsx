import type { HTMLAttributes, ReactNode } from 'react';

export interface EmptyStateProps extends HTMLAttributes<HTMLDivElement> {
  title: string;
  description?: string;
  /** Icono de lucide-react ya instanciado. */
  icon?: ReactNode;
  action?: ReactNode;
  /** Altura reducida, para huecos dentro de una tarjeta en vez de una vista entera. */
  compact?: boolean;
  className?: string;
}

/** Estado vacío único: sin fondo ni borde propios, válido en tarjeta o celda de tabla. */
export function EmptyState({ title, description, icon, action, compact, className, ...props }: EmptyStateProps) {
  const classes = ['flex flex-col items-center justify-center px-4 text-center', compact ? 'py-4' : 'py-12', className]
    .filter(Boolean)
    .join(' ');
  return (
    <div className={classes} {...props}>
      {icon && (
        <div
          aria-hidden="true"
          className="mb-3 flex h-12 w-12 items-center justify-center rounded-full border border-border bg-surface-sunken text-text-subtle"
        >
          {icon}
        </div>
      )}
      <p className={compact ? 'text-sm font-medium text-text-subtle' : 'text-base font-semibold text-text'}>{title}</p>
      {description && <p className="mt-1 max-w-sm text-sm text-text-subtle">{description}</p>}
      {action && <div className="mt-4 flex flex-wrap justify-center gap-2">{action}</div>}
    </div>
  );
}
