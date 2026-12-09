// providers/SocialProvider.tsx — the signed-in user's posts, stories and highlights.
//
// Talks to the Odoo social routes (spec § Q) when GET /v1/users/me answers;
// otherwise keeps everything on this phone (lib/social/device) as a preview,
// so the profile, Create, posts and stories work before the backend ships.
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactElement, type ReactNode } from 'react';

import { useProfile } from '@/hooks/profile/useProfile';
import * as device from '@/lib/social/device';
import type { LocalPick } from '@/lib/social/device';
import * as remote from '@/lib/social/remote';
import { isActiveStory, type HighlightPatch, type SocialCounts, type SocialHighlight, type SocialPost, type SocialStory, type StoryOverlay } from '@/lib/social/types';

export type SocialMode = 'loading' | 'api' | 'device';

export type SocialContextValue = Readonly<{
  mode: SocialMode;
  /** The user's id on the social API (`mode === 'api'`), for routes that take one (followers…). */
  meId: string | null;
  posts: ReadonlyArray<SocialPost>;
  /** Active (unexpired) stories, oldest first — the order they play in. */
  activeStories: ReadonlyArray<SocialStory>;
  /** All the user's stories, newest first (to build highlights). */
  archive: ReadonlyArray<SocialStory>;
  highlights: ReadonlyArray<SocialHighlight>;
  counts: SocialCounts;
  reload: () => Promise<void>;
  createPost: (picks: ReadonlyArray<LocalPick>, caption: string | null, locationName: string | null) => Promise<void>;
  /** Author only (route 195); an empty caption removes it. */
  editPostCaption: (postId: string, caption: string | null) => Promise<void>;
  deletePost: (postId: string) => Promise<void>;
  createStory: (pick: LocalPick, overlays: ReadonlyArray<StoryOverlay>) => Promise<void>;
  deleteStory: (storyId: string) => Promise<void>;
  createHighlight: (title: string, storyIds: ReadonlyArray<string>) => Promise<void>;
  /** Rename, add or remove stories (route 206). */
  updateHighlight: (highlightId: string, patch: HighlightPatch) => Promise<void>;
  deleteHighlight: (highlightId: string) => Promise<void>;
  highlightStories: (highlight: SocialHighlight) => Promise<ReadonlyArray<SocialStory>>;
}>;

const SocialContext = createContext<SocialContextValue | null>(null);

