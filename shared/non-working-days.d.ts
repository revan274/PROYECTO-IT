export interface NonWorkingDay { fecha: string; nombre: string; }
export const MAX_NON_WORKING_DAYS: number;
export function isRealCalendarDate(value: unknown): boolean;
export function validateNonWorkingDays(value: unknown): { ok: true; days: NonWorkingDay[] } | { ok: false; error: string };
export function normalizeNonWorkingDays(value?: unknown): NonWorkingDay[];
export function formatNonWorkingDayDate(fecha: string): string;
