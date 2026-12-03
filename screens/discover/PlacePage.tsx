// screens/discover/PlacePage.tsx — venue page (plc-1 / plc-rev / plc2-write).
//
// Only registered (GoSwing) venues have a page; places not on GoSwing stay in
// the map pop-up. Organizer page layout with a "Venue" tag: cover with share
// and new-event bell, logo, type · price · area, open status · distance,
// followers · events this month · rating, Follow + Message + directions, tabs
// Upcoming / Posts / Reviews / About (prototype cards, VenueAbout). What the
// venue routes do not send yet comes from the organizer that runs the venue
// (cover, logo, follow, posts, reviews, about). Google fills the cover photo,
// hours and contact details when neither has them ("Info from Google").
import React, { useCallback, useEffect, useMemo, useState, type ReactElement } from 'react';
import { ActivityIndicator, Alert, Linking, Pressable, ScrollView, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { CalendarX, Images, Lock, Navigation, PenLine, Store } from 'lucide-react-native';

import type { PlaceSeed } from '@/navigation/routes';
import { useAppNav } from '@/navigation/AppNav';
import { useEvents } from '@/providers/EventsProvider';
import { EmptyState, GsButton, MediaViewer } from '@/components/gs';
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
  isUnavailable,
  postVenueReview,
  setVenueFollow,
  setVenueAlerts,
  type Venue,
  type VenueEvent,
  type VenueReviews,
} from '@/lib/api/venues';
import { getReviewEligibility, type ReviewVisit } from '@/lib/api/discover';

import { DetailCover, KindChip, RatingSummary, ReviewItem, RingAvatar, StatsLine, UnderlineTabs } from './components/DetailParts';
import { EventDateRow } from './components/EventCards';
import WriteReviewSheet from './components/WriteReviewSheet';
import VenueAbout from './components/VenueAbout';
import { venueOwnerFromEvents } from '@/lib/venueBrand';
import { googleStatus, hoursStatus, openDirections, openStatus, placeSeedFromVenue, plainText, priceLevelLabel, shareText, venueTypeLabel } from './lib/places';
import { isThisMonthEvent, venueDistanceKm } from './lib/filtering';
import { googlePhotoUrl, useGooglePlace } from '@/lib/api/webPlaces';
import { GoogleAttribution, GooglePhotoStrip } from '@/components/places/GoogleParts';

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

