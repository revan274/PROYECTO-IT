/** Shared policy for a trimmed password; does not coerce non-text values. */
export const MIN_PASSWORD_LENGTH = 12;
export const MAX_PASSWORD_LENGTH = 128;
export function validatePassword(value) {
  if (typeof value !== 'string') return 'La contraseña debe ser texto.';
  const length = value.trim().length;
  if (length < MIN_PASSWORD_LENGTH) return 'La contraseña debe tener al menos 12 caracteres.';
  if (length > MAX_PASSWORD_LENGTH) return 'La contraseña no puede superar 128 caracteres.';
  return null;
}
