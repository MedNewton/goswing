// pages/OrganizerProfilePage.tsx — organizer page (org-1).
//
// Header (cover, logo, verified, city, followers, events hosted, rating),
// Follow (organizer follow API), tabs Upcoming / Posts / Reviews / About.
// Data: GET /v1/organizers/:id, /events?when=upcoming, /reviews (with the
// Phase 4 § I.4 summary, "Helpful" votes and paging), and the organizer posts
// (spec § Q.7 route 208, falling back to the gallery). "Write a review"
// appears only when review eligibility (Phase 4 route 154) lists a visit the
// user has not reviewed.
import React, { useCallback, useEffect, useMemo, useState, type ReactElement } from 'react';
import { ActivityIndicator, Alert, Linking, RefreshControl, ScrollView, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { BadgeCheck, Building2, CalendarX, Globe, AtSign, Images, Lock, Mail, MapPin, PenLine, Phone, ShieldCheck } from 'lucide-react-native';

import { EmptyState, GsButton, MediaViewer, StatusChip } from '@/components/gs';
import PostGrid from '@/components/social/PostGrid';
import { getOrganizerPosts, isGalleryFallbackPost } from '@/lib/social/organizerPosts';
import type { SocialPost } from '@/lib/social/types';
import { gs } from '@/theme/colors';
import { compactCount, hhmm } from '@/lib/format';
import {
  followOrganizer,
  getOrganizerById,
  getOrganizerEvents,
  unfollowOrganizer,
  type OrganizerEvent,
  type OrganizerWithStats,
} from '@/lib/supabase/organizers';
import { getReviewEligibility, postOrganizerReview, type ReviewVisit } from '@/lib/api/discover';
import { reviewErrorKind, reviewErrorMessage } from '@/lib/api/reviews';
import { useTargetReviews } from '@/hooks/useTargetReviews';
import {
  BlockTitle,
  Card,
  DetailCover,
  InfoRow,
  KindChip,
  RingAvatar,
  StatsLine,
  UnderlineTabs,
} from '@/screens/discover/components/DetailParts';
import { EventDateRow } from '@/screens/discover/components/EventCards';
import WriteReviewSheet from '@/screens/discover/components/WriteReviewSheet';
import ReviewsList from '@/screens/discover/components/ReviewsList';
import { plainText, shareText } from '@/screens/discover/lib/places';
import ReportPostSheet, { openReportMenu, type ReportTarget } from '@/components/social/ReportPostSheet';

type Tab = 'upcoming' | 'posts' | 'reviews' | 'about';

export type OrganizerProfilePageProps = Readonly<{
  organizerId: string;
  organizerName?: string;
  onBack?: () => void;
  /** Open an event's detail page. */
  onOpenEvent?: (eventId: string) => void;
  /** Open another organizer's profile. */
  onOpenOrganizer?: (payload: { organizerId: string; organizerName?: string }) => void;
}>;

type Loadable<T> = Readonly<{ items: ReadonlyArray<T>; loaded: boolean; loading: boolean }>;
const EMPTY = { items: [], loaded: false, loading: false } as const;

const normUrl = (u: string): string => (/^https?:\/\//i.test(u) ? u : `https://${u}`);

export default function OrganizerProfilePage({ organizerId, organizerName, onBack, onOpenEvent }: OrganizerProfilePageProps): ReactElement {
  const { t, i18n } = useTranslation();

  const [tab, setTab] = useState<Tab>('upcoming');
  const [organizer, setOrganizer] = useState<OrganizerWithStats | null>(null);
  const [isFollowing, setIsFollowing] = useState(false);
  const [followerDelta, setFollowerDelta] = useState(0);
  const [followBusy, setFollowBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const [upcoming, setUpcoming] = useState<Loadable<OrganizerEvent>>(EMPTY);
  const [posts, setPosts] = useState<Loadable<SocialPost>>(EMPTY);
  const [viewerAt, setViewerAt] = useState<number | null>(null);
  const [report, setReport] = useState<ReportTarget | null>(null);
  // Reviews load the first time the tab opens, then stay.
  const [reviewsWanted, setReviewsWanted] = useState(false);
  const reviews = useTargetReviews('organizer', organizerId, { enabled: reviewsWanted && !!organizerId });
  const [visits, setVisits] = useState<ReadonlyArray<ReviewVisit> | null>(null);
  const [writeOpen, setWriteOpen] = useState(false);

  const loadOrganizer = useCallback(
    async (isRefresh = false) => {
      if (!organizerId) {
        setError(t('discover.organizer.missing'));
        setLoading(false);
        return;
      }
      if (isRefresh) setRefreshing(true);
      else setLoading(true);
      setError(null);
      try {
        const org = await getOrganizerById(organizerId);
        setOrganizer(org);
        setIsFollowing(Boolean(org?.isFollowing));
        setFollowerDelta(0);
        if (!org) setError(t('discover.organizer.notFound'));
      } catch (e: unknown) {
        setError(e instanceof Error ? e.message : String(e));
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [organizerId, t],
  );

  const loadUpcoming = useCallback(async () => {
    setUpcoming((s) => ({ ...s, loading: true }));
    try {
      const items = await getOrganizerEvents(organizerId, 'upcoming');
      setUpcoming({ items, loaded: true, loading: false });
    } catch {
      setUpcoming((s) => ({ ...s, loaded: true, loading: false }));
    }
  }, [organizerId]);

  const loadPosts = useCallback(async () => {
    setPosts((s) => ({ ...s, loading: true }));
    try {
      const items = await getOrganizerPosts(organizerId, organizerName ?? '');
      setPosts({ items, loaded: true, loading: false });
    } catch {
      setPosts((s) => ({ ...s, loaded: true, loading: false }));
    }
  }, [organizerId, organizerName]);

  useEffect(() => {
    void loadOrganizer();
    void loadUpcoming();
    getReviewEligibility('organizer', organizerId).then(setVisits, () => setVisits(null));
  }, [organizerId, loadOrganizer, loadUpcoming]);

  useEffect(() => {
    if (tab === 'posts' && !posts.loaded && !posts.loading) void loadPosts();
    if (tab === 'reviews') setReviewsWanted(true);
  }, [tab, posts.loaded, posts.loading, loadPosts]);

  const onRefresh = (): void => {
    void loadOrganizer(true);
    setUpcoming(EMPTY);
    setPosts(EMPTY);
    void loadUpcoming();
    if (tab === 'posts') void loadPosts();
    if (reviewsWanted) void reviews.reload();
    getReviewEligibility('organizer', organizerId).then(setVisits, () => setVisits(null));
  };

  const toggleFollow = async (): Promise<void> => {
    if (followBusy) return;
    const was = isFollowing;
    setIsFollowing(!was);
    setFollowerDelta((d) => d + (was ? -1 : 1));
    setFollowBusy(true);
    try {
      if (was) await unfollowOrganizer(organizerId);
      else await followOrganizer(organizerId);
    } catch (e: unknown) {
      setIsFollowing(was);
      setFollowerDelta((d) => d + (was ? 1 : -1));
      Alert.alert(t('organizer.followFailed'), e instanceof Error ? e.message : String(e));
    } finally {
      setFollowBusy(false);
    }
  };

  const name = organizer?.name ?? organizerName ?? t('organizer.fallbackName');
  const stats = organizer?.stats;
  const subtitle = [t('discover.organizer.role'), organizer?.city].filter(Boolean).join(' · ');
  const intro = plainText(organizer?.tagline ?? organizer?.about ?? '');

  const eventRow = (e: OrganizerEvent, isPast: boolean): ReactElement => {
    const d = e.startsAt ? new Date(e.startsAt) : null;
    const ok = d && !Number.isNaN(d.getTime());
    const sameDay = ok && d.toDateString() === new Date().toDateString();
    const when = ok
      ? sameDay && !isPast
        ? t('gs.when.tonight', { time: hhmm(d) })
        : `${d.toLocaleDateString(i18n.language, { weekday: 'short', day: 'numeric', month: 'short' })} · ${hhmm(d)}`
      : null;
    return (
      <EventDateRow
        key={e.id}
        id={e.id}
        title={e.title}
        startsAtIso={e.startsAt}
        highlight={when}
        subtitle={[e.venue, e.priceLabel ? t('gs.from', { price: e.priceLabel }) : null].filter(Boolean).join(' · ')}
        onPress={onOpenEvent ? () => onOpenEvent(e.externalId ?? e.id) : undefined}
      />
    );
  };

  // Every photo and video of every post, so the viewer swipes across posts.
  const viewerItems = useMemo(
    () => posts.items.flatMap((p) => p.media.map((m) => ({ id: `${p.id}:${m.id}`, postId: p.id, type: m.type, uri: m.url, caption: p.caption }))),
    [posts.items],
  );

  const canWrite = !!visits && visits.some((v) => !v.reviewed);
  const lockedMsg = visits == null ? null : visits.length === 0 ? t('discover.reviews.onlyGuests') : !canWrite ? t('discover.reviews.allDone') : null;

  if (loading && !organizer) {
    return (
      <View className="flex-1 bg-surface">
        <DetailCover toneKey={organizerId} onBack={onBack ?? (() => {})} />
        <View className="items-center py-16">
          <ActivityIndicator color={gs.violet} />
        </View>
      </View>
    );
  }

  if (error && !organizer) {
    return (
      <View className="flex-1 bg-surface">
        <DetailCover toneKey={organizerId} onBack={onBack ?? (() => {})} />
        <EmptyState title={t('gs.errorTitle')} message={error} actionLabel={t('gs.retry')} onAction={() => void loadOrganizer()} />
      </View>
    );
  }

  const tabs: ReadonlyArray<{ key: Tab; label: string }> = [
    { key: 'upcoming', label: t('discover.place.tabUpcoming') },
    { key: 'posts', label: t('discover.organizer.tabPosts') },
    { key: 'reviews', label: t('discover.place.tabReviews') },
    { key: 'about', label: t('discover.place.tabAbout') },
  ];

  const list = (l: Loadable<OrganizerEvent>, isPast: boolean): ReactElement =>
    l.loading && !l.loaded ? (
      <View className="items-center py-10">
        <ActivityIndicator color={gs.violet} />
      </View>
    ) : l.items.length === 0 ? (
      <EmptyState icon={<CalendarX size={26} color={gs.violet} />} title={isPast ? t('discover.organizer.noPast') : t('discover.place.noUpcoming')} />
    ) : (
      <View className="gap-y-3">{l.items.map((e) => eventRow(e, isPast))}</View>
    );

  return (
    <View className="flex-1 bg-surface">
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: 48 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={gs.violet} />}
      >
        <DetailCover
          uri={organizer?.coverImageUrl}
          toneKey={`o${organizerId}`}
          onBack={onBack ?? (() => {})}
          onShare={() => void shareText(name, [subtitle, intro ? intro.slice(0, 140) : null])}
        />
        <View className="px-5">
          <View className="-mt-12 flex-row items-end">
            <RingAvatar name={name} uri={organizer?.logoUrl} />
            <View className="mb-2 ml-3">
              <KindChip icon={<Building2 size={13} color={gs.violetDark} />} label={t('discover.organizer.kind')} />
            </View>
          </View>
          <View className="mt-3 flex-row items-center">
            <Text className="shrink text-[28px] font-extrabold leading-[33px] text-ink" accessibilityRole="header">
              {name}
            </Text>
            {organizer?.isVerified ? <BadgeCheck size={22} color={gs.white} fill={gs.violet} style={{ marginLeft: 6 }} /> : null}
          </View>
          <Text className="mt-1 text-[15px] text-subtle">{subtitle}</Text>
          <StatsLine
            items={[
              stats ? { value: compactCount(Math.max(0, stats.followerCount + followerDelta)), label: t('discover.place.followers', { count: Math.max(0, stats.followerCount + followerDelta) }) } : null,
              stats ? { value: compactCount(stats.eventCount), label: t('discover.organizer.eventsHosted') } : null,
              stats && stats.avgRating > 0 ? { value: stats.avgRating.toFixed(1), label: t('discover.place.rating'), star: true } : null,
            ]}
          />
          {intro ? (
            <Text className="mt-3 text-[15px] leading-[22px] text-subtle" numberOfLines={3}>
              {intro}
            </Text>
          ) : null}
          <View className="mt-4">
            <GsButton
              label={isFollowing ? t('organizer.following') : t('organizer.follow')}
              variant={isFollowing ? 'secondary' : 'primary'}
              fullWidth
              loading={followBusy}
              onPress={() => void toggleFollow()}
            />
          </View>
        </View>

        <UnderlineTabs tabs={tabs} active={tab} onChange={setTab} />

        {tab === 'posts' ? (
          <View className="pt-4">
            {posts.loading && !posts.loaded ? (
              <View className="items-center py-10">
                <ActivityIndicator color={gs.violet} />
              </View>
            ) : posts.items.length === 0 ? (
              <EmptyState icon={<Images size={26} color={gs.violet} />} title={t('discover.organizer.noPostsTitle')} message={t('discover.organizer.noPostsMessage', { name })} />
            ) : (
              <PostGrid posts={posts.items} onOpen={(p) => setViewerAt(viewerItems.findIndex((v) => v.postId === p.id))} />
            )}
          </View>
        ) : null}

        <View className="px-5 pt-4">
          {tab === 'upcoming' ? list(upcoming, false) : null}
          {tab === 'reviews' ? (
            <ReviewsList
              reviews={reviews}
              name={name}
              showEventTitle
              replyLabel={t('discover.reviews.replyOrganizer')}
              slot={
                canWrite ? (
                  <View className="mt-4">
                    <GsButton label={t('discover.reviews.write')} icon={<PenLine size={17} color={gs.white} />} size="lg" fullWidth onPress={() => setWriteOpen(true)} />
                  </View>
                ) : lockedMsg ? (
                  <View className="mt-4 flex-row items-center rounded-[18px] p-3.5" style={{ backgroundColor: gs.surface2 }}>
                    <Lock size={16} color={gs.muted} />
                    <Text className="ml-2 flex-1 text-[13px] font-semibold text-subtle">{lockedMsg}</Text>
                  </View>
                ) : null
              }
            />
          ) : null}
          {tab === 'about' ? <About organizer={organizer} /> : null}
        </View>
      </ScrollView>

      <MediaViewer
        visible={viewerAt !== null}
        startIndex={Math.max(0, viewerAt ?? 0)}
        items={viewerItems}
        onClose={() => setViewerAt(null)}
        // Report a post (route 197); gallery fallback items are not posts.
        canMore={(it) => !isGalleryFallbackPost(it.id)}
        moreLabel={t('social.post.options')}
        onMore={(_, i) => {
          const postId = viewerItems[i]?.postId;
          if (postId) openReportMenu(t, () => setReport({ postId, authorName: name }));
        }}
      >
        <ReportPostSheet target={report} onClose={() => setReport(null)} />
      </MediaViewer>

      {visits ? (
        <WriteReviewSheet
          visible={writeOpen}
          name={name}
          visits={visits}
          onClose={() => setWriteOpen(false)}
          onSubmit={async (p) => {
            const markReviewed = (): void =>
              setVisits((vs) => (vs ?? []).map((v) => (v.reservationId === p.reservationId ? { ...v, reviewed: true } : v)));
            try {
              await postOrganizerReview(organizerId, p);
              setWriteOpen(false);
              markReviewed();
              void reviews.reload();
              void loadOrganizer(true);
              Alert.alert(t('eventDetails.thanksTitle'), t('eventDetails.thanksMessage'));
            } catch (e: unknown) {
              // 409: this visit is already reviewed; 403 review_not_eligible: re-read what is left.
              const kind = reviewErrorKind(e);
              if (kind === 'already_reviewed') markReviewed();
              if (kind === 'already_reviewed' || kind === 'not_eligible') {
                setWriteOpen(false);
                getReviewEligibility('organizer', organizerId).then(setVisits, () => undefined);
              }
              Alert.alert(t('eventDetails.couldNotSubmitReview'), reviewErrorMessage(e, t));
            }
          }}
        />
      ) : null}
    </View>
  );
}

function About({ organizer }: Readonly<{ organizer: OrganizerWithStats | null }>): ReactElement {
  const { t } = useTranslation();
  if (!organizer) return <View />;
  const about = plainText(organizer.about);
  const rows: Array<{ key: string; icon: ReactElement; label: string; value: string; onPress?: () => void }> = [];
  if (organizer.city) rows.push({ key: 'city', icon: <MapPin size={18} color={gs.violet} />, label: organizer.city, value: t('discover.organizer.basedIn') });
  if (organizer.websiteUrl) {
    const url = normUrl(organizer.websiteUrl);
    rows.push({ key: 'web', icon: <Globe size={18} color={gs.violet} />, label: url.replace(/^https?:\/\//, '').replace(/\/$/, ''), value: t('discover.place.website'), onPress: () => void Linking.openURL(url).catch(() => {}) });
  }
  if (organizer.instagramHandle) {
    const h = organizer.instagramHandle.replace(/^@/, '');
    rows.push({ key: 'ig', icon: <AtSign size={18} color={gs.violet} />, label: `@${h}`, value: 'Instagram', onPress: () => void Linking.openURL(`https://instagram.com/${h}`).catch(() => {}) });
  }
  if (organizer.phone) rows.push({ key: 'phone', icon: <Phone size={18} color={gs.violet} />, label: organizer.phone, value: t('discover.place.call'), onPress: () => void Linking.openURL(`tel:${organizer.phone?.replace(/\s/g, '')}`).catch(() => {}) });
  if (organizer.email) rows.push({ key: 'mail', icon: <Mail size={18} color={gs.violet} />, label: organizer.email, value: t('discover.organizer.email'), onPress: () => void Linking.openURL(`mailto:${organizer.email}`).catch(() => {}) });

  return (
    <View>
      {about ? <Text className="text-[16px] leading-[23px] text-subtle">{about}</Text> : null}
      {organizer.establishedYear ? <Text className="mt-2 text-[14px] font-semibold text-muted">{t('organizer.established', { year: organizer.establishedYear })}</Text> : null}

      {organizer.specialties.length > 0 ? (
        <>
          <BlockTitle title={t('discover.organizer.specialties')} />
          <View className="flex-row flex-wrap gap-2">
            {organizer.specialties.map((s) => (
              <StatusChip key={s} label={s} tone="violet" />
            ))}
          </View>
        </>
      ) : null}

      {rows.length > 0 ? (
        <>
          <BlockTitle title={t('discover.place.info')} />
          <Card>
            {rows.map((r, i) => (
              <InfoRow key={r.key} icon={r.icon} label={r.label} value={r.value} onPress={r.onPress} last={i === rows.length - 1} />
            ))}
          </Card>
        </>
      ) : null}

      {organizer.cancellationPolicy || organizer.refundPolicy ? (
        <>
          <BlockTitle title={t('discover.event.refundTitle')} />
          <Card className="py-3">
            {[organizer.cancellationPolicy, organizer.refundPolicy].filter(Boolean).map((p, i) => (
              <View key={i} className="flex-row py-1.5">
                <ShieldCheck size={16} color={gs.violet} style={{ marginTop: 2 }} />
                <Text className="ml-2 flex-1 text-[14px] leading-[20px] text-subtle">{p}</Text>
              </View>
            ))}
          </Card>
        </>
      ) : null}
    </View>
  );
}
