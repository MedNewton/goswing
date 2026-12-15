// screens/staff/MusicScreen.tsx — Music permission: song requests, vote list, live vote.
//
// Routes: 108 song requests (`groupBy=track`), 176 vote lists, 177 create,
// 178 tracks / status, 342 mark played. When the event's music is managed by
// the artist (`canEditMusic` false), everything is read-only.
import React, { useCallback, useEffect, useMemo, useState, type ReactElement } from 'react';
import { ActivityIndicator, Alert, Pressable, RefreshControl, ScrollView, Text, TextInput, View } from 'react-native';
import { Image } from 'expo-image';
import { useTranslation } from 'react-i18next';
import { ArrowDown, ArrowUp, Check, Lock, Pause, Play, Plus, Search, Trash2 } from 'lucide-react-native';

import { gs } from '@/theme/colors';
import GsButton from '@/components/gs/GsButton';
import GsSheet from '@/components/gs/GsSheet';
import { useStaff } from '@/providers/StaffProvider';
import {
  accessError,
  changeVoteList,
  createVoteList,
  currentList,
  fetchSongRequests,
  fetchVoteLists,
  searchTracks,
  setTrackPlayed,
  setVoteListStatus,
  type Membership,
  type SongRequest,
  type StaffEvent,
  type TrackInput,
  type VoteList,
} from '@/lib/api/staff';
import { Card, DARK_BAR_SPACE, EventChips, Notice, Segmented, formatTime } from './ui';
import type { StaffEventsState } from './useStaffEvents';
import { useStaffEvents } from './useStaffEvents';

type Sub = 'requests' | 'list' | 'live';

export default function MusicScreen({
  membership,
  tonight,
  eventId,
  onEventId,
}: Readonly<{ membership: Membership; tonight: StaffEventsState; eventId: string | null; onEventId: (id: string) => void }>): ReactElement {
  const { t, i18n } = useTranslation();
  const upcoming = useStaffEvents(membership, 'upcoming', 120_000);
  const [sub, setSub] = useState<Sub>('requests');

  const events = useMemo(() => {
    const seen = new Set<string>();
    return [...tonight.events, ...upcoming.events].filter((e) => {
      if (seen.has(e.id) || !e.myPermissions.includes('music')) return false;
      seen.add(e.id);
      return true;
    });
  }, [tonight.events, upcoming.events]);

  const selected = events.find((e) => e.id === eventId) ?? events[0] ?? null;

  if ((tonight.loading || upcoming.loading) && !events.length) {
    return (
      <View className="items-center py-10">
        <ActivityIndicator color={gs.pink} />
      </View>
    );
  }
  if (!selected) {
    return (
      <View className="px-4">
        <Card>
          <Text className="text-[16px] font-extrabold text-ink">{t('staff.music.noEvent')}</Text>
          <Text className="mt-1 text-[14px] text-muted">{tonight.failed ? t('staff.common.loadFailed') : t('staff.music.noEventBody')}</Text>
        </Card>
      </View>
    );
  }

  const chips = events.map((e) => ({
    key: e.id,
    title: e.title,
    sub: [formatTime(e.startsAt, i18n.language), e.music?.mode ? t(`staff.music.mode.${e.music.mode}`) : null].filter(Boolean).join(' · '),
  }));

  return (
    <View className="flex-1" style={{ gap: 12 }}>
      <View className="px-4">
        <Segmented<Sub>
          value={sub}
          onChange={setSub}
          options={[
            { key: 'requests', label: t('staff.music.requests') },
            { key: 'list', label: t('staff.music.voteList') },
            { key: 'live', label: t('staff.music.live') },
          ]}
        />
      </View>
      <View>
        <EventChips items={chips} value={selected.id} onChange={onEventId} tone="music" />
      </View>
      <EventMusic key={selected.id} membership={membership} event={selected} sub={sub} onSub={setSub} />
    </View>
  );
}

