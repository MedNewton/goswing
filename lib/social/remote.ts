// lib/social/remote.ts — Odoo social routes (Phase 4 spec § Q, routes 186–207).
//
// Raw shapes follow the spec; map*() turn them into lib/social/types.
import { ApiError, getBoundApiCall } from '@/lib/api/client';
import type {
  HighlightPatch,
  PostFilter,
  ReportReason,
  SocialCounts,
  SocialHighlight,
  SocialMedia,
  SocialPost,
  SocialStory,
  SocialUser,
  SocialUserPage,
  StoryOverlay,
} from './types';

export type RemoteMedia = Readonly<{
  id: string;
  type: 'image' | 'video';
  status?: 'ready' | 'processing';
  url: string;
  thumbnailUrl?: string | null;
  width?: number | null;
  height?: number | null;
  durationSec?: number | null;
}>;

export type RemotePost = Readonly<{
  id: string;
  authorType?: 'user' | 'organizer';
  author?: Readonly<{ id?: string; username?: string | null; displayName?: string | null; name?: string | null; avatarUrl?: string | null; logoUrl?: string | null }>;
  media?: ReadonlyArray<RemoteMedia>;
  caption?: string | null;
  location?: Readonly<{ name?: string | null }> | null;
  createdAt?: string;
}>;

type RemoteOverlay = Readonly<{ type: string; text?: string; color?: string; background?: string | null; name?: string; username?: string; x?: number; y?: number }>;

export type RemoteStory = Readonly<{
  id: string;
  media: RemoteMedia;
  overlays?: ReadonlyArray<RemoteOverlay>;
  createdAt: string;
  expiresAt: string;
  viewCount?: number | null;
}>;

type RemoteHighlight = Readonly<{ id: string; title: string; cover?: RemoteMedia | null; storyIds?: ReadonlyArray<string> }>;

/** Spec PublicUser, plus `isFollowing` (191 / 192) or `viewedAt` (201). */
type RemotePublicUser = Readonly<{
  id: string;
  username?: string | null;
  displayName?: string | null;
  avatarUrl?: string | null;
  hasActiveStory?: boolean;
  isFollowing?: boolean;
  viewedAt?: string | null;
}>;
type RemoteUserPage = Readonly<{ items?: RemotePublicUser[]; nextCursor?: string | null }>;

export type RemoteProfile = Readonly<{
  id: string;
  username?: string | null;
  counts?: Partial<SocialCounts>;
  hasActiveStory?: boolean;
}>;

const call = () => getBoundApiCall();
const enc = encodeURIComponent;

/**
 * The route itself is not deployed (as opposed to "no such post / user"):
 * Odoo answers an HTML 404 without the API's JSON `not_found` code, or 405 /
 * 501.
 */
export function isRouteMissing(e: unknown): boolean {
  if (!(e instanceof ApiError)) return false;
  if (e.status === 405 || e.status === 501) return true;
  return e.status === 404 && e.code !== 'not_found';
}

export function mapMedia(m: RemoteMedia): SocialMedia {
  return {
    id: String(m.id),
    type: m.type === 'video' ? 'video' : 'image',
    url: m.url,
    thumbnailUrl: m.thumbnailUrl ?? (m.type === 'image' ? m.url : null),
    width: m.width ?? null,
    height: m.height ?? null,
    durationSec: m.durationSec ?? null,
  };
}

export function mapRemotePost(p: RemotePost): SocialPost {
  const a = p.author ?? {};
  return {
    id: String(p.id),
    authorType: p.authorType === 'organizer' ? 'organizer' : 'user',
    authorName: a.displayName ?? a.name ?? a.username ?? '',
    authorAvatarUrl: a.avatarUrl ?? a.logoUrl ?? null,
    media: (p.media ?? []).map(mapMedia),
    caption: p.caption ?? null,
    locationName: p.location?.name ?? null,
    createdAt: p.createdAt ?? new Date().toISOString(),
  };
}

