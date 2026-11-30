import type { Metadata } from 'next';
import '@fontsource/noto-sans-sc/300.css';
import '@fontsource/noto-sans-sc/700.css';
import '@fontsource/noto-sans-sc/900.css';
import '@fontsource/noto-serif-sc/700.css';
import '@fontsource/noto-serif-sc/900.css';
import '@fontsource/zcool-qingke-huangyou/400.css';
import '@fontsource/zcool-kuaile/400.css';
import '@fontsource/ma-shan-zheng/400.css';
import '@fontsource/jetbrains-mono/700.css';
import './globals.css';

export const metadata: Metadata = {
  title: '上海商帅 · 4分钟电影级纯代码概念短片',
  description:
    '《上海商帅》240秒24幕纯代码WebGL2电影级概念短片：上善若水 · 成人成己 · 智启全球。',
  openGraph: {
    title: '上海商帅 · 4分钟电影级纯代码概念短片',
    description:
      '《上海商帅》240秒24幕纯代码WebGL2电影级概念短片：上善若水 · 成人成己 · 智启全球。',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: '上海商帅 · 4分钟电影级纯代码概念短片',
    description:
      '《上海商帅》240秒24幕纯代码WebGL2电影级概念短片：上善若水 · 成人成己 · 智启全球。',
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="zh-CN">
      <body
        className="bg-[#07090d] text-[#f5f3ee] antialiased overflow-hidden select-none"
        suppressHydrationWarning
      >
        {children}
      </body>
    </html>
  );
}
