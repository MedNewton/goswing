// lib/api/music.ts — event music: suggestions and song votes (Phase 4 § J).
//
// The event's host chooses what attendees can do (`musicMode`):
//   both · suggest (before the event) · vote (during the event) · none.
// Routes 160 (state), 161 (venue-code unlock), 162 (open vote list, polled
// with ETag), 163–164 (vote / unvote) and 166 (save a song).
// Reads resolve to null when the route answers 404 (no open list, old server).
import { ApiError, apiGetConditional, getBoundApiCall } from './client';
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
  suggestions: Readonly<{
    open: boolean;
    canSuggest: boolean;
    /** `no_ticket` · `closed` · `limit_reached` · `mode_disabled` · null */
    reason: string | null;
    closesAt: string | null;
    perUserLimit: number | null;
    mineCount: number | null;
  }>;
  voting: Readonly<{
    open: boolean;
    canVote: boolean;
    /** `no_ticket` · `locked` · `not_started` · `closed` · `mode_disabled` · null */
    reason: string | null;
    activeVoteListId: string | null;
    unlockedBy: 'ticket' | 'venue_code' | null;
  }>;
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
      suggestions: {
        open: s.open === true,
        canSuggest: s.canSuggest === true,
        reason: str(s.reason),
        closesAt: str(s.closesAt),
        perUserLimit: num(s.perUserLimit),
        mineCount: num(s.mineCount),
      },
      voting: {
        open: v.open === true,
        canVote: v.canVote === true,
        reason: str(v.reason),
        activeVoteListId: str(v.activeVoteListId),
        unlockedBy: v.unlockedBy === 'ticket' || v.unlockedBy === 'venue_code' ? v.unlockedBy : null,
      },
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
  previewUrl: string | null;
  durationSec: number | null;
  /** Streaming ids, when the server sends them (needed to save the song). */
  provider: string | null;
  providerTrackId: string | null;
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

function mapVoteList(raw: unknown): VoteList | null {
  const r = obj(raw);
  const id = str(r.voteListId) ?? str(r.id);
  if (!id) return null;
  const items = (Array.isArray(r.items) ? r.items : Array.isArray(r.tracks) ? r.tracks : [])
    .map((x): VoteTrack => {
      const t = obj(x);
      return {
        trackId: str(t.trackId) ?? str(t.id) ?? '',
        title: str(t.title) ?? '',
        artistName: str(t.artistName),
        artworkUrl: str(t.artworkUrl),
        previewUrl: str(t.previewUrl),
        durationSec: num(t.durationSec),
        provider: str(t.provider),
        providerTrackId: str(t.providerTrackId) ?? (typeof t.providerTrackId === 'number' ? String(t.providerTrackId) : null),
        voteCount: num(t.voteCount) ?? 0,
        votedByMe: t.votedByMe === true,
      };
    })
    .filter((t) => t.trackId && t.title)
    .sort((a, b) => b.voteCount - a.voteCount);
  return {
    voteListId: id,
    title: str(r.title),
    open: r.open !== false && r.status !== 'closed',
    votesPerUser: num(r.votesPerUser),
    myVotesLeft: num(r.myVotesLeft),
    items,
  };
}

/** Route 162 — GET /v1/events/:id/vote-list; null when no list is open. */
export async function getVoteList(eventId: string): Promise<VoteList | null> {
  try {
    return mapVoteList(await getBoundApiCall()<unknown>(`/v1/events/${encodeURIComponent(eventId)}/vote-list`));
  } catch (e) {
    if (isUnavailable(e)) return null;
    throw e;
  }
}

export type VoteListPoll = Readonly<{ unchanged: true }> | Readonly<{ unchanged: false; list: VoteList | null; etag: string | null }>;

/**
 * Route 162 polled every 5 s (§ A.5): sends the last `ETag`, so the server
 * answers 304 while nothing changed. `list: null` = no list open (404).
 */
export async function pollVoteList(eventId: string, etag: string | null): Promise<VoteListPoll> {
  try {
    const r = await apiGetConditional<unknown>(`/v1/events/${encodeURIComponent(eventId)}/vote-list`, etag);
    if (r.notModified) return { unchanged: true };
    return { unchanged: false, list: mapVoteList(r.data), etag: r.etag };
  } catch (e) {
    if (isUnavailable(e)) return { unchanged: false, list: null, etag: null };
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

/** Route 161 — the user scanned the venue's QR code at the event. */
export async function unlockMusic(eventId: string, venueCode: string): Promise<boolean> {
  const r = obj(
    await getBoundApiCall()<unknown>(`/v1/events/${encodeURIComponent(eventId)}/music/unlock`, {
      method: 'POST',
      body: { venueCode },
    }),
  );
  return r.unlocked !== false;
}

/** Route 161 errors: `invalid_code` · `not_started` · `ended` · null. */
export function unlockErrorReason(e: unknown): string | null {
  if (!(e instanceof ApiError)) return null;
  return str(obj(e.details).reason) ?? (e.status === 422 ? 'invalid_code' : null);
}

/** A venue QR code looks like `GSVENUE:evt=<eventId>;c=<code>`. */
export function parseVenueCode(raw: string): { eventId: string | null; code: string } | null {
  const v = raw.trim();
  if (!/^GSVENUE:/i.test(v)) return null;
  const evt = /evt=([^;]+)/i.exec(v)?.[1] ?? null;
  return { eventId: evt, code: v };
}

/** Song suggestion errors (§ J.3): `suggestions_closed` · `mode_disabled` · `suggestion_limit` · null. */
export function suggestErrorReason(e: unknown): string | null {
  if (!(e instanceof ApiError)) return null;
  const r = str(obj(e.details).reason);
  if (r) return r;
  return e.code === 'suggestion_limit' || e.code === 'suggestions_closed' || e.code === 'mode_disabled' ? e.code : null;
}

export type SaveSongInput = Readonly<{
  provider: string;
  providerTrackId: string;
  title: string;
  artistName: string | null;
  artworkUrl: string | null;
  durationSec: number | null;
  previewUrl: string | null;
  externalUrl: string | null;
  eventId: string | null;
}>;

/** Route 166 — save a song (idempotent on provider + track). Returns the saved id when sent. */
export async function saveSong(input: SaveSongInput): Promise<string | null> {
  const r = obj(await getBoundApiCall()<unknown>('/v1/me/saved-songs', { method: 'PUT', body: input }));
  return str(r.id);
}
