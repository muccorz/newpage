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
        <header className="site-header">
          <div className="site-header-inner">
            <a href="/" className="site-title">
              个人收藏
            </a>
            <nav>
              <a href="/">首页</a>
              <a href="/admin">管理后台</a>
            </nav>
          </div>
        </header>
        {children}
      </body>
    </html>
  );
}
