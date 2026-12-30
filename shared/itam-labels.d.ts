export const ITAM_LABEL_TEMPLATE: string;
export const ITAM_LABEL_MAX_ITEMS: number;
export const ITAM_LABEL_MAX_COPIES: number;
export const ITAM_LABEL_MAX_TOTAL: number;
export const LABEL_CODE_PATTERN: RegExp;
export function normalizeLabelCode(value: unknown): string;
export function validLabelCode(value: unknown): boolean;
