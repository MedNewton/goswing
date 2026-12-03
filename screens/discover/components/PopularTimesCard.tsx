// screens/discover/components/PopularTimesCard.tsx — venue page "Popular times"
// (prototype About tab). Data from route 212 (spec § D.8): 0–100 levels per
// weekday and hour from GoSwing visits, plus a live label. Hidden without data.
import React, { useEffect, useState, type ReactElement } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { softShadow } from '@/components/gs';
import { gs as colors } from '@/theme/colors';
import { getPopularTimes, type PopularTimes } from '@/lib/api/venues';

const BAR_AREA = 120;

/** Monday = 0 … Sunday = 6. Before 6 am counts as the evening before. */
function nightDay(now: Date): number {
  const d = new Date(now.getTime() - (now.getHours() < 6 ? 6 * 3600_000 : 0));
  return (d.getDay() + 6) % 7;
}

/** "8p", "12a" in English, "20h", "0h" in French — like the prototype axis. */
function hourLabel(h: number, lang: string): string {
  if (lang.startsWith('fr')) return `${h}h`;
  const ap = h < 12 ? 'a' : 'p';
  return `${h % 12 === 0 ? 12 : h % 12}${ap}`;
}

export default function PopularTimesCard({ venueId }: Readonly<{ venueId: string | null }>): ReactElement | null {
  const { t, i18n } = useTranslation();
  const [data, setData] = useState<PopularTimes | null>(null);
  const today = nightDay(new Date());
  const [day, setDay] = useState(today);

  useEffect(() => {
    let alive = true;
    setData(null);
    if (!venueId) return;
    void getPopularTimes(venueId).then((d) => alive && setData(d));
    return () => {
      alive = false;
    };
  }, [venueId]);

  if (!data) return null;
  const hours = data.days[day] ?? [];
  const nowHour = new Date().getHours();
  const dayName = (i: number): string => new Date(2024, 0, 1 + i).toLocaleDateString(i18n.language, { weekday: 'short' }).replace('.', '');
  const live = day === today ? data.live : null;

  return (
    <View className="rounded-[24px] bg-white p-5" style={softShadow}>
      <View className="mb-3 flex-row items-center justify-between">
        <Text className="text-[20px] font-extrabold text-ink">{t('discover.place.popularTimes')}</Text>
        {live ? (
          <View className="rounded-full px-2.5 py-1" style={{ backgroundColor: colors.pinkSoft }}>
            <Text className="text-[13px] font-extrabold" style={{ color: colors.pinkDark }}>
              {t(`discover.place.live_${live.label}`)}
            </Text>
          </View>
        ) : null}
      </View>

      <View className="flex-row justify-between" accessibilityRole="tablist">
        {Array.from({ length: 7 }, (_, i) => {
          const on = i === day;
          return (
            <Pressable
              key={i}
              onPress={() => setDay(i)}
              accessibilityRole="tab"
              accessibilityState={{ selected: on }}
              className="h-9 items-center justify-center rounded-full px-2.5"
              style={{ backgroundColor: on ? colors.ink : colors.surface2, minWidth: 40 }}
            >
              <Text className="text-[13px] font-bold" style={{ color: on ? colors.white : colors.subtle }}>
                {dayName(i)}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {hours.length === 0 ? (
        <Text className="mt-6 mb-2 text-center text-[14px] text-muted">{t('discover.place.closed')}</Text>
      ) : (
        <View
          accessible
          accessibilityLabel={t('discover.place.popularA11y', {
            day: dayName(day),
            peak: hourLabel(hours.reduce((a, b) => (b.level > a.level ? b : a)).hour, i18n.language),
          })}
        >
          <View className="mt-5 flex-row items-end" style={{ height: BAR_AREA, gap: 4 }}>
            {hours.map((h) => {
              const isNow = day === today && h.hour === nowHour;
              return (
                <View
                  key={h.hour}
                  className="flex-1 rounded-t-[6px]"
                  style={{ height: Math.max(6, (h.level / 100) * BAR_AREA), backgroundColor: isNow ? colors.pink : '#C9BEF7' }}
                />
              );
            })}
          </View>
          <View className="mt-2 flex-row" style={{ gap: 4 }}>
            {hours.map((h, i) => (
              <Text key={h.hour} className="flex-1 text-[12px] text-muted" numberOfLines={1} style={{ overflow: 'visible' }}>
                {i % 2 === 0 ? hourLabel(h.hour, i18n.language) : ''}
              </Text>
            ))}
          </View>
        </View>
      )}
    </View>
  );
}
