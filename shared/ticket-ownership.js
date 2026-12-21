function positiveSafeInteger(value) {
  if (typeof value !== 'number' && typeof value !== 'string') return null;
  if (typeof value === 'string' && !value.trim()) return null;
  const id = Number(value);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

function usernameKey(value) {
  return typeof value === 'string' ? value.trim().toLowerCase() : '';
}

/** El campo vigente prevalece sobre el alias; un id inválido nunca se convierte en cero. */
export function getTicketRequesterId(ticket) {
  return positiveSafeInteger(ticket?.requesterUserId ?? ticket?.solicitadoPorId);
}

/** Un id válido es la autoridad; solo los expedientes sin id recurren al username. */
export function ticketBelongsToRequester(ticket, user) {
  if (!ticket || !user) return false;
  const requesterId = getTicketRequesterId(ticket);
  if (requesterId !== null) return requesterId === positiveSafeInteger(user.id);
  const requesterUsername = usernameKey(ticket.solicitadoPorUsername);
  return Boolean(requesterUsername) && requesterUsername === usernameKey(user.username);
}
