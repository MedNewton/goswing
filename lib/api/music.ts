// lib/api/music.ts — event music: suggestions and song votes (Phase 4 § J).
//
// The event's host chooses what attendees can do (`musicMode`):
//   both · suggest (before the event) · vote (during the event) · none.
// Routes 160 (state), 162 (open vote list) and 163–164 (vote / unvote).
// Every read resolves to null while the route is not deployed.
import { ApiError, getBoundApiCall } from './client';
import { isUnavailable } from './venues';

export type MusicMode = 'both' | 'suggest' | 'vote' | 'none';

type Raw = Record<string, unknown>;
const str = (v: unknown): string | null => (typeof v === 'string' && v.trim() !== '' ? v : null);
const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const obj = (v: unknown): Raw => (v && typeof v === 'object' ? (v as Raw) : {});

export function parseMusicMode(v: unknown): MusicMode | null {
  return v === 'both' || v === 'suggest' || v === 'vote' || v === 'none' ? v : null;
}

/** Unknown mode (older API): suggestions only, as before. */
export function allowsSuggest(mode: MusicMode | null): boolean {
  return mode == null || mode === 'both' || mode === 'suggest';
}

export function allowsVote(mode: MusicMode | null): boolean {
  return mode === 'both' || mode === 'vote';
}

export type EventMusic = Readonly<{
  musicMode: MusicMode | null;
  phase: 'before' | 'live' | 'ended' | null;
  suggestions: Readonly<{ open: boolean; canSuggest: boolean; reason: string | null }>;
  voting: Readonly<{ open: boolean; canVote: boolean; reason: string | null }>;
}>;

/** Route 160 — GET /v1/events/:id/music. */
export async function getEventMusic(eventId: string): Promise<EventMusic | null> {
  try {
    const r = obj(await getBoundApiCall()<unknown>(`/v1/events/${encodeURIComponent(eventId)}/music`));
    const s = obj(r.suggestions);
    const v = obj(r.voting);
    const phase = r.phase === 'before' || r.phase === 'live' || r.phase === 'ended' ? r.phase : null;
    return {
      musicMode: parseMusicMode(r.musicMode),
      phase,
      suggestions: { open: s.open === true, canSuggest: s.canSuggest === true, reason: str(s.reason) },
      voting: { open: v.open === true, canVote: v.canVote === true, reason: str(v.reason) },
    };
  } catch (e) {
    if (isUnavailable(e)) return null;
    throw e;
  }
}

export type VoteTrack = Readonly<{
  trackId: string;
  title: string;
  artistName: string | null;
  artworkUrl: string | null;
  voteCount: number;
  votedByMe: boolean;
}>;

export type VoteList = Readonly<{
  voteListId: string;
  title: string | null;
  open: boolean;
  votesPerUser: number | null;
  myVotesLeft: number | null;
  items: ReadonlyArray<VoteTrack>;
}>;

/** Route 162 — GET /v1/events/:id/vote-list; null when no list is open. */
export async function getVoteList(eventId: string): Promise<VoteList | null> {
  try {
    const r = obj(await getBoundApiCall()<unknown>(`/v1/events/${encodeURIComponent(eventId)}/vote-list`));
    const id = str(r.voteListId);
    if (!id) return null;
    const items = (Array.isArray(r.items) ? r.items : [])
      .map((x): VoteTrack => {
        const t = obj(x);
        return {
          trackId: str(t.trackId) ?? '',
          title: str(t.title) ?? '',
          artistName: str(t.artistName),
          artworkUrl: str(t.artworkUrl),
          voteCount: num(t.voteCount) ?? 0,
          votedByMe: t.votedByMe === true,
        };
      })
      .filter((t) => t.trackId && t.title)
      .sort((a, b) => b.voteCount - a.voteCount);
    return {
      voteListId: id,
      title: str(r.title),
      open: r.open !== false,
      votesPerUser: num(r.votesPerUser),
      myVotesLeft: num(r.myVotesLeft),
      items,
    };
  } catch (e) {
    if (isUnavailable(e)) return null;
    throw e;
  }
}

export type VoteResult = Readonly<{ voteCount: number; votedByMe: boolean; myVotesLeft: number | null }>;

/** Routes 163 (PUT) / 164 (DELETE) — vote for a track, or take the vote back. */
export async function setTrackVote(voteListId: string, trackId: string, on: boolean): Promise<VoteResult> {
  const r = obj(
    await getBoundApiCall()<unknown>(`/v1/vote-lists/${encodeURIComponent(voteListId)}/tracks/${encodeURIComponent(trackId)}/vote`, {
      method: on ? 'PUT' : 'DELETE',
    }),
  );
  return { voteCount: num(r.voteCount) ?? 0, votedByMe: r.votedByMe === true, myVotesLeft: num(r.myVotesLeft) };
}

/** `voting_locked` · `voting_closed` · `no_votes_left` · null. */
export function voteErrorReason(e: unknown): string | null {
  if (!(e instanceof ApiError)) return null;
  const d = obj(e.details);
  return str(d.reason) ?? (e.code === 'voting_locked' || e.code === 'voting_closed' ? e.code : null);
}
