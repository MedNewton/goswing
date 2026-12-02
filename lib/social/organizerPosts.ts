// lib/social/organizerPosts.ts — organizer Posts tab (spec § Q.7, route 208).
//
// Until route 208 ships, the organizer gallery (Phase 2 § I) is shown as
// one-media posts, newest first — the fallback the spec asks the API for too.
import { ApiError, getBoundApiCall } from '@/lib/api/client';
import { getOrganizerGallery } from '@/lib/supabase/organizers';
import { mapRemotePost, type RemotePost } from './remote';
import type { SocialPost } from './types';

let routeMissing = false;

export async function getOrganizerPosts(organizerId: string, organizerName: string): Promise<ReadonlyArray<SocialPost>> {
  if (!routeMissing) {
    try {
      const page = await getBoundApiCall()<{ items?: RemotePost[] }>(`/v1/organizers/${encodeURIComponent(organizerId)}/posts`, {
        query: { type: 'all', limit: 60 },
      });
      return (page.items ?? []).map(mapRemotePost);
    } catch (e: unknown) {
      // Not shipped yet: remember for this session and use the gallery.
      if (e instanceof ApiError && (e.status === 404 || e.status === 405 || e.status === 501)) routeMissing = true;
      else if (!(e instanceof ApiError)) routeMissing = true;
    }
  }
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

let venueRouteMissing = false;

/**
 * Venue Posts tab (spec § Q.7 route 209). Until it ships, the posts of the
 * organizer that runs the venue (route 208, or its gallery) are shown.
 */
export async function getVenuePosts(venueId: string, organizerId: string | null, name: string): Promise<ReadonlyArray<SocialPost>> {
  if (!venueRouteMissing) {
    try {
      const page = await getBoundApiCall()<{ items?: RemotePost[] }>(`/v1/venues/${encodeURIComponent(venueId)}/posts`, {
        query: { type: 'all', limit: 60 },
      });
      const items = (page.items ?? []).map(mapRemotePost);
      if (items.length > 0 || !organizerId) return items;
    } catch (e: unknown) {
      if (!(e instanceof ApiError) || e.status === 404 || e.status === 405 || e.status === 501) venueRouteMissing = true;
    }
  }
  return organizerId ? getOrganizerPosts(organizerId, name) : [];
}
