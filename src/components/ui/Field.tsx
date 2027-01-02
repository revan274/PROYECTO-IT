import type { ReactNode } from 'react';

const LABEL_CLASSES = 'block text-xs font-medium text-text-muted';
const ERROR_CLASSES = 'px-1 text-xs font-medium text-critical';
const HINT_CLASSES = 'text-xs font-normal text-text-subtle';

export interface FieldProps {
  /** Etiqueta del campo. ReactNode para permitir composición. */
  label?: ReactNode;
  /** Indicador visual; el control conserva su atributo required nativo. */
  required?: boolean;
  /** Asociación explícita con el id del control. No se generan ids automáticos. */
  htmlFor?: string;
  /** Texto de ayuda. Se oculta mientras exista `error`. */
  hint?: ReactNode;
  /** Id para asociar la ayuda mediante aria-describedby. */
  hintId?: string;
  /** Mensaje de error del campo. */
  error?: ReactNode;
  /** Id para asociar el error mediante aria-describedby. */
  errorId?: string;
  className?: string;
  /** Un único control (Input, Select, TextArea o nativo). */
  children: ReactNode;
}

/**
 * Patrón semántico etiqueta + control + ayuda/error.
 * Solo flujo vertical interno; el layout externo es del consumidor.
 */
export function Field({ label, required, htmlFor, hint, hintId, error, errorId, className, children }: FieldProps) {
  const classes = ['space-y-1', className].filter(Boolean).join(' ');
  return (
    <div className={classes}>
      {label != null && (
        <label htmlFor={htmlFor} className={[LABEL_CLASSES, required && "after:content-['_*']"].filter(Boolean).join(' ')}>
          {label}
        </label>
      )}
      {children}
      {error
        ? <p id={errorId} className={ERROR_CLASSES}>{error}</p>
        : hint
          ? <p id={hintId} className={HINT_CLASSES}>{hint}</p>
          : null}
    </div>
  );
}
