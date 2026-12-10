import type { Metadata, Viewport } from 'next';
import 'katex/dist/katex.min.css';
import './globals.css';
import { ArenaProvider } from '@/components/providers/ArenaProvider';
import { TopFocusBar } from '@/components/layout/TopFocusBar';
import { MobileBottomNav } from '@/components/layout/MobileBottomNav';

export const metadata: Metadata = {
  title: 'ExamForge Arena — Đấu Trường Ôn Thi Cuối Kì Đại Học',
  description:
    'Hệ thống ôn thi đại học tốc độ cao phong cách Quizizz với AI Đa phương thức, KaTeX chuẩn xác và đồng bộ đám mây.',
  manifest: '/manifest.json',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'black-translucent',
    title: 'ExamForge',
  },
};

export const viewport: Viewport = {
  themeColor: '#0B1020',
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="vi" className="dark">
      <body className="bg-arena-canvas font-sans text-slate-100 antialiased">
        <ArenaProvider>
          <TopFocusBar />
          <main className="mx-auto w-full max-w-7xl px-3 py-5 pb-24 sm:px-5 md:py-6 md:pb-8">
            {children}
          </main>
          <MobileBottomNav />
        </ArenaProvider>
      </body>
    </html>
  );
}
