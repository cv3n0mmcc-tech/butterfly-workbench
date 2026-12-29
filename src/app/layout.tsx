import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "蝶语工作台 · 蝴蝶标本小红书 AI 内容运营平台",
  description:
    "面向蝴蝶标本类目的极简小红书 AI 工作平台：支持参考帖截图仿写与在线编辑、每日跨行业产品卖货逻辑拆解（自定义问题库）及 AI 灵感共创对话。",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="zh-CN">
      <body>{children}</body>
    </html>
  );
}
