import { redirect } from 'next/navigation';
import { cookies } from 'next/headers';
import { getCurrentUserSession } from '@/application/use-cases/auth/get-current-user';
import { MarketingLandingView } from '@/features/marketing/components/marketing-landing-view';
import { resolveHomeRedirectTarget } from '@/features/marketing/lib/home-redirect';

export default async function HomePage() {
  const [session, cookieStore] = await Promise.all([
    getCurrentUserSession(),
    cookies(),
  ]);
  const viewMode = cookieStore.get('eventgo_view_mode')?.value;
  const target = resolveHomeRedirectTarget(session?.user ?? null, viewMode);

  if (target === '/admin/dashboard') {
    redirect('/admin/dashboard');
  }
  if (target === '/dashboard') {
    redirect('/dashboard');
  }

  return <MarketingLandingView />;
}