function mapOverlay(o: RemoteOverlay, i: number): StoryOverlay | null {
  const base = { id: `o${i}`, x: o.x ?? 0.5, y: o.y ?? 0.5 };
  if (o.type === 'text' && o.text) return { ...base, type: 'text', text: o.text, color: o.color ?? '#FFFFFF', background: o.background ?? null };
  if (o.type === 'location' && o.name) return { ...base, type: 'location', name: o.name };
  if (o.type === 'mention' && o.username) return { ...base, type: 'mention', username: o.username };
  return null;
}

export function mapRemoteStory(s: RemoteStory): SocialStory {
  return {
    id: String(s.id),
    media: mapMedia(s.media),
    overlays: (s.overlays ?? []).map(mapOverlay).filter((o): o is StoryOverlay => o != null),
    createdAt: s.createdAt,
    expiresAt: s.expiresAt,
    viewCount: typeof s.viewCount === 'number' ? s.viewCount : null,
  };
}

function mapHighlight(h: RemoteHighlight, fallbackStoryIds: ReadonlyArray<string> = []): SocialHighlight {
  return { id: String(h.id), title: h.title, coverUrl: h.cover ? (h.cover.thumbnailUrl ?? h.cover.url) : null, storyIds: h.storyIds ?? fallbackStoryIds };
}

function mapPublicUser(u: RemotePublicUser): SocialUser {
  return {
    id: String(u.id),
    username: u.username ?? null,
    displayName: u.displayName ?? null,
    avatarUrl: u.avatarUrl ?? null,
    hasActiveStory: u.hasActiveStory === true,
    ...(typeof u.isFollowing === 'boolean' ? { isFollowing: u.isFollowing } : null),
    ...(u.viewedAt !== undefined ? { viewedAt: u.viewedAt } : null),
  };
}

function mapUserPage(page: RemoteUserPage): SocialUserPage {
  return { items: (page.items ?? []).map(mapPublicUser), nextCursor: page.nextCursor ?? null };
}

// 187
export function getProfile(idOrUsername = 'me'): Promise<RemoteProfile> {
  return call()<RemoteProfile>(`/v1/users/${enc(idOrUsername)}`);
}

// 188
export async function listPosts(userId: string, type: PostFilter = 'all'): Promise<ReadonlyArray<SocialPost>> {
  const page = await call()<{ items?: RemotePost[] }>(`/v1/users/${enc(userId)}/posts`, { query: { type, limit: 60 } });
  return (page.items ?? []).map(mapRemotePost);
}

// 191 / 192
export async function listFollows(
  userId: string,
  which: 'followers' | 'following',
  opts: Readonly<{ cursor?: string | null; q?: string | null; signal?: AbortSignal }> = {},
): Promise<SocialUserPage> {
  const page = await call()<RemoteUserPage>(`/v1/users/${enc(userId)}/${which}`, {
    query: { cursor: opts.cursor || undefined, q: opts.q?.trim() || undefined },
    signal: opts.signal,
  });
  return mapUserPage(page);
}

// 186
export async function uploadMedia(file: Readonly<{ uri: string; type: 'image' | 'video'; mimeType?: string | null; fileName?: string | null }>, purpose: 'post' | 'story'): Promise<RemoteMedia> {
  const form = new FormData();
  const mime = file.mimeType ?? (file.type === 'video' ? 'video/mp4' : 'image/jpeg');
  const name = file.fileName ?? `upload.${file.type === 'video' ? 'mp4' : 'jpg'}`;
  form.append('file', { uri: file.uri, name, type: mime } as unknown as Blob);
  form.append('purpose', purpose);
  return call()<RemoteMedia>('/v1/media', { method: 'POST', body: form });
}

// 193
export async function createPost(body: Readonly<{ mediaIds: ReadonlyArray<string>; caption: string | null; locationName: string | null }>): Promise<SocialPost> {
  const p = await call()<RemotePost>('/v1/posts', {
    method: 'POST',
    body: { mediaIds: body.mediaIds, caption: body.caption, location: body.locationName ? { name: body.locationName } : null },
  });
  return mapRemotePost(p);
}

// 195 — author only. Only the caption is edited from the app.
export async function updatePostCaption(id: string, caption: string | null): Promise<SocialPost> {
  const p = await call()<RemotePost>(`/v1/posts/${enc(id)}`, { method: 'PATCH', body: { caption } });
  return mapRemotePost(p);
}

