// lib/social/types.ts — app-side shapes for the social profile (spec § Q).
//
// Remote (Odoo, routes 186–211) and on-device preview data are both mapped to
// these, so screens do not care where a post or story comes from.

export type SocialMediaType = 'image' | 'video';

export type SocialMedia = Readonly<{
  id: string;
  type: SocialMediaType;
  /** Full-size photo or playable video. */
  url: string;
  /** Grid / poster image. Videos without one show a tone and a play badge. */
  thumbnailUrl: string | null;
  width?: number | null;
  height?: number | null;
  durationSec?: number | null;
}>;

export type SocialPost = Readonly<{
  id: string;
  authorType: 'user' | 'organizer';
  authorName: string;
  authorAvatarUrl: string | null;
  media: ReadonlyArray<SocialMedia>;
  caption: string | null;
  locationName: string | null;
  createdAt: string;
}>;

/** Sticker drawn over a story; x / y = centre, 0..1 from the media's top-left. */
export type StoryOverlay =
  | Readonly<{ type: 'text'; id: string; text: string; color: string; background: string | null; x: number; y: number }>
  | Readonly<{ type: 'location'; id: string; name: string; x: number; y: number }>
  | Readonly<{ type: 'mention'; id: string; username: string; x: number; y: number }>;

export type SocialStory = Readonly<{
  id: string;
  media: SocialMedia;
  overlays: ReadonlyArray<StoryOverlay>;
  createdAt: string;
  expiresAt: string;
  /** Views by others; returned to the author only (API mode). */
  viewCount?: number | null;
}>;

export type SocialHighlight = Readonly<{
  id: string;
  title: string;
  coverUrl: string | null;
  storyIds: ReadonlyArray<string>;
}>;

/** A person in a list (followers, following, story viewers): spec PublicUser. */
export type SocialUser = Readonly<{
  id: string;
  username: string | null;
  displayName: string | null;
  avatarUrl: string | null;
  hasActiveStory: boolean;
  /** Followers / following lists: whether the caller follows this person. */
  isFollowing?: boolean;
  /** Story viewers: when this person saw the story. */
  viewedAt?: string | null;
}>;

export type SocialUserPage = Readonly<{ items: ReadonlyArray<SocialUser>; nextCursor: string | null }>;

export type ReportReason = 'spam' | 'nudity' | 'violence' | 'harassment' | 'other';
export const REPORT_REASONS: ReadonlyArray<ReportReason> = ['spam', 'nudity', 'violence', 'harassment', 'other'];

export const MAX_CAPTION = 2200;
export const MAX_HIGHLIGHT_TITLE = 30;

export type HighlightPatch = Readonly<{
  title?: string;
  addStoryIds?: ReadonlyArray<string>;
  removeStoryIds?: ReadonlyArray<string>;
}>;

export type SocialCounts = Readonly<{ posts: number; followers: number; following: number }>;

export type PostFilter = 'all' | 'photo' | 'video';

export const STORY_HOURS = 24;
export const MAX_POST_MEDIA = 10;
export const MAX_POST_VIDEO_SEC = 60;
export const MAX_STORY_VIDEO_SEC = 15;
export const STORY_PHOTO_SEC = 5;

export function isActiveStory(s: SocialStory, now: number = Date.now()): boolean {
  const end = Date.parse(s.expiresAt);
  return Number.isFinite(end) && end > now;
}

export function matchesFilter(p: SocialPost, f: PostFilter): boolean {
  if (f === 'all') return true;
  const hasVideo = p.media.some((m) => m.type === 'video');
  return f === 'video' ? hasVideo : !hasVideo;
}
