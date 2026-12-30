import Link from "next/link";
import { copy } from "@/lib/copy";

/** 全站頁首。「我的專案」沒登入時由 middleware 帶去登入頁，這裡不用知道有沒有登入。 */
export function SiteHeader() {
  const n = copy.nav;
  const link = "py-1 underline-offset-4 hover:underline";
  return (
    <header className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-6 gap-y-1 px-4 pt-5 sm:px-6">
      <Link href="/" className="font-serif text-xl font-black sm:text-2xl">{copy.brand}</Link>
      <nav aria-label={n.label} className="flex items-center gap-4 text-sm font-medium sm:gap-6">
        <Link href="/demo" className={link}>{n.demo}</Link>
        <Link href="/#coverage" className={`hidden sm:inline ${link}`}>{n.coverage}</Link>
        <Link href="/pricing" className={`hidden sm:inline ${link}`}>{n.pricing}</Link>
        <Link href="/dashboard" className={link}>{n.projects}</Link>
      </nav>
    </header>
  );
}
