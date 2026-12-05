// lib/social/organizerPosts.ts — organizer and venue Posts tabs (spec § Q.7,
// routes 208 / 209).
//
// Both routes are live since 2026-12-05 and answer
// `{ items: [Post], nextCursor, hasMore }` with `authorType: "organizer"`
// (today: the organizer gallery / venue media as one-media posts, newest
// first). An empty list is a real answer and shows the empty state. Only when
// a route is missing (404 without the API's JSON error, 405, 501) does the app
// fall back: the organizer gallery (Phase 2 § I) for 208, the organizer's
// posts for 209. A 404 `not_found` means an unknown organizer / venue.
import { ApiError, getBoundApiCall } from '@/lib/api/client';
import { getOrganizerGallery } from '@/lib/supabase/organizers';
import { mapRemotePost, type RemotePost } from './remote';
import type { SocialPost } from './types';

/** The route itself is not deployed (as opposed to "no such organizer"). */
function routeIsMissing(e: unknown): boolean {
  if (!(e instanceof ApiError)) return false;
  if (e.status === 405 || e.status === 501) return true;
  return e.status === 404 && e.code !== 'not_found';
}

function isNotFound(e: unknown): boolean {
  return e instanceof ApiError && e.status === 404 && e.code === 'not_found';
}

let routeMissing = false;

async function organizerGalleryPosts(organizerId: string, organizerName: string): Promise<ReadonlyArray<SocialPost>> {
  const gallery = await getOrganizerGallery(organizerId);
  return gallery
    .filter((g) => g.imageUrl)
    .slice()
    .sort((a, b) => (Date.parse(b.createdAt) || 0) - (Date.parse(a.createdAt) || 0))
    .map((g) => ({
      id: `gallery-${g.id}`,
      authorType: 'organizer' as const,
      authorName: organizerName,
      authorAvatarUrl: null,
      media: [
        {
          id: g.id,
          type: g.mediaType,
          url: g.imageUrl,
          thumbnailUrl: g.mediaType === 'image' ? g.imageUrl : null,
        },
      ],
      caption: g.caption,
      locationName: null,
      createdAt: g.createdAt,
    }));
}

export async function getOrganizerPosts(organizerId: string, organizerName: string): Promise<ReadonlyArray<SocialPost>> {
  if (!routeMissing) {
    try {
      const page = await getBoundApiCall()<{ items?: RemotePost[] }>(`/v1/organizers/${encodeURIComponent(organizerId)}/posts`, {
        query: { type: 'all', limit: 60 },
      });
      return (page.items ?? []).map(mapRemotePost);
    } catch (e: unknown) {
      if (isNotFound(e)) return [];
      // Not deployed: remember for this session. Other failures (network,
      // 5xx) try the gallery for this call only.
      if (routeIsMissing(e)) routeMissing = true;
    }
  }
  return organizerGalleryPosts(organizerId, organizerName);
}

let venueRouteMissing = false;

/**
 * Venue Posts tab (route 209). If the route is missing or fails, the posts of
 * the organizer that runs the venue (route 208, or its gallery) are shown.
 */
export async function getVenuePosts(venueId: string, organizerId: string | null, name: string): Promise<ReadonlyArray<SocialPost>> {
  if (!venueRouteMissing) {
    try {
      const page = await getBoundApiCall()<{ items?: RemotePost[] }>(`/v1/venues/${encodeURIComponent(venueId)}/posts`, {
        query: { type: 'all', limit: 60 },
      });
      return (page.items ?? []).map(mapRemotePost);
    } catch (e: unknown) {
      if (routeIsMissing(e)) venueRouteMissing = true;
      else if (isNotFound(e) && !organizerId) return [];
    }
  }
  return organizerId ? getOrganizerPosts(organizerId, name) : [];
}