function EventMusic({ membership, event, sub, onSub }: Readonly<{ membership: Membership; event: StaffEvent; sub: Sub; onSub: (s: Sub) => void }>): ReactElement {
  const { t } = useTranslation();
  const { handleError, showToast } = useStaff();
  const org = membership.organizerId;
  const [requests, setRequests] = useState<SongRequest[] | null>(null);
  const [lists, setLists] = useState<VoteList[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [readOnly, setReadOnly] = useState(event.music ? !event.music.canEditMusic : false);
  const [searchOpen, setSearchOpen] = useState(false);
  const mode = event.music?.mode ?? null;
  const list = lists ? currentList(lists) : null;

  const load = useCallback(async () => {
    const [r, l] = await Promise.allSettled([mode === 'vote' || mode === 'none' ? Promise.resolve([]) : fetchSongRequests(org, event.id), fetchVoteLists(org, event.id)]);
    if (r.status === 'fulfilled') setRequests(r.value);
    else if (!handleError(r.reason)) setFailed(true);
    if (l.status === 'fulfilled') setLists(l.value);
    else if (!handleError(l.reason)) setFailed(true);
  }, [org, event.id, mode, handleError]);

  useEffect(() => {
    void load();
    const id = setInterval(() => void load(), 20_000);
    return () => clearInterval(id);
  }, [load]);

  /** Runs a change; a refusal because the artist manages the music turns the screen read-only. */
  const act = async (fn: () => Promise<VoteList | null | void>): Promise<void> => {
    setBusy(true);
    try {
      const next = await fn();
      if (next && typeof next === 'object') setLists((ls) => (ls ? [next, ...ls.filter((x) => x.id !== next.id)] : [next]));
      await load();
    } catch (e) {
      const a = accessError(e);
      if (a?.kind === 'managedByArtist') {
        setReadOnly(true);
        showToast(t('staff.music.managedByArtist'));
      } else if (!handleError(e)) {
        Alert.alert(t('staff.music.failed'));
      }
    } finally {
      setBusy(false);
    }
  };

  const addRequests = (r: SongRequest): Promise<void> =>
    act(async () => {
      if (!list) return createVoteList(org, event.id, { title: event.title, fromSuggestionIds: r.suggestionIds });
      return changeVoteList(org, list, { addSuggestionIds: r.suggestionIds.slice(0, 1) });
    });

  const addTrack = (track: TrackInput): Promise<void> =>
    act(async () => {
      if (!list) return createVoteList(org, event.id, { title: event.title, tracks: [track] });
      return changeVoteList(org, list, { addTracks: [track] });
    });

  const onRefresh = async (): Promise<void> => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  return (
    <ScrollView
      contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: DARK_BAR_SPACE + 24, gap: 12 }}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void onRefresh()} tintColor={gs.pink} />}
    >
      <EventCard event={event} list={list} readOnly={readOnly} />
      {failed ? <Notice tone="danger" text={t('staff.common.loadFailed')} /> : null}

      {sub === 'requests' ? (
        <RequestsTab event={event} requests={requests} list={list} readOnly={readOnly} busy={busy} onAdd={(r) => void addRequests(r)} />
      ) : null}
      {sub === 'list' ? (
        <ListTab
          event={event}
          list={list}
          loaded={lists !== null}
          readOnly={readOnly}
          busy={busy}
          onAddOwn={() => setSearchOpen(true)}
          onGoRequests={() => onSub('requests')}
          onMove={(i, dir) => {
            if (!list) return;
            const ids = list.tracks.map((x) => x.trackId);
            const j = i + dir;
            if (j < 0 || j >= ids.length) return;
            [ids[i], ids[j]] = [ids[j] ?? '', ids[i] ?? ''];
            void act(() => changeVoteList(org, list, { order: ids }));
          }}
          onRemove={(trackId) => list && void act(() => changeVoteList(org, list, { removeTrackIds: [trackId] }))}
          onPublish={() => list && void act(() => setVoteListStatus(org, list.id, 'open'))}
        />
      ) : null}
      {sub === 'live' ? (
        <LiveTab
          list={list}
          readOnly={readOnly}
          busy={busy}
          onReview={() => onSub('list')}
          onStatus={(s) => list && void act(() => setVoteListStatus(org, list.id, s))}
          onPlayed={(trackId, played) => list && void act(() => setTrackPlayed(org, list.id, trackId, played))}
        />
      ) : null}

      <TrackSearchSheet
        visible={searchOpen}
        onClose={() => setSearchOpen(false)}
        onPick={(track) => {
          setSearchOpen(false);
          void addTrack(track);
        }}
      />
    </ScrollView>
  );
}

