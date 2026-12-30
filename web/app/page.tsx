import Link from "next/link";
import { CompareTable } from "@/components/CompareTable";
import { HeroSheet } from "@/components/HeroSheet";
import { Prescription } from "@/components/Prescription";
import { QuickScanForm } from "@/components/QuickScanForm";
import { RivalsTable } from "@/components/RivalsTable";
import { copy } from "@/lib/copy";
import { demoReport } from "@/lib/demo";
import { createClient } from "@/lib/supabase/server";

const H2 = "font-serif text-[1.65rem] font-black leading-snug text-balance sm:text-4xl";
const UNINSTALL_URL = "https://github.com/settings/installations";

export default async function Landing({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const rx = copy.prescription;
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
      <header className="grid items-start gap-10 pt-2 lg:grid-cols-[1fr_1.12fr] lg:gap-14">
        <div className="flex min-w-0 flex-col gap-6 lg:pt-4">
          <h1 className="font-serif text-[2.05rem] font-black leading-[1.28] text-balance sm:text-5xl sm:leading-[1.28]">{copy.landing.headline}</h1>
          <p className="text-lg leading-relaxed text-muted">{copy.landing.sub}</p>
          {user ? (
            <Link href="/dashboard"
              className="inline-block self-start rounded-md bg-primary px-6 py-3 text-lg font-semibold text-surface transition hover:brightness-110">
              {copy.landing.dashboard}
            </Link>
          ) : (
            <QuickScanForm label={copy.landing.quickLabel} hero />
          )}
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm">
            {!user && (
              <Link href="/login" className="font-bold underline underline-offset-4 hover:text-primary">
                {copy.landing.private}
              </Link>
            )}
            <Link href="/demo" className="font-bold underline underline-offset-4 hover:text-primary">{copy.landing.demo}</Link>
          </div>
          <ul className="flex flex-wrap gap-x-5 gap-y-1 border-t border-border pt-4 text-sm text-muted" aria-label={copy.landing.privacyTitle}>
            {copy.landing.trust.map((x) => <li key={x}><span aria-hidden className="text-healthy">✓ </span>{x}</li>)}
          </ul>
        </div>
        <HeroSheet />
      </header>
      <section className="sheet flex flex-col gap-8 px-4 py-8 sm:px-10 sm:py-12">
        <div>
          <h2 className={H2}>{rx.landingTitle}</h2>
          <p className="mt-3 text-lg text-muted">{rx.landingLead}</p>
        </div>
        <div className="grid gap-8 lg:grid-cols-[1fr_1.1fr] lg:gap-14">
          <ol className="border-t border-border">
            {demoReport.findings.slice(0, 3).map((f) => (
              <li key={f.fingerprint} className="grid grid-cols-[3rem_1fr] gap-x-3 border-b border-border py-4">
                <span className={`pt-0.5 font-bold ${f.severity === "critical" ? "text-critical" : "text-high"}`}>{copy.severities[f.severity]}</span>
                <div className="min-w-0">
                  <h3 className="text-lg font-bold leading-snug [overflow-wrap:anywhere]">{f.title}</h3>
                  <p className="mt-1 line-clamp-3 text-sm leading-relaxed text-muted">{f.plain_explanation}</p>
                </div>
              </li>
            ))}
          </ol>
          <Prescription body={demoReport.findings[0].fix_prompt} />
        </div>
      </section>
      <section className="flex flex-col gap-6">
        <h2 className={H2}>{copy.improve.landingTitle}</h2>
        <ol className="grid gap-x-8 gap-y-6 sm:grid-cols-2 lg:grid-cols-4">
          {copy.improve.landingSteps.map((step, i) => (
            <li key={step.title} className="border-t-2 border-text pt-3">
              <h3 className="text-lg font-bold"><span className="mr-2 font-serif font-black text-primary">{i + 1}</span>{step.title}</h3>
              <p className="mt-1 text-sm leading-relaxed text-muted">{step.body}</p>
            </li>
          ))}
        </ol>
      </section>
      <CompareTable />
      <RivalsTable />
      <section id="coverage" className="flex scroll-mt-6 flex-col gap-6">
        <h2 className={H2}>{copy.landing.coverageTitle}</h2>
        <div className="grid gap-8 md:grid-cols-3">
          {copy.landing.coverage.map((c) => (
            <div key={c.title}>
              <h3 className="border-b-2 border-text pb-2 text-lg font-bold">{c.title}</h3>
              <ul className="text-sm leading-relaxed">
                {c.items.map((it) => <li key={it} className="border-b border-border py-2.5">{it}</li>)}
              </ul>
            </div>
          ))}
        </div>
      </section>
      <section className="sheet px-4 py-8 sm:px-10">
        <h2 className={H2}>{copy.landing.privacyTitle}</h2>
        <ul className="mt-4 flex flex-col gap-2 leading-relaxed">
          {copy.landing.privacy.map((x) => (
            <li key={x} className="flex gap-2"><span aria-hidden className="text-healthy">✓</span>{x}</li>
          ))}
        </ul>
        <Link href="/security" className="mt-4 inline-block font-medium text-primary underline underline-offset-4">{copy.landing.securityLink}</Link>
      </section>
    </>
  );
}
