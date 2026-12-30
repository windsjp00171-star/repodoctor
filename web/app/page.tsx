import Link from "next/link";
import { CompareTable } from "@/components/CompareTable";
import { HeroPreview } from "@/components/HeroPreview";
import { QuickScanForm } from "@/components/QuickScanForm";
import { copy } from "@/lib/copy";
import { createClient } from "@/lib/supabase/server";

const UNINSTALL_URL = "https://github.com/settings/installations";

export default async function Landing({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const params = await searchParams;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  return (
    <>
      {params.account_deleted && (
        <p role="status" className="rounded-card border border-healthy/60 bg-surface p-4 text-sm">
          {copy.dashboard.deleted}{" "}
          <a href={UNINSTALL_URL} className="text-primary underline-offset-4 hover:underline">{copy.dashboard.uninstall}</a>
        </p>
      )}
      <header className="grid items-center gap-8 pt-6 lg:grid-cols-[1.1fr_1fr] lg:gap-10">
        <div className="flex flex-col gap-5">
          <div className="font-mono text-xs font-semibold uppercase tracking-[0.14em] text-primary">{copy.brand}</div>
          <h1 className="text-4xl font-bold leading-tight text-balance">{copy.landing.headline}</h1>
          <p className="text-lg text-muted">{copy.landing.sub}</p>
          {user ? (
            <Link href="/dashboard"
              className="inline-block self-start rounded-md bg-primary px-6 py-3 text-lg font-semibold text-bg transition hover:brightness-110">
              {copy.landing.dashboard}
            </Link>
          ) : (
            <QuickScanForm label={copy.landing.quickLabel} hero />
          )}
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm">
            {!user && (
              <Link href="/login" className="rounded-md border border-primary px-4 py-2 font-semibold text-primary transition hover:bg-primary/10">
                {copy.landing.private}
              </Link>
            )}
            <Link href="/demo" className="text-primary underline-offset-4 hover:underline">{copy.landing.demo} →</Link>
          </div>
          <ul className="flex flex-wrap gap-2" aria-label={copy.landing.securityLink}>
            {copy.landing.trust.map((t) => (
              <li key={t}>
                <Link href="/security" className="inline-flex items-center gap-1 rounded-full border border-healthy/50 px-3 py-1 text-xs text-healthy hover:bg-healthy/10">
                  <span aria-hidden>✓</span>{t}
                </Link>
              </li>
            ))}
          </ul>
        </div>
        <HeroPreview />
      </header>
      <section className="flex flex-col gap-4">
        <h2 className="text-2xl font-bold text-balance">{copy.improve.landingTitle}</h2>
        <ol className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {copy.improve.landingSteps.map((step, i) => (
            <li key={step.title} className="flex flex-col gap-1 rounded-card border border-border bg-surface p-4">
              <span className="font-num text-2xl font-bold text-primary">{i + 1}</span>
              <span className="font-semibold">{step.title}</span>
              <span className="text-sm leading-relaxed text-muted">{step.body}</span>
            </li>
          ))}
        </ol>
      </section>
      <CompareTable />
      <section className="flex flex-col gap-4">
        <h2 className="text-2xl font-bold text-balance">{copy.landing.coverageTitle}</h2>
        <div className="grid gap-3 md:grid-cols-3">
          {copy.landing.coverage.map((c) => (
            <div key={c.title} className="flex flex-col gap-2 rounded-card border border-border bg-surface p-4">
              <h3 className="font-semibold">{c.title}</h3>
              <ul className="flex flex-col gap-1.5 text-sm leading-relaxed text-muted">
                {c.items.map((it) => (
                  <li key={it} className="flex gap-2"><span aria-hidden className="text-primary">·</span>{it}</li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </section>
      <section className="rounded-card border border-border bg-surface p-6">
        <h2 className="mb-3 text-lg font-bold">{copy.landing.privacyTitle}</h2>
        <ul className="flex flex-col gap-2 text-muted">
          {copy.landing.privacy.map((p) => (
            <li key={p} className="flex gap-2"><span aria-hidden className="text-healthy">✓</span>{p}</li>
          ))}
        </ul>
        <Link href="/security" className="mt-4 inline-block text-sm text-primary underline-offset-4 hover:underline">
          {copy.landing.securityLink}
        </Link>
      </section>
    </>
  );
}
