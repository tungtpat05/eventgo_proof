import { NextRequest, NextResponse } from 'next/server';
import { createServerClient } from '@supabase/ssr';
import { createAdminSupabaseClient } from '@/infrastructure/supabase/server';
import { env } from '@/config/env';

export async function GET(request: NextRequest) {
  if (process.env.NODE_ENV !== 'development') {
    return NextResponse.json({ error: 'Only available in development mode' }, { status: 403 });
  }

  const { searchParams } = new URL(request.url);
  const userId = searchParams.get('userId') || 'a3f3cad5-0eaf-452f-a006-264bb4732562';
  const redirectUrl = searchParams.get('redirect') || '/dashboard';

  const response = NextResponse.redirect(new URL(redirectUrl, request.url));
  response.cookies.set('dev_user_id', userId, {
    path: '/',
    httpOnly: true,
    sameSite: 'lax',
    maxAge: 60 * 60 * 24 * 7, // 7 days
  });

  // Thiết lập session Supabase thực thụ thông qua verifyOtp để auth.uid() hợp lệ với RLS
  try {
    const admin = createAdminSupabaseClient();
    const { data: profile } = await admin
      .from('profiles')
      .select('email')
      .eq('id', userId)
      .maybeSingle();

    if (profile?.email) {
      const { data: link } = await admin.auth.admin.generateLink({
        type: 'magiclink',
        email: profile.email,
      });

      if (link?.properties?.hashed_token) {
        const ssrClient = createServerClient(
          env.NEXT_PUBLIC_SUPABASE_URL,
          env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
          {
            cookies: {
              getAll() {
                return request.cookies.getAll();
              },
              setAll(cookiesToSet) {
                cookiesToSet.forEach(({ name, value, options }) =>
                  response.cookies.set(name, value, options)
                );
              },
            },
          }
        );

        await ssrClient.auth.verifyOtp({
          token_hash: link.properties.hashed_token,
          type: 'magiclink',
        });
      }
    }
  } catch (err) {
    console.error('Dev-login real session error:', err);
  }

  return response;
}
