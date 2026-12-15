// screens/staff/ProfileSwitcher.tsx — choose between the personal profile and
// the partner profiles the user is a team member of, and answer invitations.
import React, { useState, type ReactElement } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Check, ChevronRight } from 'lucide-react-native';

import { gs } from '@/theme/colors';
import GsSheet from '@/components/gs/GsSheet';
import GsButton from '@/components/gs/GsButton';
import { useStaff } from '@/providers/StaffProvider';
import { useProfile } from '@/hooks/profile/useProfile';
import { PERMISSIONS, type Invitation, type Membership } from '@/lib/api/staff';
import { DarkChip, PartnerAvatar, PermChip, guestInitials } from './ui';

export default function ProfileSwitcher(): ReactElement {
  const { t } = useTranslation();
  const staff = useStaff();
  const { profile, extras } = useProfile();
  const personalName = profile?.name || extras.username || t('staff.switcher.you');

  return (
    <GsSheet visible={staff.switcherOpen} onClose={staff.closeSwitcher} title={t('staff.switcher.title')} maxHeight={0.92}>
      <View className="px-4" style={{ gap: 10 }}>
        <ProfileRow
          selected={!staff.acting}
          onPress={() => staff.switchTo(null)}
          avatar={
            <View className="h-[52px] w-[52px] items-center justify-center rounded-full" style={{ backgroundColor: gs.violetSoft }}>
              <Text className="text-[17px] font-extrabold" style={{ color: gs.violet }}>
                {guestInitials(personalName)}
              </Text>
            </View>
          }
          title={personalName}
          chips={<Text className="text-[13px] text-muted">{t('staff.switcher.personal')}</Text>}
        />

        {staff.memberships.length ? (
          <Text className="mt-2 px-1 text-[13px] font-extrabold uppercase tracking-wider text-muted">{t('staff.switcher.partners')}</Text>
        ) : null}
        {staff.memberships.map((m) => (
          <ProfileRow
            key={m.organizerId}
            selected={staff.acting?.organizerId === m.organizerId}
            onPress={() => staff.switchTo(m.organizerId)}
            avatar={<PartnerAvatar id={m.organizerId} initials={m.initials} logoUrl={m.logoUrl} badge={m.permissions[0] ?? null} />}
            title={m.name}
            chips={
              <View className="flex-row flex-wrap items-center" style={{ gap: 4 }}>
                <DarkChip label={t(m.partnerType === 'venue' ? 'staff.type.venue' : 'staff.type.organizer')} />
                {PERMISSIONS.filter((p) => m.permissions.includes(p)).map((p) => (
                  <PermChip key={p} permission={p} />
                ))}
              </View>
            }
            sub={subtitle(m, t)}
          />
        ))}

        {staff.invitations.map((inv) => (
          <InvitationCard key={inv.token} inv={inv} />
        ))}

        {staff.loaded && !staff.memberships.length && !staff.invitations.length ? (
          <Text className="px-1 pt-2 text-[14px] text-muted">{t('staff.switcher.none')}</Text>
        ) : null}

        <PermissionGuide />
      </View>
    </GsSheet>
  );
}

function subtitle(m: Membership, t: (k: string, o?: Record<string, unknown>) => string): string {
  const parts: string[] = [];
  const today = m.today;
  if (today && today.eventCount > 0) {
    parts.push(t('staff.switcher.tonight'));
    parts.push(t('staff.switcher.events', { count: today.eventCount }));
    if (today.ticketsSold !== null) parts.push(t('staff.switcher.guests', { count: today.ticketsSold }));
    else if (today.songRequests !== null) parts.push(t('staff.switcher.requests', { count: today.songRequests }));
  } else if (today) {
    parts.push(t('staff.switcher.noEventTonight'));
  }
  if (today?.reviewsToAnswer) parts.push(t('staff.switcher.reviews', { count: today.reviewsToAnswer }));
  if (!parts.length) parts.push(t(`staff.role.${m.role}`));
  return parts.join(' · ');
}

