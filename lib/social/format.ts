// lib/social/format.ts — small labels for posts and stories.
import type { TFunction } from 'i18next';

import { ApiError } from '@/lib/api/client';
import { isRouteMissing } from './remote';

/** "now", "5m", "2h", "3d", then a short date. */
export function timeAgo(iso: string, t: TFunction, locale: string, now: number = Date.now()): string {
  const at = Date.parse(iso);
  if (!Number.isFinite(at)) return '';
  const min = Math.max(0, Math.round((now - at) / 60_000));
  if (min < 1) return t('social.time.now');
  if (min < 60) return t('social.time.minutes', { count: min });
  const h = Math.floor(min / 60);
  if (h < 24) return t('social.time.hours', { count: h });
  const d = Math.floor(h / 24);
  if (d < 7) return t('social.time.days', { count: d });
  return new Date(at).toLocaleDateString(locale, { day: 'numeric', month: 'short' });
}

export function initials(name: string | null | undefined): string {
  const parts = (name ?? '').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  return ((parts[0][0] ?? '') + (parts.length > 1 ? parts[parts.length - 1][0] ?? '' : '')).toUpperCase();
}

export type SocialErrorKind = 'unavailable' | 'forbidden' | 'notFound' | 'rateLimited' | 'network' | 'other';

export function socialErrorKind(e: unknown): SocialErrorKind {
  if (isRouteMissing(e)) return 'unavailable';
  if (!(e instanceof ApiError)) return 'other';
  if (e.status === 401 || e.status === 403) return 'forbidden';
  if (e.status === 404 || e.status === 410) return 'notFound';
  if (e.status === 429) return 'rateLimited';
  if (e.status === 0) return 'network';
  return 'other';
}

/** A short, friendly sentence for a failed social call (403, 404, route not deployed…). */
export function socialErrorMessage(e: unknown, t: TFunction): string {
  switch (socialErrorKind(e)) {
    case 'unavailable':
      return t('social.error.unavailable');
    case 'forbidden':
      return t('social.error.forbidden');
    case 'notFound':
      return t('social.error.notFound');
    case 'rateLimited':
      return t('social.error.rateLimited');
    case 'network':
      return t('social.error.network');
    default:
      return e instanceof ApiError && e.status === 422 && e.message ? e.message : t('common.somethingWentWrong');
  }
}

/** Name to show for a person in a list: display name, else @username. */
export function userLabel(u: Readonly<{ displayName: string | null; username: string | null }>): string {
  return u.displayName?.trim() || (u.username ? `@${u.username}` : '');
}
