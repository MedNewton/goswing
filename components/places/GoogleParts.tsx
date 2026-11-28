// components/places/GoogleParts.tsx — UI for Google venue details
// (lib/api/webPlaces.ts), shared by the map place pop-up and the place page.
//
// Product rule: ratings are GoSwing + Google only, and Google's rating is
// always labelled "Google" — never shown as GoSwing's.
import React, { useState, type ReactElement } from 'react';
import { Image, Pressable, ScrollView, Text, View, type ImageStyle } from 'react-native';
import { useTranslation } from 'react-i18next';
import { ChevronDown, ChevronUp, Clock } from 'lucide-react-native';

import { gs } from '@/theme/colors';
import { compactCount } from '@/lib/format';
import { googlePhotoUrl, splitWeekdayLine, type GooglePlaceDetails } from '@/lib/api/webPlaces';
import { useAuthedImageSource } from '@/lib/authedImage';

const STAR = '#C98A00';

/** "Google ★ 4.2 · 6.5k reviews" */
export function GoogleRatingChip({ rating, count }: Readonly<{ rating: number; count?: number | null }>): ReactElement {
  const { t } = useTranslation();
  const label = t('gs.google.ratingA11y', { rating: rating.toFixed(1), count: count ?? 0 });
  return (
    <View
      accessible
      accessibilityLabel={label}
      className="flex-row items-center self-start rounded-full px-3 py-1.5 bg-white"
      style={{ borderWidth: 1, borderColor: gs.lineStrong, gap: 4 }}
    >
      <Text className="text-[13px] font-extrabold text-ink">Google</Text>
      <Text style={{ color: STAR, fontSize: 13 }}>★</Text>
      <Text className="text-[13px] font-extrabold text-ink">{rating.toFixed(1)}</Text>
      {count ? (
        <Text className="text-[13px] text-subtle">· {t('gs.google.reviews', { n: compactCount(count) })}</Text>
      ) : null}
    </View>
  );
}

/** Small "Info from Google" line under Google-sourced details. */
export function GoogleAttribution({ className }: Readonly<{ className?: string }>): ReactElement {
  const { t } = useTranslation();
  return <Text className={`text-[12px] text-faint ${className ?? ''}`}>{t('gs.google.infoFrom')}</Text>;
}

/** Horizontal strip of Google photos (through the authenticated photo route). */
export function GooglePhotoStrip({
  place,
  headers,
  width = 132,
  height = 176,
  inset = 20,
  max = 8,
}: Readonly<{
  place: GooglePlaceDetails;
  headers: Record<string, string> | null;
  width?: number;
  height?: number;
  /** Horizontal page padding the strip bleeds into. */
  inset?: number;
  max?: number;
}>): ReactElement | null {
  const { t } = useTranslation();
  if (!headers) return null;
  const photos = place.photos
    .slice(0, max)
    .map((p) => ({ ...p, uri: googlePhotoUrl(p.name, 800) }))
    .filter((p): p is typeof p & { uri: string } => !!p.uri);
  if (!photos.length) return null;
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      style={{ marginHorizontal: -inset }}
      contentContainerStyle={{ paddingHorizontal: inset, gap: 10 }}
    >
      {photos.map((p) => (
        <View key={p.name} style={{ width, height, borderRadius: 16, overflow: 'hidden', backgroundColor: gs.surface2 }}>
          <PhotoImage uri={p.uri} headers={headers} width={width} height={height} label={t('gs.google.photoOf', { name: place.name })} />
          {p.attribution ? (
            <View className="absolute left-0 right-0 bottom-0 px-2 py-1" style={{ backgroundColor: 'rgba(20,18,31,0.45)' }}>
              <Text className="text-[10px] text-white" numberOfLines={1}>
                {t('gs.google.photoBy', { name: p.attribution })}
              </Text>
            </View>
          ) : null}
        </View>
      ))}
    </ScrollView>
  );
}

function PhotoImage({
  uri,
  headers,
  width,
  height,
  label,
}: Readonly<{ uri: string; headers: Record<string, string>; width: number; height: number; label: string }>): ReactElement | null {
  const source = useAuthedImageSource(uri, headers);
  if (!source) return null;
  return <Image source={source} resizeMode="cover" accessibilityLabel={label} style={{ width, height } as ImageStyle} />;
}

/**
 * Weekly opening hours from Google (`weekdayHours`, Monday first) with today
 * highlighted. `collapsible` shows today only until expanded (pop-up).
 */
export function GoogleWeekHours({
  lines,
  collapsible = false,
  todayLabel,
}: Readonly<{ lines: ReadonlyArray<string>; collapsible?: boolean; todayLabel?: string }>): ReactElement | null {
  const { t } = useTranslation();
  const [open, setOpen] = useState(!collapsible);
  if (!lines.length) return null;
  const today = (new Date().getDay() + 6) % 7;
  const rows = lines.map((l, i) => ({ ...splitWeekdayLine(l), i }));
  const shown = open ? rows : rows.filter((r) => r.i === today);
  // Compact rows in the pop-up, roomier ones on the place page.
  const size = collapsible ? 'text-[14px]' : 'text-[15px]';

  const body = (
    <View>
      {shown.map((r) => {
        const on = r.i === today;
        return (
          <View
            key={r.i}
            className={`-mx-2 flex-row items-center justify-between rounded-[12px] px-2 ${collapsible ? 'py-1.5' : 'py-2'}`}
            style={on && (open || !collapsible) ? { backgroundColor: gs.violetSoft } : undefined}
          >
            <Text
              className={`${size} ${on ? 'font-extrabold' : 'font-semibold'}`}
              style={{ color: on ? gs.violetDark : gs.ink }}
              numberOfLines={1}
            >
              {r.day ? r.day.charAt(0).toUpperCase() + r.day.slice(1) : ''}
              {on ? ` · ${todayLabel ?? t('gs.google.today')}` : ''}
            </Text>
            <Text className={`ml-3 flex-1 text-right ${size} ${on ? 'font-extrabold' : ''}`} style={{ color: on ? gs.violetDark : gs.subtle }}>
              {r.hours}
            </Text>
          </View>
        );
      })}
    </View>
  );

  if (!collapsible) return body;
  return (
    <Pressable
      onPress={() => setOpen((v) => !v)}
      accessibilityRole="button"
      accessibilityState={{ expanded: open }}
      accessibilityLabel={open ? t('gs.google.hideHours') : t('gs.google.showHours')}
      className="flex-row items-start"
      style={{ gap: 10 }}
    >
      <Clock size={18} color={gs.violet} style={{ marginTop: 7 }} />
      <View className="flex-1 px-2">{body}</View>
      <View style={{ marginTop: 7 }}>{open ? <ChevronUp size={18} color={gs.muted} /> : <ChevronDown size={18} color={gs.muted} />}</View>
    </Pressable>
  );
}
