// screens/staff/StaffHome.tsx — partner Home: tonight, then one card per permission.
import React, { useEffect, useState, type ReactElement } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { ChevronRight } from 'lucide-react-native';

import { gs } from '@/theme/colors';
import { useStaff } from '@/providers/StaffProvider';
import { fetchReviewsToAnswer, isNotDeployed, PERMISSIONS, type Membership, type Permission } from '@/lib/api/staff';
import { Bar, Card, DARK_BAR_SPACE, PermChip, PERM_ICON, PERM_TONE, formatTime } from './ui';
import type { StaffEventsState } from './useStaffEvents';
import type { StaffTab } from './StaffWorkspace';


export default function StaffHome({
  membership: m,
  tonight,
  onOpen,
}: Readonly<{ membership: Membership; tonight: StaffEventsState; onOpen: (tab: StaffTab, eventId?: string) => void }>): ReactElement {
  const { t, i18n } = useTranslation();
  const { handleError } = useStaff();
  const [toAnswer, setToAnswer] = useState<number | null>(m.today?.reviewsToAnswer ?? null);
  const [refreshing, setRefreshing] = useState(false);
  const has = (p: Permission): boolean => m.permissions.includes(p);
  const events = tonight.events;
  const first = events[0] ?? null;

  useEffect(() => {
    if (!has('social')) return;
    let alive = true;
    fetchReviewsToAnswer(m.organizerId)
      .then((n) => alive && setToAnswer(n))
      .catch((e) => {
        if (!isNotDeployed(e)) handleError(e);
      });
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [m.organizerId]);

  const door = events.reduce(
    (acc, e) => (e.door ? { sold: acc.sold + e.door.ticketsSold, in: acc.in + e.door.checkedIn, due: acc.due + (e.door.unpaidTickets ?? 0), any: true } : acc),
    { sold: 0, in: 0, due: 0, any: false },
  );
  const requests = events.reduce<number | null>((acc, e) => (e.music?.songRequests != null ? (acc ?? 0) + e.music.songRequests : acc), null) ?? m.today?.songRequests ?? null;
  const list = events.find((e) => e.music?.voteList)?.music?.voteList ?? null;
  const musicEvent = events.find((e) => e.music && e.music.mode !== 'none') ?? null;

  const onRefresh = async (): Promise<void> => {
    setRefreshing(true);
    await tonight.reload();
    setRefreshing(false);
  };

  return (
    <ScrollView
      contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: DARK_BAR_SPACE + 24, gap: 12 }}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void onRefresh()} tintColor={gs.violet} />}
    >
      {tonight.loading ? (
        <View className="items-center py-8">
          <ActivityIndicator color={gs.violet} />
        </View>
      ) : first ? (
        <View className="rounded-[22px] p-4" style={{ backgroundColor: gs.ink, gap: 4 }}>
          <Text className="text-[12px] font-extrabold uppercase tracking-wider" style={{ color: 'rgba(255,255,255,0.7)' }}>
            {t('staff.home.tonight')}
          </Text>
          <Text className="text-[20px] font-extrabold text-white" numberOfLines={2}>
            {events.length > 1 ? t('staff.home.eventsTonight', { count: events.length }) : first.title}
          </Text>
          <Text className="text-[14px]" style={{ color: 'rgba(255,255,255,0.75)' }} numberOfLines={2}>
            {events.length > 1
              ? events.map((e) => `${e.title} · ${formatTime(e.startsAt, i18n.language)}`).join('\n')
              : [first.doorsOpenAt ? t('staff.home.doors', { time: formatTime(first.doorsOpenAt, i18n.language) }) : formatTime(first.startsAt, i18n.language), first.venueName].filter(Boolean).join(' · ')}
          </Text>
        </View>
      ) : (
        <Card>
          <Text className="text-[16px] font-extrabold text-ink">{t('staff.home.noEvent')}</Text>
          <Text className="mt-1 text-[14px] text-muted">{tonight.failed ? t('staff.common.loadFailed') : t('staff.home.noEventBody')}</Text>
        </Card>
      )}

      {has('music') ? (
        <ToolCard
          permission="music"
          title={requests !== null ? t('staff.home.requests', { count: requests }) : t('staff.home.musicTitle')}
          sub={
            list
              ? t(`staff.home.list.${list.status === 'open' ? 'open' : list.status === 'closed' ? 'closed' : 'draft'}`, { count: list.trackCount })
              : musicEvent?.music?.mode
                ? t(`staff.music.mode.${musicEvent.music.mode}`)
                : t('staff.home.musicSub')
          }
          onPress={() => onOpen('music', musicEvent?.id)}
        />
      ) : null}

      {has('entry') ? (
        <ToolCard
          permission="entry"
          title={door.any ? t('staff.home.inOf', { in: door.in, total: door.sold }) : t('staff.home.entryTitle')}
          sub={
            door.any
              ? [t('staff.home.expected', { count: Math.max(0, door.sold - door.in) }), door.due ? t('staff.home.toPay', { count: door.due }) : null].filter(Boolean).join(' · ')
              : t('staff.home.entrySub')
          }
          progress={door.any ? { value: door.in, total: door.sold } : undefined}
          onPress={() => onOpen('entry', 'all')}
        />
      ) : null}

      {has('social') ? (
        <ToolCard
          permission="social"
          title={toAnswer ? t('staff.home.toAnswer', { count: toAnswer }) : t('staff.home.reviewsTitle')}
          sub={t('staff.home.reviewsSub')}
          onPress={() => onOpen('social')}
        />
      ) : null}

      <Card>
        <Text className="text-[16px] font-extrabold text-ink">{t('staff.home.yourPermissions', { name: m.name })}</Text>
        <View className="mt-2 flex-row flex-wrap" style={{ gap: 6 }}>
          {PERMISSIONS.filter((p) => m.permissions.includes(p)).map((p) => (
            <PermChip key={p} permission={p} />
          ))}
        </View>
        <Text className="mt-2 text-[13px] text-muted">
          {m.role !== 'member'
            ? t(`staff.home.roleNote.${m.role}`)
            : [m.grantedBy ? t('staff.home.setBy', { name: m.grantedBy }) : t('staff.home.setByAdmin'), m.eventAccess === 'all' ? t('staff.invite.allEvents') : t('staff.switcher.events', { count: m.eventAccess })].join(' · ')}
        </Text>
      </Card>
    </ScrollView>
  );
}

function ToolCard({
  permission,
  title,
  sub,
  progress,
  onPress,
}: Readonly<{ permission: Permission; title: string; sub: string; progress?: { value: number; total: number }; onPress: () => void }>): ReactElement {
  const { t } = useTranslation();
  const tone = PERM_TONE[permission];
  const Icon = PERM_ICON[permission];
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={`${t(`staff.perm.${permission}`)}: ${title}`}>
      <Card>
        <View className="flex-row items-center" style={{ gap: 14 }}>
          <View className="h-12 w-12 items-center justify-center rounded-[14px]" style={{ backgroundColor: tone.bg }}>
            <Icon size={22} color={tone.fg} />
          </View>
          <View className="flex-1" style={{ gap: 3 }}>
            <Text className="text-[13px] font-extrabold" style={{ color: tone.fg }}>
              {t(`staff.perm.${permission}`)}
            </Text>
            <Text className="text-[19px] font-extrabold text-ink">{title}</Text>
            {progress ? <Bar value={progress.value} total={progress.total} /> : null}
            <Text className="text-[13px] text-muted">{sub}</Text>
          </View>
          <ChevronRight size={20} color={gs.faint} />
        </View>
      </Card>
    </Pressable>
  );
}
