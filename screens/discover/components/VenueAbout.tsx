// screens/discover/components/VenueAbout.tsx — venue page "About" tab (prototype).
//
// White cards: About, Opening hours (today highlighted, Closed in red),
// Venue type / Party types / Music, Amenities, and a location card with a
// small map, address, phone and website. Popular times stay hidden until we
// have a source for them (Google's Places API does not provide them).
import React, { type ReactElement, type ReactNode } from 'react';
import { Linking, Platform, Pressable, ScrollView, Text, View } from 'react-native';
import MapView, { Marker, PROVIDER_GOOGLE } from 'react-native-maps';
import Constants from 'expo-constants';
import { useTranslation } from 'react-i18next';
import { AtSign, Check, Globe, MapPin, Phone } from 'lucide-react-native';

import { gs } from '@/theme/colors';
import { softShadow } from '@/components/gs';
import { useEvents } from '@/providers/EventsProvider';
import type { Venue } from '@/lib/api/venues';
import { prettyWebsite, splitWeekdayLine, type GooglePlaceDetails } from '@/lib/api/webPlaces';
import { GoogleAttribution } from '@/components/places/GoogleParts';
import { MAP_STYLE } from '@/screens/map/mapStyles';
import { hoursForDay, openDirections, plainText, todayIndex, venueTypeLabel } from '../lib/places';
import { venueDistanceKm } from '../lib/filtering';
import { BlockTitle } from './DetailParts';
import { PlaceRankCard } from './PlaceCards';
import PopularTimesCard from './PopularTimesCard';

const isExpoGo = Constants.appOwnership === 'expo';
const PROVIDER = Platform.OS === 'ios' && isExpoGo ? undefined : PROVIDER_GOOGLE;

/** "4:00 PM – 2:00 AM" → "16:00 – 02:00", like GoSwing hours (prototype). */
function to24h(text: string): string {
  return text.replace(/(\d{1,2}):(\d{2})[\s\u202f\u00a0]*([AaPp])\.?\s?[Mm]\.?/g, (_m, h: string, m: string, ap: string) => {
    let hh = Number(h) % 12;
    if (ap.toLowerCase() === 'p') hh += 12;
    return `${String(hh).padStart(2, '0')}:${m}`;
  });
}

function AboutCard({ title, children }: Readonly<{ title?: string; children: ReactNode }>): ReactElement {
  return (
    <View className="rounded-[24px] bg-white p-5" style={softShadow}>
      {title ? <Text className="mb-3 text-[20px] font-extrabold text-ink">{title}</Text> : null}
      {children}
    </View>
  );
}

function TagRow({ label, items }: Readonly<{ label: string; items: ReadonlyArray<string> }>): ReactElement | null {
  if (items.length === 0) return null;
  return (
    <View className="mb-3">
      <Text className="mb-2 text-[14px] font-bold text-subtle">{label}</Text>
      <View className="flex-row flex-wrap" style={{ gap: 8 }}>
        {items.map((it) => (
          <View key={it} className="h-10 justify-center rounded-full px-4" style={{ backgroundColor: gs.violetSoft }}>
            <Text className="text-[15px] font-bold" style={{ color: gs.violetDark }}>
              {it}
            </Text>
          </View>
        ))}
      </View>
    </View>
  );
}

function ContactRow({ icon, label, onPress, link, last }: Readonly<{ icon: ReactElement; label: string; onPress?: () => void; link?: boolean; last?: boolean }>): ReactElement {
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole={onPress ? (link ? 'link' : 'button') : 'text'}
      className="flex-row items-center px-5 py-4"
      style={last ? undefined : { borderBottomWidth: 1, borderBottomColor: gs.line }}
    >
      {icon}
      <Text className={`ml-3 flex-1 text-[16px] ${link ? 'font-bold' : ''}`} style={{ color: link ? gs.violetDark : gs.ink }} numberOfLines={2}>
        {label}
      </Text>
    </Pressable>
  );
}

