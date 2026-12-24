import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { AuthInvalidJwtError, AuthRetryableFetchError, type SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '../src/types/database.types';
import {
  hasSupabaseAuthCookie,
  clearSupabaseAuthCookies,
  isPublicBypassRoute,
  verifyClaimsWithTimeout,
  type SupabaseAuthClient,
} from '../src/infrastructure/supabase/auth-helpers';

// Compile-time check ensuring both untyped and typed Supabase clients are assignable without casts.
function assertClientAssignability(
  untypedClient: SupabaseClient,
  typedClient: SupabaseClient<Database>
): [SupabaseAuthClient, SupabaseAuthClient] {
  return [untypedClient, typedClient];
}
void assertClientAssignability;

test('hasSupabaseAuthCookie detects chunked and non-chunked sb auth cookies', () => {
  assert.equal(hasSupabaseAuthCookie([{ name: 'NEXT_LOCALE' }]), false);
  assert.equal(
    hasSupabaseAuthCookie([{ name: 'sb-brgfdcmkxkwaiatryeix-auth-token.0' }]),
    true
  );
  assert.equal(
    hasSupabaseAuthCookie([{ name: 'sb-xyz-auth-token' }]),
    true
  );
  assert.equal(
    hasSupabaseAuthCookie([{ name: 'sb-xyz-auth-token-code-verifier' }]),
    false
  );
});

test('clearSupabaseAuthCookies removes all sb-*-auth-token cookies', () => {
  const removed: string[] = [];
  clearSupabaseAuthCookies(
    [
      { name: 'NEXT_LOCALE' },
      { name: 'sb-proj-auth-token.0' },
      { name: 'sb-proj-auth-token.1' },
      { name: 'sb-proj-auth-token-code-verifier' },
    ],
    (name) => removed.push(name)
  );
  assert.deepEqual(removed, ['sb-proj-auth-token.0', 'sb-proj-auth-token.1']);
});

test('isPublicBypassRoute matches static/public routes accurately', () => {
  assert.equal(isPublicBypassRoute('/'), true);
  assert.equal(isPublicBypassRoute('/login'), true);
  assert.equal(isPublicBypassRoute('/manifest.webmanifest'), true);
  assert.equal(isPublicBypassRoute('/sw.js'), true);
  assert.equal(isPublicBypassRoute('/~offline'), true);
  assert.equal(isPublicBypassRoute('/auth/callback'), true);
  assert.equal(isPublicBypassRoute('/auth/invite'), true);
  assert.equal(isPublicBypassRoute('/auth/invite/accept'), true);
  assert.equal(isPublicBypassRoute('/auth/invite-extra'), false);
  assert.equal(isPublicBypassRoute('/api/webhooks/payos'), true);
  assert.equal(isPublicBypassRoute('/api/webhooks/payos/verify'), true);
  assert.equal(isPublicBypassRoute('/api/webhooks/payos-fake'), false);
  assert.equal(isPublicBypassRoute('/api/dev-login'), true);
  assert.equal(isPublicBypassRoute('/login-extra'), false);
  assert.equal(isPublicBypassRoute('/dashboard'), false);
  assert.equal(isPublicBypassRoute('/admin/dashboard'), false);
});

test('verifyClaimsWithTimeout returns claims from getClaims on valid session', async () => {
  let getUserCalled = false;
  const client: SupabaseAuthClient = {
    auth: {
      getClaims: async () => ({
        data: {
          claims: {
            sub: 'user-123',
            email: 'owner@example.com',
            user_metadata: { full_name: 'Owner Test' },
          },
        },
        error: null,
      }),
      getUser: async () => {
        getUserCalled = true;
        return { data: { user: null }, error: null };
      },
    },
  };

  const result = await verifyClaimsWithTimeout(client, 500);

  assert.deepEqual(result, {
    userId: 'user-123',
    email: 'owner@example.com',
    userMetadata: { full_name: 'Owner Test' },
    authFailedRecoverably: false,
  });
  assert.equal(getUserCalled, false);
});

test('verifyClaimsWithTimeout returns authFailedRecoverably when getClaims times out', async () => {
  let rejectLate: ((err: Error) => void) | undefined;
  const client: SupabaseAuthClient = {
    auth: {
      getClaims: () =>
        new Promise((_resolve, reject) => {
          rejectLate = reject;
        }),
      getUser: async () => ({ data: { user: null }, error: null }),
    },
  };

  const startedAt = Date.now();
  const result = await verifyClaimsWithTimeout(client, 30);
  const elapsedMs = Date.now() - startedAt;

  // Reject after timeout to verify no unhandledPromiseRejection escapes
  rejectLate?.(new Error('late failure after timeout'));
  await new Promise((resolve) => setTimeout(resolve, 10));

  assert.ok(elapsedMs < 300, `Expected quick timeout recovery, took ${elapsedMs}ms`);
  assert.deepEqual(result, {
    userId: null,
    email: null,
    userMetadata: {},
    authFailedRecoverably: true,
  });
});

test('verifyClaimsWithTimeout marks AuthRetryableFetchError return value as recoverable failure', async () => {
  const client: SupabaseAuthClient = {
    auth: {
      getClaims: async () => ({
        data: null,
        error: new AuthRetryableFetchError('fetch failed', 0),
      }),
      getUser: async () => ({ data: { user: null }, error: null }),
    },
  };

  const result = await verifyClaimsWithTimeout(client, 500);

  assert.deepEqual(result, {
    userId: null,
    email: null,
    userMetadata: {},
    authFailedRecoverably: true,
  });
});

test('verifyClaimsWithTimeout marks thrown AuthRetryableFetchError as recoverable failure', async () => {
  const client: SupabaseAuthClient = {
    auth: {
      getClaims: async () => {
        throw new AuthRetryableFetchError('network timeout', 504);
      },
      getUser: async () => ({ data: { user: null }, error: null }),
    },
  };

  const result = await verifyClaimsWithTimeout(client, 500);

  assert.deepEqual(result, {
    userId: null,
    email: null,
    userMetadata: {},
    authFailedRecoverably: true,
  });
});

test('verifyClaimsWithTimeout does not flag non-retryable auth error as recoverable', async () => {
  const client: SupabaseAuthClient = {
    auth: {
      getClaims: async () => ({
        data: null,
        error: new AuthInvalidJwtError('invalid signature'),
      }),
      getUser: async () => ({ data: { user: null }, error: null }),
    },
  };

  const result = await verifyClaimsWithTimeout(client, 500);

  assert.deepEqual(result, {
    userId: null,
    email: null,
    userMetadata: {},
    authFailedRecoverably: false,
  });
});

test('verifyClaimsWithTimeout rethrows unexpected non-retryable errors', async () => {
  const client: SupabaseAuthClient = {
    auth: {
      getClaims: async () => {
        throw new Error('unexpected runtime failure');
      },
      getUser: async () => ({ data: { user: null }, error: null }),
    },
  };

  await assert.rejects(() => verifyClaimsWithTimeout(client, 500), /unexpected runtime failure/);
});

test('verifyClaimsWithTimeout falls back to getUser when getClaims is unavailable', async () => {
  const client: SupabaseAuthClient = {
    auth: {
      getUser: async () => ({
        data: {
          user: {
            id: 'fallback-user-1',
            email: 'fallback@example.com',
            user_metadata: { name: 'Fallback User' },
          },
        },
        error: null,
      }),
    },
  };

  const result = await verifyClaimsWithTimeout(client, 500);

  assert.deepEqual(result, {
    userId: 'fallback-user-1',
    email: 'fallback@example.com',
    userMetadata: { name: 'Fallback User' },
    authFailedRecoverably: false,
  });
});

test('verifyClaimsWithTimeout marks recoverable failure from getUser fallback', async () => {
  const client: SupabaseAuthClient = {
    auth: {
      getUser: async () => ({
        data: { user: null },
        error: new AuthRetryableFetchError('upstream unreachable', 503),
      }),
    },
  };

  const result = await verifyClaimsWithTimeout(client, 500);

  assert.deepEqual(result, {
    userId: null,
    email: null,
    userMetadata: {},
    authFailedRecoverably: true,
  });
});

test('updateSession clears stale or corrupted auth cookies whenever verification returns no userId', async () => {
  const { NextRequest } = await import('next/server');
  const prevUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const prevAnon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://example.supabase.co';
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'anon-test-key';

  try {
    const { updateSession } = await import('../src/infrastructure/supabase/proxy-session');

    const publicReq = new NextRequest('http://localhost:3000/', {
      headers: { cookie: 'sb-example-auth-token.0=corrupt_stale_jwt_value; NEXT_LOCALE=vi' },
    });
    const publicRes = await updateSession(publicReq);
    assert.equal(publicRes.status, 200);
    assert.equal(
      publicRes.cookies.get('sb-example-auth-token.0')?.value,
      '',
      'Public route must expire invalid sb auth cookie via Set-Cookie'
    );
    assert.ok(
      publicRes.headers.get('set-cookie')?.includes('sb-example-auth-token.0=;'),
      'Set-Cookie header must clear sb-example-auth-token.0 on public route'
    );

    const protectedReq = new NextRequest('http://localhost:3000/dashboard', {
      headers: { cookie: 'sb-example-auth-token.0=corrupt_stale_jwt_value' },
    });
    const protectedRes = await updateSession(protectedReq);
    assert.equal(protectedRes.status, 307);
    assert.equal(protectedRes.headers.get('location'), 'http://localhost:3000/login');
    assert.ok(
      protectedRes.headers.get('set-cookie')?.includes('sb-example-auth-token.0=;'),
      'Redirect to /login must also clear corrupt sb-example-auth-token.0 cookie'
    );
  } finally {
    if (prevUrl === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    else process.env.NEXT_PUBLIC_SUPABASE_URL = prevUrl;
    if (prevAnon === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    else process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = prevAnon;
  }
});

test('updateSession bypasses PayOS webhook without redirect or cookie mutation even when Supabase env is missing or auth cookie exists', async () => {
  const { NextRequest } = await import('next/server');
  const { env } = await import('../src/config/env');
  const { updateSession } = await import('../src/infrastructure/supabase/proxy-session');

  const prevUrl = env.NEXT_PUBLIC_SUPABASE_URL;
  const prevAnon = env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  try {
    env.NEXT_PUBLIC_SUPABASE_URL = 'https://example.supabase.co';
    env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'anon-test-key';

    const webhookWithCookie = new NextRequest('http://localhost:3000/api/webhooks/payos', {
      method: 'POST',
      headers: { cookie: 'sb-demo-auth-token=stale' },
    });
    const resWithCookie = await updateSession(webhookWithCookie);
    assert.equal(resWithCookie.status, 200);
    assert.equal(resWithCookie.headers.get('location'), null);
    assert.equal(resWithCookie.headers.get('set-cookie'), null);

    env.NEXT_PUBLIC_SUPABASE_URL = '';
    env.NEXT_PUBLIC_SUPABASE_ANON_KEY = '';

    const webhookWithoutEnv = new NextRequest('http://localhost:3000/api/webhooks/payos/verify', {
      method: 'POST',
    });
    const resWithoutEnv = await updateSession(webhookWithoutEnv);
    assert.equal(resWithoutEnv.status, 200);
    assert.equal(resWithoutEnv.headers.get('location'), null);
  } finally {
    env.NEXT_PUBLIC_SUPABASE_URL = prevUrl;
    env.NEXT_PUBLIC_SUPABASE_ANON_KEY = prevAnon;
  }
});

test('updateSession allows unauthenticated /auth/invite access and preserves claims verification for cookie-bearing invite requests', async () => {
  const { NextRequest } = await import('next/server');
  const { env } = await import('../src/config/env');
  const { updateSession } = await import('../src/infrastructure/supabase/proxy-session');

  const prevUrl = env.NEXT_PUBLIC_SUPABASE_URL;
  const prevAnon = env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  try {
    env.NEXT_PUBLIC_SUPABASE_URL = 'https://example.supabase.co';
    env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'anon-test-key';

    const unauthInviteReq = new NextRequest(
      'http://localhost:3000/auth/invite?email=a@b.com&type=campaign'
    );
    const unauthInviteRes = await updateSession(unauthInviteReq);
    assert.equal(unauthInviteRes.status, 200);
    assert.equal(unauthInviteRes.headers.get('location'), null);

    const staleCookieInviteReq = new NextRequest(
      'http://localhost:3000/auth/invite?email=a@b.com&type=campaign',
      {
        headers: { cookie: 'sb-example-auth-token.0=corrupt_stale_jwt_value' },
      }
    );
    const staleCookieInviteRes = await updateSession(staleCookieInviteReq);
    assert.equal(staleCookieInviteRes.status, 200);
    assert.equal(staleCookieInviteRes.headers.get('location'), null);
    assert.ok(
      staleCookieInviteRes.headers.get('set-cookie')?.includes('sb-example-auth-token.0=;'),
      'Public /auth/invite with stale cookie should still run cookie/claims verification and clear invalid auth cookie'
    );
  } finally {
    env.NEXT_PUBLIC_SUPABASE_URL = prevUrl;
    env.NEXT_PUBLIC_SUPABASE_ANON_KEY = prevAnon;
  }
});

test('proxy-session delegates to verifyClaimsWithTimeout and auth-helpers calls getClaims', () => {
  const proxyContent = fs.readFileSync(
    path.resolve(process.cwd(), 'src/infrastructure/supabase/proxy-session.ts'),
    'utf8'
  );
  const helpersContent = fs.readFileSync(
    path.resolve(process.cwd(), 'src/infrastructure/supabase/auth-helpers.ts'),
    'utf8'
  );

  assert.ok(
    proxyContent.includes('hasSupabaseAuthCookie'),
    'proxy-session must short-circuit when no auth cookie exists'
  );
  assert.ok(
    proxyContent.includes('isPublicBypassRoute'),
    'proxy-session must reuse isPublicBypassRoute'
  );
  assert.ok(
    proxyContent.includes('verifyClaimsWithTimeout'),
    'proxy-session must verify auth via verifyClaimsWithTimeout'
  );
  assert.ok(
    proxyContent.includes('clearSupabaseAuthCookies'),
    'proxy-session must clear corrupted auth cookies on recoverable failure'
  );
  assert.ok(
    helpersContent.includes('getClaims'),
    'auth-helpers must verify JWT locally with getClaims'
  );
});
