import type { ButtonHTMLAttributes } from 'react';

export type ButtonVariant =
  | 'primary'
  | 'secondary'
  | 'dark'
  | 'danger'
  | 'success'
  | 'quietDanger'
  | 'quietSuccess'
  | 'close'
  | 'plain';
export type ButtonSize = 'bare' | 'icon' | 'sm' | 'md' | 'lg' | 'toolbar' | 'cta';

const BASE = 'inline-flex min-h-11 min-w-11 items-center justify-center font-medium transition-[color,background-color,border-color,opacity,transform,scale] duration-150';

/** Piel: color, borde, hover y opacidad de deshabilitado. */
const VARIANTS: Record<ButtonVariant, string> = {
  primary: 'bg-brand text-on-brand hover:bg-brand-strong disabled:opacity-50',
  secondary: 'border border-border-strong bg-surface text-text-muted hover:bg-surface-hover disabled:opacity-50',
  dark: 'bg-text text-surface hover:opacity-90 disabled:opacity-50',
  danger: 'bg-critical text-on-state hover:brightness-90 disabled:opacity-50',
  success: 'bg-ok text-on-state hover:brightness-90 disabled:opacity-50',
  // Acción destructiva o positiva secundaria: peso de `secondary`, color de estado.
  quietDanger: 'border border-border-strong bg-surface text-critical hover:bg-critical-soft disabled:opacity-50',
  quietSuccess: 'border border-border-strong bg-surface text-ok hover:bg-ok-soft disabled:opacity-50',
  // Cerrar modal (X)
  close: 'text-text-subtle hover:text-critical disabled:opacity-40',
  // Base semántica para controles cuya piel completa pertenece a un patrón consumidor.
  plain: 'disabled:opacity-50',
};

/** Forma: padding, tipografía, radio y ancho. */
const SIZES: Record<ButtonSize, string> = {
  bare: '',
  icon: 'w-11 h-11 rounded-control',
  sm: 'gap-2 px-4 py-2.5 text-sm rounded-control',
  md: 'gap-2 px-5 py-2.5 text-sm rounded-control',
  lg: 'gap-2 px-6 py-3 text-sm rounded-control',
  // Barra de acciones de vista (responsive)
  toolbar: 'gap-2 w-full xl:w-auto min-w-0 px-5 py-2.5 sm:px-6 sm:py-3 text-sm leading-tight rounded-control',
  // CTA de formulario/login a ancho completo
  cta: 'gap-2 w-full py-3 text-sm font-semibold shadow-raised rounded-control',
};

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
}

export function Button({
  variant = 'secondary',
  size = 'sm',
  className,
  type = 'button',
  children,
  ...rest
}: ButtonProps) {
  const classes = [BASE, VARIANTS[variant], SIZES[size], size !== 'bare' && 'enabled:active:scale-[0.96]', className].filter(Boolean).join(' ');
  return (
    <button type={type} className={classes} {...rest}>
      {children}
    </button>
  );
}
