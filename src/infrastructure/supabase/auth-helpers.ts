import { isAuthRetryableFetchError } from '@supabase/supabase-js';

const SUPABASE_AUTH_COOKIE_PATTERN = /^sb-.*-auth-token(\.\d+)?$/;
const DEFAULT_AUTH_TIMEOUT_MS = 4000;
const TIMEOUT_SENTINEL = Symbol('auth-verification-timeout');

export interface VerifiedClaimsResult {
  userId: string | null;
  email: string | null;
  userMetadata: Record<string, unknown>;
  authFailedRecoverably: boolean;
}

interface AuthErrorLike {
  name?: string;
  message?: string;
  status?: number;
}

interface ClaimsPayloadLike {
  sub?: string;
  email?: string;
  user_metadata?: Record<string, unknown>;
}

interface GetClaimsResponseLike {
  data: { claims: ClaimsPayloadLike } | null;
  error: AuthErrorLike | null;
}

interface GetUserResponseLike {
  data: {
    user: {
      id: string;
      email?: string | null;
      user_metadata?: Record<string, unknown>;
    } | null;
  };
  error: AuthErrorLike | null;
}

/**
 * Minimal structural Supabase auth client interface compatible with both
 * untyped `createServerClient` and typed `createServerClient<Database>`.
 */
export interface SupabaseAuthClient {
  auth: {
    getClaims?: () => Promise<GetClaimsResponseLike>;
    getUser: () => Promise<GetUserResponseLike>;
  };
}

type AuthCallOutcome =
  | { kind: 'ok'; result: VerifiedClaimsResult }
  | { kind: 'error'; error: unknown };

function emptyResult(authFailedRecoverably: boolean): VerifiedClaimsResult {
  return {
    userId: null,
    email: null,
    userMetadata: {},
    authFailedRecoverably,
  };
}

function isRetryableAuthError(error: unknown): boolean {
  if (isAuthRetryableFetchError(error)) {
    return true;
  }
  return (
    typeof error === 'object' &&
    error !== null &&
    (error as { name?: unknown }).name === 'AuthRetryableFetchError'
  );
}

export function hasSupabaseAuthCookie(cookies: ReadonlyArray<{ name: string }>): boolean {
  return cookies.some((cookie) => SUPABASE_AUTH_COOKIE_PATTERN.test(cookie.name));
}

export function clearSupabaseAuthCookies(
  cookies: ReadonlyArray<{ name: string }>,
  removeCookie: (name: string) => void
): void {
  for (const cookie of cookies) {
    if (SUPABASE_AUTH_COOKIE_PATTERN.test(cookie.name)) {
      removeCookie(cookie.name);
    }
  }
}

export function isPublicBypassRoute(pathname: string): boolean {
  return (
    pathname === '/' ||
    pathname === '/login' ||
    pathname === '/manifest.webmanifest' ||
    pathname === '/sw.js' ||
    pathname.startsWith('/~offline') ||
    pathname.startsWith('/auth/callback') ||
    pathname === '/auth/invite' ||
    pathname.startsWith('/auth/invite/') ||
    pathname === '/api/webhooks/payos' ||
    pathname.startsWith('/api/webhooks/payos/') ||
    pathname.startsWith('/api/dev-login')
  );
}

async function resolveClaimsFromClient(supabase: SupabaseAuthClient): Promise<VerifiedClaimsResult> {
  if (typeof supabase.auth.getClaims === 'function') {
    const { data, error } = await supabase.auth.getClaims();
    if (error) {
      return emptyResult(isRetryableAuthError(error));
    }
    const claims = data?.claims;
    if (!claims?.sub) {
      return emptyResult(false);
    }
    return {
      userId: claims.sub,
      email: claims.email ?? null,
      userMetadata: claims.user_metadata ?? {},
      authFailedRecoverably: false,
    };
  }

  const { data, error } = await supabase.auth.getUser();
  if (error) {
    return emptyResult(isRetryableAuthError(error));
  }
  const user = data?.user;
  if (!user?.id) {
    return emptyResult(false);
  }
  return {
    userId: user.id,
    email: user.email ?? null,
    userMetadata: user.user_metadata ?? {},
    authFailedRecoverably: false,
  };
}

export async function verifyClaimsWithTimeout(
  supabase: SupabaseAuthClient,
  timeoutMs: number = DEFAULT_AUTH_TIMEOUT_MS
): Promise<VerifiedClaimsResult> {
  let timer: ReturnType<typeof setTimeout> | undefined;

  const authOutcomePromise: Promise<AuthCallOutcome> = resolveClaimsFromClient(supabase).then(
    (result): AuthCallOutcome => ({ kind: 'ok', result }),
    (error): AuthCallOutcome => ({ kind: 'error', error })
  );

  const timeoutPromise = new Promise<typeof TIMEOUT_SENTINEL>((resolve) => {
    timer = setTimeout(() => resolve(TIMEOUT_SENTINEL), timeoutMs);
  });

  try {
    const outcome = await Promise.race([authOutcomePromise, timeoutPromise]);
    if (outcome === TIMEOUT_SENTINEL) {
      return emptyResult(true);
    }
    if (outcome.kind === 'ok') {
      return outcome.result;
    }
    if (isRetryableAuthError(outcome.error)) {
      return emptyResult(true);
    }
    throw outcome.error;
  } finally {
    if (timer !== undefined) {
      clearTimeout(timer);
    }
  }
}
