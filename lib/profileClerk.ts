// lib/profileClerk.ts — profile fields kept in Clerk while the Odoo profile
// route does not carry them (spec § K.1 "Phase 4" username / bio / DOB).
//
//  • Username: Clerk's own `user.username`, saved with `user.update({ username })`.
//    Turned on with EXPO_PUBLIC_CLERK_USERNAME=1.
//  • Bio (150 chars) and date of birth: `user.unsafeMetadata` as
//    `{ bio, dateOfBirth: 'YYYY-MM-DD' }`, merged with the keys already there.
//    Used whenever GET /v1/me/profile does not return those keys; no flag.
//
// hooks/profile/useProfile.ts decides per field whether Odoo or Clerk is the
// source; screens only see `extras` / `support` / `patchProfile`.

// Username must first be enabled in the Clerk dashboard (User & authentication → Username), then set EXPO_PUBLIC_CLERK_USERNAME=1.
export const CLERK_USERNAME_ENABLED: boolean = process.env.EXPO_PUBLIC_CLERK_USERNAME === '1';

export const USERNAME_MIN = 3;
export const USERNAME_MAX = 24;

/**
 * 3–24 chars of [a-z0-9._], no leading/trailing "." or "_", and no two in a
 * row ("..", "__", "._"). Same rule as the web app's username route.
 */
export function isValidUsernameFormat(u: string): boolean {
  return /^(?=.{3,24}$)[a-z0-9]+(?:[._][a-z0-9]+)*$/.test(u);
}

// ─── unsafeMetadata ───────────────────────────────────────────────────────────

export type ClerkProfileMeta = Readonly<{ bio: string | null; dateOfBirth: string | null }>;

type Meta = Readonly<Record<string, unknown>> | null | undefined;

export function readClerkProfileMeta(meta: Meta): ClerkProfileMeta {
  const bio = typeof meta?.bio === 'string' && meta.bio.trim() ? meta.bio : null;
  const dob = typeof meta?.dateOfBirth === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(meta.dateOfBirth) ? meta.dateOfBirth : null;
  return { bio, dateOfBirth: dob };
}

/** Existing metadata with bio / dateOfBirth replaced (null removes the key); other keys untouched. */
export function mergeClerkProfileMeta(meta: Meta, patch: Partial<Record<'bio' | 'dateOfBirth', string | null>>): Record<string, unknown> {
  const out: Record<string, unknown> = { ...(meta ?? {}) };
  for (const k of ['bio', 'dateOfBirth'] as const) {
    if (!(k in patch)) continue;
    const v = patch[k];
    if (v == null || v === '') delete out[k];
    else out[k] = v;
  }
  return out;
}

// ─── Errors ───────────────────────────────────────────────────────────────────

export type ProfileSaveErrorKind = 'username_taken' | 'username_invalid' | 'failed';

/** Thrown by useProfile().patchProfile when the Clerk part fails; never carries Clerk's own text. */
export class ProfileSaveError extends Error {
  readonly kind: ProfileSaveErrorKind;
  constructor(kind: ProfileSaveErrorKind) {
    super(kind);
    this.name = 'ProfileSaveError';
    this.kind = kind;
  }
}

/** Clerk API error codes → what Edit profile shows. */
export function clerkErrorKind(e: unknown): ProfileSaveErrorKind {
  const errors = (e as { errors?: ReadonlyArray<{ code?: string; meta?: { paramName?: string } }> } | null)?.errors;
  const codes = Array.isArray(errors) ? errors.map((x) => x?.code ?? '') : [];
  if (codes.some((c) => c === 'form_identifier_exists' || c === 'form_username_exists')) return 'username_taken';
  if (
    codes.some(
      (c) =>
        c.startsWith('form_username') ||
        ((c === 'form_param_format_invalid' || c === 'form_param_value_invalid') &&
          errors?.some((x) => x?.meta?.paramName === 'username')),
    )
  ) {
    return 'username_invalid';
  }
  return 'failed';
}
