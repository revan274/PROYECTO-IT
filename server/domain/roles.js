export { getTicketScope, isRestrictedViewer } from '../../shared/ticket-scope.js';
export const USER_ROLE_ORDER = ['admin', 'tecnico', 'consulta', 'solicitante', 'gerente'];

export const USER_ROLES = new Set(USER_ROLE_ORDER);

export const DEFAULT_ROLE_CATALOG = [
  { value: 'admin', label: 'Administrador', permissions: 'Acceso total', activo: true },
  { value: 'tecnico', label: 'Técnico', permissions: 'Operación IT + tickets', activo: true },
  { value: 'consulta', label: 'Consulta', permissions: 'Solo consulta', activo: true },
  { value: 'solicitante', label: 'Solicitante', permissions: 'Crear y dar seguimiento a tickets', activo: true },
  { value: 'gerente', label: 'Gerente de sucursal', permissions: 'Seguimiento de tickets de su sucursal', activo: true },
];

export function normalizeKnownUserRole(value) {
  const role = String(value || '').trim().toLowerCase();
  return USER_ROLES.has(role) ? role : null;
}

export function normalizeStoredUserRole(value) {
  // No convertir un valor desconocido en un rol con visibilidad global.
  return normalizeKnownUserRole(value) || String(value || '').trim().toLowerCase();
}

export function canEditByRole(role) {
  const normalized = normalizeKnownUserRole(role);
  return normalized === 'admin' || normalized === 'tecnico';
}

export function canCreateTicketsByRole(role) {
  const normalized = normalizeKnownUserRole(role);
  return canEditByRole(normalized) || normalized === 'solicitante' || normalized === 'gerente';
}

export function canManageUsersByRole(role) {
  return normalizeKnownUserRole(role) === 'admin';
}

export function isRequesterOnlyRole(role) {
  return normalizeKnownUserRole(role) === 'solicitante';
}
