// screens/staff/ui.tsx — small building blocks shared by the staff screens.
import React, { type ReactElement, type ReactNode } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Image } from 'expo-image';
import { CheckCircle2, Music2, ScanLine, MessageSquare } from 'lucide-react-native';

import { gs } from '@/theme/colors';
import { softShadow } from '@/components/gs/styles';
import type { Permission } from '@/lib/api/staff';

export const PERM_TONE: Record<Permission, { fg: string; bg: string }> = {
  music: { fg: gs.pinkDark, bg: gs.pinkSoft },
  entry: { fg: gs.green, bg: gs.greenSoft },
  social: { fg: gs.violetDark, bg: gs.violetSoft },
};

export const PERM_ICON = { music: Music2, entry: ScanLine, social: MessageSquare } as const;

const AVATAR_BG = ['#FDE2C4', '#DCD3FF', '#C9DEF5', '#FBCFE0', '#CFEBDD', '#FFE7A8'];

function hashOf(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i += 1) h = (h * 31 + s.charCodeAt(i)) | 0;
  return Math.abs(h);
}

export function PartnerAvatar({
  id,
  initials,
  logoUrl,
  badge,
  size = 52,
}: Readonly<{ id: string; initials: string; logoUrl?: string | null; badge?: Permission | null; size?: number }>): ReactElement {
  const Icon = badge ? PERM_ICON[badge] : null;
  return (
    <View style={{ width: size, height: size }}>
      <View
        className="items-center justify-center overflow-hidden"
        style={{ width: size, height: size, borderRadius: size * 0.3, backgroundColor: AVATAR_BG[hashOf(id) % AVATAR_BG.length] }}
      >
        {logoUrl ? (
          <Image source={{ uri: logoUrl }} style={{ width: size, height: size }} contentFit="cover" />
        ) : (
          <Text className="font-extrabold text-ink" style={{ fontSize: size * 0.32 }}>
            {initials}
          </Text>
        )}
      </View>
      {Icon && badge ? (
        <View
          className="absolute items-center justify-center rounded-full border-2 border-white"
          style={{ right: -4, bottom: -4, width: 24, height: 24, backgroundColor: badge === 'entry' ? gs.green : badge === 'music' ? gs.pink : gs.violet }}
        >
          <Icon size={12} color={gs.white} strokeWidth={2.6} />
        </View>
      ) : null}
    </View>
  );
}

export function PermChip({ permission }: Readonly<{ permission: Permission }>): ReactElement {
  const { t } = useTranslation();
  const tone = PERM_TONE[permission];
  return (
    <View className="rounded-full px-2 py-0.5" style={{ backgroundColor: tone.bg }}>
      <Text className="text-[11px] font-bold" style={{ color: tone.fg }}>
        {t(`staff.perm.${permission}`)}
      </Text>
    </View>
  );
}

export function DarkChip({ label }: Readonly<{ label: string }>): ReactElement {
  return (
    <View className="rounded-full px-2 py-0.5" style={{ backgroundColor: gs.ink }}>
      <Text className="text-[11px] font-bold text-white">{label}</Text>
    </View>
  );
}

export function Card({ children, className, padded = true }: Readonly<{ children: ReactNode; className?: string; padded?: boolean }>): ReactElement {
  return (
    <View className={`rounded-[22px] bg-white ${padded ? 'p-4' : ''} ${className ?? ''}`} style={softShadow}>
      {children}
    </View>
  );
}

