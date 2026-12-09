// lib/social/device.ts — on-device preview store for posts, stories, highlights.
//
// Used until the Odoo social routes (spec § Q) answer. Files are copied into
// <documents>/social/ and only their names are stored, because the documents
// path changes between app updates on iOS. Metadata lives in AsyncStorage,
// one key per signed-in user.
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as FS from 'expo-file-system/legacy';
import * as VideoThumbnails from 'expo-video-thumbnails';

import { MAX_CAPTION, MAX_HIGHLIGHT_TITLE, STORY_HOURS, type HighlightPatch, type SocialHighlight, type SocialMedia, type SocialPost, type SocialStory, type StoryOverlay } from './types';

/** A photo or video picked from the library or taken with the camera. */
export type LocalPick = Readonly<{
  uri: string;
  type: 'image' | 'video';
  width?: number | null;
  height?: number | null;
  durationSec?: number | null;
  mimeType?: string | null;
  fileName?: string | null;
}>;

type StoredMedia = Readonly<{
  id: string;
  type: 'image' | 'video';
  file: string;
  thumb: string | null;
  width: number | null;
  height: number | null;
  durationSec: number | null;
}>;
type StoredPost = Readonly<{ id: string; media: StoredMedia[]; caption: string | null; locationName: string | null; createdAt: string }>;
type StoredStory = Readonly<{ id: string; media: StoredMedia; overlays: StoryOverlay[]; createdAt: string; expiresAt: string }>;
type StoredHighlight = Readonly<{ id: string; title: string; storyIds: string[]; createdAt: string }>;
type Stored = { v: 1; posts: StoredPost[]; stories: StoredStory[]; highlights: StoredHighlight[] };

const EMPTY: Stored = { v: 1, posts: [], stories: [], highlights: [] };
const DIR = 'social/';

