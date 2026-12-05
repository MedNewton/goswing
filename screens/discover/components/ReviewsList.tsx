// screens/discover/components/ReviewsList.tsx — the reviews block shared by the
// place, organizer and event pages: GoSwing summary (server `summary`), an
// optional slot (Google card, "Write a review"), review cards with the
// "Helpful" toggle (route 159) and "Show more" paging.
import React, { useState, type ReactElement, type ReactNode } from 'react';
import { ActivityIndicator, Alert, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { EmptyState, GsButton } from '@/components/gs';
import { gs } from '@/theme/colors';
import { reviewErrorMessage } from '@/lib/api/reviews';
import type { TargetReviews } from '@/hooks/useTargetReviews';
import { RatingSummary, ReviewItem } from './DetailParts';

export default function ReviewsList({
  reviews,
  name,
  slot,
  replyLabel,
  showEventTitle,
  initialVisible,
  hideEmpty,
}: Readonly<{
  reviews: TargetReviews;
  /** Target name for the empty state. */
  name: string;
  /** Rendered between the summary and the list (Google card, write button…). */
  slot?: ReactNode;
  replyLabel?: string;
  /** Organizer reviews: add the event title to the date line. */
  showEventTitle?: boolean;
  /** Show only this many at first (event page); "Show more" reveals the rest. */
  initialVisible?: number;
  /** No empty state when there is no review (the caller hides the block). */
  hideEmpty?: boolean;
}>): ReactElement {
  const { t, i18n } = useTranslation();
  const [visible, setVisible] = useState(initialVisible ?? Number.POSITIVE_INFINITY);
  const { page, loadingMore, error } = reviews;
  const summary = page?.summary && page.summary.count > 0 ? page.summary : null;
  const items = page?.items ?? [];
  const shown = items.slice(0, visible);
  const canShowMore = shown.length < items.length || !!page?.hasMore;

  const onHelpful = (id: string): void => {
    reviews.toggleHelpful(id).catch((e: unknown) => Alert.alert(t('discover.reviews.helpfulFailed'), reviewErrorMessage(e, t)));
  };

  const showMore = (): void => {
    if (shown.length < items.length) setVisible((v) => (Number.isFinite(v) ? v + 10 : v));
    else void reviews.loadMore();
  };

  return (
    <View>
      {summary ? <RatingSummary average={summary.average} count={summary.count} breakdown={summary.breakdown} /> : null}
      {slot}
      {/* No page yet = first load (also the frame before the hook starts it). */}
      {!page && !error ? (
        <View className="items-center py-10">
          <ActivityIndicator color={gs.violet} />
        </View>
      ) : error && !page ? (
        <EmptyState title={t('discover.reviews.loadFailed')} message={error} actionLabel={t('gs.retry')} onAction={() => void reviews.reload()} />
      ) : items.length === 0 ? (
        hideEmpty ? null : <EmptyState title={t('discover.reviews.noneTitle')} message={t('discover.reviews.noneMessage', { name })} />
      ) : (
        <View className="mt-4 gap-y-3">
          {shown.map((r) => {
            const d = r.createdAt ? new Date(r.createdAt) : null;
            const date = d && !Number.isNaN(d.getTime()) ? d.toLocaleDateString(i18n.language, { day: 'numeric', month: 'short', year: 'numeric' }) : null;
            return (
              <ReviewItem
                key={r.id}
                author={r.authorName ?? t('discover.reviews.guest')}
                avatarUrl={r.authorAvatarUrl}
                rating={r.rating}
                comment={r.comment}
                meta={(showEventTitle ? [date, r.eventTitle] : [date, 'GoSwing']).filter(Boolean).join(' · ')}
                reply={r.adminReply}
                replyLabel={replyLabel}
                helpful={{ count: r.helpfulCount, mine: r.isHelpfulByMe, onPress: () => onHelpful(r.id) }}
              />
            );
          })}
          {canShowMore ? (
            <GsButton label={t('discover.reviews.more')} variant="soft" fullWidth loading={loadingMore} onPress={showMore} />
          ) : null}
        </View>
      )}
    </View>
  );
}
