// hooks/profile/useProfile.ts
// Current user's profile — backed by the Gooswing REST API (routes C.1–C.6).
//
// Every component calling useProfile() shares one in-memory copy, so an edit
// made in Edit profile shows up at once in the Profile tab header (and in the
// shell, which reads the city).
//
// Username, bio and date of birth (spec § K.1) come from the Odoo profile when
// it returns those keys. Otherwise they live in Clerk (lib/profileClerk.ts):
// username = Clerk `user.username` (only with EXPO_PUBLIC_CLERK_USERNAME=1),
// bio / date of birth = Clerk `user.unsafeMetadata`. `sources` says which, and
// patchProfile() sends each field to the right place.
//
// Since 2026-12-05 the Odoo profile returns all three keys. A bio / date of
// birth saved earlier in Clerk metadata is copied to Odoo once (when the Odoo
// value is empty) and then removed from Clerk, so nothing is lost.

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useUser } from '@clerk/clerk-expo';
import * as meApi from '@/lib/api/me';
import * as profileApi from '@/lib/api/profile';
import type { ApiProfileV4, ProfilePatch, ProfileSupport, DeleteAccountResult } from '@/lib/api/profile';
import type { UserProfile, ID } from '@/types/domain';
import {
  CLERK_USERNAME_ENABLED,
  ProfileSaveError,
  clerkErrorKind,
  mergeClerkProfileMeta,
  readClerkProfileMeta,
} from '@/lib/profileClerk';


/**
 * The API falls back to the Clerk user id ("user_3Mk23Ruc…") as displayName
 * when the user never set a name. Treat that as no name, so screens show their
 * fallback instead of the id.
 */
function readableName(displayName: string | null | undefined, userId: string | null | undefined): string | null {
  const v = (displayName ?? '').trim();
  if (!v) return null;
  if (userId && v === userId) return null;
  if (/^user_[A-Za-z0-9]{10,}$/.test(v)) return null;
  return v;
}

export type ProfileFieldSource = 'odoo' | 'clerk';

/** Where username / bio / date of birth are read from and saved to (null = not offered). */
export type ProfileSources = Readonly<{
  username: ProfileFieldSource | null;
  bio: ProfileFieldSource;
  dateOfBirth: ProfileFieldSource;
}>;

/** Phase 4 profile fields, null when absent. */
export type ProfileExtras = Readonly<{
  username: string | null;
  bio: string | null;
  dateOfBirth: string | null;
  accountStatus: string | null;
  scheduledDeletionAt: string | null;
}>;

type UseProfileReturn = {
  profile: UserProfile | null;
  /** Phase 4 fields (username, bio…) when the server returns them. */
  extras: ProfileExtras;
  /** Which of username / bio / date of birth can be edited (Odoo or Clerk). */
  support: ProfileSupport;
  sources: ProfileSources;
  isLoading: boolean;
  error: Error | null;
  refetch: () => Promise<void>;
  updateProfile: (updates: Partial<UserProfile>) => Promise<void>;
  /**
   * PATCH /v1/me/profile; username / bio / date of birth go to Clerk when
   * that is their source. Clerk failures throw ProfileSaveError.
   */
  patchProfile: (body: ProfilePatch) => Promise<void>;
  /** Replace the shared copy with a server response (e.g. after an avatar upload). */
  applyProfile: (raw: Partial<ApiProfileV4>) => void;
  deactivateAccount: () => Promise<void>;
  deleteAccount: () => Promise<DeleteAccountResult>;
};

// ─── Shared store ─────────────────────────────────────────────────────────────

type Store = { raw: ApiProfileV4 | null; userId: string | null; inflight: Promise<void> | null };
const store: Store = { raw: null, userId: null, inflight: null };
const listeners = new Set<() => void>();
const emit = (): void => listeners.forEach((l) => l());

function setShared(raw: ApiProfileV4 | null): void {
  store.raw = raw;
  emit();
}

/** Users whose Clerk bio / date of birth were already carried over this session. */
const migrated = new Set<string>();

