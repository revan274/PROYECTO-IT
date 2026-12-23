import type { KeyboardEvent } from 'react';
import { NORMALIZED_API_BASE_URL } from '../constants/app';
import { ApiError, isCurrentSessionError } from './app';

export function formatDateTime(value?: string | null): string {
  if (!value) return 'N/D';
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return value;
  return parsed.toLocaleString();
}

// Variante corta para listas largas. `formatDateTime` alimenta auditoria, adjuntos,
// exportaciones a Excel y reportes impresos, donde el segundo y el ano completo si
// importan; en la lista de tickets solo estorban. Por eso es una funcion aparte y no
// un cambio en la de siempre.
export function formatDateTimeCompact(value?: string | null, nowMs = Date.now()): string {
  if (!value) return 'N/D';
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return value;
  const esOtroAno = parsed.getFullYear() !== new Date(nowMs).getFullYear();
  return parsed.toLocaleString(undefined, {
    day: 'numeric',
    month: 'short',
    ...(esOtroAno ? { year: 'numeric' as const } : {}),
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function normalizeLooseDateString(value?: string | null): string {
  return String(value || '')
    .trim()
    .replace(/\sa\.\s*m\./gi, ' AM')
    .replace(/\sp\.\s*m\./gi, ' PM')
    .replace(/\./g, '');
}

export function parseDateToTimestamp(value?: string | null): number | null {
  const raw = String(value || '').trim();
  if (!raw) return null;
  const dateOnlyMatch = raw.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (dateOnlyMatch) {
    const year = Number(dateOnlyMatch[1]);
    const month = Number(dateOnlyMatch[2]);
    const day = Number(dateOnlyMatch[3]);
    const localDate = new Date(year, month - 1, day);
    if (
      localDate.getFullYear() === year
      && localDate.getMonth() === month - 1
      && localDate.getDate() === day
    ) {
      return localDate.getTime();
    }
  }

  const parsed = new Date(raw);
  if (!Number.isNaN(parsed.getTime())) return parsed.getTime();

  const normalized = normalizeLooseDateString(raw);
  const fallback = new Date(normalized);
  return Number.isNaN(fallback.getTime()) ? null : fallback.getTime();
}

export function formatBytes(value?: number): string {
  const size = Number(value);
  if (!Number.isFinite(size) || size <= 0) return '0 B';
  if (size < 1024) return `${size} B`;
  if (size < 1024 * 1024) return `${Math.round((size / 1024) * 10) / 10} KB`;
  return `${Math.round((size / (1024 * 1024)) * 10) / 10} MB`;
}

export function normalizeForCompare(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase();
}

export function tokenizeSearchQuery(value: string): string[] {
  const normalized = normalizeForCompare(value).replace(/\s+/g, ' ');
  if (!normalized) return [];
  return normalized.split(' ').filter(Boolean);
}

export function includesAllSearchTokens(normalizedHaystack: string, tokens: string[]): boolean {
  if (tokens.length === 0) return true;
  return tokens.every((token) => normalizedHaystack.includes(token));
}

export function preventInvalidIntegerInputKeys(event: KeyboardEvent<HTMLInputElement>): void {
  if (event.key === 'e' || event.key === 'E' || event.key === '+' || event.key === '-' || event.key === '.') {
    event.preventDefault();
  }
}

export function digitsOnly(value: string): string {
  return value.replace(/[^\d]/g, '');
}

export function escapeHtml(value: string): string {
  return String(value || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Número listo para interpolar en el HTML de un reporte imprimible.
 *
 * Los generadores de `src/reports/` escapan todo lo que es texto, pero dejaban pasar sin
 * escapar los campos que el tipo declara `number` — `ticket.id`, los contadores de cada
 * fila. Eso es seguro solo mientras el tipo se cumpla, y los tipos de TypeScript se borran
 * en runtime: el valor llega de `/api/bootstrap` por `JSON.parse` y `apiRequest`
 * (`src/utils/app.ts`) lo castea a `T` sin validar la forma. Si alguna vez ese campo
 * viniera como string —otro driver de Postgres, una columna migrada a `text`, un endpoint
 * nuevo que serializa distinto— entraría crudo en el documento.
 *
 * Importa más de lo que parece por dónde se pinta ese HTML: `openPrintWindow` lo escribe
 * con `document.write` sobre `window.open('', '_blank')`, que es about:blank del MISMO
 * origen, así que un script inyectado ahí lee el `sessionStorage` donde vive el token.
 *
 * No alcanza con `Number(x) || 0`: eso deja pasar `Infinity`. Un valor no finito se
 * reporta como `0`, que es visiblemente incorrecto en el reporte y por lo tanto detectable,
 * en vez de romper el documento.
 */
export function safeNumber(value: unknown): string {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? String(parsed) : '0';
}

export function sanitizeFileToken(value: string): string {
  const normalized = normalizeForCompare(value).replace(/[^a-z0-9]+/g, '-');
  const compact = normalized.replace(/^-+|-+$/g, '');
  return compact || 'activo';
}

export function formatRetryDelay(seconds: number): string {
  const totalSeconds = Math.max(1, Math.trunc(seconds));
  if (totalSeconds < 60) {
    return `${totalSeconds} segundo${totalSeconds === 1 ? '' : 's'}`;
  }

  const minutes = Math.ceil(totalSeconds / 60);
  if (minutes < 60) {
    return `${minutes} minuto${minutes === 1 ? '' : 's'}`;
  }

  const hours = Math.ceil(minutes / 60);
  return `${hours} hora${hours === 1 ? '' : 's'}`;
}

export function getApiErrorMessage(error: unknown): string {
  if (!(error instanceof Error)) return '';
  const message = error.message || '';
  if (/failed to fetch/i.test(message) || /networkerror/i.test(message) || /load failed/i.test(message)) {
    return `No se pudo conectar al backend (${NORMALIZED_API_BASE_URL}).`;
  }

  const trimmed = message.trim();
  if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
    try {
      const parsed = JSON.parse(trimmed);
      const apiError = parsed?.error ? String(parsed.error) : '';
      const retryAfterSec = Number(parsed?.retryAfterSec);
      if (Number.isFinite(retryAfterSec) && retryAfterSec > 0) {
        const waitLabel = formatRetryDelay(retryAfterSec);
        if (apiError) return `${apiError} Intenta de nuevo en ${waitLabel}.`;
        return `Demasiados intentos. Intenta de nuevo en ${waitLabel}.`;
      }
      if (apiError) return apiError;
    } catch {
      return message;
    }
  }

  return message;
}

export function isRouteNotFoundApiError(error: unknown): boolean {
  if (!(error instanceof ApiError) || error.status !== 404) return false;
  const message = normalizeForCompare(getApiErrorMessage(error));
  return message.includes('ruta no encontrada');
}

export function isSessionRejectedApiError(error: unknown): boolean {
  if (error instanceof Error && !isCurrentSessionError(error)) return false;
  if (!(error instanceof ApiError)) return false;
  if (error.status === 401) return true;
  if (error.status !== 403) return false;
  const message = normalizeForCompare(getApiErrorMessage(error));
  return message.includes('rol esta deshabilitado en catalogo');
}
