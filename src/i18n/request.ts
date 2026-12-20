import { getRequestConfig } from 'next-intl/server';
import { cookies } from 'next/headers';
import { defaultLocale, isValidLocale, type Locale } from './config';

export const ALL_MESSAGE_NAMESPACES = [
  'common',
  'auth',
  'roles',
  'campaigns',
  'operations',
  'locations',
  'billing',
  'reports',
  'admin',
  'errors',
  'marketing',
] as const;

export type MessageNamespace = (typeof ALL_MESSAGE_NAMESPACES)[number];

const VALID_NAMESPACES = new Set<string>(ALL_MESSAGE_NAMESPACES);

async function loadNamespaceMessages(
  locale: Locale,
  namespace: MessageNamespace
): Promise<unknown> {
  return (await import(`../../messages/${locale}/${namespace}.json`)).default;
}

export async function getMessagesForNamespaces(
  locale: string,
  namespaces: readonly MessageNamespace[]
): Promise<Record<string, unknown>> {
  const safeLocale: Locale = isValidLocale(locale) ? locale : defaultLocale;
  const uniqueNamespaces = Array.from(
    new Set(namespaces.filter((ns) => VALID_NAMESPACES.has(ns)))
  );

  const entries = await Promise.all(
    uniqueNamespaces.map(
      async (ns) => [ns, await loadNamespaceMessages(safeLocale, ns)] as const
    )
  );

  return Object.fromEntries(entries);
}

export default getRequestConfig(async () => {
  const cookieStore = await cookies();
  const rawLocale = cookieStore.get('NEXT_LOCALE')?.value || '';
  const locale = isValidLocale(rawLocale) ? rawLocale : defaultLocale;

  return {
    locale,
    messages: await getMessagesForNamespaces(locale, ALL_MESSAGE_NAMESPACES),
  };
});
