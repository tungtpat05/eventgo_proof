import type { UserProfile } from '@/domain/entities';

export type HomeRedirectTarget = '/admin/dashboard' | '/dashboard' | null;

export function resolveHomeRedirectTarget(
  user: Pick<UserProfile, 'isSystemAdmin'> | null | undefined,
  viewMode?: string
): HomeRedirectTarget {
  if (!user) {
    return null;
  }

  if (user.isSystemAdmin && viewMode !== 'client') {
    return '/admin/dashboard';
  }

  return '/dashboard';
}
