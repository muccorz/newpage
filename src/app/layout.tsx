import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "个人收藏记录",
  description: "个人用动画、电影、书籍、游戏、音乐收藏记录"
};

export default function RootLayout({
  children
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="zh-CN">
      <body>
        <header className="border-b border-stone-200 bg-white/80 backdrop-blur">
          <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-4">
            <a href="/" className="text-lg font-semibold">
              个人收藏
            </a>
            <nav className="flex gap-4 text-sm text-stone-600">
              <a href="/" className="hover:text-stone-950">
                首页
              </a>
              <a href="/admin" className="hover:text-stone-950">
                管理后台
              </a>
            </nav>
          </div>
        </header>
        {children}
      </body>
    </html>
  );
}
