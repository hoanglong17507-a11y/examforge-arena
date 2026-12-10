import type { Metadata, Viewport } from 'next';
import 'katex/dist/katex.min.css';
import './globals.css';
import { ArenaProvider } from '@/components/providers/ArenaProvider';
import { AppShell } from '@/components/layout/AppShell';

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
  themeColor: '#FFFDF7',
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
    <html lang="vi">
      <body className="bg-arena-canvas font-sans text-[#18181B] antialiased">
        <ArenaProvider>
          <AppShell>{children}</AppShell>
        </ArenaProvider>
      </body>
    </html>
  );
}