export function Segmented<K extends string>({
  value,
  options,
  onChange,
}: Readonly<{ value: K; options: ReadonlyArray<{ key: K; label: string }>; onChange: (k: K) => void }>): ReactElement {
  return (
    <View className="flex-row rounded-full p-1" style={{ backgroundColor: gs.surface2 }}>
      {options.map((o) => {
        const on = o.key === value;
        return (
          <Pressable
            key={o.key}
            onPress={() => onChange(o.key)}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            className="flex-1 items-center rounded-full py-2.5"
            style={on ? [{ backgroundColor: gs.white }, softShadow] : undefined}
          >
            <Text className="text-[14px] font-bold" style={{ color: on ? gs.ink : gs.muted }} numberOfLines={1}>
              {o.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export type ChipItem = Readonly<{ key: string; title: string; sub?: string | null }>;

/** Horizontal event picker ("All tonight", then one chip per event). */
export function EventChips({
  items,
  value,
  onChange,
  tone = 'entry',
}: Readonly<{ items: readonly ChipItem[]; value: string; onChange: (k: string) => void; tone?: 'entry' | 'music' }>): ReactElement {
  const onBg = tone === 'music' ? gs.pink : gs.green;
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingHorizontal: 16 }}>
      {items.map((it) => {
        const on = it.key === value;
        return (
          <Pressable
            key={it.key}
            onPress={() => onChange(it.key)}
            accessibilityRole="button"
            accessibilityState={{ selected: on }}
            className="rounded-[16px] px-3.5 py-2.5"
            style={[{ backgroundColor: on ? onBg : gs.white, borderWidth: on ? 0 : 1, borderColor: gs.line }]}
          >
            <Text className="text-[14px] font-extrabold" style={{ color: on ? gs.white : gs.ink }} numberOfLines={1}>
              {it.title}
            </Text>
            {it.sub ? (
              <Text className="text-[12px] font-semibold" style={{ color: on ? 'rgba(255,255,255,0.85)' : gs.muted }} numberOfLines={1}>
                {it.sub}
              </Text>
            ) : null}
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

export function Toast({ message }: Readonly<{ message: string | null }>): ReactElement | null {
  if (!message) return null;
  return (
    <View pointerEvents="none" className="absolute inset-x-0 items-center" style={{ bottom: 120, zIndex: 50 }}>
      <View className="flex-row items-center rounded-full px-4 py-3" style={{ backgroundColor: gs.ink, gap: 8, maxWidth: '90%' }}>
        <CheckCircle2 size={16} color="#4ADE80" />
        <Text className="text-[14px] font-semibold text-white" numberOfLines={2}>
          {message}
        </Text>
      </View>
    </View>
  );
}

export function Stat({ value, label, color }: Readonly<{ value: string; label: string; color?: string }>): ReactElement {
  return (
    <View className="flex-1 rounded-[18px] bg-white p-3.5" style={softShadow}>
      <Text className="text-[24px] font-extrabold" style={{ color: color ?? gs.ink }}>
        {value}
      </Text>
      <Text className="text-[13px] text-muted">{label}</Text>
    </View>
  );
}

export function Bar({ value, total, color = gs.green }: Readonly<{ value: number; total: number; color?: string }>): ReactElement {
  const pct = total > 0 ? Math.max(0, Math.min(1, value / total)) : 0;
  return (
    <View className="h-2 rounded-full overflow-hidden" style={{ backgroundColor: gs.greenSoft }}>
      <View className="h-2 rounded-full" style={{ width: `${pct * 100}%`, backgroundColor: color }} />
    </View>
  );
}

export function Notice({ text, tone = 'neutral' }: Readonly<{ text: string; tone?: 'neutral' | 'warn' | 'danger' }>): ReactElement {
  const bg = tone === 'warn' ? gs.orangeSoft : tone === 'danger' ? gs.dangerSoft : gs.surface2;
  const fg = tone === 'warn' ? gs.orange : tone === 'danger' ? gs.danger : gs.subtle;
  return (
    <View className="rounded-[16px] px-4 py-3" style={{ backgroundColor: bg }}>
      <Text className="text-[14px]" style={{ color: fg }}>
        {text}
      </Text>
    </View>
  );
}

export function formatTime(iso: string | null | undefined, lang: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleTimeString(lang === 'fr' ? 'fr-FR' : 'en-GB', { hour: '2-digit', minute: '2-digit' });
}

export function formatMoney(cents: number, currency: string, lang: string): string {
  try {
    return new Intl.NumberFormat(lang === 'fr' ? 'fr-FR' : 'en-GB', { style: 'currency', currency, maximumFractionDigits: cents % 100 === 0 ? 0 : 2 }).format(cents / 100);
  } catch {
    return `${(cents / 100).toFixed(cents % 100 === 0 ? 0 : 2)} ${currency}`;
  }
}

export function guestInitials(name: string | null): string {
  if (!name) return '?';
  return (
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase() ?? '')
      .join('') || '?'
  );
}

/** Bottom padding that keeps content above the dark bottom bar. */
export const DARK_BAR_SPACE = 100;
