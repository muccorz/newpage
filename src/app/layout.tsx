import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "连接我们的，是病",
  description: "个人用动画、电影、书籍、游戏、音乐收藏记录"
};

const themeScript = `(()=>{try{const s=localStorage.getItem("collection-theme");const t=s==="light"||s==="night"?s:matchMedia("(prefers-color-scheme: dark)").matches?"night":"light";document.documentElement.dataset.theme=t}catch{}})()`;

export default function RootLayout({
  children
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="zh-CN" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