export function useProfile(): UseProfileReturn {
  const { user: clerkUser } = useUser();
  const userId = clerkUser?.id ?? null;
  const [, force] = useState(0);
  const [isLoading, setIsLoading] = useState(store.raw == null || store.userId !== userId);
  const [error, setError] = useState<Error | null>(null);

  useEffect(() => {
    const l = (): void => force((n) => n + 1);
    listeners.add(l);
    return () => {
      listeners.delete(l);
    };
  }, []);

  const mapProfile = useCallback(
    (raw: ApiProfileV4): UserProfile => ({
      id: (raw.id || clerkUser?.id || '') as ID,
      name: readableName(raw.displayName, raw.id) ?? clerkUser?.fullName ?? '',
      // Clerk's imageUrl is a generated placeholder unless the user uploaded one.
      avatarUri: raw.avatarUrl ?? (clerkUser?.hasImage ? clerkUser.imageUrl : null) ?? null,
      email: raw.email ?? clerkUser?.primaryEmailAddress?.emailAddress ?? null,
      phone: raw.phone ?? clerkUser?.primaryPhoneNumber?.phoneNumber ?? null,
      phoneVerified:
        raw.phoneVerified ??
        clerkUser?.primaryPhoneNumber?.verification?.status === 'verified',
      city: raw.city ?? undefined,
      countryCode: raw.countryCode ?? undefined,
      profileVisibility: raw.profileVisibility ?? 'public',
      accountStatus: (raw.accountStatus as UserProfile['accountStatus']) ?? 'active',
      createdAt: raw.createdAt ?? undefined,
      updatedAt: raw.updatedAt ?? undefined,
      deactivatedAt: raw.deactivatedAt ?? null,
      deletedAt: raw.deletedAt ?? null,
      occupation: raw.occupation ?? null,
      interests: (raw.interests ?? []).map((i) => i.tagLabel),
      stats: {
        attendedCount: raw.stats?.attendedCount ?? 0,
        savedCount: raw.stats?.savedCount ?? 0,
        reviewsCount: raw.stats?.reviewsCount ?? 0,
      },
    }),
    [clerkUser],
  );

  const fetchProfile = useCallback(async () => {
    if (!userId) {
      setShared(null);
      setIsLoading(false);
      return;
    }
    try {
      setIsLoading(true);
      setError(null);
      if (!store.inflight) {
        store.inflight = meApi
          .getMyProfile()
          .then((raw) => {
            store.userId = userId;
            setShared(raw as ApiProfileV4);
          })
          .finally(() => {
            store.inflight = null;
          });
      }
      await store.inflight;
    } catch (err) {
      setError(err instanceof Error ? err : new Error('Failed to fetch profile'));
    } finally {
      setIsLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    if (store.raw && store.userId === userId) {
      setIsLoading(false);
      return;
    }
    void fetchProfile();
  }, [fetchProfile, userId]);

  const raw = store.userId === userId ? store.raw : null;
  const odooSupport = useMemo(() => profileApi.profileSupport(raw), [raw]);
  const sources = useMemo<ProfileSources>(
    () => ({
      username: odooSupport.username ? 'odoo' : CLERK_USERNAME_ENABLED ? 'clerk' : null,
      bio: odooSupport.bio ? 'odoo' : 'clerk',
      dateOfBirth: odooSupport.dateOfBirth ? 'odoo' : 'clerk',
    }),
    [odooSupport],
  );

  const patchProfile = useCallback(
    async (body: ProfilePatch) => {
      if (!userId) throw new Error('Not authenticated');
      const { username, bio, dateOfBirth, ...rest } = body;
      const odooBody: { -readonly [K in keyof ProfilePatch]: ProfilePatch[K] } = { ...rest };
      const clerkPatch: { username?: string | null; unsafeMetadata?: Record<string, unknown> } = {};
      const metaPatch: Partial<Record<'bio' | 'dateOfBirth', string | null>> = {};

      if (username !== undefined) {
        if (sources.username === 'clerk') clerkPatch.username = username;
        else if (sources.username === 'odoo') odooBody.username = username;
      }
      if (bio !== undefined) {
        if (sources.bio === 'clerk') metaPatch.bio = bio;
        else odooBody.bio = bio;
      }
      if (dateOfBirth !== undefined) {
        if (sources.dateOfBirth === 'clerk') metaPatch.dateOfBirth = dateOfBirth;
        else odooBody.dateOfBirth = dateOfBirth;
      }
      if (Object.keys(metaPatch).length) {
        // unsafeMetadata is replaced as a whole by Clerk: keep the other keys.
        clerkPatch.unsafeMetadata = mergeClerkProfileMeta(clerkUser?.unsafeMetadata, metaPatch);
      }

      // Clerk first: a taken username stops the save before anything else changes.
      if (Object.keys(clerkPatch).length) {
        if (!clerkUser) throw new ProfileSaveError('failed');
        try {
          await clerkUser.update(clerkPatch as Parameters<typeof clerkUser.update>[0]);
        } catch (e) {
          throw new ProfileSaveError(clerkErrorKind(e));
        }
      }
      if (Object.keys(odooBody).length) {
        const next = await profileApi.patchProfile(odooBody);
        setShared({ ...(store.raw ?? {}), ...next } as ApiProfileV4);
      } else {
        emit();
      }
    },
    [userId, sources, clerkUser],
  );

  const updateProfile = useCallback(
    async (updates: Partial<UserProfile>) => {
      if (!userId) throw new Error('Not authenticated');

      const body: Parameters<typeof meApi.patchMyProfile>[0] = {};
      if (updates.name !== undefined) body.displayName = updates.name;
      if (updates.avatarUri !== undefined) body.avatarUrl = updates.avatarUri ?? null;
      if (updates.email !== undefined) body.email = updates.email ?? null;
      if (updates.phone !== undefined) body.phone = updates.phone ?? null;
      if (updates.phoneVerified !== undefined) body.phoneVerified = updates.phoneVerified;
      if (updates.city !== undefined) body.city = updates.city ?? null;
      if (updates.countryCode !== undefined) body.countryCode = updates.countryCode ?? null;
      if (updates.occupation !== undefined) body.occupation = updates.occupation ?? null;
      if (updates.profileVisibility !== undefined && updates.profileVisibility) {
        body.profileVisibility = updates.profileVisibility;
      }

      const raw = await meApi.patchMyProfile(body);
      setShared({ ...(store.raw ?? {}), ...raw } as ApiProfileV4);
    },
    [userId],
  );

  const applyProfile = useCallback((raw: Partial<ApiProfileV4>) => {
    setShared({ ...(store.raw ?? {}), ...raw } as ApiProfileV4);
  }, []);

  const deactivateAccount = useCallback(async () => {
    if (!userId) throw new Error('Not authenticated');
    await meApi.deactivateMyAccount();
    store.raw = null;
    await fetchProfile();
  }, [userId, fetchProfile]);

  const deleteAccount = useCallback(async () => {
    if (!userId) throw new Error('Not authenticated');
    const res = await profileApi.deleteAccount();
    if (res.accountStatus === 'pendingDeletion') {
      applyProfile({ accountStatus: res.accountStatus, scheduledDeletionAt: res.scheduledDeletionAt ?? null });
    } else {
      setShared(null);
    }
    return res;
  }, [userId, applyProfile]);

  const profile = useMemo(() => (raw ? mapProfile(raw) : null), [raw, mapProfile]);
  const clerkUsername = clerkUser?.username ?? null;
  const clerkMeta = readClerkProfileMeta(clerkUser?.unsafeMetadata);

  // One-time carry-over of the Clerk-stored bio / date of birth to Odoo.
  useEffect(() => {
    if (!raw || !userId || !clerkUser || migrated.has(userId)) return;
    const body: { bio?: string; dateOfBirth?: string } = {};
    if (sources.bio === 'odoo' && !raw.bio && clerkMeta.bio) body.bio = clerkMeta.bio.slice(0, 150);
    if (sources.dateOfBirth === 'odoo' && !raw.dateOfBirth && clerkMeta.dateOfBirth) body.dateOfBirth = clerkMeta.dateOfBirth;
    const clearKeys = {
      ...(sources.bio === 'odoo' && clerkMeta.bio ? { bio: null } : {}),
      ...(sources.dateOfBirth === 'odoo' && clerkMeta.dateOfBirth ? { dateOfBirth: null } : {}),
    };
    if (!Object.keys(clearKeys).length) return;
    migrated.add(userId);
    void (async () => {
      try {
        if (Object.keys(body).length) {
          // A date of birth Odoo refuses (under 16, bad date) is dropped; the bio still moves.
          const next = await profileApi.patchProfile(body).catch(async (e: unknown) => {
            if (!body.dateOfBirth || profileApi.profileFieldError(e)?.field !== 'dateOfBirth') throw e;
            return body.bio ? profileApi.patchProfile({ bio: body.bio }) : null;
          });
          if (next) setShared({ ...(store.raw ?? {}), ...next } as ApiProfileV4);
        }
        await clerkUser.update({ unsafeMetadata: mergeClerkProfileMeta(clerkUser.unsafeMetadata, clearKeys) });
      } catch {
        migrated.delete(userId); // try again next time
      }
    })();
  }, [raw, userId, clerkUser, sources.bio, sources.dateOfBirth, clerkMeta.bio, clerkMeta.dateOfBirth]);
  const extras = useMemo<ProfileExtras>(
    () => ({
      username: sources.username === 'odoo' ? (raw?.username ?? null) : sources.username === 'clerk' ? clerkUsername : null,
      bio: sources.bio === 'odoo' ? (raw?.bio ?? null) : clerkMeta.bio,
      dateOfBirth: sources.dateOfBirth === 'odoo' ? (raw?.dateOfBirth ?? null) : clerkMeta.dateOfBirth,
      accountStatus: raw?.accountStatus ?? null,
      scheduledDeletionAt: raw?.scheduledDeletionAt ?? null,
    }),
    [raw, sources, clerkUsername, clerkMeta.bio, clerkMeta.dateOfBirth],
  );
  // Bio and date of birth are always editable (Odoo or Clerk); username only with a source.
  const support = useMemo<ProfileSupport>(() => ({ username: sources.username != null, bio: true, dateOfBirth: true }), [sources]);

  return useMemo(
    () => ({
      profile,
      extras,
      support,
      sources,
      isLoading: isLoading && !raw,
      error,
      refetch: fetchProfile,
      updateProfile,
      patchProfile,
      applyProfile,
      deactivateAccount,
      deleteAccount,
    }),
    [profile, extras, support, sources, isLoading, raw, error, fetchProfile, updateProfile, patchProfile, applyProfile, deactivateAccount, deleteAccount],
  );
}
