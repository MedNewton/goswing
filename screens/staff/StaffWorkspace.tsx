// screens/staff/StaffWorkspace.tsx — the app while acting for a partner.
//
// Header with the partner and the user's permissions, then Home, Music, Entry
// and Reviews (Social) on a dark bottom bar. Only the tools the user has a
// permission for are shown. Tap the header (or "Profiles") to switch back.
import React, { useEffect, useState, type ReactElement } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { ArrowLeftRight, Home, MessageSquare, Music2, ScanLine, type LucideIcon } from 'lucide-react-native';

import { gs } from '@/theme/colors';
import { useStaff } from '@/providers/StaffProvider';
import { PERMISSIONS, type Membership, type Permission } from '@/lib/api/staff';
import { DarkChip, PartnerAvatar } from './ui';
import { useStaffEvents } from './useStaffEvents';
import StaffHome from './StaffHome';
import EntryScreen from './EntryScreen';
import MusicScreen from './MusicScreen';
import ReviewsScreen from './ReviewsScreen';

export type StaffTab = 'home' | Permission;


export default function StaffWorkspace({ membership }: Readonly<{ membership: Membership }>): ReactElement {
  const [tab, setTab] = useState<StaffTab>('home');
  const [entryEvent, setEntryEvent] = useState<string>('all');
  const [musicEvent, setMusicEvent] = useState<string | null>(null);
  const tonight = useStaffEvents(membership, 'tonight');

  // Permission removed while this tool was open.
  useEffect(() => {
    if (tab !== 'home' && !membership.permissions.includes(tab)) setTab('home');
  }, [membership.permissions, tab]);

  const open = (to: StaffTab, eventId?: string): void => {
    if (to === 'entry' && eventId) setEntryEvent(eventId);
    if (to === 'music' && eventId) setMusicEvent(eventId);
    setTab(to);
  };

  return (
    <View className="flex-1 bg-surface">
      <Header membership={membership} />
      <View className="flex-1">
        {tab === 'home' ? <StaffHome membership={membership} tonight={tonight} onOpen={open} /> : null}
        {tab === 'entry' ? <EntryScreen membership={membership} tonight={tonight} eventKey={entryEvent} onEventKey={setEntryEvent} /> : null}
        {tab === 'music' ? <MusicScreen membership={membership} tonight={tonight} eventId={musicEvent} onEventId={setMusicEvent} /> : null}
        {tab === 'social' ? <ReviewsScreen membership={membership} /> : null}
      </View>
      <DarkBar membership={membership} tab={tab} onChange={setTab} />
    </View>
  );
}

function Header({ membership: m }: Readonly<{ membership: Membership }>): ReactElement {
  const { t } = useTranslation();
  const { openSwitcher } = useStaff();
  return (
    <Pressable
      onPress={openSwitcher}
      accessibilityRole="button"
      accessibilityLabel={t('staff.header.switch', { name: m.name })}
      className="flex-row items-center px-4 pb-3 pt-2"
      style={{ gap: 12 }}
    >
      <PartnerAvatar id={m.organizerId} initials={m.initials} logoUrl={m.logoUrl} badge={m.permissions[0] ?? null} size={46} />
      <View className="flex-1" style={{ gap: 3 }}>
        <Text className="text-[18px] font-extrabold text-ink" numberOfLines={1}>
          {m.name}
        </Text>
        <View className="flex-row items-center" style={{ gap: 6 }}>
          <DarkChip label={`${t('staff.header.partner')} · ${t(m.partnerType === 'venue' ? 'staff.type.venue' : 'staff.type.organizer')}`} />
          <Text className="flex-1 text-[12px] font-semibold text-muted" numberOfLines={1}>
            {PERMISSIONS.filter((p) => m.permissions.includes(p))
              .map((p) => t(`staff.perm.${p}`))
              .join(' · ')}
          </Text>
        </View>
      </View>
      <ArrowLeftRight size={20} color={gs.muted} />
    </Pressable>
  );
}

type NavItem = Readonly<{ key: StaffTab | 'switch'; label: string; Icon: LucideIcon }>;

function DarkBar({ membership, tab, onChange }: Readonly<{ membership: Membership; tab: StaffTab; onChange: (t: StaffTab) => void }>): ReactElement {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const { openSwitcher } = useStaff();
  const items: NavItem[] = [
    { key: 'home', label: t('staff.nav.home'), Icon: Home },
    ...(membership.permissions.includes('music') ? [{ key: 'music' as const, label: t('staff.perm.music'), Icon: Music2 }] : []),
    ...(membership.permissions.includes('entry') ? [{ key: 'entry' as const, label: t('staff.perm.entry'), Icon: ScanLine }] : []),
    ...(membership.permissions.includes('social') ? [{ key: 'social' as const, label: t('staff.nav.reviews'), Icon: MessageSquare }] : []),
    { key: 'switch', label: t('staff.nav.profiles'), Icon: ArrowLeftRight },
  ];
  return (
    <View pointerEvents="box-none" className="absolute inset-x-0 bottom-0 px-4" style={{ paddingBottom: Math.max(insets.bottom, 12), zIndex: 10 }}>
      <View className="flex-row items-center rounded-[28px] px-2" style={{ height: 70, backgroundColor: gs.ink }}>
        {items.map(({ key, label, Icon }) => {
          const on = key === tab;
          return (
            <Pressable
              key={key}
              accessibilityRole="tab"
              accessibilityState={{ selected: on }}
              accessibilityLabel={label}
              onPress={() => (key === 'switch' ? openSwitcher() : onChange(key))}
              className="flex-1 items-center justify-center"
            >
              <View className="h-8 w-[52px] items-center justify-center rounded-full" style={{ backgroundColor: on ? gs.white : 'transparent' }}>
                <Icon size={21} color={on ? gs.ink : 'rgba(255,255,255,0.75)'} strokeWidth={on ? 2.4 : 2} />
              </View>
              <Text className="mt-1 text-[11px] font-bold" style={{ color: on ? gs.white : 'rgba(255,255,255,0.75)' }} numberOfLines={1}>
                {label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}
