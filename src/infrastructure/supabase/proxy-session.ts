import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';
import { env } from '@/config/env';
import {
  clearSupabaseAuthCookies,
  hasSupabaseAuthCookie,
  isPublicBypassRoute,
  verifyClaimsWithTimeout,
} from '@/infrastructure/supabase/auth-helpers';

const AUTH_VERIFICATION_TIMEOUT_MS = 4000;

export async function updateSession(request: NextRequest) {
  let response = NextResponse.next({ request });
  const pathname = request.nextUrl.pathname;

  // M2M payment webhooks authenticate via gateway HMAC signature, never browser sessions
  if (pathname === '/api/webhooks/payos' || pathname.startsWith('/api/webhooks/payos/')) {
    return response;
  }

  const url = env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!url || !anonKey) {
    if (!pathname.startsWith('/login')) {
      return NextResponse.redirect(new URL('/login?error=Supabase chưa được cấu hình.', request.url));
    }
    return response;
  }

  const isPublicRoute = isPublicBypassRoute(pathname);
  const allCookies = request.cookies.getAll();
  const hasAuthCookie = hasSupabaseAuthCookie(allCookies);
  const isDevSession =
    process.env.NODE_ENV === 'development' && Boolean(request.cookies.get('dev_user_id')?.value);

  // Fast-path: public routes without auth cookies never touch Supabase
  if (isPublicRoute && !hasAuthCookie) {
    return response;
  }

  // Fast-path: protected routes without auth cookies or dev session redirect immediately
  if (!isPublicRoute && !hasAuthCookie && !isDevSession) {
    return NextResponse.redirect(new URL('/login', request.url));
  }

  // Dev session without Supabase cookies skips remote/JWKS verification
  if (!hasAuthCookie) {
    return response;
  }

  const supabase = createServerClient(url, anonKey, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
      },
    },
  });

  const { userId } = await verifyClaimsWithTimeout(
    supabase,
    AUTH_VERIFICATION_TIMEOUT_MS
  );

  // Clear expired, unverified, or corrupted auth cookies on the latest response object after setAll may have recreated it
  if (!userId) {
    clearSupabaseAuthCookies(allCookies, (name) => response.cookies.delete(name));
  }

  if (!userId && !isPublicRoute && !isDevSession) {
    const redirectResponse = NextResponse.redirect(new URL('/login', request.url));
    clearSupabaseAuthCookies(allCookies, (name) => redirectResponse.cookies.delete(name));
    return redirectResponse;
  }

  if (userId && pathname === '/login') {
    const { data: profile } = await supabase
      .from('profiles')
      .select('is_system_admin')
      .eq('id', userId)
      .maybeSingle();

    if (profile?.is_system_admin) {
      return NextResponse.redirect(new URL('/admin/dashboard', request.url));
    }
    return NextResponse.redirect(new URL('/dashboard', request.url));
  }

  // Protect /admin routes: only users with is_system_admin = true can enter
  if (userId && pathname.startsWith('/admin')) {
    const { data: profile } = await supabase
      .from('profiles')
      .select('is_system_admin')
      .eq('id', userId)
      .maybeSingle();

    if (!profile?.is_system_admin) {
      return NextResponse.redirect(
        new URL('/campaigns/managed?error=Truy cập bị từ chối: Yêu cầu quyền Quản trị viên hệ thống.', request.url)
      );
    }
  }

  return response;
}