/** Only registered (GoSwing) venues have a page; other places stay in the map pop-up. */
export default function PlacePage({ place, onBack }: Readonly<{ place: PlaceSeed; onBack: () => void }>): ReactElement {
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
      // The venue partner that owns the venue: the venue record says so.
      // Organizers can host here without owning it, so an event's organizer
      // only counts while it is the single host of every event at this venue.
      const organizerId = loaded?.organizerId ?? place.organizerId ?? venueOwnerFromEvents(eventsRef.current, venueId, loaded?.name ?? place.name);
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
  // Prototype: "Jazz bar · €€ · Bastille", then "Open now · closes 02:00 · 800 m".
  const subtitle = [venueTypeLabel(venue.venueType, t), priceLevelLabel(venue.priceLevel ?? null), venue.area ?? venue.city ?? org?.city].filter(Boolean).join(' · ');
  const status = openStatus(venue, t) ?? hoursStatus(venue.openingHours, t) ?? googleStatus(g, t);
  const distKm = venueDistanceKm(venue, location.origin);
  const distLabel = distKm != null ? formatDistance(distKm) : null;
  const intro = plainText(venue.description ?? org?.tagline ?? org?.about ?? '');

  // Follow: the venue once venue follows exist (§ D.7), else its organizer.
  // Every registered venue can be followed: with the venue route (§ D.7) when
  // it answers or when no owner is known, else through its owner partner.
  const venueFollows = typeof venue.isFollowing === 'boolean' || (!org && !!venueId);
  const canFollow = venueFollows || !!org;
  const isFollowing = venueFollows ? !!venue.isFollowing : orgFollowing;
  const followers = (venueFollows ? venue.followerCount : org ? Math.max(0, org.stats.followerCount + orgFollowDelta) : venue.followerCount) ?? 0;
  const eventsThisMonth =
    venue.eventsThisMonth ??
    upcoming.list.filter((e) => isThisMonthEvent(e)).length +
      upcoming.extra.filter((e) => {
        const d = e.startsAtIso ? new Date(e.startsAtIso) : null;
        const now = new Date();
        return !!d && d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth();
      }).length;
  const rating = venue.rating?.average ?? (reviews?.summary && reviews.summary.count > 0 ? reviews.summary.average : null) ?? (org && org.stats.avgRating > 0 ? org.stats.avgRating : null);

  // Follow only: the bell (alerts) is a separate setting and never changes here.
  const toggleFollow = useCallback(
    async () => {
      if (followBusy) return;
      setFollowBusy(true);
      try {
        if (venueFollows && venueId) {
          const r = await setVenueFollow(venueId, !venue.isFollowing);
          setVenue((v) => ({ ...v, isFollowing: r.isFollowing, followerCount: r.followerCount ?? v.followerCount }));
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
        // Venue follows (route 133) not deployed yet.
        if (isUnavailable(e)) Alert.alert(t('discover.place.followSoonTitle'), t('discover.place.followSoonMessage', { name: venue.name }));
        else Alert.alert(t('gs.errorTitle'), e instanceof Error ? e.message : String(e));
      } finally {
        setFollowBusy(false);
      }
    },
    [followBusy, venueFollows, venueId, venue.isFollowing, venue.name, org, orgFollowing, t],
  );

  // The bell: a push for each new event here (routes 213–214). Independent of Follow.
  const [alertsBusy, setAlertsBusy] = useState(false);
  const alertsOn = venue.notifyNewEvents === true;
  const toggleAlerts = useCallback(async () => {
    if (!venueId || alertsBusy) return;
    const next = !alertsOn;
    setAlertsBusy(true);
    setVenue((v) => ({ ...v, notifyNewEvents: next }));
    try {
      const on = await setVenueAlerts(venueId, next);
      setVenue((v) => ({ ...v, notifyNewEvents: on }));
    } catch (e: unknown) {
      setVenue((v) => ({ ...v, notifyNewEvents: !next }));
      if (isUnavailable(e)) Alert.alert(t('discover.place.followSoonTitle'), t('discover.place.alertsSoonMessage', { name: venue.name }));
      else Alert.alert(t('gs.errorTitle'), e instanceof Error ? e.message : String(e));
    } finally {
      setAlertsBusy(false);
    }
  }, [venueId, alertsBusy, alertsOn, venue.name, t]);

  // Message: no in-app chat yet, so the venue's own channels.
  const contact = useMemo(() => {
    const ig = (venue.instagramHandle ?? org?.instagramHandle ?? null)?.replace(/^@/, '') || null;
    const phone = (venue.phone ?? org?.phone ?? g?.phone ?? null)?.replace(/[^\d+]/g, '') || null;
    const options: { label: string; url: string }[] = [];
    if (ig) options.push({ label: 'Instagram', url: `https://ig.me/m/${ig}` });
    if (phone) options.push({ label: 'WhatsApp', url: `https://wa.me/${phone.replace(/^\+/, '')}` });
    if (phone) options.push({ label: t('discover.place.messageSms'), url: `sms:${phone}` });
    return options;
  }, [venue.instagramHandle, venue.phone, org, g?.phone, t]);
  const message = (): void => {
    if (contact.length === 1) {
      void Linking.openURL(contact[0].url).catch(() => {});
      return;
    }
    Alert.alert(t('discover.place.messageTitle', { name: venue.name }), undefined, [
      ...contact.map((c) => ({ text: c.label, onPress: () => void Linking.openURL(c.url).catch(() => {}) })),
      { text: t('common.cancel'), style: 'cancel' as const },
    ]);
  };

  const share = (): void => void shareText(venue.name, [subtitle, [venue.addressLine1, venue.city].filter(Boolean).join(', ')]);
  const directions = (): void => openDirections({ lat: venue.lat, lng: venue.lng, label: venue.name, address: venue.addressLine1 });

  const tabs: ReadonlyArray<{ key: Tab; label: string }> = [
    { key: 'upcoming', label: t('discover.place.tabUpcoming') },
    { key: 'posts', label: t('discover.organizer.tabPosts') },
    { key: 'reviews', label: t('discover.place.tabReviews') },
    { key: 'about', label: t('discover.place.tabAbout') },
  ];

  // Party types and music: the venue's own, else what its events say
  // (every known event here, past ones too), else its organizer's specialties.
  const eventTags = useMemo(() => {
    const at = events.filter((e) => (venueId && e.venueId === venueId) || e.venue.trim().toLowerCase() === venue.name.trim().toLowerCase());
    // Events mix slugs ("danse-ballet") and labels ("Danse / Ballet"): one tag
    // per name, the label when there is one, else the slug written as words.
    const keyOf = (v: string): string => v.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');
    const isSlug = (v: string): boolean => /^[a-z0-9]+([-_][a-z0-9]+)*$/.test(v);
    const pretty = (v: string): string => (isSlug(v) ? v.replace(/[-_]+/g, ' ').replace(/^./, (c) => c.toUpperCase()) : v);
    const uniq = (xs: ReadonlyArray<string | null | undefined>): string[] => {
      const seen = new Map<string, string>();
      for (const x of xs) {
        const v = x?.trim();
        if (!v) continue;
        const k = keyOf(v);
        const cur = seen.get(k);
        if (!k || (cur && !isSlug(cur))) continue;
        seen.set(k, v);
      }
      return [...seen.values()].map(pretty).slice(0, 8);
    };
    return {
      party: uniq(at.flatMap((e) => [...(e.partyTypes ?? []), ...(e.categories ?? []), e.category])),
      music: uniq(at.flatMap((e) => e.musicStyles ?? [])),
      venueType: at.find((e) => e.venueType)?.venueType ?? null,
    };
  }, [events, venueId, venue.name]);

  // About: what the venue does not have yet comes from its events and organizer.
  const aboutVenue = useMemo<Venue>(
    () => ({
      ...venue,
      description: venue.description ?? org?.about ?? org?.tagline ?? null,
      phone: venue.phone ?? org?.phone ?? null,
      websiteUrl: venue.websiteUrl ?? org?.websiteUrl ?? null,
      instagramHandle: venue.instagramHandle ?? org?.instagramHandle ?? null,
      venueType: venue.venueType ?? eventTags.venueType,
      partyTypes: venue.partyTypes && venue.partyTypes.length > 0 ? venue.partyTypes : eventTags.party,
      musicStyles:
        venue.musicStyles && venue.musicStyles.length > 0 ? venue.musicStyles : eventTags.music.length > 0 ? eventTags.music : (org?.specialties ?? []),
    }),
    [venue, org, eventTags],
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
            venueId
              ? { on: alertsOn, onPress: () => void toggleAlerts(), label: alertsOn ? t('discover.place.alertsOff') : t('discover.place.alertsOn') }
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
          {status || distLabel ? (
            <Text className="mt-1 text-[15px] text-subtle">
              {status ? (
                <Text className="font-extrabold" style={{ color: status.tone === 'green' ? gs.green : status.tone === 'orange' ? '#C2410C' : gs.muted }}>
                  {status.label.split(' · ')[0]}
                </Text>
              ) : null}
              {[status?.label.split(' · ').slice(1).join(' · ') || null, distLabel]
                .filter(Boolean)
                .map((x) => ` · ${x}`)
                .join('')}
            </Text>
          ) : null}
          <StatsLine
            items={[
              { value: compactCount(followers), label: t('discover.place.followers') },
              { value: String(eventsThisMonth), label: t('discover.place.eventsThisMonth') },
              rating != null ? { value: rating.toFixed(1), label: t('discover.place.rating'), star: true } : null,
            ]}
          />
          {intro ? (
            <Text className="mt-3 text-[15px] leading-[22px] text-subtle" numberOfLines={3}>
              {intro}
            </Text>
          ) : null}
          <View className="mt-4 flex-row items-center" style={{ gap: 10 }}>
            {canFollow ? (
              <View className="flex-1">
                <GsButton
                  label={isFollowing ? t('discover.following') : t('discover.follow')}
                  variant={isFollowing ? 'secondary' : 'primary'}
                  fullWidth
                  loading={followBusy}
                  onPress={() => void toggleFollow()}
                />
              </View>
            ) : null}
            {contact.length > 0 ? (
              <View className="flex-1">
                <GsButton label={t('discover.place.message')} variant="secondary" fullWidth onPress={message} />
              </View>
            ) : null}
            {canFollow || contact.length > 0 ? (
              <Pressable
                onPress={directions}
                accessibilityRole="button"
                accessibilityLabel={t('discover.directions')}
                className="h-12 w-12 items-center justify-center rounded-full bg-white"
                style={{ borderWidth: 1.5, borderColor: gs.lineStrong }}
              >
                <Navigation size={20} color={gs.violet} fill={gs.violet} />
              </Pressable>
            ) : (
              <View className="flex-1">
                <GsButton label={t('discover.directions')} icon={<Navigation size={16} color={gs.white} />} fullWidth onPress={directions} />
              </View>
            )}
          </View>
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
            <ReviewsTab
              name={venue.name}
              reviews={reviews ?? { summary: null, items: [] }}
              google={g?.rating != null && (g.ratingCount ?? 0) > 0 ? { average: g.rating, count: g.ratingCount ?? 0 } : null}
              visits={visits}
              onWrite={() => setWriteOpen(true)}
            />
          ) : (
            <VenueAbout
              venue={aboutVenue}
              google={g}
              goswingId={venueId}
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
  google,
  visits,
  onWrite,
}: Readonly<{
  name: string;
  reviews: VenueReviews;
  google: Readonly<{ average: number; count: number }> | null;
  visits: ReadonlyArray<ReviewVisit> | null;
  onWrite: () => void;
}>): ReactElement {
  const { t, i18n } = useTranslation();
  const canWrite = !!visits && visits.some((v) => !v.reviewed);
  const lockedMsg = visits == null ? null : visits.length === 0 ? t('discover.reviews.onlyGuests') : !canWrite ? t('discover.reviews.allDone') : null;
  return (
    <View>
      {reviews.summary && reviews.summary.count > 0 ? (
        <RatingSummary average={reviews.summary.average} count={reviews.summary.count} breakdown={reviews.summary.breakdown} />
      ) : null}
      {google ? (
        <View className={reviews.summary && reviews.summary.count > 0 ? 'mt-3' : ''}>
          <View className="w-1/2 rounded-[20px] bg-white p-4" style={{ borderWidth: 1, borderColor: gs.line }}>
            <Text className="text-[14px] font-bold text-ink">Google</Text>
            <Text className="mt-0.5 text-[22px] font-extrabold text-ink">
              <Text style={{ color: '#E8A317' }}>★</Text> {google.average.toFixed(1)}
            </Text>
            <Text className="text-[13px] text-muted">{t('discover.reviewsCount', { count: google.count, n: compactCount(google.count) })}</Text>
          </View>
          <GoogleAttribution className="mt-1.5" />
        </View>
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
