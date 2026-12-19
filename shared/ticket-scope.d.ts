export type TicketScope = 'all' | 'branch' | 'own';
export function getTicketScope(role: unknown): TicketScope;
export function isRestrictedViewer(role: unknown): boolean;