function EventCard({ event, list, readOnly }: Readonly<{ event: StaffEvent; list: VoteList | null; readOnly: boolean }>): ReactElement {
  const { t, i18n } = useTranslation();
  const m = event.music;
  const lang = i18n.language;
  const voteFrom = m?.votingOpensAt ?? list?.opensAt ?? null;
  return (
    <View className="rounded-[22px] p-4" style={{ backgroundColor: gs.ink, gap: 6 }}>
      <Text className="text-[19px] font-extrabold text-white" numberOfLines={2}>
        {event.title}
      </Text>
      <Text className="text-[14px]" style={{ color: 'rgba(255,255,255,0.75)' }}>
        {[formatTime(event.startsAt, lang), m?.mode ? t(`staff.music.mode.${m.mode}`) : null].filter(Boolean).join(' · ')}
      </Text>
      <View className="flex-row items-center" style={{ gap: 6 }}>
        {readOnly ? <Lock size={14} color="#FF8DB5" /> : null}
        <Text className="text-[14px] font-bold" style={{ color: '#FF8DB5' }}>
          {readOnly ? t('staff.music.byArtist') : t('staff.music.byTeam')}
        </Text>
      </View>
      {m?.suggestionsCloseAt || voteFrom ? (
        <View className="mt-1 flex-row flex-wrap" style={{ gap: 6 }}>
          {m?.suggestionsCloseAt && m.mode !== 'vote' ? <Step label={t('staff.music.suggestUntil', { time: formatTime(m.suggestionsCloseAt, lang) })} on /> : null}
          {voteFrom && m?.mode !== 'suggest' ? <Step label={t('staff.music.voteFrom', { time: formatTime(voteFrom, lang) })} /> : null}
        </View>
      ) : null}
    </View>
  );
}

function Step({ label, on }: Readonly<{ label: string; on?: boolean }>): ReactElement {
  return (
    <View className="rounded-full px-3 py-1" style={{ backgroundColor: on ? gs.white : 'rgba(255,255,255,0.14)' }}>
      <Text className="text-[12px] font-bold" style={{ color: on ? gs.ink : gs.white }}>
        {label}
      </Text>
    </View>
  );
}

function RequestsTab({
  event,
  requests,
  list,
  readOnly,
  busy,
  onAdd,
}: Readonly<{ event: StaffEvent; requests: SongRequest[] | null; list: VoteList | null; readOnly: boolean; busy: boolean; onAdd: (r: SongRequest) => void }>): ReactElement {
  const { t } = useTranslation();
  const mode = event.music?.mode ?? null;
  if (mode === 'vote') return <Notice text={t('staff.music.voteOnly', { title: event.title })} />;
  if (mode === 'none') return <Notice text={t('staff.music.noneMode', { title: event.title })} />;
  if (!requests) return <ActivityIndicator color={gs.pink} />;
  if (!requests.length) return <Notice text={t('staff.music.noRequests')} />;
  const inList = (r: SongRequest): boolean =>
    r.inVoteList ?? !!list?.tracks.some((x) => (x.fromSuggestionId && r.suggestionIds.includes(x.fromSuggestionId)) || (x.title.toLowerCase() === r.title.toLowerCase() && x.artistName.toLowerCase() === r.artistName.toLowerCase()));
  const total = requests.reduce((a, r) => a + r.count, 0);
  return (
    <View style={{ gap: 8 }}>
      <Text className="text-[17px] font-extrabold text-ink">{t('staff.music.requestsCount', { count: total })}</Text>
      <Card padded={false}>
        {requests.map((r, i) => {
          const added = inList(r);
          return (
            <View key={r.key} className="flex-row items-center px-3 py-3" style={{ gap: 10, borderTopWidth: i ? 1 : 0, borderTopColor: gs.line }}>
              <Text className="w-5 text-center text-[14px] font-extrabold" style={{ color: gs.pink }}>
                {i + 1}
              </Text>
              <Artwork uri={r.artworkUrl} />
              <View className="flex-1">
                <Text className="text-[15px] font-bold text-ink" numberOfLines={1}>
                  {r.title}
                </Text>
                <Text className="text-[13px] text-muted" numberOfLines={1}>
                  {r.artistName} · {t('staff.music.times', { count: r.count })}
                </Text>
              </View>
              {added ? (
                <View className="flex-row items-center rounded-full px-2.5 py-1" style={{ backgroundColor: gs.violetSoft, gap: 4 }}>
                  <Check size={13} color={gs.violet} />
                  <Text className="text-[12px] font-bold" style={{ color: gs.violet }}>
                    {t('staff.music.inList')}
                  </Text>
                </View>
              ) : readOnly ? null : (
                <Pressable
                  onPress={() => onAdd(r)}
                  disabled={busy}
                  accessibilityRole="button"
                  accessibilityLabel={t('staff.music.addToList', { title: r.title })}
                  className="h-9 w-9 items-center justify-center rounded-full"
                  style={{ backgroundColor: gs.pinkSoft, opacity: busy ? 0.5 : 1 }}
                >
                  <Plus size={18} color={gs.pinkDark} />
                </Pressable>
              )}
            </View>
          );
        })}
      </Card>
    </View>
  );
}

