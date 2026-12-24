import { cache } from 'react';
import { cookies } from 'next/headers';
import { createServerSupabaseClient, createAdminSupabaseClient } from '@/infrastructure/supabase/server';
import { hasSupabaseAuthCookie, verifyClaimsWithTimeout } from '@/infrastructure/supabase/auth-helpers';
import { UserProfile } from '@/domain/entities';
import { SubscriptionPlanTier, SubscriptionStatus } from '@/domain/enums';
import { env } from '@/config/env';
import { Database } from '@/types/database.types';

export interface CurrentUserSession {
  user: UserProfile;
  organizationName: string;
}

export function resolveEffectiveSubscriptionPlan(
  subData: { plan: string | null; status: string | null; expires_at: string | null } | null,
  nowMs: number = Date.now()
): SubscriptionPlanTier {
  if (!subData?.plan) {
    return SubscriptionPlanTier.FREE;
  }

  const isExpired =
    subData.status === SubscriptionStatus.EXPIRED ||
    Boolean(subData.expires_at && new Date(subData.expires_at).getTime() <= nowMs);

  return isExpired ? SubscriptionPlanTier.FREE : (subData.plan as SubscriptionPlanTier);
}

/**
 * Retrieves the current authenticated user profile and organization.
 * Falls back to demo session if Supabase environment variables are pending.
 */
export const getCurrentUserSession = cache(async function getCurrentUserSession(): Promise<CurrentUserSession | null> {
  const cookieStore = await cookies();
  const hasAuthCookie = hasSupabaseAuthCookie(cookieStore.getAll());

  if (hasAuthCookie && env.NEXT_PUBLIC_SUPABASE_URL && env.NEXT_PUBLIC_SUPABASE_ANON_KEY) {
    try {
      const supabase = await createServerSupabaseClient();
      const { userId, email, userMetadata } = await verifyClaimsWithTimeout(supabase, 4000);

      if (userId) {
        // Use admin client if available to ensure session resolution is never
        // blocked by client-side RLS policies or recursive triggers.
        const dbClient = env.SUPABASE_SERVICE_ROLE_KEY ? createAdminSupabaseClient() : supabase;
        const [{ data: profileData }, { data: subData }] = await Promise.all([
          dbClient
            .from('profiles')
            .select('*')
            .eq('id', userId)
            .single(),
          dbClient
            .from('subscriptions')
            .select('plan, status, expires_at')
            .eq('user_id', userId)
            .maybeSingle(),
        ]);

        const profile = profileData as (Database['public']['Tables']['profiles']['Row']) | null;
        const avatarUrlClaim = typeof userMetadata.avatar_url === 'string' ? userMetadata.avatar_url : null;
        const pictureClaim = typeof userMetadata.picture === 'string' ? userMetadata.picture : null;
        const fullNameClaim = typeof userMetadata.full_name === 'string' ? userMetadata.full_name : null;
        const nameClaim = typeof userMetadata.name === 'string' ? userMetadata.name : null;
        const fallbackAvatar = avatarUrlClaim || pictureClaim || null;
        const fallbackName = fullNameClaim || nameClaim || email?.split('@')[0] || 'Người dùng';
        const effectiveAvatar = profile?.avatar_url || fallbackAvatar;

        const userPlan = resolveEffectiveSubscriptionPlan(subData);

        if (profile) {
          // If avatar was missing in DB profile but exists in OAuth metadata, asynchronously persist it
          if (!profile.avatar_url && fallbackAvatar) {
            void supabase
              .from('profiles')
              .update({ avatar_url: fallbackAvatar })
              .eq('id', userId);
          }

          return {
            user: {
              id: profile.id,
              email: profile.email,
              fullName: profile.full_name || fallbackName,
              avatarUrl: effectiveAvatar,
              phone: profile.phone,
              isSystemAdmin: profile.is_system_admin ?? false,
              plan: userPlan,
              createdAt: new Date(profile.created_at),
              updatedAt: new Date(profile.updated_at),
            },
            organizationName: 'EventGo Agency',
          };
        } else {
          return {
            user: {
              id: userId,
              email: email || '',
              fullName: fallbackName,
              avatarUrl: fallbackAvatar,
              phone: null,
              isSystemAdmin: false,
              plan: userPlan,
              createdAt: new Date(),
              updatedAt: new Date(),
            },
            organizationName: 'EventGo Agency',
          };
        }
      }
    } catch {
      // Ignore and continue to dev check
    }
  }

  // Check for local development test session via cookie if in development mode
  if (process.env.NODE_ENV === 'development') {
    try {
      const devUserId = cookieStore.get('dev_user_id')?.value;
      if (devUserId) {
        const dbClient = env.SUPABASE_SERVICE_ROLE_KEY ? createAdminSupabaseClient() : null;
        if (dbClient) {
          const [{ data: profile }, { data: subData }] = await Promise.all([
            dbClient
              .from('profiles')
              .select('*')
              .eq('id', devUserId)
              .maybeSingle(),
            dbClient
              .from('subscriptions')
              .select('plan, status, expires_at')
              .eq('user_id', devUserId)
              .maybeSingle(),
          ]);

          if (profile) {
            return {
              user: {
                id: profile.id,
                email: profile.email,
                fullName: profile.full_name || 'Tung Nguyen (Dev)',
                avatarUrl: profile.avatar_url,
                phone: profile.phone,
                isSystemAdmin: profile.is_system_admin ?? false,
                plan: resolveEffectiveSubscriptionPlan(subData),
                createdAt: new Date(profile.created_at),
                updatedAt: new Date(profile.updated_at),
              },
              organizationName: 'EventGo Agency',
            };
          }
        }
      }
    } catch {
      // Ignore
    }
  }

  // No authenticated session
  return null;
});
