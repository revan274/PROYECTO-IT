export interface TicketRequesterIdentity {
  requesterUserId?: unknown;
  solicitadoPorId?: unknown;
  solicitadoPorUsername?: unknown;
}

export interface RequesterIdentity {
  id?: unknown;
  username?: unknown;
}

export function getTicketRequesterId(ticket: TicketRequesterIdentity | null | undefined): number | null;
export function ticketBelongsToRequester(ticket: TicketRequesterIdentity | null | undefined, user: RequesterIdentity | null | undefined): boolean;
