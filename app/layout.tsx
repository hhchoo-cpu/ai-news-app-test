import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { ClerkProvider, Show, UserButton } from "@clerk/nextjs";
import localFont from "next/font/local";
import { Suspense } from "react";
import { SparkleIcon } from "./sparkle-icon";
import "./globals.css";

// Pretendard 가변 폰트(OFL-1.1)를 자체 호스팅한다. 외부 CDN을 쓰지 않는다(ui.md 2장).
const pretendard = localFont({
  src: "../node_modules/pretendard/dist/web/variable/woff2/PretendardVariable.woff2",
  variable: "--font-pretendard",
  display: "swap",
  weight: "45 920",
});

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "AI 뉴스 수집기",
  description: "해외 AI 뉴스를 한국어로 번역·요약해 보여주는 대시보드",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="ko"
      className={`${pretendard.variable} ${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="flex min-h-full flex-col bg-emerald-50/40 font-sans text-slate-900">
        <ClerkProvider signInUrl="/sign-in" signUpUrl="/sign-up">
          <header className="sticky top-0 z-10 border-b border-slate-200 bg-white/80 backdrop-blur">
            <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
              <span className="flex items-center gap-2.5">
                <span
                  aria-hidden
                  className="flex size-8 items-center justify-center rounded-lg bg-gradient-to-br from-emerald-600 to-green-700 text-white"
                >
                  <SparkleIcon className="size-4" />
                </span>
                <span className="text-lg font-semibold tracking-tight text-slate-900">
                  AI 뉴스 수집기
                </span>
              </span>
              {/* 요청 데이터를 읽으므로 cacheComponents 환경에서는 Suspense가 필요하다. */}
              <Suspense fallback={<div aria-hidden className="size-7 animate-pulse rounded-full bg-slate-200" />}>
                <Show when="signed-in">
                  <UserButton />
                </Show>
              </Suspense>
            </div>
          </header>
          {children}
          {/* 모든 화면 공통 푸터. 각 화면의 <main>이 flex-1이라 내용이 짧아도 맨 아래에 붙는다. */}
          <footer className="border-t border-slate-200 bg-white">
            <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
              <p className="break-keep text-sm text-slate-500">
                Copyright 2026 AI 뉴스 수집기. Powered by Claude.
              </p>
            </div>
          </footer>
        </ClerkProvider>
      </body>
    </html>
  );
}
