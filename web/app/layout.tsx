import type { Metadata } from "next";
import { Inter, JetBrains_Mono, Noto_Sans_TC, Noto_Serif_TC } from "next/font/google";
import Link from "next/link";
import { SiteHeader } from "@/components/SiteHeader";
import { CONTACT_LABEL, CONTACT_URL, SOURCE_URL, footer } from "@/lib/legal";
import { motionCssVars } from "@/lib/motion";
import "./globals.css";

const body = Noto_Sans_TC({ subsets: ["latin"], weight: ["400", "500", "700"], variable: "--font-body", display: "swap" });
// 標題與印章用；中文字會依頁面用到的字分段下載
const serif = Noto_Serif_TC({ subsets: ["latin"], weight: "900", variable: "--font-serif", display: "swap" });
const num = Inter({ subsets: ["latin"], variable: "--font-num", display: "swap" });
const mono = JetBrains_Mono({ subsets: ["latin"], variable: "--font-mono", display: "swap" });

export const metadata: Metadata = { title: "RepoDoctor", description: "你的程式健檢醫生" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="zh-Hant" className={`${body.variable} ${serif.variable} ${num.variable} ${mono.variable}`}>
      <body className="min-h-screen font-sans antialiased" style={motionCssVars}>
        <SiteHeader />
        <main className="mx-auto flex max-w-6xl flex-col gap-14 px-4 py-8 sm:px-6">{children}</main>
        <footer className="mx-auto flex max-w-6xl flex-wrap gap-x-5 gap-y-2 border-t border-border px-4 py-6 text-xs text-muted sm:px-6">
          <Link href="/pricing" className="hover:text-text hover:underline">{footer.pricing}</Link>
          <Link href="/compare" className="hover:text-text hover:underline">{footer.compare}</Link>
          <Link href="/privacy" className="hover:text-text hover:underline">{footer.privacy}</Link>
          <Link href="/terms" className="hover:text-text hover:underline">{footer.terms}</Link>
          <Link href="/security" className="hover:text-text hover:underline">{footer.security}</Link>
          <a href={CONTACT_URL} className="hover:text-text hover:underline">{footer.contact}{CONTACT_URL.startsWith("mailto:") && `：${CONTACT_LABEL}`}</a>
          <a href={SOURCE_URL} className="hover:text-text hover:underline">{footer.source}</a>
        </footer>
      </body>
    </html>
  );
}
