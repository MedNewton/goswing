// lib/api/reviews.ts
// Public review lists and "Helpful" votes (Phase 4 § I, live since 2026-12-05).
//
//   GET /v1/venues/:id/reviews          (route 157)
//   GET /v1/organizers/:id/reviews      (Phase 2 I.4 + the § I.4 summary block)
//   GET /v1/events/:id/reviews          (route 158)
//   PUT / DELETE /v1/reviews/:id/helpful (route 159)
//
// The three lists share one shape: { summary, items, nextCursor, hasMore }.
// Items carry `author { displayName, avatarUrl }` (§ I.4); organizer reviews
// may still use the Phase 2 `userName` / `userAvatarUrl` fields, so both are read.
// Cursors issued before 2026-12-05 answer 400 validation_failed (field
// "cursor"): getReviewPage then restarts from page 1 and says so.

import { ApiError, getBoundApiCall } from './client';

export type ReviewTargetType = 'event' | 'venue' | 'organizer';

export type ReviewSummary = Readonly<{
  average: number;
  count: number;
  /** Keys "5".."1". */
  breakdown: Readonly<Record<string, number>>;
}>;

export type PublicReview = Readonly<{
  id: string;
  rating: number;
  comment: string | null;
  createdAt: string | null;
  /** null = no name sent (the UI shows "GoSwing guest"). */
  authorName: string | null;
  authorAvatarUrl: string | null;
  adminReply: string | null;
  helpfulCount: number;
  isHelpfulByMe: boolean;
  /** Organizer reviews name the event they were left for. */
  eventTitle: string | null;
}>;

export type ReviewPage = Readonly<{
  summary: ReviewSummary | null;
  items: ReadonlyArray<PublicReview>;
  nextCursor: string | null;
  hasMore: boolean;
}>;

type Raw = Record<string, unknown>;
const str = (v: unknown): string | null => (typeof v === 'string' && v.trim() !== '' ? v : null);
const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : typeof v === 'string' && v.trim() !== '' && Number.isFinite(Number(v)) ? Number(v) : null);

const BASE: Readonly<Record<ReviewTargetType, string>> = { event: 'events', venue: 'venues', organizer: 'organizers' };

function mapSummary(v: unknown): ReviewSummary | null {
  if (!v || typeof v !== 'object') return null;
  const s = v as Raw;
  const count = num(s.count);
  if (count == null) return null;
  const b = s.breakdown && typeof s.breakdown === 'object' ? (s.breakdown as Raw) : {};
  const breakdown: Record<string, number> = {};
  for (const k of ['5', '4', '3', '2', '1']) breakdown[k] = Math.max(0, num(b[k]) ?? 0);
  return { average: num(s.average) ?? 0, count, breakdown };
}

function mapReview(r: Raw): PublicReview {
  const author = r.author && typeof r.author === 'object' ? (r.author as Raw) : {};
  return {
    id: String(r.id ?? ''),
    rating: Math.max(0, Math.min(5, num(r.rating) ?? 0)),
    comment: str(r.comment),
    createdAt: str(r.createdAt),
    authorName: str(author.displayName) ?? str(r.userName),
    authorAvatarUrl: str(author.avatarUrl) ?? str(r.userAvatarUrl),
    adminReply: str(r.adminReply),
    helpfulCount: Math.max(0, num(r.helpfulCount) ?? 0),
    isHelpfulByMe: r.isHelpfulByMe === true,
    eventTitle: str(r.eventTitle),
  };
}

export function mapReviewPage(raw: unknown): ReviewPage {
  const o = raw && typeof raw === 'object' ? (raw as Raw) : {};
  const items = Array.isArray(o.items) ? (o.items as Raw[]) : [];
  const nextCursor = str(o.nextCursor);
  return {
    summary: mapSummary(o.summary),
    items: items.map(mapReview).filter((r) => r.id),
    nextCursor,
    hasMore: o.hasMore === true && !!nextCursor,
  };
}

/** 400 validation_failed on the `cursor` field: a cursor from before this API version. */
export function isInvalidCursor(e: unknown): boolean {
  if (!(e instanceof ApiError) || e.status !== 400) return false;
  const field = e.details && typeof e.details === 'object' ? (e.details as Raw).field : null;
  return field === 'cursor' || /cursor/i.test(e.message);
}

/**
 * One page of reviews for an event, venue or organizer. A stale cursor
 * restarts from page 1 (`restarted: true`, the caller replaces its list).
 */
export async function getReviewPage(
  targetType: ReviewTargetType,
  targetId: string,
  opts?: Readonly<{ cursor?: string | null; limit?: number }>,
): Promise<ReviewPage & { restarted: boolean }> {
  const path = `/v1/${BASE[targetType]}/${encodeURIComponent(targetId)}/reviews`;
  const limit = opts?.limit ?? 20;
  try {
    const raw = await getBoundApiCall()<unknown>(path, { query: { limit, cursor: opts?.cursor ?? undefined } });
    return { ...mapReviewPage(raw), restarted: false };
  } catch (e) {
    if (!opts?.cursor || !isInvalidCursor(e)) throw e;
    const raw = await getBoundApiCall()<unknown>(path, { query: { limit } });
    return { ...mapReviewPage(raw), restarted: true };
  }
}

/** Route 159 — mark / unmark a review as helpful. 403 on the user's own review. */
export async function setReviewHelpful(reviewId: string, on: boolean): Promise<{ helpfulCount: number | null; isHelpfulByMe: boolean }> {
  const raw = await getBoundApiCall()<Raw | undefined>(`/v1/reviews/${encodeURIComponent(reviewId)}/helpful`, { method: on ? 'PUT' : 'DELETE' });
  return {
    helpfulCount: num(raw?.helpfulCount),
    isHelpfulByMe: typeof raw?.isHelpfulByMe === 'boolean' ? raw.isHelpfulByMe : on,
  };
}

/**
 * Spec error codes for review writes (§ A.6, § I.2):
 *   403 review_not_eligible → no past booking for this target
 *   409 conflict            → this visit is already reviewed
 *   other 403               → not allowed (e.g. helpful vote on one's own review)
 */
export type ReviewErrorKind = 'not_eligible' | 'already_reviewed' | 'forbidden' | 'invalid';

export function reviewErrorKind(e: unknown): ReviewErrorKind | null {
  if (!(e instanceof ApiError)) return null;
  if (e.code === 'review_not_eligible') return 'not_eligible';
  if (e.status === 409 || e.code === 'conflict') return 'already_reviewed';
  if (e.status === 403) return 'forbidden';
  if (e.status === 400 || e.status === 422 || e.code === 'validation_failed') return 'invalid';
  return null;
}

/** User-facing message for a failed review write; falls back to the server message. */
export function reviewErrorMessage(e: unknown, t: (key: string) => string): string {
  const kind = reviewErrorKind(e);
  if (kind === 'not_eligible') return t('discover.reviews.errNotEligible');
  if (kind === 'already_reviewed') return t('discover.reviews.errAlreadyReviewed');
  if (kind === 'forbidden') return t('discover.reviews.errForbidden');
  return e instanceof Error && e.message ? e.message : t('discover.reviews.errGeneric');
}
