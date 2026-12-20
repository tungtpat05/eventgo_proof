import type { Metadata, Viewport } from 'next';
import { Inter, Geist_Mono } from 'next/font/google';
import { NextIntlClientProvider } from 'next-intl';
import { getLocale } from 'next-intl/server';
import { getMessagesForNamespaces } from '@/i18n/request';
import { ServiceWorkerRegister } from '@/components/shared/service-worker-register';
import './globals.css';

const interSans = Inter({
  variable: '--font-inter-sans',
  subsets: ['latin', 'vietnamese'],
  weight: ['400', '500', '600', '700'],
});

const geistMono = Geist_Mono({
  variable: '--font-geist-mono',
  subsets: ['latin'],
});

export const viewport: Viewport = {
  themeColor: '#18181b',
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  viewportFit: 'cover',
};

export const metadata: Metadata = {
  title: {
    template: '%s | EventGo Proof',
    default: 'EventGo Proof — Nền tảng Nghiệm thu Gian hàng Sự kiện',
  },
  description:
    'Nền tảng B2B SaaS quản lý chiến dịch kích hoạt thương hiệu, giám sát gian hàng (booth) và kiểm soát tuân thủ bằng chứng hiện trường chuyên nghiệp.',
  icons: {
    icon: '/icon.svg',
    apple: '/icons/apple-touch-icon.png',
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: 'default',
    title: 'EventGo Proof',
  },
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const locale = await getLocale();
  const messages = await getMessagesForNamespaces(locale, ['common', 'errors']);

  return (
    <html
      lang={locale}
      className={`${interSans.variable} ${geistMono.variable} h-full antialiased font-sans`}
    >
      <body
        className="min-h-full flex flex-col font-sans text-[#18181b] bg-[#f4f4f6]"
        suppressHydrationWarning
      >
        <ServiceWorkerRegister />
        <NextIntlClientProvider locale={locale} messages={messages}>
          {children}
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
