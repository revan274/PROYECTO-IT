/** Contrato de etiqueta compartido. El código se confirma una vez; no expresa la ubicación vigente. */
export const ITAM_LABEL_TEMPLATE = 'gigantes-code128-60x40-v1';
export const ITAM_LABEL_MAX_ITEMS = 50;
export const ITAM_LABEL_MAX_COPIES = 10;
export const ITAM_LABEL_MAX_TOTAL = 100;
export const LABEL_CODE_PATTERN = /^[A-Z0-9]+(?:-[A-Z0-9]+)+$/;

export function normalizeLabelCode(value) {
  return typeof value === 'string' ? value.trim().toUpperCase() : '';
}

export function validLabelCode(value) {
  return typeof value === 'string' && value.length <= 32 && LABEL_CODE_PATTERN.test(value);
}
