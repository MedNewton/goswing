// components/event/EventReviewsSection.tsx — "Reviews" on the event page.
// GET /v1/events/:id/reviews (Phase 4 route 158): GoSwing summary, the first
// reviews with "Helpful" votes, "Show more". "Write a review" appears when
// review eligibility (route 154, targetType=event) lists a past booking not
// reviewed yet. Hidden while there is nothing to show or write.
import React, { useEffect, useRef, useState, type ReactElement } from 'react';
import { Alert, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { PenLine } from 'lucide-react-native';

import { GsButton } from '@/components/gs';
import { gs } from '@/theme/colors';
import { getReviewEligibility, type ReviewVisit } from '@/lib/api/discover';
import { reviewErrorKind, reviewErrorMessage } from '@/lib/api/reviews';
import { createEventReview, type ReviewRating } from '@/lib/supabase/reviews';
import { useTargetReviews } from '@/hooks/useTargetReviews';
import ReviewsList from '@/screens/discover/components/ReviewsList';
import WriteReviewSheet from '@/screens/discover/components/WriteReviewSheet';
import { SectionTitle } from './EventSections';

export default function EventReviewsSection({
  eventId,
  eventTitle,
  hasReviewed,
  onReviewed,
}: Readonly<{
  eventId: string;
  eventTitle: string;
  /** The user already reviewed this event (GET /v1/events/:id/reviews/mine). */
  hasReviewed: boolean;
  onReviewed: () => void;
}>): ReactElement | null {
  const { t } = useTranslation();
  const reviews = useTargetReviews('event', eventId);
  const [visits, setVisits] = useState<ReadonlyArray<ReviewVisit> | null>(null);
  const [writeOpen, setWriteOpen] = useState(false);

  useEffect(() => {
    let off = false;
    setVisits(null);
    getReviewEligibility('event', eventId).then((v) => !off && setVisits(v), () => !off && setVisits(null));
    return () => {
      off = true;
    };
  }, [eventId]);

  // A review posted elsewhere on the page (the "Give a review" pill): show it.
  const wasReviewed = useRef(hasReviewed);
  useEffect(() => {
    if (hasReviewed && !wasReviewed.current) void reviews.reload();
    wasReviewed.current = hasReviewed;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hasReviewed]);

  const canWrite = !hasReviewed && !!visits && visits.some((v) => !v.reviewed);
  const count = reviews.page?.items.length ?? 0;
  if (count === 0 && !canWrite) return null;

  const markReviewed = (reservationId: string): void =>
    setVisits((vs) => (vs ?? []).map((v) => (v.reservationId === reservationId ? { ...v, reviewed: true } : v)));

  return (
    <>
      <SectionTitle title={t('discover.event.reviews')} />
      <ReviewsList
        reviews={reviews}
        name={eventTitle}
        initialVisible={3}
        hideEmpty
        replyLabel={t('discover.reviews.replyOrganizer')}
        slot={
          canWrite ? (
            <View className={reviews.page?.summary && reviews.page.summary.count > 0 ? 'mt-4' : ''}>
              <GsButton label={t('discover.reviews.write')} icon={<PenLine size={17} color={gs.white} />} size="lg" fullWidth onPress={() => setWriteOpen(true)} />
            </View>
          ) : null
        }
      />
      {visits ? (
        <WriteReviewSheet
          visible={writeOpen}
          name={eventTitle}
          visits={visits}
          onClose={() => setWriteOpen(false)}
          onSubmit={async (p) => {
            try {
              await createEventReview({ eventId, rating: p.rating as ReviewRating, comment: p.comment, reservationId: p.reservationId });
              setWriteOpen(false);
              markReviewed(p.reservationId);
              onReviewed();
              void reviews.reload();
              Alert.alert(t('eventDetails.thanksTitle'), t('eventDetails.thanksMessage'));
            } catch (e: unknown) {
              const kind = reviewErrorKind(e);
              if (kind === 'already_reviewed') {
                markReviewed(p.reservationId);
                onReviewed();
              }
              if (kind === 'already_reviewed' || kind === 'not_eligible') setWriteOpen(false);
              Alert.alert(t('eventDetails.couldNotSubmitReview'), reviewErrorMessage(e, t));
            }
          }}
        />
      ) : null}
    </>
  );
}
