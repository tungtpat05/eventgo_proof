export type InviteViewState =
  | 'recoverable_error'
  | 'accept_invite'
  | 'email_mismatch'
  | 'unauthenticated';

export interface InviteSearchParamsInput {
  email?: string;
  type?: string;
  campaignId?: string;
  role?: string;
}

export function resolveInviteViewState(params: {
  hasAuthCookie: boolean;
  claims: { userId: string | null; email: string | null; authFailedRecoverably: boolean } | null;
  normalizedTargetEmail: string;
  hasCampaignLookupError?: boolean;
}): InviteViewState {
  if (params.claims?.authFailedRecoverably || params.hasCampaignLookupError) {
    return 'recoverable_error';
  }

  const currentUserId = params.claims?.userId ?? null;
  const currentEmail = params.claims?.email?.toLowerCase() ?? null;

  if (params.hasAuthCookie && currentUserId && currentEmail) {
    if (params.normalizedTargetEmail && currentEmail === params.normalizedTargetEmail) {
      return 'accept_invite';
    }
    if (params.normalizedTargetEmail && currentEmail !== params.normalizedTargetEmail) {
      return 'email_mismatch';
    }
  }

  return 'unauthenticated';
}

export function buildInviteRetryHref(searchParams: InviteSearchParamsInput): string {
  const query = new URLSearchParams();
  if (searchParams.email) query.set('email', searchParams.email);
  if (searchParams.type) query.set('type', searchParams.type);
  if (searchParams.campaignId) query.set('campaignId', searchParams.campaignId);
  if (searchParams.role) query.set('role', searchParams.role);
  const qs = query.toString();
  return qs ? `/auth/invite?${qs}` : '/auth/invite';
}
