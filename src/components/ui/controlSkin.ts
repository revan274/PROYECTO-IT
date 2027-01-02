/**
 * Pieles compartidas por los controles de formulario (Input, Select, TextArea).
 * Única fuente de verdad de clases; NO es un componente base ni una jerarquía.
 * El layout (w-full, flex-1, márgenes) es responsabilidad del consumidor.
 */

export type ControlVariant = 'form' | 'formMuted' | 'filter' | 'soft' | 'plain';

const CONTROL =
  'min-h-11 min-w-0 max-w-full rounded-control border border-border-strong bg-surface text-base sm:text-sm font-normal text-text placeholder:text-text-subtle outline-none disabled:opacity-50';

export const controlSkin: Record<ControlVariant, string> = {
  form: `px-3 py-2 ${CONTROL}`,
  formMuted: `px-3 py-2 ${CONTROL} bg-surface-sunken`,
  filter: `px-3 py-2 ${CONTROL}`,
  soft: `px-3 py-2 ${CONTROL}`,
  // Adaptador semántico para controles con una piel heredada aún no compartida.
  plain: '',
};

/** Estados de superficie para la variante `soft` (y futuras validaciones). */
export const controlStateSkin = {
  normal: '',
  invalid: 'border-critical bg-critical-soft ring-2 ring-critical/30',
};
