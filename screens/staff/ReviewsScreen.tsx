// screens/staff/ReviewsScreen.tsx — Social permission (reviews only for now):
// read the partner's reviews and reply as the partner. Routes 102 / 103 and
// the reply routes 104/105 (event), 107 (venue), 332/333 (organizer).
import React, { useCallback, useEffect, useState, type ReactElement } from 'react';
import { ActivityIndicator, Alert, Pressable, RefreshControl, ScrollView, Text, TextInput, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Star } from 'lucide-react-native';

import { gs } from '@/theme/colors';
import GsButton from '@/components/gs/GsButton';
import { useStaff } from '@/providers/StaffProvider';
import { fetchReviews, saveReviewReply, type Membership, type StaffReview } from '@/lib/api/staff';
import { Card, DARK_BAR_SPACE, Notice, Segmented, Stat } from './ui';

type Filter = 'toAnswer' | 'all';

export default function ReviewsScreen({ membership }: Readonly<{ membership: Membership }>): ReactElement {
  const { t } = useTranslation();
  const { handleError } = useStaff();
  const org = membership.organizerId;
  const [reviews, setReviews] = useState<StaffReview[] | null>(null);
  const [average, setAverage] = useState<number | null>(null);
  const [toAnswer, setToAnswer] = useState<number | null>(null);
  const [failed, setFailed] = useState(false);
  const [filter, setFilter] = useState<Filter>('toAnswer');
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await fetchReviews(org);
      setReviews(res.reviews);
      setAverage(res.average);
      setToAnswer(res.toAnswer);
      setFailed(false);
    } catch (e) {
      if (!handleError(e)) setFailed(true);
    }
  }, [org, handleError]);

  useEffect(() => {
    void load();
  }, [load]);

  const shown = (reviews ?? []).filter((r) => filter === 'all' || (r.canReply && !r.reply));

  return (
    <ScrollView
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: DARK_BAR_SPACE + 24, gap: 12 }}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={async () => {
            setRefreshing(true);
            await load();
            setRefreshing(false);
          }}
          tintColor={gs.violet}
        />
      }
    >
      <View className="flex-row" style={{ gap: 10 }}>
        <Stat value={average !== null ? average.toFixed(1) : '—'} label={t('staff.reviews.average')} color={gs.violet} />
        <Stat value={toAnswer !== null ? String(toAnswer) : '—'} label={t('staff.reviews.toAnswer')} color={gs.orange} />
      </View>
      <Segmented<Filter>
        value={filter}
        onChange={setFilter}
        options={[
          { key: 'toAnswer', label: t('staff.reviews.filterToAnswer') },
          { key: 'all', label: t('staff.reviews.filterAll') },
        ]}
      />
      {failed ? <Notice tone="danger" text={t('staff.common.loadFailed')} /> : null}
      {!reviews && !failed ? <ActivityIndicator color={gs.violet} /> : null}
      {reviews && !shown.length ? <Notice text={filter === 'toAnswer' ? t('staff.reviews.allAnswered') : t('staff.reviews.none')} /> : null}
      {shown.map((r) => (
        <ReviewCard
          key={r.id}
          r={r}
          partnerName={membership.name}
          onSaved={(text) => {
            setReviews((list) => (list ?? []).map((x) => (x.id === r.id ? { ...x, reply: text } : x)));
            setToAnswer((n) => (n !== null && !r.reply ? Math.max(0, n - 1) : n));
          }}
          onSave={async (text) => {
            try {
              await saveReviewReply(org, r.id, r.targetType, text);
              return true;
            } catch (e) {
              if (!handleError(e)) Alert.alert(t('staff.reviews.failed'));
              return false;
            }
          }}
        />
      ))}
    </ScrollView>
  );
}

function ReviewCard({
  r,
  partnerName,
  onSave,
  onSaved,
}: Readonly<{ r: StaffReview; partnerName: string; onSave: (text: string) => Promise<boolean>; onSaved: (text: string) => void }>): ReactElement {
  const { t, i18n } = useTranslation();
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(r.reply ?? '');
  const [busy, setBusy] = useState(false);
  const date = r.createdAt ? new Date(r.createdAt).toLocaleDateString(i18n.language === 'fr' ? 'fr-FR' : 'en-GB', { day: 'numeric', month: 'short' }) : '';

  const save = async (): Promise<void> => {
    const v = text.trim();
    if (!v) return;
    setBusy(true);
    const ok = await onSave(v);
    setBusy(false);
    if (ok) {
      onSaved(v);
      setEditing(false);
    }
  };

  return (
    <Card>
      <View className="flex-row items-center" style={{ gap: 10 }}>
        <View className="h-10 w-10 items-center justify-center rounded-full" style={{ backgroundColor: gs.violetSoft }}>
          <Text className="text-[14px] font-extrabold" style={{ color: gs.violet }}>
            {r.authorInitials}
          </Text>
        </View>
        <View className="flex-1">
          <Text className="text-[15px] font-extrabold text-ink" numberOfLines={1}>
            {r.authorName}
          </Text>
          <Text className="text-[12px] text-muted" numberOfLines={1}>
            {[r.eventTitle ?? t(`staff.reviews.target.${r.targetType}`), date].filter(Boolean).join(' · ')}
          </Text>
        </View>
        <View className="flex-row" style={{ gap: 1 }}>
          {[1, 2, 3, 4, 5].map((n) => (
            <Star key={n} size={14} color={n <= r.rating ? '#F5B301' : gs.lineStrong} fill={n <= r.rating ? '#F5B301' : 'transparent'} />
          ))}
        </View>
      </View>
      {r.comment ? <Text className="mt-2 text-[14px] text-ink">{r.comment}</Text> : null}

      {r.reply && !editing ? (
        <Pressable onPress={() => r.canReply && setEditing(true)} accessibilityRole="button" className="mt-3 rounded-[14px] p-3" style={{ backgroundColor: gs.surface2 }}>
          <Text className="text-[12px] font-extrabold" style={{ color: gs.violet }}>
            {t('staff.reviews.replyAs', { name: partnerName })}
          </Text>
          <Text className="mt-1 text-[14px] text-subtle">{r.reply}</Text>
        </Pressable>
      ) : null}

      {!r.canReply ? (
        <Text className="mt-2 text-[12px] text-muted">{t('staff.reviews.external')}</Text>
      ) : editing ? (
        <View className="mt-3" style={{ gap: 8 }}>
          <TextInput
            value={text}
            onChangeText={setText}
            multiline
            maxLength={2000}
            placeholder={t('staff.reviews.placeholder')}
            placeholderTextColor={gs.faint}
            accessibilityLabel={t('staff.reviews.placeholder')}
            className="rounded-[14px] p-3 text-[15px] text-ink"
            style={{ minHeight: 90, backgroundColor: gs.surface2, textAlignVertical: 'top' }}
          />
          <View className="flex-row justify-end" style={{ gap: 8 }}>
            <GsButton label={t('common.cancel')} variant="ghost" onPress={() => setEditing(false)} />
            <GsButton label={t('staff.reviews.send')} onPress={() => void save()} loading={busy} disabled={!text.trim()} />
          </View>
        </View>
      ) : !r.reply ? (
        <View className="mt-3 items-start">
          <GsButton label={t('staff.reviews.reply')} variant="soft" size="sm" onPress={() => setEditing(true)} />
        </View>
      ) : null}
    </Card>
  );
}
