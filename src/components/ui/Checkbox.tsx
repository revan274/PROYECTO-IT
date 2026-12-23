import type { InputHTMLAttributes } from 'react';
import { Input } from './Input';

export interface CheckboxProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> {
  /** Obligatorio: asocia la etiqueta con el control. */
  id: string;
}

/** Casilla con su etiqueta. `className` es layout de la etiqueta; el resto de props va al control. */
export function Checkbox({ id, className, children, ...rest }: CheckboxProps) {
  const classes = ['flex w-fit items-center gap-2 text-xs font-medium text-text-muted', className].filter(Boolean).join(' ');
  return (
    <label htmlFor={id} className={classes}>
      <Input
        {...rest}
        id={id}
        variant="plain"
        type="checkbox"
        className="h-4 w-4 rounded border-border-strong text-brand focus:ring-brand"
      />
      {children}
    </label>
  );
}