export default function VenueAbout({
  venue,
  google: g,
  goswingId = null,
  similar,
  onOpenPlace,
}: Readonly<{
  venue: Venue;
  google: GooglePlaceDetails | null;
  /** GoSwing venue id; popular times exist only for registered venues. */
  goswingId?: string | null;
  similar: ReadonlyArray<Venue>;
  onOpenPlace: (v: Venue) => void;
}>): ReactElement {
  const { t, i18n } = useTranslation();
  const { location } = useEvents();
  const today = todayIndex();
  const desc = plainText(venue.description);

  // Short weekday names, Monday first, in the app language.
  const dayName = (i: number): string => new Date(2024, 0, 1 + i).toLocaleDateString(i18n.language, { weekday: 'short' }).replace('.', '');
  const todayWord = t('discover.place.today');
  const todayLabel = todayWord.charAt(0).toUpperCase() + todayWord.slice(1);

  // Opening hours: GoSwing first, else Google's lines.
  const own = venue.openingHours ?? [];
  type Row = { key: string; day: string; hours: string; closed: boolean; on: boolean };
  let rows: Row[] = [];
  if (own.length > 0) {
    rows = Array.from({ length: 7 }, (_, day) => {
      const list = hoursForDay(own, day);
      return { key: String(day), day: dayName(day), hours: list.length ? list.map((h) => `${h.opens} – ${h.closes}`).join(', ') : t('discover.place.closed'), closed: list.length === 0, on: day === today };
    });
  } else if (g?.weekdayHours.length) {
    rows = g.weekdayHours.map((line, i) => {
      const hours = to24h(splitWeekdayLine(line).hours);
      return { key: String(i), day: dayName(i), hours, closed: /closed|fermé/i.test(hours), on: i === today };
    });
  }
  const hoursFromGoogle = own.length === 0 && rows.length > 0;

  const typeLabel = venueTypeLabel(venue.venueType, t);
  const partyTypes = venue.partyTypes ?? [];
  const music = venue.musicStyles ?? [];
  const amenities = venue.amenities ?? [];

  const ownAddress = [venue.addressLine1, [venue.postalCode, venue.city].filter(Boolean).join(' ')].filter(Boolean).join(', ');
  const address = ownAddress || g?.address || '';
  const rawSite = venue.websiteUrl ?? g?.website ?? null;
  const site = rawSite ? (/^https?:\/\//i.test(rawSite) ? rawSite : `https://${rawSite}`) : null;
  const phone = venue.phone ?? g?.phone ?? null;
  const ig = venue.instagramHandle?.replace(/^@/, '') ?? null;
  const contactFromGoogle = (!ownAddress && !!g?.address) || (!venue.phone && !!g?.phone) || (!venue.websiteUrl && !!g?.website);
  const directions = (): void => openDirections({ lat: venue.lat, lng: venue.lng, label: venue.name, address });
  const hasMap = venue.lat != null && venue.lng != null && Platform.OS !== 'web';

  return (
    <View style={{ gap: 14 }}>
      {desc ? (
        <AboutCard title={t('discover.place.aboutTitle')}>
          <Text className="text-[16px] leading-[24px] text-subtle">{desc}</Text>
        </AboutCard>
      ) : null}

      {rows.length > 0 ? (
        <AboutCard title={t('discover.place.hours')}>
          {rows.map((r) => (
            <View
              key={r.key}
              className="-mx-2 flex-row items-center justify-between rounded-[12px] px-3 py-2.5"
              style={r.on ? { backgroundColor: gs.violetSoft } : undefined}
            >
              <Text className={`text-[16px] ${r.on ? 'font-extrabold' : ''} text-ink`}>
                {r.day}
                {r.on ? ` · ${todayLabel}` : ''}
              </Text>
              <Text className={`text-[16px] ${r.on ? 'font-extrabold' : ''}`} style={{ color: r.closed ? '#B42318' : gs.ink }}>
                {r.hours}
              </Text>
            </View>
          ))}
          {venue.openingHoursNote ? <Text className="mt-2 text-[13px] text-muted">{venue.openingHoursNote}</Text> : null}
          {hoursFromGoogle ? <GoogleAttribution className="mt-2" /> : null}
        </AboutCard>
      ) : null}

      <PopularTimesCard venueId={goswingId} />

      {typeLabel || partyTypes.length > 0 || music.length > 0 ? (
        <AboutCard>
          <TagRow label={t('discover.place.venueTypeTitle')} items={typeLabel ? [typeLabel] : []} />
          <TagRow label={t('discover.place.partyTypes')} items={partyTypes} />
          <TagRow label={t('discover.place.music')} items={music} />
          <Text className="text-[13px] text-muted">{t('discover.place.setInBusiness')}</Text>
        </AboutCard>
      ) : null}

      {amenities.length > 0 ? (
        <AboutCard title={t('discover.place.amenities')}>
          <View className="flex-row flex-wrap" style={{ gap: 8 }}>
            {amenities.map((a) => (
              <View key={a} className="h-10 flex-row items-center rounded-full px-4" style={{ backgroundColor: gs.surface2, gap: 6 }}>
                <Check size={15} color={gs.green} strokeWidth={2.6} />
                <Text className="text-[15px] font-bold text-ink">{t(`discover.amenity.${a}`, { defaultValue: a.replace(/_/g, ' ') })}</Text>
              </View>
            ))}
          </View>
        </AboutCard>
      ) : null}

      <View className="overflow-hidden rounded-[24px] bg-white" style={softShadow}>
        {hasMap ? (
          <Pressable onPress={directions} accessibilityRole="button" accessibilityLabel={t('discover.directions')}>
            <View pointerEvents="none">
              <MapView
                style={{ height: 150 }}
                provider={PROVIDER}
                customMapStyle={MAP_STYLE}
                initialRegion={{ latitude: venue.lat as number, longitude: venue.lng as number, latitudeDelta: 0.004, longitudeDelta: 0.004 }}
                scrollEnabled={false}
                zoomEnabled={false}
                rotateEnabled={false}
                pitchEnabled={false}
                toolbarEnabled={false}
                showsPointsOfInterests={false}
              >
                <Marker coordinate={{ latitude: venue.lat as number, longitude: venue.lng as number }} anchor={{ x: 0.5, y: 1 }} tracksViewChanges={false}>
                  <MapPin size={34} color={gs.pink} fill={gs.white} strokeWidth={2.2} />
                </Marker>
              </MapView>
            </View>
          </Pressable>
        ) : null}
        <ContactRow icon={<MapPin size={20} color={gs.violet} />} label={address || venue.name} onPress={directions} last={!phone && !site && !ig} />
        {phone ? (
          <ContactRow
            icon={<Phone size={20} color={gs.violet} />}
            label={phone}
            onPress={() => Linking.openURL(`tel:${phone.replace(/[^\d+]/g, '')}`).catch(() => {})}
            last={!site && !ig}
          />
        ) : null}
        {site ? <ContactRow icon={<Globe size={20} color={gs.violet} />} label={prettyWebsite(site)} link onPress={() => Linking.openURL(site).catch(() => {})} last={!ig} /> : null}
        {ig ? <ContactRow icon={<AtSign size={20} color={gs.violet} />} label={`@${ig}`} link onPress={() => Linking.openURL(`https://instagram.com/${ig}`).catch(() => {})} last /> : null}
      </View>
      {contactFromGoogle ? <GoogleAttribution /> : null}

      {similar.length > 0 ? (
        <View>
          <BlockTitle title={t('discover.place.similar')} />
          <ScrollView horizontal showsHorizontalScrollIndicator={false} className="-mx-5" contentContainerStyle={{ paddingHorizontal: 20, gap: 14, paddingBottom: 6 }}>
            {similar.map((v, i) => (
              <PlaceRankCard key={v.id} v={v} rank={i + 1} distanceKm={venueDistanceKm(v, location.origin)} onPress={() => onOpenPlace(v)} hideRank />
            ))}
          </ScrollView>
        </View>
      ) : null}
    </View>
  );
}
