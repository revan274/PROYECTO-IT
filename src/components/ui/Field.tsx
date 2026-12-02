import type { ReactNode } from 'react';

const LABEL_CLASSES = 'block text-xs font-medium text-text-muted';
const ERROR_CLASSES = 'px-1 text-xs font-medium text-critical';
const HINT_CLASSES = 'text-xs font-normal text-text-subtle';

export interface FieldProps {
  /** Etiqueta del campo. ReactNode para permitir composición. */
  label?: ReactNode;
  /** Asociación explícita con el id del control. No se generan ids automáticos. */
  htmlFor?: string;
  /** Texto de ayuda. Se oculta mientras exista `error`. */
  hint?: ReactNode;
  /** Mensaje de error del campo. */
  error?: ReactNode;
  className?: string;
  /** Un único control (Input, Select, TextArea o nativo). */
  children: ReactNode;
}

/**
 * Patrón semántico etiqueta + control + ayuda/error.
 * Solo flujo vertical interno; el layout externo es del consumidor.
 */
export function Field({ label, htmlFor, hint, error, className, children }: FieldProps) {
  const classes = ['space-y-1', className].filter(Boolean).join(' ');
  return (
    <div className={classes}>
      {label != null && (
        <label htmlFor={htmlFor} className={LABEL_CLASSES}>
          {label}
        </label>
      )}
      {children}
      {error
        ? <p className={ERROR_CLASSES}>{error}</p>
        : hint
          ? <p className={HINT_CLASSES}>{hint}</p>
          : null}
    </div>
  );
}