export function SocialProvider({ userId, children }: Readonly<{ userId: string; children: ReactNode }>): ReactElement {
  const { profile, extras } = useProfile();
  const author = useMemo(
    () => ({ name: profile?.name?.trim() || (extras.username ? `@${extras.username}` : ''), avatarUrl: profile?.avatarUri ?? null }),
    [profile?.name, profile?.avatarUri, extras.username],
  );
  const authorRef = useRef(author);
  authorRef.current = author;

  const [mode, setMode] = useState<SocialMode>('loading');
  const [meId, setMeId] = useState<string | null>(null);
  const [posts, setPosts] = useState<ReadonlyArray<SocialPost>>([]);
  const [stories, setStories] = useState<ReadonlyArray<SocialStory>>([]);
  const [highlights, setHighlights] = useState<ReadonlyArray<SocialHighlight>>([]);
  const [remoteCounts, setRemoteCounts] = useState<SocialCounts | null>(null);
  const [now, setNow] = useState<number>(Date.now());

  const loadDevice = useCallback(async () => {
    const snap = await device.load(userId, authorRef.current);
    setPosts(snap.posts);
    setStories(snap.stories);
    setHighlights(snap.highlights);
  }, [userId]);

  const loadRemote = useCallback(async (id: string) => {
    const [p, archive, h] = await Promise.all([
      remote.listPosts(id),
      remote.listStoryArchive().catch(() => remote.listStories(id)),
      remote.listHighlights(id).catch(() => []),
    ]);
    setPosts(p);
    setStories(archive.slice().sort((a, b) => b.createdAt.localeCompare(a.createdAt)));
    setHighlights(h);
  }, []);

  const reload = useCallback(async () => {
    setNow(Date.now());
    try {
      const me = await remote.getProfile('me');
      setMode('api');
      setMeId(String(me.id));
      setRemoteCounts({ posts: me.counts?.posts ?? 0, followers: me.counts?.followers ?? 0, following: me.counts?.following ?? 0 });
      await loadRemote(me.id);
    } catch {
      setMode('device');
      setMeId(null);
      setRemoteCounts(null);
      await loadDevice();
    }
  }, [loadDevice, loadRemote]);

  useEffect(() => {
    void reload();
  }, [reload]);

  // Author name / avatar changed (Edit profile): refresh device posts' author.
  useEffect(() => {
    if (mode === 'device') void loadDevice();
  }, [author, mode, loadDevice]);

  // Stories expire: re-check once a minute.
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(t);
  }, []);

  const after = useCallback(async () => {
    if (mode === 'api') await reload();
    else await loadDevice();
    setNow(Date.now());
  }, [mode, reload, loadDevice]);

  const createPost = useCallback(
    async (picks: ReadonlyArray<LocalPick>, caption: string | null, locationName: string | null) => {
      if (mode === 'api') {
        const ids: string[] = [];
        for (const p of picks) ids.push((await remote.uploadMedia(p, 'post')).id);
        await remote.createPost({ mediaIds: ids, caption, locationName });
      } else {
        await device.createPost(userId, picks, caption, locationName);
      }
      await after();
    },
    [mode, userId, after],
  );

  const editPostCaption = useCallback(
    async (postId: string, caption: string | null) => {
      const clean = caption?.trim() || null;
      if (mode === 'api') {
        const updated = await remote.updatePostCaption(postId, clean);
        setPosts((list) => list.map((p) => (p.id === postId ? { ...p, caption: updated.caption, locationName: updated.locationName } : p)));
      } else {
        await device.updatePostCaption(userId, postId, clean);
        setPosts((list) => list.map((p) => (p.id === postId ? { ...p, caption: clean } : p)));
      }
    },
    [mode, userId],
  );

  const deletePost = useCallback(
    async (postId: string) => {
      if (mode === 'api') await remote.deletePost(postId);
      else await device.deletePost(userId, postId);
      await after();
    },
    [mode, userId, after],
  );

  const createStory = useCallback(
    async (pick: LocalPick, overlays: ReadonlyArray<StoryOverlay>) => {
      if (mode === 'api') {
        const m = await remote.uploadMedia(pick, 'story');
        await remote.createStory({ mediaId: m.id, overlays });
      } else {
        await device.createStory(userId, pick, overlays);
      }
      await after();
    },
    [mode, userId, after],
  );

  const deleteStory = useCallback(
    async (storyId: string) => {
      if (mode === 'api') await remote.deleteStory(storyId);
      else await device.deleteStory(userId, storyId);
      await after();
    },
    [mode, userId, after],
  );

  const createHighlight = useCallback(
    async (title: string, storyIds: ReadonlyArray<string>) => {
      if (mode === 'api') await remote.createHighlight({ title, storyIds });
      else await device.createHighlight(userId, title, storyIds);
      await after();
    },
    [mode, userId, after],
  );

  const updateHighlight = useCallback(
    async (highlightId: string, patch: HighlightPatch) => {
      if (mode === 'api') {
        const h = await remote.updateHighlight(highlightId, patch);
        const remove = new Set(patch.removeStoryIds ?? []);
        setHighlights((list) =>
          list.map((x) => {
            if (x.id !== highlightId) return x;
            const ids = h.storyIds.length > 0 ? h.storyIds : [...x.storyIds.filter((id) => !remove.has(id)), ...(patch.addStoryIds ?? []).filter((id) => !x.storyIds.includes(id))];
            return { ...x, title: h.title, coverUrl: h.coverUrl ?? x.coverUrl, storyIds: ids };
          }),
        );
      } else {
        await device.updateHighlight(userId, highlightId, patch);
        await loadDevice();
      }
    },
    [mode, userId, loadDevice],
  );

  const deleteHighlight = useCallback(
    async (highlightId: string) => {
      if (mode === 'api') await remote.deleteHighlight(highlightId);
      else await device.deleteHighlight(userId, highlightId);
      await after();
    },
    [mode, userId, after],
  );

  const highlightStories = useCallback(
    async (h: SocialHighlight): Promise<ReadonlyArray<SocialStory>> => {
      if (mode === 'api') return remote.getHighlightStories(h.id);
      const byId = new Map(stories.map((s) => [s.id, s]));
      return h.storyIds.map((id) => byId.get(id)).filter((s): s is SocialStory => s != null);
    },
    [mode, stories],
  );

  const activeStories = useMemo(
    () => stories.filter((s) => isActiveStory(s, now)).sort((a, b) => a.createdAt.localeCompare(b.createdAt)),
    [stories, now],
  );

  const counts = useMemo<SocialCounts>(
    () => remoteCounts ?? { posts: posts.length, followers: 0, following: 0 },
    [remoteCounts, posts.length],
  );

  const value = useMemo<SocialContextValue>(
    () => ({
      mode,
      meId,
      posts,
      activeStories,
      archive: stories,
      highlights,
      counts,
      reload,
      createPost,
      editPostCaption,
      deletePost,
      createStory,
      deleteStory,
      createHighlight,
      updateHighlight,
      deleteHighlight,
      highlightStories,
    }),
    [
      mode,
      meId,
      posts,
      activeStories,
      stories,
      highlights,
      counts,
      reload,
      createPost,
      editPostCaption,
      deletePost,
      createStory,
      deleteStory,
      createHighlight,
      updateHighlight,
      deleteHighlight,
      highlightStories,
    ],
  );

  return <SocialContext.Provider value={value}>{children}</SocialContext.Provider>;
}

export function useSocial(): SocialContextValue {
  const ctx = useContext(SocialContext);
  if (!ctx) throw new Error('useSocial must be used inside <SocialProvider>');
  return ctx;
}