// 197 → 202
export async function reportPost(id: string, reason: ReportReason, note: string | null): Promise<void> {
  try {
    await call()<unknown>(`/v1/posts/${enc(id)}/report`, { method: 'POST', body: note ? { reason, note } : { reason } });
  } catch (e: unknown) {
    // 202 may come with an empty body, which the client cannot parse as JSON:
    // the report was accepted all the same.
    if (e instanceof SyntaxError) return;
    // Already reported by this user: nothing more to do.
    if (e instanceof ApiError && e.status === 409) return;
    throw e;
  }
}

// 196
export function deletePost(id: string): Promise<void> {
  return call()<void>(`/v1/posts/${enc(id)}`, { method: 'DELETE' });
}

// 199
export async function listStories(userId: string): Promise<ReadonlyArray<SocialStory>> {
  const page = await call()<{ items?: RemoteStory[] }>(`/v1/users/${enc(userId)}/stories`);
  return (page.items ?? []).map(mapRemoteStory);
}

// 202
export async function listStoryArchive(): Promise<ReadonlyArray<SocialStory>> {
  const page = await call()<{ items?: RemoteStory[] }>('/v1/me/stories/archive', { query: { limit: 100 } });
  return (page.items ?? []).map(mapRemoteStory);
}

// 198
export async function createStory(body: Readonly<{ mediaId: string; overlays: ReadonlyArray<StoryOverlay> }>): Promise<SocialStory> {
  const s = await call()<RemoteStory>('/v1/stories', {
    method: 'POST',
    body: { mediaId: body.mediaId, overlays: body.overlays.map(({ id: _id, ...o }) => o) },
  });
  return mapRemoteStory(s);
}

// P.5 (shared with event stories)
export function deleteStory(id: string): Promise<void> {
  return call()<void>(`/v1/stories/${enc(id)}`, { method: 'DELETE' });
}

// 200
export function markStoryViewed(id: string): Promise<void> {
  return call()<void>(`/v1/stories/${enc(id)}/views`, { method: 'POST' });
}

// 201 — author only.
export async function listStoryViewers(storyId: string, opts: Readonly<{ cursor?: string | null; signal?: AbortSignal }> = {}): Promise<SocialUserPage> {
  const page = await call()<RemoteUserPage>(`/v1/stories/${enc(storyId)}/viewers`, { query: { cursor: opts.cursor || undefined }, signal: opts.signal });
  return mapUserPage(page);
}

// 203
export async function listHighlights(userId: string): Promise<ReadonlyArray<SocialHighlight>> {
  const page = await call()<{ items?: RemoteHighlight[] }>(`/v1/users/${enc(userId)}/highlights`);
  return (page.items ?? []).map((h) => mapHighlight(h));
}

// 204
export async function getHighlightStories(id: string): Promise<ReadonlyArray<SocialStory>> {
  const res = await call()<{ stories?: RemoteStory[] }>(`/v1/highlights/${enc(id)}`);
  return (res.stories ?? []).map(mapRemoteStory);
}

// 205
export async function createHighlight(body: Readonly<{ title: string; storyIds: ReadonlyArray<string> }>): Promise<SocialHighlight> {
  const h = await call()<RemoteHighlight>('/v1/highlights', { method: 'POST', body: { title: body.title, storyIds: body.storyIds } });
  return mapHighlight(h, body.storyIds);
}

// 206 — only the fields that changed are sent.
export async function updateHighlight(id: string, patch: HighlightPatch): Promise<SocialHighlight> {
  const body: Record<string, unknown> = {};
  if (patch.title !== undefined) body.title = patch.title;
  if (patch.addStoryIds?.length) body.addStoryIds = patch.addStoryIds;
  if (patch.removeStoryIds?.length) body.removeStoryIds = patch.removeStoryIds;
  const h = await call()<RemoteHighlight>(`/v1/highlights/${enc(id)}`, { method: 'PATCH', body });
  return mapHighlight(h);
}

// 207
export function deleteHighlight(id: string): Promise<void> {
  return call()<void>(`/v1/highlights/${enc(id)}`, { method: 'DELETE' });
}
