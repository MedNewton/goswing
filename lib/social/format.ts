// lib/social/format.ts — small labels for posts and stories.
import type { TFunction } from 'i18next';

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