const keyFor = (userId: string): string => `@gs:social:v1:${userId}`;
const newId = (p: string): string => `${p}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
const fileUri = (name: string): string => `${FS.documentDirectory ?? ''}${DIR}${name}`;

async function read(userId: string): Promise<Stored> {
  try {
    const raw = await AsyncStorage.getItem(keyFor(userId));
    if (!raw) return { ...EMPTY, posts: [], stories: [], highlights: [] };
    const s = JSON.parse(raw) as Partial<Stored>;
    return { v: 1, posts: s.posts ?? [], stories: s.stories ?? [], highlights: s.highlights ?? [] };
  } catch {
    return { ...EMPTY, posts: [], stories: [], highlights: [] };
  }
}

async function write(userId: string, s: Stored): Promise<void> {
  await AsyncStorage.setItem(keyFor(userId), JSON.stringify(s));
}

async function ensureDir(): Promise<void> {
  const dir = `${FS.documentDirectory ?? ''}${DIR}`;
  const info = await FS.getInfoAsync(dir);
  if (!info.exists) await FS.makeDirectoryAsync(dir, { intermediates: true });
}

function extOf(pick: LocalPick): string {
  const fromName = pick.fileName?.split('.').pop();
  const fromUri = pick.uri.split('?')[0].split('.').pop();
  const ext = (fromName || fromUri || '').toLowerCase();
  if (/^(jpe?g|png|heic|heif|webp|gif|mp4|mov|m4v)$/.test(ext)) return ext;
  return pick.type === 'video' ? 'mp4' : 'jpg';
}

/** Copies a picked file (and a video poster) into the social folder. */
async function keep(pick: LocalPick): Promise<StoredMedia> {
  await ensureDir();
  const id = newId('m');
  const file = `${id}.${extOf(pick)}`;
  await FS.copyAsync({ from: pick.uri, to: fileUri(file) });
  let thumb: string | null = null;
  if (pick.type === 'video') {
    try {
      const t = await VideoThumbnails.getThumbnailAsync(fileUri(file), { time: 0, quality: 0.7 });
      thumb = `${id}-thumb.jpg`;
      await FS.moveAsync({ from: t.uri, to: fileUri(thumb) });
    } catch {
      thumb = null;
    }
  }
  return { id, type: pick.type, file, thumb, width: pick.width ?? null, height: pick.height ?? null, durationSec: pick.durationSec ?? null };
}

async function drop(m: StoredMedia): Promise<void> {
  await FS.deleteAsync(fileUri(m.file), { idempotent: true }).catch(() => undefined);
  if (m.thumb) await FS.deleteAsync(fileUri(m.thumb), { idempotent: true }).catch(() => undefined);
}

function toMedia(m: StoredMedia): SocialMedia {
  const url = fileUri(m.file);
  return {
    id: m.id,
    type: m.type,
    url,
    thumbnailUrl: m.type === 'image' ? url : m.thumb ? fileUri(m.thumb) : null,
    width: m.width,
    height: m.height,
    durationSec: m.durationSec,
  };
}

export type DeviceSnapshot = Readonly<{
  posts: ReadonlyArray<SocialPost>;
  /** Every story, active and expired (the archive). */
  stories: ReadonlyArray<SocialStory>;
  highlights: ReadonlyArray<SocialHighlight>;
}>;

export async function load(userId: string, author: Readonly<{ name: string; avatarUrl: string | null }>): Promise<DeviceSnapshot> {
  const s = await read(userId);
  const stories = s.stories.map((st) => ({ id: st.id, media: toMedia(st.media), overlays: st.overlays, createdAt: st.createdAt, expiresAt: st.expiresAt }));
  const byId = new Map(stories.map((st) => [st.id, st]));
  return {
    posts: s.posts
      .slice()
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map((p) => ({
        id: p.id,
        authorType: 'user' as const,
        authorName: author.name,
        authorAvatarUrl: author.avatarUrl,
        media: p.media.map(toMedia),
        caption: p.caption,
        locationName: p.locationName,
        createdAt: p.createdAt,
      })),
    stories: stories.sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    highlights: s.highlights.map((h) => {
      const cover = h.storyIds.map((id) => byId.get(id)).find(Boolean);
      return { id: h.id, title: h.title, storyIds: h.storyIds, coverUrl: cover ? (cover.media.thumbnailUrl ?? null) : null };
    }),
  };
}

export async function createPost(userId: string, picks: ReadonlyArray<LocalPick>, caption: string | null, locationName: string | null): Promise<void> {
  const media: StoredMedia[] = [];
  for (const p of picks) media.push(await keep(p));
  const s = await read(userId);
  s.posts.push({ id: newId('p'), media, caption: caption?.trim() || null, locationName: locationName?.trim() || null, createdAt: new Date().toISOString() });
  await write(userId, s);
}

export async function updatePostCaption(userId: string, postId: string, caption: string | null): Promise<void> {
  const s = await read(userId);
  const clean = caption?.trim().slice(0, MAX_CAPTION) || null;
  s.posts = s.posts.map((p) => (p.id === postId ? { ...p, caption: clean } : p));
  await write(userId, s);
}

export async function deletePost(userId: string, postId: string): Promise<void> {
  const s = await read(userId);
  const post = s.posts.find((p) => p.id === postId);
  s.posts = s.posts.filter((p) => p.id !== postId);
  await write(userId, s);
  if (post) for (const m of post.media) await drop(m);
}

export async function createStory(userId: string, pick: LocalPick, overlays: ReadonlyArray<StoryOverlay>): Promise<void> {
  const media = await keep(pick);
  const now = new Date();
  const s = await read(userId);
  s.stories.push({ id: newId('s'), media, overlays: [...overlays], createdAt: now.toISOString(), expiresAt: new Date(now.getTime() + STORY_HOURS * 3600_000).toISOString() });
  await write(userId, s);
}

export async function deleteStory(userId: string, storyId: string): Promise<void> {
  const s = await read(userId);
  const story = s.stories.find((x) => x.id === storyId);
  s.stories = s.stories.filter((x) => x.id !== storyId);
  s.highlights = s.highlights.map((h) => ({ ...h, storyIds: h.storyIds.filter((id) => id !== storyId) })).filter((h) => h.storyIds.length > 0);
  await write(userId, s);
  if (story) await drop(story.media);
}

export async function createHighlight(userId: string, title: string, storyIds: ReadonlyArray<string>): Promise<void> {
  const s = await read(userId);
  s.highlights.push({ id: newId('h'), title: title.trim().slice(0, MAX_HIGHLIGHT_TITLE), storyIds: [...storyIds], createdAt: new Date().toISOString() });
  await write(userId, s);
}

/** Rename, add or remove stories. A highlight left with no story is removed, as in deleteStory. */
export async function updateHighlight(userId: string, highlightId: string, patch: HighlightPatch): Promise<void> {
  const s = await read(userId);
  const known = new Set(s.stories.map((x) => x.id));
  const remove = new Set(patch.removeStoryIds ?? []);
  s.highlights = s.highlights
    .map((h) => {
      if (h.id !== highlightId) return h;
      const kept = h.storyIds.filter((id) => !remove.has(id));
      const added = (patch.addStoryIds ?? []).filter((id) => known.has(id) && !kept.includes(id));
      const title = patch.title?.trim().slice(0, MAX_HIGHLIGHT_TITLE) || h.title;
      return { ...h, title, storyIds: [...kept, ...added] };
    })
    .filter((h) => h.storyIds.length > 0);
  await write(userId, s);
}

export async function deleteHighlight(userId: string, highlightId: string): Promise<void> {
  const s = await read(userId);
  s.highlights = s.highlights.filter((h) => h.id !== highlightId);
  await write(userId, s);
}
