// screens/discover/PlacePage.tsx — place (venue) page (plc-1 / plc-rev / plc2-write).
//
// GoSwing venues: the organizer page layout with a "Venue" tag — cover, logo,
// type · city, followers · events hosted · rating, Follow, tabs Upcoming /
// Posts / Reviews / About. What the venue routes do not send yet comes from
// the organizer that runs the venue (cover, logo, follow, posts, reviews).
// Places not on GoSwing (OSM / Google): a limited page with name, category,
// address and directions.
// Phase 4 data (rating, hours, follow, reviews, eligibility) shows only when
// the server sends it.
// Google details (lib/api/webPlaces.ts, when EXPO_PUBLIC_GOSWING_WEB_URL is
// set) fill what GoSwing does not send — open status, hours, price level,
// phone, website, photos — plus a separate "Google" rating chip. GoSwing
// fields always win, and Google data carries an "Info from Google" line.
import React, { useCallback, useEffect, useMemo, useState, type ReactElement } from 'react';
import { ActivityIndicator, Alert, Linking, ScrollView, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { CalendarX, Clock, Globe, AtSign, Images, Lock, MapPin, Navigation, PenLine, Phone, Store } from 'lucide-react-native';

import type { PlaceSeed } from '@/navigation/routes';
import { useAppNav } from '@/navigation/AppNav';
import { useEvents } from '@/providers/EventsProvider';
import { EmptyState, GsButton, MediaViewer, StatusChip } from '@/components/gs';
import PostGrid from '@/components/social/PostGrid';
import { getOrganizerPosts, getVenuePosts } from '@/lib/social/organizerPosts';
import type { SocialPost } from '@/lib/social/types';
import { followOrganizer, getOrganizerById, getOrganizerReviews, unfollowOrganizer, type OrganizerReview, type OrganizerWithStats } from '@/lib/supabase/organizers';
import { gs } from '@/theme/colors';
import { compactCount, eventPriceLabel, eventStart, eventWhenLabel, formatDistance, formatMoney, hhmm, isLiveNow } from '@/lib/format';
import {
  getSimilarVenues,
  getVenue,
  getVenueEvents,
  getVenueReviews,
  postVenueReview,
  setVenueFollow,
  type Venue,
  type VenueEvent,
  type VenueReviews,
} from '@/lib/api/venues';
import { getReviewEligibility, type ReviewVisit } from '@/lib/api/discover';

import { BlockTitle, Card, DetailCover, InfoRow, KindChip, RatingSummary, ReviewItem, RingAvatar, StatsLine, UnderlineTabs } from './components/DetailParts';
import { EventDateRow } from './components/EventCards';
import { PlaceRankCard } from './components/PlaceCards';
import WriteReviewSheet from './components/WriteReviewSheet';
import { googleStatus, hoursForDay, openDirections, placeSeedFromVenue, plainText, shareText, todayIndex, venueTypeLabel } from './lib/places';
import { googlePhotoUrl, googlePriceLabel, prettyWebsite, useGooglePlace, type GooglePlaceDetails } from '@/lib/api/webPlaces';
import { GoogleAttribution, GooglePhotoStrip, GoogleRatingChip, GoogleWeekHours } from '@/components/places/GoogleParts';
import { venueDistanceKm } from './lib/filtering';

type Tab = 'upcoming' | 'posts' | 'reviews' | 'about';

function seedVenue(p: PlaceSeed): Venue {
  return {
    id: p.venueId ?? p.id,
    name: p.name,
    venueType: p.category ?? null,
    addressLine1: p.address ?? null,
    city: null,
    lat: p.lat ?? null,
    lng: p.lng ?? null,
    description: null,
    coverImageUrl: null,
    capacity: null,
    freeAccess: false,
    freeForLadies: false,
    organizerId: null,
  };
}

export default function PlacePage({ place, onBack }: Readonly<{ place: PlaceSeed; onBack: () => void }>): ReactElement {
  if (place.source !== 'goswing') return <UnregisteredPlace place={place} onBack={onBack} />;
  return <GoSwingPlace place={place} onBack={onBack} />;
}

// ---------------------------------------------------------------------------
// GoSwing venue
// ---------------------------------------------------------------------------

function GoSwingPlace({ place, onBack }: Readonly<{ place: PlaceSeed; onBack: () => void }>): ReactElement {
  const { t, i18n } = useTranslation();
  const nav = useAppNav();
  const { events, location } = useEvents();
  const venueId = place.venueId ?? null;

  const [venue, setVenue] = useState<Venue>(() => seedVenue(place));
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<Tab>('upcoming');
  const [apiEvents, setApiEvents] = useState<ReadonlyArray<VenueEvent> | null>(null);
  const [similar, setSimilar] = useState<ReadonlyArray<Venue>>([]);
  const [reviews, setReviews] = useState<VenueReviews | null>(null);
  const [visits, setVisits] = useState<ReadonlyArray<ReviewVisit> | null>(null);
  const [writeOpen, setWriteOpen] = useState(false);
  const [followBusy, setFollowBusy] = useState(false);
  // The organizer that runs the venue fills what the venue routes do not send yet.
  const [org, setOrg] = useState<OrganizerWithStats | null>(null);
  const [orgFollowing, setOrgFollowing] = useState<boolean>(false);
  const [orgFollowDelta, setOrgFollowDelta] = useState<number>(0);
  const [posts, setPosts] = useState<Readonly<{ items: ReadonlyArray<SocialPost>; loaded: boolean }>>({ items: [], loaded: false });
  const [viewerAt, setViewerAt] = useState<number | null>(null);

  // Events held at this venue (they name the organizer when the venue does not).
  const eventsRef = React.useRef(events);
  eventsRef.current = events;

  useEffect(() => {
    let cancelled = false;
    const o = location.origin;
    const none = Promise.reject(new Error('no venue id'));
    none.catch(() => undefined);
    void Promise.allSettled([
      venueId ? getVenue(venueId) : none,
      venueId ? getVenueEvents(venueId) : none,
      venueId ? getSimilarVenues(venueId, o ? { lat: o.latitude, lng: o.longitude } : null) : none,
      venueId ? getVenueReviews(venueId) : none,
      venueId ? getReviewEligibility('venue', venueId) : none,
    ]).then(async ([v, ev, sim, rev, el]) => {
      if (cancelled) return;
      const loaded = v.status === 'fulfilled' && v.value.id ? v.value : null;
      if (loaded) setVenue((cur) => ({ ...cur, ...loaded, name: loaded.name || cur.name }));
      setApiEvents(ev.status === 'fulfilled' ? ev.value : null);
      setSimilar(sim.status === 'fulfilled' ? sim.value : []);
      setVisits(el.status === 'fulfilled' ? el.value : null);
      let r = rev.status === 'fulfilled' ? rev.value : null;
      // Organizer that runs the venue: venue record, else the event we came
      // from, else any event held at this venue.
      const name = (loaded?.name ?? place.name).trim().toLowerCase();
      const fromEvents = eventsRef.current.find(
        (e) => e.organizerId && ((venueId && e.venueId === venueId) || e.venue.trim().toLowerCase() === name),
      )?.organizerId;
      const organizerId = loaded?.organizerId ?? place.organizerId ?? fromEvents ?? null;
      if (organizerId) {
        setVenue((cur) => ({ ...cur, organizerId }));
        const [o2, orgRev] = await Promise.allSettled([getOrganizerById(organizerId), r ? Promise.resolve(null) : getOrganizerReviews(organizerId)]);
        if (cancelled) return;
        if (o2.status === 'fulfilled' && o2.value) {
          setOrg(o2.value);
          setOrgFollowing(Boolean(o2.value.isFollowing));
        }
        // No venue reviews route yet: the organizer's reviews.
        if (!r && orgRev.status === 'fulfilled' && orgRev.value) r = reviewsFromOrganizer(orgRev.value);
      }
      setReviews(r ?? { summary: null, items: [] });
      setLoading(false);
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [venueId, place.organizerId]);

  useEffect(() => {
    if (tab !== 'posts' || posts.loaded || loading) return;
    (venueId ? getVenuePosts(venueId, venue.organizerId, venue.name) : venue.organizerId ? getOrganizerPosts(venue.organizerId, venue.name) : Promise.resolve([])).then(
      (items) => setPosts({ items, loaded: true }),
      () => setPosts({ items: [], loaded: true }),
    );
  }, [tab, posts.loaded, loading, venueId, venue.organizerId, venue.name]);

  // Upcoming events: venue route, else the loaded events list.
  const upcoming = useMemo(() => {
    const now = Date.now();
    const local = events.filter(
      (e) => (venueId && e.venueId === venueId) || e.venue.trim().toLowerCase() === venue.name.trim().toLowerCase(),
    );
    const rows = (apiEvents ?? []).map((e) => {
      const full = events.find((x) => String(x.id) === e.id);
      return full ?? null;
    });
    const merged = new Map<string, (typeof events)[number]>();
    for (const e of [...rows.filter((x): x is (typeof events)[number] => !!x), ...local]) merged.set(String(e.id), e);
    const list = [...merged.values()].filter((e) => {
      const end = e.endsAtIso ? new Date(e.endsAtIso).getTime() : (eventStart(e)?.getTime() ?? 0) + 4 * 3600_000;
      return end > now;
    });
    // Events the list does not know yet (venue route only).
    const extra = (apiEvents ?? []).filter((e) => !merged.has(e.id) && e.startsAtIso && new Date(e.startsAtIso).getTime() > now - 6 * 3600_000);
    return { list: list.sort((a, b) => (eventStart(a)?.getTime() ?? 0) - (eventStart(b)?.getTime() ?? 0)), extra };
  }, [apiEvents, events, venue.name, venueId]);

  // Google fills the gaps once the GoSwing venue has loaded (so one lookup, with the final name).
  const { place: g, photoHeaders } = useGooglePlace(loading ? null : { name: venue.name, lat: venue.lat, lng: venue.lng });
  const cover = venue.coverImageUrl ?? org?.coverImageUrl ?? null;
  const gCover = !cover && g && photoHeaders ? g.photos[0] : undefined;
  const gCoverUri = gCover ? googlePhotoUrl(gCover.name, 1200) : null;
  const logo = venue.logoUrl ?? org?.logoUrl ?? null;
  const subtitle = [venueTypeLabel(venue.venueType, t), venue.area ?? venue.city ?? org?.city].filter(Boolean).join(' · ');
  const intro = plainText(venue.description ?? org?.tagline ?? org?.about ?? '');

  // Follow: the venue once venue follows exist (§ D.7), else its organizer.
  const venueFollows = typeof venue.isFollowing === 'boolean';
  const canFollow = venueFollows || !!org;
  const isFollowing = venueFollows ? !!venue.isFollowing : orgFollowing;
  const followers = venueFollows ? venue.followerCount : org ? Math.max(0, org.stats.followerCount + orgFollowDelta) : venue.followerCount;
  const hosted = org?.stats.eventCount ?? null;
  const rating = venue.rating?.average ?? (reviews?.summary && reviews.summary.count > 0 ? reviews.summary.average : null) ?? (org && org.stats.avgRating > 0 ? org.stats.avgRating : null);

  const toggleFollow = useCallback(
    async (notify?: boolean) => {
      if (followBusy) return;
      setFollowBusy(true);
      try {
        if (venueFollows && venueId) {
          const next = notify !== undefined ? true : !venue.isFollowing;
          const r = await setVenueFollow(venueId, next, notify);
          setVenue((v) => ({ ...v, isFollowing: r.isFollowing, followerCount: r.followerCount ?? v.followerCount, notifyNewEvents: r.notifyNewEvents ?? (notify ?? v.notifyNewEvents) }));
        } else if (org) {
          const was = orgFollowing;
          setOrgFollowing(!was);
          setOrgFollowDelta((d) => d + (was ? -1 : 1));
          try {
            if (was) await unfollowOrganizer(org.id);
            else await followOrganizer(org.id);
          } catch (e) {
            setOrgFollowing(was);
            setOrgFollowDelta((d) => d + (was ? 1 : -1));
            throw e;
          }
        }
      } catch (e: unknown) {
        Alert.alert(t('gs.errorTitle'), e instanceof Error ? e.message : String(e));
      } finally {
        setFollowBusy(false);
      }
    },
    [followBusy, venueFollows, venueId, venue.isFollowing, org, orgFollowing, t],
  );

  const share = (): void => void shareText(venue.name, [subtitle, [venue.addressLine1, venue.city].filter(Boolean).join(', ')]);

  const tabs: ReadonlyArray<{ key: Tab; label: string }> = [
    { key: 'upcoming', label: t('discover.place.tabUpcoming') },
    { key: 'posts', label: t('discover.organizer.tabPosts') },
    { key: 'reviews', label: t('discover.place.tabReviews') },
    { key: 'about', label: t('discover.place.tabAbout') },
  ];

  // About: what the venue does not have yet comes from its organizer.
  const aboutVenue = useMemo<Venue>(
    () => ({
      ...venue,
      description: venue.description ?? org?.about ?? org?.tagline ?? null,
      phone: venue.phone ?? org?.phone ?? null,
      websiteUrl: venue.websiteUrl ?? org?.websiteUrl ?? null,
      instagramHandle: venue.instagramHandle ?? org?.instagramHandle ?? null,
      musicStyles: venue.musicStyles && venue.musicStyles.length > 0 ? venue.musicStyles : (org?.specialties ?? []),
    }),
    [venue, org],
  );

  const viewerItems = useMemo(
    () => posts.items.flatMap((p) => p.media.map((m) => ({ id: `${p.id}:${m.id}`, postId: p.id, type: m.type, uri: m.url, caption: p.caption }))),
    [posts.items],
  );
  // Without GoSwing posts, the Google photos show in the Posts tab instead of About.
  const gPhotos = g && photoHeaders && g.photos.length > (gCoverUri ? 1 : 0) ? { ...g, photos: gCoverUri ? g.photos.slice(1) : g.photos } : null;

  return (
    <View className="flex-1 bg-surface">
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 48 }}>
        <DetailCover
          uri={cover ?? gCoverUri}
          headers={gCoverUri && !cover ? photoHeaders : null}
          caption={gCoverUri && gCover?.attribution ? t('gs.google.photoBy', { name: gCover.attribution }) : null}
          toneKey={venue.id || venue.name}
          onBack={onBack}
          onShare={share}
          bell={
            venueFollows && venue.isFollowing
              ? {
                  on: venue.notifyNewEvents !== false,
                  onPress: () => void toggleFollow(!(venue.notifyNewEvents !== false)),
                  label: venue.notifyNewEvents !== false ? t('discover.place.alertsOff') : t('discover.place.alertsOn'),
                }
              : null
          }
        />
        <View className="px-5">
          <View className="-mt-12 flex-row items-end">
            <RingAvatar name={venue.name} uri={logo} />
            <View className="mb-2 ml-3">
              <KindChip icon={<Store size={13} color={gs.violetDark} />} label={t('discover.place.kind')} />
            </View>
          </View>
          <Text className="mt-3 text-[28px] font-extrabold leading-[33px] text-ink" accessibilityRole="header">
            {venue.name}
          </Text>
          {subtitle ? <Text className="mt-1 text-[15px] text-subtle">{subtitle}</Text> : null}
          <StatsLine
            items={[
              followers != null ? { value: compactCount(followers), label: t('discover.place.followers') } : null,
              hosted != null ? { value: compactCount(hosted), label: t('discover.organizer.eventsHosted') } : null,
              rating != null ? { value: rating.toFixed(1), label: t('discover.place.rating'), star: true } : null,
            ]}
          />
          {intro ? (
            <Text className="mt-3 text-[15px] leading-[22px] text-subtle" numberOfLines={3}>
              {intro}
            </Text>
          ) : null}
          {canFollow ? (
            <View className="mt-4">
              <GsButton
                label={isFollowing ? t('discover.following') : t('discover.follow')}
                variant={isFollowing ? 'secondary' : 'primary'}
                fullWidth
                loading={followBusy}
                onPress={() => void toggleFollow()}
              />
            </View>
          ) : null}
        </View>

        <UnderlineTabs tabs={tabs} active={tab} onChange={setTab} />

        {tab === 'posts' ? (
          <View className="pt-4">
            {!posts.loaded ? (
              <View className="items-center py-10">
                <ActivityIndicator color={gs.violet} />
              </View>
            ) : posts.items.length > 0 ? (
              <PostGrid posts={posts.items} onOpen={(p) => setViewerAt(viewerItems.findIndex((v) => v.postId === p.id))} />
            ) : gPhotos ? (
              <View className="px-5">
                <GooglePhotoStrip place={gPhotos} headers={photoHeaders} />
                <GoogleAttribution className="mt-2" />
              </View>
            ) : (
              <EmptyState icon={<Images size={26} color={gs.violet} />} title={t('discover.organizer.noPostsTitle')} message={t('discover.organizer.noPostsMessage', { name: venue.name })} />
            )}
          </View>
        ) : null}

        <View className="px-5 pt-4">
          {tab === 'posts' ? null : loading ? (
            <View className="items-center py-10">
              <ActivityIndicator color={gs.violet} />
            </View>
          ) : tab === 'upcoming' ? (
            upcoming.list.length + upcoming.extra.length === 0 ? (
              <EmptyState icon={<CalendarX size={26} color={gs.violet} />} title={t('discover.place.noUpcoming')} message={t('discover.place.noUpcomingMessage')} />
            ) : (
              <View className="gap-y-3">
                {upcoming.list.map((e) => {
                  const price = eventPriceLabel(e, t);
                  const s = eventStart(e);
                  const today = s && s.toDateString() === new Date().toDateString();
                  return (
                    <EventDateRow
                      key={String(e.id)}
                      id={String(e.id)}
                      title={e.title}
                      startsAtIso={e.startsAtIso}
                      highlight={isLiveNow(e) || today ? eventWhenLabel(e, t, i18n.language) : s ? `${s.toLocaleDateString(i18n.language, { weekday: 'short', day: 'numeric', month: 'short' })} · ${hhmm(s)}` : null}
                      subtitle={price ? (typeof e.basePrice === 'number' && e.basePrice > 0 ? t('gs.from', { price }) : price) : null}
                      onPress={() => nav.push({ name: 'eventDetails', event: e })}
                    />
                  );
                })}
                {upcoming.extra.map((e) => (
                  <EventDateRow
                    key={e.id}
                    id={e.id}
                    title={e.title}
                    startsAtIso={e.startsAtIso}
                    subtitle={e.basePrice != null ? (e.basePrice > 0 ? t('gs.from', { price: formatMoney(e.basePrice) }) : t('gs.free')) : e.priceLabel}
                    onPress={() => nav.openEvent(e.id)}
                  />
                ))}
              </View>
            )
          ) : tab === 'reviews' ? (
            <ReviewsTab name={venue.name} reviews={reviews ?? { summary: null, items: [] }} visits={visits} onWrite={() => setWriteOpen(true)} />
          ) : (
            <AboutVenue
              venue={aboutVenue}
              google={g}
              photoHeaders={photoHeaders}
              hidePhotos
              similar={similar}
              onOpenPlace={(v) => nav.push({ name: 'place', place: placeSeedFromVenue(v) })}
            />
          )}
        </View>
      </ScrollView>

      <MediaViewer visible={viewerAt !== null} startIndex={Math.max(0, viewerAt ?? 0)} items={viewerItems} onClose={() => setViewerAt(null)} />

      {visits ? (
        <WriteReviewSheet
          visible={writeOpen}
          name={venue.name}
          visits={visits}
          onClose={() => setWriteOpen(false)}
          onSubmit={async (p) => {
            if (!venueId) return;
            try {
              await postVenueReview(venueId, p);
              setWriteOpen(false);
              setVisits((vs) => (vs ?? []).map((v) => (v.reservationId === p.reservationId ? { ...v, reviewed: true } : v)));
              const fresh = await getVenueReviews(venueId).catch(() => null);
              if (fresh) setReviews(fresh);
              Alert.alert(t('eventDetails.thanksTitle'), t('eventDetails.thanksMessage'));
            } catch (e: unknown) {
              Alert.alert(t('eventDetails.couldNotSubmitReview'), e instanceof Error ? e.message : String(e));
            }
          }}
        />
      ) : null}
    </View>
  );
}

/** Organizer reviews in the venue reviews shape (until route 157 ships). */
function reviewsFromOrganizer(list: ReadonlyArray<OrganizerReview>): VenueReviews {
  const breakdown: Record<string, number> = {};
  for (const r of list) {
    const k = String(Math.min(5, Math.max(1, Math.round(r.rating))));
    breakdown[k] = (breakdown[k] ?? 0) + 1;
  }
  return {
    summary: list.length ? { average: list.reduce((a, r) => a + r.rating, 0) / list.length, count: list.length, breakdown } : null,
    items: list.map((r) => ({
      id: r.id,
      rating: r.rating,
      comment: r.comment,
      createdAt: r.createdAt,
      authorName: r.userName ?? '—',
      authorAvatarUrl: r.userAvatarUrl,
      adminReply: null,
      helpfulCount: 0,
    })),
  };
}

function ReviewsTab({
  name,
  reviews,
  visits,
  onWrite,
}: Readonly<{ name: string; reviews: VenueReviews; visits: ReadonlyArray<ReviewVisit> | null; onWrite: () => void }>): ReactElement {
  const { t, i18n } = useTranslation();
  const canWrite = !!visits && visits.some((v) => !v.reviewed);
  const lockedMsg = visits == null ? null : visits.length === 0 ? t('discover.reviews.onlyGuests') : !canWrite ? t('discover.reviews.allDone') : null;
  return (
    <View>
      {reviews.summary && reviews.summary.count > 0 ? (
        <RatingSummary average={reviews.summary.average} count={reviews.summary.count} breakdown={reviews.summary.breakdown} />
      ) : null}
      {canWrite ? (
        <View className="mt-4">
          <GsButton label={t('discover.reviews.write')} icon={<PenLine size={17} color={gs.white} />} size="lg" fullWidth onPress={onWrite} />
        </View>
      ) : lockedMsg ? (
        <View className="mt-4 flex-row items-center rounded-[18px] p-3.5" style={{ backgroundColor: gs.surface2 }}>
          <Lock size={16} color={gs.muted} />
          <Text className="ml-2 flex-1 text-[13px] font-semibold text-subtle">{lockedMsg}</Text>
        </View>
      ) : null}
      {reviews.items.length === 0 ? (
        <EmptyState title={t('discover.reviews.noneTitle')} message={t('discover.reviews.noneMessage', { name })} />
      ) : (
        <View className="mt-4 gap-y-3">
          {reviews.items.map((r) => {
            const d = r.createdAt ? new Date(r.createdAt) : null;
            return (
              <ReviewItem
                key={r.id}
                author={r.authorName}
                avatarUrl={r.authorAvatarUrl}
                rating={r.rating}
                comment={r.comment}
                meta={d && !Number.isNaN(d.getTime()) ? `${d.toLocaleDateString(i18n.language, { day: 'numeric', month: 'short', year: 'numeric' })} · GoSwing` : 'GoSwing'}
                reply={r.adminReply}
              />
            );
          })}
        </View>
      )}
    </View>
  );
}

const DAY_KEYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'] as const;

function AboutVenue({
  venue,
  google: g,
  photoHeaders,
  skipFirstPhoto,
  hidePhotos,
  similar,
  onOpenPlace,
}: Readonly<{
  venue: Venue;
  google: GooglePlaceDetails | null;
  photoHeaders: Record<string, string> | null;
  /** The first Google photo is already the cover. */
  skipFirstPhoto?: boolean;
  /** Photos show in the Posts tab instead. */
  hidePhotos?: boolean;
  similar: ReadonlyArray<Venue>;
  onOpenPlace: (v: Venue) => void;
}>): ReactElement {
  const { t } = useTranslation();
  const { location } = useEvents();
  const today = todayIndex();
  const hours = venue.openingHours ?? [];
  const desc = plainText(venue.description);
  const ownAddress = [venue.addressLine1, [venue.postalCode, venue.city].filter(Boolean).join(' ')].filter(Boolean).join(', ');
  const address = ownAddress || g?.address || '';
  const rawSite = venue.websiteUrl ?? g?.website ?? null;
  const site = rawSite ? (/^https?:\/\//i.test(rawSite) ? rawSite : `https://${rawSite}`) : null;
  const phone = venue.phone ?? g?.phone ?? null;
  const gHours = hours.length === 0 && g?.weekdayHours.length ? g.weekdayHours : null;
  const photos = g ? (skipFirstPhoto ? g.photos.slice(1) : g.photos) : [];
  const gPhotos = !hidePhotos && g && photos.length > 0 && photoHeaders ? { ...g, photos } : null;
  const fromGoogle =
    !!gHours || !!gPhotos || (!ownAddress && !!g?.address) || (!venue.phone && !!g?.phone) || (!venue.websiteUrl && !!g?.website);

  return (
    <View>
      {desc ? <Text className="text-[16px] leading-[23px] text-subtle">{desc}</Text> : null}

      {gPhotos ? (
        <>
          <BlockTitle title={t('gs.google.photos')} />
          <GooglePhotoStrip place={gPhotos} headers={photoHeaders} />
        </>
      ) : null}

      {gHours ? (
        <>
          <BlockTitle title={t('discover.place.hours')} />
          <Card className="py-2">
            <GoogleWeekHours lines={gHours} todayLabel={t('discover.place.today')} />
          </Card>
        </>
      ) : null}

      {hours.length > 0 ? (
        <>
          <BlockTitle title={t('discover.place.hours')} />
          <Card className="py-2">
            {DAY_KEYS.map((k, day) => {
              const list = hoursForDay(hours, day);
              const on = day === today;
              return (
                <View
                  key={k}
                  className="-mx-2 flex-row items-center justify-between rounded-[12px] px-2 py-2"
                  style={on ? { backgroundColor: gs.violetSoft } : undefined}
                >
                  <Text className={`text-[15px] ${on ? 'font-extrabold' : 'font-semibold'}`} style={{ color: on ? gs.violetDark : gs.ink }}>
                    {t(`discover.day.${k}`)}
                    {on ? ` · ${t('discover.place.today')}` : ''}
                  </Text>
                  <Text className={`text-[15px] ${on ? 'font-extrabold' : ''}`} style={{ color: list.length ? (on ? gs.violetDark : gs.subtle) : gs.muted }}>
                    {list.length ? list.map((h) => `${h.opens} – ${h.closes}`).join(', ') : t('discover.place.closed')}
                  </Text>
                </View>
              );
            })}
            {venue.openingHoursNote ? <Text className="pb-1 pt-2 text-[13px] text-muted">{venue.openingHoursNote}</Text> : null}
          </Card>
        </>
      ) : null}

      <BlockTitle title={t('discover.place.info')} />
      <Card>
        <InfoRow
          icon={<MapPin size={18} color={gs.violet} />}
          label={address || venue.name}
          value={t('discover.directions')}
          onPress={() => openDirections({ lat: venue.lat, lng: venue.lng, label: venue.name, address })}
          last={!phone && !site && !venue.instagramHandle}
        />
        {phone ? (
          <InfoRow
            icon={<Phone size={18} color={gs.violet} />}
            label={phone}
            value={t('discover.place.call')}
            onPress={() => Linking.openURL(`tel:${phone.replace(/[^\d+]/g, '')}`).catch(() => {})}
            last={!site && !venue.instagramHandle}
          />
        ) : null}
        {site ? (
          <InfoRow
            icon={<Globe size={18} color={gs.violet} />}
            label={prettyWebsite(site)}
            value={t('discover.place.website')}
            onPress={() => Linking.openURL(site).catch(() => {})}
            last={!venue.instagramHandle}
          />
        ) : null}
        {venue.instagramHandle ? (
          <InfoRow
            icon={<AtSign size={18} color={gs.violet} />}
            label={`@${venue.instagramHandle.replace(/^@/, '')}`}
            value="Instagram"
            onPress={() => Linking.openURL(`https://instagram.com/${venue.instagramHandle?.replace(/^@/, '')}`).catch(() => {})}
            last
          />
        ) : null}
      </Card>
      {fromGoogle ? <GoogleAttribution className="mt-2" /> : null}

      {venue.amenities && venue.amenities.length > 0 ? (
        <>
          <BlockTitle title={t('discover.place.amenities')} />
          <View className="flex-row flex-wrap gap-2">
            {venue.amenities.map((a) => (
              <StatusChip key={a} label={t(`discover.amenity.${a}`, { defaultValue: a.replace(/_/g, ' ') })} tone="violet" />
            ))}
          </View>
        </>
      ) : null}

      {venue.musicStyles && venue.musicStyles.length > 0 ? (
        <>
          <BlockTitle title={t('discover.place.music')} />
          <View className="flex-row flex-wrap gap-2">
            {venue.musicStyles.map((m) => (
              <StatusChip key={m} label={m} tone="gray" />
            ))}
          </View>
        </>
      ) : null}

      {similar.length > 0 ? (
        <>
          <BlockTitle title={t('discover.place.similar')} />
          <ScrollView horizontal showsHorizontalScrollIndicator={false} className="-mx-5" contentContainerStyle={{ paddingHorizontal: 20, gap: 14, paddingBottom: 6 }}>
            {similar.map((v, i) => (
              <PlaceRankCard key={v.id} v={v} rank={i + 1} distanceKm={venueDistanceKm(v, location.origin)} onPress={() => onOpenPlace(v)} hideRank />
            ))}
          </ScrollView>
        </>
      ) : null}
    </View>
  );
}

// ---------------------------------------------------------------------------
// Not on GoSwing (OSM / Google)
// ---------------------------------------------------------------------------

function UnregisteredPlace({ place, onBack }: Readonly<{ place: PlaceSeed; onBack: () => void }>): ReactElement {
  const { t } = useTranslation();
  const { location } = useEvents();
  // Google details make this page richer when the web app is configured.
  const { place: g, photoHeaders } = useGooglePlace({ name: place.name, lat: place.lat, lng: place.lng });
  const dist =
    location.origin && place.lat != null && place.lng != null
      ? formatDistance(venueDistanceKm({ ...seedVenue(place) }, location.origin))
      : null;
  const category = venueTypeLabel(place.category, t);
  const address = place.address || g?.address || null;
  const status = googleStatus(g, t);
  const price = googlePriceLabel(g?.priceLevel);
  const site = g?.website ? (/^https?:\/\//i.test(g.website) ? g.website : `https://${g.website}`) : null;
  const phone = g?.phone ?? null;
  const weekHours = g?.weekdayHours.length ? g.weekdayHours : null;
  const rawHours = weekHours ? null : place.openingHours;
  const cover = g && photoHeaders ? g.photos[0] : undefined;
  const coverUri = cover ? googlePhotoUrl(cover.name, 1200) : null;
  const morePhotos = g && photoHeaders && g.photos.length > 1 ? { ...g, photos: g.photos.slice(1) } : null;
  const fromGoogle = !!g && (!!status || !!price || g.rating != null || !!weekHours || !!phone || !!site || !!coverUri || (!place.address && !!g.address));
  const directions = (): void => openDirections({ lat: place.lat, lng: place.lng, label: place.name, address });
  return (
    <View className="flex-1 bg-surface">
      <ScrollView contentContainerStyle={{ paddingBottom: 48 }}>
        <DetailCover
          uri={coverUri}
          headers={coverUri ? photoHeaders : null}
          caption={cover?.attribution ? t('gs.google.photoBy', { name: cover.attribution }) : null}
          toneKey={place.id}
          onBack={onBack}
          onShare={() => void shareText(place.name, [category, address])}
          height={coverUri ? 190 : 150}
        />
        <View className="px-5">
          <View className="-mt-12">
            <RingAvatar name={place.name} />
          </View>
          <Text className="mt-3 text-[28px] font-extrabold leading-[33px] text-ink" accessibilityRole="header">
            {place.name}
          </Text>
          <View className="mt-2">
            <KindChip icon={<Store size={13} color={gs.subtle} />} label={t('discover.place.notOnGoSwing')} tone="gray" />
          </View>
          {category || price ? <Text className="mt-2 text-[15px] text-subtle">{[category, price].filter(Boolean).join(' · ')}</Text> : null}
          {status || dist ? (
            <Text className="mt-1 text-[15px] text-subtle">
              {status ? (
                <Text className="font-extrabold" style={{ color: status.tone === 'green' ? gs.green : status.tone === 'orange' ? gs.orange : gs.muted }}>
                  {status.label}
                </Text>
              ) : null}
              {status && dist ? ' · ' : ''}
              {dist ?? ''}
            </Text>
          ) : null}
          {g?.rating != null ? (
            <View className="mt-3">
              <GoogleRatingChip rating={g.rating} count={g.ratingCount} />
            </View>
          ) : null}

          <View className="mt-5 flex-row gap-x-2.5">
            <View className="flex-1">
              <GsButton label={t('discover.directions')} icon={<Navigation size={16} color={gs.white} />} fullWidth onPress={directions} />
            </View>
            {phone ? (
              <View className="flex-1">
                <GsButton
                  label={t('discover.place.call')}
                  variant="secondary"
                  icon={<Phone size={16} color={gs.ink} />}
                  fullWidth
                  onPress={() => Linking.openURL(`tel:${phone.replace(/[^\d+]/g, '')}`).catch(() => {})}
                />
              </View>
            ) : null}
          </View>

          {morePhotos ? (
            <>
              <BlockTitle title={t('gs.google.photos')} />
              <GooglePhotoStrip place={morePhotos} headers={photoHeaders} />
            </>
          ) : null}

          {weekHours ? (
            <>
              <BlockTitle title={t('discover.place.hours')} />
              <Card className="py-2">
                <GoogleWeekHours lines={weekHours} todayLabel={t('discover.place.today')} />
              </Card>
            </>
          ) : null}

          <BlockTitle title={t('discover.place.info')} />
          <Card>
            <InfoRow
              icon={<MapPin size={18} color={gs.violet} />}
              label={address || place.name}
              value={dist ?? t('discover.directions')}
              onPress={directions}
              last={!rawHours && !phone && !site}
            />
            {rawHours ? (
              <InfoRow icon={<Clock size={18} color={gs.violet} />} label={rawHours} value={t('discover.place.hours')} last={!phone && !site} />
            ) : null}
            {phone ? (
              <InfoRow
                icon={<Phone size={18} color={gs.violet} />}
                label={phone}
                value={t('discover.place.call')}
                onPress={() => Linking.openURL(`tel:${phone.replace(/[^\d+]/g, '')}`).catch(() => {})}
                last={!site}
              />
            ) : null}
            {site ? (
              <InfoRow
                icon={<Globe size={18} color={gs.violet} />}
                label={prettyWebsite(site)}
                value={t('discover.place.website')}
                onPress={() => Linking.openURL(site).catch(() => {})}
                last
              />
            ) : null}
          </Card>
          {fromGoogle ? <GoogleAttribution className="mt-2" /> : null}
          <Text className="mt-4 text-[13px] leading-[19px] text-muted">{t('discover.place.notOnGoSwingNote')}</Text>
        </View>
      </ScrollView>
    </View>
  );
}
