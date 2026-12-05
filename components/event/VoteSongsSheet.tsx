// components/event/VoteSongsSheet.tsx — vote for the next tracks during an
// event (Phase 4 § J.5–J.6). Refreshes the open vote list every 5 s with the
// last ETag, so the server answers 304 while nothing changed. Tracks with
// streaming ids can be saved to Profile → Saved → Songs (route 166).
import React, { useCallback, useEffect, useRef, useState, type ReactElement } from 'react';
import { ActivityIndicator, Image, Pressable, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Bookmark, Heart, Music2 } from 'lucide-react-native';

import { gs } from '@/theme/colors';
import GsSheet from '@/components/gs/GsSheet';
import { pollVoteList, saveSong, setTrackVote, voteErrorReason, type VoteList, type VoteTrack } from '@/lib/api/music';

const POLL_MS = 5000;

export default function VoteSongsSheet({
  visible,
  eventId,
  onClose,
}: Readonly<{ visible: boolean; eventId: string; onClose: () => void }>): ReactElement {
  const { t } = useTranslation();
  const [list, setList] = useState<VoteList | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [saved, setSaved] = useState<ReadonlySet<string>>(new Set());
  const etag = useRef<string | null>(null);

  const load = useCallback(async (): Promise<void> => {
    try {
      const r = await pollVoteList(eventId, etag.current);
      if (!r.unchanged) {
        etag.current = r.etag;
        setList(r.list);
      }
    } catch {
      // Keep the last list on a failed refresh.
    } finally {
      setLoading(false);
    }
  }, [eventId]);

  useEffect(() => {
    if (!visible) return;
    setLoading(true);
    setNotice(null);
    etag.current = null;
    void load();
    const timer = setInterval(() => void load(), POLL_MS);
    return () => clearInterval(timer);
  }, [visible, load]);

  const toggle = async (trackId: string, on: boolean): Promise<void> => {
    if (!list || busy) return;
    setBusy(trackId);
    setNotice(null);
    try {
      const r = await setTrackVote(list.voteListId, trackId, on);
      // Our vote changed the counts: the next poll must not reuse the old ETag.
      etag.current = null;
      setList((cur) =>
        cur
          ? {
              ...cur,
              myVotesLeft: r.myVotesLeft ?? cur.myVotesLeft,
              items: cur.items
                .map((it) => (it.trackId === trackId ? { ...it, voteCount: r.voteCount, votedByMe: r.votedByMe } : it))
                .sort((a, b) => b.voteCount - a.voteCount),
            }
          : cur,
      );
    } catch (e) {
      const reason = voteErrorReason(e);
      setNotice(
        reason === 'no_votes_left'
          ? t('music.vote.noVotesLeft')
          : reason === 'voting_closed'
            ? t('music.vote.closed')
            : reason === 'voting_locked'
              ? t('music.vote.locked')
              : t('music.vote.failed'),
      );
    } finally {
      setBusy(null);
    }
  };

  const save = async (it: VoteTrack): Promise<void> => {
    if (!it.provider || !it.providerTrackId || saved.has(it.trackId)) return;
    setSaved((cur) => new Set(cur).add(it.trackId));
    try {
      await saveSong({
        provider: it.provider,
        providerTrackId: it.providerTrackId,
        title: it.title,
        artistName: it.artistName,
        artworkUrl: it.artworkUrl,
        durationSec: it.durationSec,
        previewUrl: it.previewUrl,
        externalUrl: null,
        eventId,
      });
    } catch {
      setSaved((cur) => {
        const next = new Set(cur);
        next.delete(it.trackId);
        return next;
      });
      setNotice(t('music.save.failed'));
    }
  };

  const votesLeft = list?.myVotesLeft;

  return (
    <GsSheet visible={visible} onClose={onClose} title={list?.title ?? t('music.vote.title')}>
      <View className="px-5" style={{ gap: 10 }}>
        {votesLeft != null ? (
          <Text className="text-[14px] font-bold text-subtle">{t('music.vote.left', { count: votesLeft })}</Text>
        ) : null}
        {notice ? (
          <View className="rounded-[14px] p-3" style={{ backgroundColor: gs.surface2 }}>
            <Text className="text-[13px] font-semibold text-subtle">{notice}</Text>
          </View>
        ) : null}

        {loading && !list ? (
          <View className="items-center py-10">
            <ActivityIndicator color={gs.violet} />
          </View>
        ) : !list || list.items.length === 0 ? (
          <View className="items-center py-10" style={{ gap: 8 }}>
            <Music2 size={28} color={gs.muted} />
            <Text className="text-center text-[15px] font-bold text-ink">{t('music.vote.emptyTitle')}</Text>
            <Text className="text-center text-[13px] text-muted">{t('music.vote.emptyBody')}</Text>
          </View>
        ) : (
          list.items.map((it, i) => (
            <View key={it.trackId} className="flex-row items-center rounded-[18px] bg-white p-3" style={{ borderWidth: 1, borderColor: gs.line }}>
              <Text className="w-6 text-[14px] font-extrabold text-muted">{i + 1}</Text>
              {it.artworkUrl ? (
                <Image source={{ uri: it.artworkUrl }} style={{ width: 46, height: 46, borderRadius: 10 }} />
              ) : (
                <View className="items-center justify-center" style={{ width: 46, height: 46, borderRadius: 10, backgroundColor: gs.violetSoft }}>
                  <Music2 size={18} color={gs.violet} />
                </View>
              )}
              <View className="ml-3 flex-1">
                <Text className="text-[15px] font-extrabold text-ink" numberOfLines={1}>
                  {it.title}
                </Text>
                {it.artistName ? (
                  <Text className="text-[13px] text-muted" numberOfLines={1}>
                    {it.artistName}
                  </Text>
                ) : null}
              </View>
              {it.provider && it.providerTrackId ? (
                <Pressable
                  onPress={() => void save(it)}
                  disabled={saved.has(it.trackId)}
                  accessibilityRole="button"
                  accessibilityState={{ selected: saved.has(it.trackId) }}
                  accessibilityLabel={saved.has(it.trackId) ? t('music.save.saved', { title: it.title }) : t('music.save.save', { title: it.title })}
                  hitSlop={8}
                  className="mr-2 h-10 w-10 items-center justify-center rounded-full"
                >
                  <Bookmark size={18} color={gs.violet} fill={saved.has(it.trackId) ? gs.violet : 'transparent'} />
                </Pressable>
              ) : null}
              <Pressable
                onPress={() => void toggle(it.trackId, !it.votedByMe)}
                disabled={!list.open || busy != null}
                accessibilityRole="button"
                accessibilityState={{ selected: it.votedByMe }}
                accessibilityLabel={it.votedByMe ? t('music.vote.unvote', { title: it.title }) : t('music.vote.vote', { title: it.title })}
                className="h-10 flex-row items-center rounded-full px-3"
                style={{ backgroundColor: it.votedByMe ? gs.violet : gs.violetSoft, gap: 6, opacity: list.open ? 1 : 0.5 }}
              >
                {busy === it.trackId ? (
                  <ActivityIndicator size="small" color={it.votedByMe ? gs.white : gs.violet} />
                ) : (
                  <Heart size={16} color={it.votedByMe ? gs.white : gs.violet} fill={it.votedByMe ? gs.white : 'transparent'} />
                )}
                <Text className="text-[14px] font-extrabold" style={{ color: it.votedByMe ? gs.white : gs.violetDark }}>
                  {it.voteCount}
                </Text>
              </Pressable>
            </View>
          ))
        )}
      </View>
    </GsSheet>
  );
}
