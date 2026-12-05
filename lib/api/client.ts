// lib/api/client.ts
// Thin fetch wrapper for the Gooswing REST API (https://web.gooswing.com).
//
// Two entry points:
//   • useGooswingApi()  — React hook; uses Clerk's useAuth().getToken() directly.
//   • getBoundApiCall() — non-hook; reads a token getter installed by <ApiClerkBridge>
//                          (analogous to the SupabaseClerkBridge pattern).

import { useCallback, useMemo } from 'react';
import Constants from 'expo-constants';
import { useAuth } from '@clerk/clerk-expo';

const extra =
  (Constants.expoConfig?.extra as Record<string, unknown> | undefined) ?? {};

const DEFAULT_BASE_URL = 'https://web.gooswing.com';

export const API_BASE_URL: string =
  (process.env.EXPO_PUBLIC_API_BASE_URL as string | undefined) ??
  (extra.EXPO_PUBLIC_API_BASE_URL as string | undefined) ??
  DEFAULT_BASE_URL;

export type TokenGetter = () => Promise<string | null>;

let tokenGetter: TokenGetter | null = null;

export function setGooswingApiTokenGetter(getter: TokenGetter | null): void {
  tokenGetter = getter;
}

export function hasGooswingApiTokenGetter(): boolean {
  return tokenGetter != null;
}

/**
 * Current Clerk session token from the getter <ApiClerkBridge> installs, or
 * null (signed out / bridge not mounted / error). Used by callers that need
 * the bearer outside apiCall(), e.g. the goswing-admin web routes and image
 * `headers` (lib/api/web.ts).
 */
export async function getGooswingApiToken(): Promise<string | null> {
  const getter = tokenGetter;
  if (!getter) return null;
  try {
    return (await getter()) ?? null;
  } catch {
    return null;
  }
}

export type ApiCallOptions = Readonly<{
  method?: 'GET' | 'POST' | 'PUT' | 'DELETE' | 'PATCH';
  query?: Record<string, string | number | boolean | undefined | null>;
  body?: unknown;
  headers?: Record<string, string>;
  signal?: AbortSignal;
}>;

type ApiErrorBody = Readonly<{
  error?: Readonly<{
    code?: string;
    message?: string;
    details?: unknown;
  }>;
}>;

export class ApiError extends Error {
  readonly code: string;
  readonly details: unknown;
  readonly status: number;

  constructor(code: string, message: string, details: unknown = null, status = 0) {
    super(message);
    this.name = 'ApiError';
    this.code = code;
    this.details = details;
    this.status = status;
  }
}

export type BoundApiCall = <T>(path: string, opts?: ApiCallOptions) => Promise<T>;

function buildUrl(path: string, query?: ApiCallOptions['query']): string {
  const base = API_BASE_URL.replace(/\/+$/, '');
  const cleanPath = path.startsWith('/') ? path : `/${path}`;

  if (!query) return `${base}${cleanPath}`;

  const params: string[] = [];
  for (const [k, v] of Object.entries(query)) {
    if (v === undefined || v === null) continue;
    params.push(`${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`);
  }
  if (params.length === 0) return `${base}${cleanPath}`;
  return `${base}${cleanPath}?${params.join('&')}`;
}

async function parseErrorBody(res: Response): Promise<ApiErrorBody | null> {
  try {
    return (await res.json()) as ApiErrorBody;
  } catch {
    return null;
  }
}

