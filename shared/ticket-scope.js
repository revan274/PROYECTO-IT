/** La visibilidad global se concede explícitamente; cualquier rol no reconocido queda en propios. */
export function getTicketScope(role) {
  const normalized = String(role || '').trim().toLowerCase();
  if (['admin', 'tecnico', 'consulta'].includes(normalized)) return 'all';
  return normalized === 'gerente' ? 'branch' : 'own';
}

export function isRestrictedViewer(role) {
  return getTicketScope(role) !== 'all';
}