function ListTab({
  event,
  list,
  loaded,
  readOnly,
  busy,
  onAddOwn,
  onGoRequests,
  onMove,
  onRemove,
  onPublish,
}: Readonly<{
  event: StaffEvent;
  list: VoteList | null;
  loaded: boolean;
  readOnly: boolean;
  busy: boolean;
  onAddOwn: () => void;
  onGoRequests: () => void;
  onMove: (index: number, dir: -1 | 1) => void;
  onRemove: (trackId: string) => void;
  onPublish: () => void;
}>): ReactElement {
  const { t, i18n } = useTranslation();
  if (!loaded) return <ActivityIndicator color={gs.pink} />;
  if (event.music?.mode === 'suggest' || event.music?.mode === 'none') return <Notice text={t('staff.music.noVoting', { title: event.title })} />;
  const draft = list?.status === 'draft';
  const editable = !readOnly;
  return (
    <View style={{ gap: 10 }}>
      {list ? (
        <Card>
          <View className="flex-row items-center justify-between">
            <Text className="flex-1 text-[16px] font-extrabold text-ink" numberOfLines={1}>
              {list.title || event.title}
            </Text>
            <StatusBadge status={list.status} />
          </View>
          {draft ? (
            <Text className="mt-2 text-[14px] text-subtle">
              {list.opensAt ? t('staff.music.draftNoteAt', { time: formatTime(list.opensAt, i18n.language) }) : t('staff.music.draftNote')}
            </Text>
          ) : null}
          {draft && !readOnly ? (
            <View className="mt-3">
              <GsButton label={t('staff.music.publish')} onPress={onPublish} loading={busy} disabled={!list.tracks.length} fullWidth />
            </View>
          ) : null}
        </Card>
      ) : (
        <Notice text={readOnly ? t('staff.music.noListReadOnly') : t('staff.music.noList')} />
      )}

      {list?.tracks.length ? (
        <View style={{ gap: 8 }}>
          <Text className="text-[17px] font-extrabold text-ink">{t('staff.music.songs', { count: list.tracks.length })}</Text>
          <Card padded={false}>
            {list.tracks.map((tr, i) => (
              <View key={tr.trackId} className="flex-row items-center px-3 py-3" style={{ gap: 10, borderTopWidth: i ? 1 : 0, borderTopColor: gs.line }}>
                <Text className="w-5 text-center text-[14px] font-extrabold" style={{ color: gs.violet }}>
                  {i + 1}
                </Text>
                <Artwork uri={tr.artworkUrl} />
                <View className="flex-1">
                  <Text className="text-[15px] font-bold text-ink" numberOfLines={1}>
                    {tr.title}
                  </Text>
                  <Text className="text-[13px] text-muted" numberOfLines={1}>
                    {[tr.artistName, tr.fromSuggestionId ? t('staff.music.fromRequests') : null, list.status !== 'draft' ? t('staff.music.votes', { count: tr.voteCount }) : null].filter(Boolean).join(' · ')}
                  </Text>
                </View>
                {editable ? (
                  <View className="flex-row items-center" style={{ gap: 2 }}>
                    {draft ? (
                      <>
                        <IconBtn label={t('staff.music.up')} disabled={busy || i === 0} onPress={() => onMove(i, -1)} Icon={ArrowUp} />
                        <IconBtn label={t('staff.music.down')} disabled={busy || i === list.tracks.length - 1} onPress={() => onMove(i, 1)} Icon={ArrowDown} />
                      </>
                    ) : null}
                    <IconBtn
                      label={t('staff.music.remove', { title: tr.title })}
                      disabled={busy}
                      onPress={() =>
                        Alert.alert(t('staff.music.removeTitle'), tr.title, [
                          { text: t('common.cancel'), style: 'cancel' },
                          { text: t('staff.music.removeOk'), style: 'destructive', onPress: () => onRemove(tr.trackId) },
                        ])
                      }
                      Icon={Trash2}
                    />
                  </View>
                ) : null}
              </View>
            ))}
          </Card>
        </View>
      ) : null}

      {!readOnly ? (
        <View className="flex-row" style={{ gap: 10 }}>
          <View className="flex-1">
            <GsButton label={t('staff.music.addOwn')} variant="soft" icon={<Search size={16} color={gs.violetDark} />} fullWidth onPress={onAddOwn} disabled={busy} />
          </View>
          {event.music?.mode !== 'vote' ? (
            <View className="flex-1">
              <GsButton label={t('staff.music.fromRequestsBtn')} variant="secondary" fullWidth onPress={onGoRequests} />
            </View>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

function LiveTab({
  list,
  readOnly,
  busy,
  onReview,
  onStatus,
  onPlayed,
}: Readonly<{ list: VoteList | null; readOnly: boolean; busy: boolean; onReview: () => void; onStatus: (s: 'open' | 'closed') => void; onPlayed: (trackId: string, played: boolean) => void }>): ReactElement {
  const { t, i18n } = useTranslation();
  if (!list || list.status === 'draft') {
    return (
      <Card>
        <View className="items-center py-2" style={{ gap: 8 }}>
          <Text className="text-[18px] font-extrabold text-ink">
            {list?.opensAt ? t('staff.music.opensAt', { time: formatTime(list.opensAt, i18n.language) }) : t('staff.music.notLive')}
          </Text>
          <Text className="text-center text-[14px] text-muted">{list ? t('staff.music.notLiveBody', { count: list.tracks.length }) : t('staff.music.noList')}</Text>
          <GsButton label={t('staff.music.review')} onPress={onReview} />
        </View>
      </Card>
    );
  }
  const ranked = [...list.tracks].sort((a, b) => b.voteCount - a.voteCount);
  const totalVotes = ranked.reduce((a, x) => a + x.voteCount, 0);
  const open = list.status === 'open';
  return (
    <View style={{ gap: 10 }}>
      <Card>
        <View className="flex-row items-center justify-between">
          <View>
            <StatusBadge status={list.status} />
            <Text className="mt-2 text-[14px] text-muted">
              {[t('staff.music.votes', { count: totalVotes }), list.voterCount !== null ? t('staff.music.voters', { count: list.voterCount }) : null].filter(Boolean).join(' · ')}
            </Text>
          </View>
          {!readOnly ? (
            <GsButton
              label={open ? t('staff.music.pause') : t('staff.music.resume')}
              variant={open ? 'secondary' : 'primary'}
              icon={open ? <Pause size={16} color={gs.ink} /> : <Play size={16} color={gs.white} />}
              loading={busy}
              onPress={() => onStatus(open ? 'closed' : 'open')}
            />
          ) : null}
        </View>
      </Card>
      <Card padded={false}>
        {ranked.map((tr, i) => {
          const played = !!tr.playedAt;
          return (
            <View key={tr.trackId} className="flex-row items-center px-3 py-3" style={{ gap: 10, borderTopWidth: i ? 1 : 0, borderTopColor: gs.line, opacity: played ? 0.55 : 1 }}>
              <Text className="w-5 text-center text-[14px] font-extrabold" style={{ color: gs.violet }}>
                {i + 1}
              </Text>
              <Artwork uri={tr.artworkUrl} />
              <View className="flex-1">
                <Text className="text-[15px] font-bold text-ink" numberOfLines={1}>
                  {tr.title}
                </Text>
                <Text className="text-[13px] text-muted" numberOfLines={1}>
                  {tr.artistName} · {t('staff.music.votes', { count: tr.voteCount })}
                </Text>
              </View>
              {!readOnly ? (
                <Pressable
                  onPress={() => onPlayed(tr.trackId, !played)}
                  disabled={busy}
                  accessibilityRole="button"
                  className="rounded-full px-3 py-1.5"
                  style={{ backgroundColor: played ? gs.greenSoft : gs.surface2 }}
                >
                  <Text className="text-[12px] font-bold" style={{ color: played ? gs.green : gs.ink }}>
                    {played ? t('staff.music.played') : t('staff.music.markPlayed')}
                  </Text>
                </Pressable>
              ) : played ? (
                <Text className="text-[12px] font-bold" style={{ color: gs.green }}>
                  {t('staff.music.played')}
                </Text>
              ) : null}
            </View>
          );
        })}
      </Card>
    </View>
  );
}

function StatusBadge({ status }: Readonly<{ status: VoteList['status'] }>): ReactElement {
  const { t } = useTranslation();
  const tone = status === 'open' ? { fg: gs.green, bg: gs.greenSoft } : status === 'closed' ? { fg: gs.subtle, bg: gs.surface2 } : { fg: gs.orange, bg: gs.orangeSoft };
  return (
    <View className="self-start rounded-full px-2.5 py-1" style={{ backgroundColor: tone.bg }}>
      <Text className="text-[12px] font-extrabold" style={{ color: tone.fg }}>
        {t(`staff.music.status.${status}`)}
      </Text>
    </View>
  );
}

function Artwork({ uri }: Readonly<{ uri: string | null }>): ReactElement {
  return (
    <View className="h-10 w-10 overflow-hidden rounded-[10px]" style={{ backgroundColor: gs.violetSoft }}>
      {uri ? <Image source={{ uri }} style={{ width: 40, height: 40 }} contentFit="cover" /> : null}
    </View>
  );
}

function IconBtn({ label, onPress, disabled, Icon }: Readonly<{ label: string; onPress: () => void; disabled?: boolean; Icon: typeof Trash2 }>): ReactElement {
  return (
    <Pressable onPress={onPress} disabled={disabled} accessibilityRole="button" accessibilityLabel={label} hitSlop={4} className="h-8 w-8 items-center justify-center" style={{ opacity: disabled ? 0.3 : 1 }}>
      <Icon size={17} color={gs.subtle} />
    </Pressable>
  );
}

function TrackSearchSheet({ visible, onClose, onPick }: Readonly<{ visible: boolean; onClose: () => void; onPick: (t: TrackInput) => void }>): ReactElement {
  const { t } = useTranslation();
  const [q, setQ] = useState('');
  const [res, setRes] = useState<TrackInput[]>([]);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!visible) return;
    if (!q.trim()) {
      setRes([]);
      return;
    }
    let alive = true;
    const h = setTimeout(() => {
      setLoading(true);
      searchTracks(q)
        .then((r) => {
          if (!alive) return;
          setRes(r);
          setFailed(false);
        })
        .catch(() => alive && setFailed(true))
        .finally(() => alive && setLoading(false));
    }, 350);
    return () => {
      alive = false;
      clearTimeout(h);
    };
  }, [q, visible]);

  return (
    <GsSheet visible={visible} onClose={onClose} title={t('staff.music.addOwn')}>
      <View className="px-5" style={{ gap: 10 }}>
        <View className="flex-row items-center rounded-[16px] px-3" style={{ height: 48, gap: 8, backgroundColor: gs.surface2 }}>
          <Search size={18} color={gs.muted} />
          <TextInput
            value={q}
            onChangeText={setQ}
            autoFocus
            placeholder={t('staff.music.searchPlaceholder')}
            placeholderTextColor={gs.faint}
            accessibilityLabel={t('staff.music.searchPlaceholder')}
            className="flex-1 text-[15px] text-ink"
          />
        </View>
        {loading ? <ActivityIndicator color={gs.pink} /> : null}
        {failed ? <Notice tone="danger" text={t('staff.music.searchFailed')} /> : null}
        {res.map((tr) => (
          <Pressable key={tr.deezerTrackId} onPress={() => onPick(tr)} accessibilityRole="button" className="flex-row items-center py-1.5" style={{ gap: 10 }}>
            <Artwork uri={tr.artworkUrl} />
            <View className="flex-1">
              <Text className="text-[15px] font-bold text-ink" numberOfLines={1}>
                {tr.trackTitle}
              </Text>
              <Text className="text-[13px] text-muted" numberOfLines={1}>
                {tr.artistName}
              </Text>
            </View>
            <Plus size={18} color={gs.violet} />
          </Pressable>
        ))}
      </View>
    </GsSheet>
  );
}