function ProfileRow({
  selected,
  onPress,
  avatar,
  title,
  chips,
  sub,
}: Readonly<{ selected: boolean; onPress: () => void; avatar: ReactElement; title: string; chips: ReactElement; sub?: string }>): ReactElement {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      accessibilityLabel={title}
      className="flex-row items-center rounded-[20px] bg-white p-3"
      style={{ gap: 12, borderWidth: selected ? 2 : 1, borderColor: selected ? gs.violet : gs.line }}
    >
      {avatar}
      <View className="flex-1" style={{ gap: 4 }}>
        <Text className="text-[16px] font-extrabold text-ink" numberOfLines={1}>
          {title}
        </Text>
        {chips}
        {sub ? (
          <Text className="text-[13px] text-muted" numberOfLines={2}>
            {sub}
          </Text>
        ) : null}
      </View>
      {selected ? <Check size={20} color={gs.violet} /> : <ChevronRight size={20} color={gs.faint} />}
    </Pressable>
  );
}

function InvitationCard({ inv }: Readonly<{ inv: Invitation }>): ReactElement {
  const { t } = useTranslation();
  const { answer, showToast } = useStaff();
  const [busy, setBusy] = useState<'accept' | 'decline' | null>(null);
  const run = async (accept: boolean): Promise<void> => {
    setBusy(accept ? 'accept' : 'decline');
    try {
      await answer(inv.token, accept);
    } catch {
      showToast(t('staff.invite.failed'));
    } finally {
      setBusy(null);
    }
  };
  const perms = inv.role === 'member' ? inv.permissions : PERMISSIONS;
  return (
    <View className="mt-2 rounded-[22px] p-4" style={{ borderWidth: 1.5, borderStyle: 'dashed', borderColor: '#9AD3B1', backgroundColor: gs.white, gap: 10 }}>
      <Text className="text-[12px] font-extrabold uppercase tracking-wider" style={{ color: gs.green }}>
        {t('staff.invite.label')}
      </Text>
      <View className="flex-row items-center" style={{ gap: 12 }}>
        <PartnerAvatar id={inv.partner.id || inv.token} initials={inv.partner.initials} logoUrl={inv.partner.logoUrl} size={46} />
        <View className="flex-1">
          <Text className="text-[15px] font-extrabold text-ink">
            {t('staff.invite.title', {
              name: inv.partner.name,
              type: t(inv.partner.partnerType === 'venue' ? 'staff.type.venue' : 'staff.type.organizer'),
            })}
          </Text>
          <Text className="text-[13px] text-muted">
            {[inv.role === 'member' ? perms.map((p) => t(`staff.perm.${p}`)).join(', ') : t(`staff.role.${inv.role}`), inv.eventAccess === 'all' ? t('staff.invite.allEvents') : typeof inv.eventAccess === 'number' ? t('staff.switcher.events', { count: inv.eventAccess }) : null, inv.invitedBy ? t('staff.invite.sentBy', { name: inv.invitedBy }) : null]
              .filter(Boolean)
              .join(' · ')}
          </Text>
        </View>
      </View>
      <View style={{ gap: 4 }}>
        {perms.map((p) => (
          <Text key={p} className="text-[13px] text-subtle">
            • {t(`staff.permWhat.${p}`)}
          </Text>
        ))}
      </View>
      <View className="flex-row" style={{ gap: 10 }}>
        <View className="flex-1">
          <GsButton label={t('staff.invite.decline')} variant="secondary" fullWidth loading={busy === 'decline'} disabled={!!busy} onPress={() => void run(false)} />
        </View>
        <View className="flex-1">
          <GsButton label={t('staff.invite.accept')} fullWidth loading={busy === 'accept'} disabled={!!busy} onPress={() => void run(true)} />
        </View>
      </View>
    </View>
  );
}

function PermissionGuide(): ReactElement {
  const { t } = useTranslation();
  return (
    <View className="mt-3 rounded-[20px] p-4" style={{ backgroundColor: gs.surface2, gap: 8 }}>
      <Text className="text-[15px] font-extrabold text-ink">{t('staff.guide.title')}</Text>
      {PERMISSIONS.map((p) => (
        <View key={p} className="flex-row items-start" style={{ gap: 8 }}>
          <PermChip permission={p} />
          <Text className="flex-1 text-[13px] text-subtle">{t(`staff.permWhat.${p}`)}</Text>
        </View>
      ))}
      <Text className="text-[12px] text-muted">{t('staff.guide.setOnWeb')}</Text>
    </View>
  );
}
