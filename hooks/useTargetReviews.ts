// hooks/useTargetReviews.ts — reviews of an event, venue or organizer
// (lib/api/reviews.ts): first page, "Show more" paging, optimistic "Helpful"
// votes (route 159). A stale cursor reloads from page 1 (getReviewPage).
import { useCallback, useEffect, useRef, useState } from 'react';

import { getReviewPage, setReviewHelpful, type PublicReview, type ReviewPage, type ReviewTargetType } from '@/lib/api/reviews';

export type TargetReviews = Readonly<{
  page: ReviewPage | null;
  loading: boolean;
  loadingMore: boolean;
  error: string | null;
  reload: () => Promise<void>;
  loadMore: () => Promise<void>;
  /** Optimistic; reverts and rethrows when the server refuses (403 on one's own review). */
  toggleHelpful: (reviewId: string) => Promise<void>;
}>;

const patchItem = (page: ReviewPage, id: string, fn: (r: PublicReview) => PublicReview): ReviewPage => ({
  ...page,
  items: page.items.map((r) => (r.id === id ? fn(r) : r)),
});

export function useTargetReviews(
  targetType: ReviewTargetType,
  targetId: string | null | undefined,
  opts?: Readonly<{ enabled?: boolean; limit?: number }>,
): TargetReviews {
  const enabled = opts?.enabled ?? true;
  const limit = opts?.limit ?? 20;
  const [page, setPage] = useState<ReviewPage | null>(null);
  const [loading, setLoading] = useState(() => enabled && !!targetId);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const pageRef = useRef<ReviewPage | null>(null);
  pageRef.current = page;
  // Ignores answers for a previous target.
  const keyRef = useRef('');
  const key = `${targetType}:${targetId ?? ''}`;
  keyRef.current = key;

  const reload = useCallback(async () => {
    if (!targetId) return;
    setLoading(true);
    setError(null);
    try {
      const p = await getReviewPage(targetType, targetId, { limit });
      if (keyRef.current === key) setPage(p);
    } catch (e: unknown) {
      if (keyRef.current === key) setError(e instanceof Error ? e.message : String(e));
    } finally {
      if (keyRef.current === key) setLoading(false);
    }
  }, [key, limit, targetId, targetType]);

  useEffect(() => {
    setPage(null);
    if (enabled) void reload();
  }, [enabled, reload]);

  const loadMore = useCallback(async () => {
    const cur = pageRef.current;
    if (!targetId || !cur?.hasMore || !cur.nextCursor || loadingMore) return;
    setLoadingMore(true);
    try {
      const next = await getReviewPage(targetType, targetId, { cursor: cur.nextCursor, limit });
      if (keyRef.current !== key) return;
      if (next.restarted) {
        setPage(next);
      } else {
        const seen = new Set(cur.items.map((r) => r.id));
        setPage({ ...next, summary: next.summary ?? cur.summary, items: [...cur.items, ...next.items.filter((r) => !seen.has(r.id))] });
      }
    } catch {
      // Keep what is shown; the button stays so the user can retry.
    } finally {
      setLoadingMore(false);
    }
  }, [key, limit, loadingMore, targetId, targetType]);

  const toggleHelpful = useCallback(async (reviewId: string) => {
    const cur = pageRef.current?.items.find((r) => r.id === reviewId);
    if (!cur) return;
    const on = !cur.isHelpfulByMe;
    const flip = (r: PublicReview): PublicReview => ({ ...r, isHelpfulByMe: on, helpfulCount: Math.max(0, r.helpfulCount + (on ? 1 : -1)) });
    setPage((p) => (p ? patchItem(p, reviewId, flip) : p));
    try {
      const res = await setReviewHelpful(reviewId, on);
      setPage((p) => (p ? patchItem(p, reviewId, (r) => ({ ...r, isHelpfulByMe: res.isHelpfulByMe, helpfulCount: res.helpfulCount ?? r.helpfulCount })) : p));
    } catch (e) {
      setPage((p) => (p ? patchItem(p, reviewId, () => cur) : p));
      throw e;
    }
  }, []);

  return { page, loading, loadingMore, error, reload, loadMore, toggleHelpful };
}