export async function apiCall<T>(
  getToken: TokenGetter,
  path: string,
  opts: ApiCallOptions = {},
): Promise<T> {
  const token = await getToken();
  if (!token) {
    throw new ApiError(
      'unauthenticated',
      'No Clerk session token available.',
      null,
      401,
    );
  }

  const url = buildUrl(path, opts.query);

  const isFormData = typeof FormData !== 'undefined' && opts.body instanceof FormData;

  const headers: Record<string, string> = {
    Accept: 'application/json',
    Authorization: `Bearer ${token}`,
    ...(opts.headers ?? {}),
  };
  // fetch sets the multipart boundary itself for FormData bodies.
  if (opts.body !== undefined && !isFormData) headers['Content-Type'] = 'application/json';

  const init: RequestInit = {
    method: opts.method ?? 'GET',
    headers,
    signal: opts.signal,
  };
  if (opts.body !== undefined) {
    init.body = isFormData ? (opts.body as FormData) : JSON.stringify(opts.body);
  }

  let res: Response;
  try {
    res = await fetch(url, init);
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    throw new ApiError('network_error', msg, null, 0);
  }

  if (!res.ok) {
    const body = await parseErrorBody(res);
    const errBlock = body?.error ?? {};
    throw new ApiError(
      typeof errBlock.code === 'string' ? errBlock.code : `http_${res.status}`,
      typeof errBlock.message === 'string'
        ? errBlock.message
        : res.statusText || 'Request failed',
      errBlock.details ?? null,
      res.status,
    );
  }

  if (res.status === 204) return undefined as unknown as T;

  return (await res.json()) as T;
}

export type ConditionalResult<T> =
  | Readonly<{ notModified: true }>
  | Readonly<{ notModified: false; data: T; etag: string | null }>;

/**
 * GET with `If-None-Match` (spec § A.5): `{ notModified: true }` on 304, else
 * the body and the new `ETag`. Used for lists the app polls (vote list).
 */
export async function apiGetConditional<T>(path: string, etag: string | null, opts: Pick<ApiCallOptions, 'query' | 'signal'> = {}): Promise<ConditionalResult<T>> {
  const getter = tokenGetter;
  const token = getter ? await getter() : null;
  if (!token) throw new ApiError('unauthenticated', 'No Clerk session token available.', null, 401);
  const headers: Record<string, string> = { Accept: 'application/json', Authorization: `Bearer ${token}` };
  if (etag) headers['If-None-Match'] = etag;
  let res: Response;
  try {
    res = await fetch(buildUrl(path, opts.query), { method: 'GET', headers, signal: opts.signal });
  } catch (e) {
    throw new ApiError('network_error', e instanceof Error ? e.message : String(e), null, 0);
  }
  if (res.status === 304) return { notModified: true };
  if (!res.ok) {
    const errBlock = (await parseErrorBody(res))?.error ?? {};
    throw new ApiError(
      typeof errBlock.code === 'string' ? errBlock.code : `http_${res.status}`,
      typeof errBlock.message === 'string' ? errBlock.message : res.statusText || 'Request failed',
      errBlock.details ?? null,
      res.status,
    );
  }
  return { notModified: false, data: (await res.json()) as T, etag: res.headers.get('ETag') };
}

export function makeBoundApiCall(getToken: TokenGetter): BoundApiCall {
  return <T>(path: string, opts?: ApiCallOptions) => apiCall<T>(getToken, path, opts);
}

/** Non-hook bound caller for use inside lib/supabase/*.ts (non-React modules). */
export function getBoundApiCall(): BoundApiCall {
  return async <T>(path: string, opts?: ApiCallOptions): Promise<T> => {
    const getter = tokenGetter;
    if (!getter) {
      throw new ApiError(
        'unauthenticated',
        'Gooswing API token getter is not initialized. Make sure <ApiClerkBridge> is mounted.',
        null,
        401,
      );
    }
    return apiCall<T>(getter, path, opts);
  };
}

/** React hook variant that pulls the token straight from Clerk. */
export function useGooswingApi(): BoundApiCall {
  const { isSignedIn, getToken } = useAuth();
  const tokenFn = useCallback<TokenGetter>(async () => {
    if (!isSignedIn) return null;
    return (await getToken()) ?? null;
  }, [isSignedIn, getToken]);
  return useMemo(() => makeBoundApiCall(tokenFn), [tokenFn]);
}
