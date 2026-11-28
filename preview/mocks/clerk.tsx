// preview/mocks/clerk.tsx — signed-in Clerk stand-in for the web preview.
// Only used when GOSWING_PREVIEW=1 (see metro.config.js).
import React, { useSyncExternalStore, type ReactElement, type ReactNode } from 'react';

export type TokenCache = {
  getToken: (key: string) => Promise<string | null | undefined>;
  saveToken: (key: string, value: string) => Promise<void>;
};

// `username` and `unsafeMetadata` are saved by user.update() and kept in
// localStorage, so Edit profile can be checked across reloads like real Clerk.
const STORE_KEY = 'goswing-preview-clerk-user';
type Persisted = { username?: string | null; unsafeMetadata?: Record<string, unknown> };
function loadPersisted(): Persisted {
  try {
    const raw = globalThis.localStorage?.getItem(STORE_KEY);
    return raw ? (JSON.parse(raw) as Persisted) : {};
  } catch {
    return {};
  }
}
function savePersisted(p: Persisted): void {
  try {
    globalThis.localStorage?.setItem(STORE_KEY, JSON.stringify(p));
  } catch {
    // private mode
  }
}

/** Usernames the fake Clerk instance already has (mirrors fixtures/web.ts "taken"). */
const CLERK_TAKEN = new Set(['lina', 'mehdi', 'paris', 'nightowl', 'goswing']);

/** Shaped like ClerkAPIResponseError so the app's error mapping can be checked. */
function clerkError(code: string, message: string): Error {
  return Object.assign(new Error(message), {
    clerkError: true,
    status: 422,
    errors: [{ code, message, longMessage: message, meta: { paramName: 'username' } }],
  });
}

type UpdateParams = { username?: string | null; firstName?: string; lastName?: string; unsafeMetadata?: Record<string, unknown> };

const listeners = new Set<() => void>();
const subscribe = (l: () => void): (() => void) => {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
};

const baseUser = {
  id: 'user_preview',
  firstName: 'Mehdi',
  lastName: 'Louijab',
  fullName: 'Mehdi Louijab',
  username: 'mehdi.lj',
  imageUrl: '',
  hasImage: false,
  primaryEmailAddress: { emailAddress: 'mehdi@example.com', verification: { status: 'verified' } },
  emailAddresses: [{ id: 'em_1', emailAddress: 'mehdi@example.com', verification: { status: 'verified' } }],
  primaryPhoneNumber: { phoneNumber: '+33 6 12 34 56 78', verification: { status: 'verified' } },
  phoneNumbers: [],
  passwordEnabled: true,
  twoFactorEnabled: false,
  createdAt: new Date('2025-01-10'),
  publicMetadata: {},
  unsafeMetadata: {} as Record<string, unknown>,
  /** Like Clerk: replaces the given fields (unsafeMetadata as a whole) and returns the new user. */
  update: async (params: UpdateParams): Promise<unknown> => {
    await new Promise((r) => setTimeout(r, 250));
    const next: Record<string, unknown> = {};
    if (params.username !== undefined) {
      const u = params.username ? params.username.toLowerCase() : null;
      if (u && u !== user.username && CLERK_TAKEN.has(u)) {
        throw clerkError('form_identifier_exists', 'That username is taken. Please try another.');
      }
      if (u && !/^[a-z0-9._-]{3,64}$/.test(u)) throw clerkError('form_username_invalid_character_type', 'Username can only contain letters, numbers and \'_\' or \'-\'.');
      next.username = u;
    }
    if (params.firstName !== undefined) next.firstName = params.firstName;
    if (params.lastName !== undefined) next.lastName = params.lastName;
    if (params.unsafeMetadata !== undefined) next.unsafeMetadata = { ...params.unsafeMetadata };
    user = { ...user, ...next } as typeof user;
    savePersisted({ username: user.username, unsafeMetadata: user.unsafeMetadata });
    listeners.forEach((l) => l());
    return user;
  },
  updatePassword: async () => user,
  setProfileImage: async () => ({}),
  reload: async () => user,
  getSessions: async () => [
    { id: 'sess_preview', status: 'active', lastActiveAt: new Date(), latestActivity: { id: 'a1', browserName: 'GoSwing app', deviceType: 'iPhone', city: 'Paris', country: 'FR', isMobile: true }, revoke: async () => ({}) },
    { id: 'sess_2', status: 'active', lastActiveAt: new Date(Date.now() - 2 * 86400_000), latestActivity: { id: 'a2', browserName: 'Chrome', deviceType: 'Macintosh', city: 'Lyon', country: 'FR', isMobile: false }, revoke: async () => ({}) },
  ],
  totpEnabled: false,
  backupCodeEnabled: false,
  createTOTP: async () => ({ id: 'totp_1', secret: 'JBSWY3DPEHPK3PXP', uri: 'otpauth://totp/GoSwing:mehdi@example.com?secret=JBSWY3DPEHPK3PXP&issuer=GoSwing', verified: false }),
  verifyTOTP: async () => ({ id: 'totp_1', verified: true }),
  disableTOTP: async () => ({}),
  createEmailAddress: async () => ({}),
  createPhoneNumber: async () => ({}),
  delete: async () => undefined,
};

let user: typeof baseUser = (() => {
  const p = loadPersisted();
  return {
    ...baseUser,
    ...(p.username !== undefined ? { username: p.username as string } : {}),
    ...(p.unsafeMetadata ? { unsafeMetadata: p.unsafeMetadata } : {}),
  };
})();
const getUser = (): typeof baseUser => user;

const noop = async (): Promise<void> => undefined;

export function ClerkProvider({ children }: { children: ReactNode; publishableKey?: string; tokenCache?: TokenCache }): ReactElement {
  return <>{children}</>;
}
export const ClerkLoaded = ({ children }: { children: ReactNode }): ReactElement => <>{children}</>;
export const SignedIn = ClerkLoaded;
export const SignedOut = (): null => null;

export function useUser() {
  const u = useSyncExternalStore(subscribe, getUser, getUser);
  return { isLoaded: true, isSignedIn: true, user: u };
}
export function useAuth() {
  return {
    isLoaded: true,
    isSignedIn: true,
    userId: user.id,
    sessionId: 'sess_preview',
    getToken: async () => 'preview-token',
    signOut: noop,
  };
}
export function useClerk() {
  const u = useSyncExternalStore(subscribe, getUser, getUser);
  return { signOut: noop, user: u, session: { id: 'sess_preview' }, setActive: noop };
}
export function useSession() {
  return { isLoaded: true, isSignedIn: true, session: { id: 'sess_preview' } };
}
export function useOAuth() {
  return { startOAuthFlow: async () => ({ createdSessionId: null }) };
}
export function useSSO() {
  return { startSSOFlow: async () => ({ createdSessionId: null }) };
}
export function useSignInWithApple() {
  return { startAppleAuthenticationFlow: async () => ({ createdSessionId: null }) };
}
export function useSignIn() {
  return { isLoaded: true, signIn: { create: async () => ({}) }, setActive: noop };
}
export function useSignUp() {
  return { isLoaded: true, signUp: { create: async () => ({}) }, setActive: noop };
}
