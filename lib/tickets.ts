// lib/tickets.ts — shared reading of ticket-type stock from the API.

/**
 * Seats left for a ticket type, or null when it has no seat limit.
 *
 * The API reports `seatsAvailable: 0` for ticket types without a capacity
 * (`seatsMax` null or 0, e.g. "Entrée libre"), which the app used to show as
 * "Sold out". Only a positive `seatsMax` makes `seatsAvailable` meaningful.
 */
export function seatsLeft(seatsMax: unknown, seatsAvailable: unknown): number | null {
  const max = typeof seatsMax === 'number' && Number.isFinite(seatsMax) ? seatsMax : null;
  if (max == null || max <= 0) return null;
  return typeof seatsAvailable === 'number' && Number.isFinite(seatsAvailable) ? Math.max(0, seatsAvailable) : null;
}
