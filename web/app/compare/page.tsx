import Link from "next/link";
import { copy } from "@/lib/copy";
import { CONTACT_LABEL, CONTACT_URL } from "@/lib/legal";
import { AI_LATER_PRICE, AI_ON_SALE, AI_PRICE } from "@/lib/pricing";
import { rivalCopy as c, rivals, twd } from "@/lib/rivals";

export const metadata = { title: "和國外同類服務比一比 — RepoDoctor", description: c.lead };

const TD = "p-3 align-top sm:p-4";

function Points({ title, items }: { title: string; items: string[] }) {
  return (
    <section>
      <h2 className="font-serif text-xl font-black sm:text-2xl">{title}</h2>
      <ul className="mt-3 flex list-disc flex-col gap-2 pl-5 leading-relaxed">{items.map((x) => <li key={x}>{x}</li>)}</ul>
    </section>
  );
}

function Rest({ r }: { r: { free: string; target: string; fix: string; recheck: string } }) {
  return <>{(["free", "target", "fix", "recheck"] as const).map((k) => <td key={k} className={TD}>{r[k]}</td>)}</>;
}

export default function Compare() {
  return (
    <>
      <header className="flex max-w-3xl flex-col gap-3">
        <h1 className="font-serif text-3xl font-black sm:text-5xl">{c.title}</h1>
        <p className="text-lg leading-relaxed text-muted">{c.lead}</p>
      </header>
      <section className="flex flex-col gap-3">
        <p className="text-sm text-muted lg:hidden">{c.scroll}</p>
        <div className="sheet overflow-x-auto" role="region" aria-label={c.title} tabIndex={0}>
          <table className="w-full min-w-[60rem] border-collapse text-left text-sm leading-relaxed">
            <thead>
              <tr className="border-b-2 border-text">
                {Object.values(c.cols).map((x) => <th key={x} scope="col" className="p-3 font-bold sm:p-4">{x}</th>)}
              </tr>
            </thead>
            <tbody>
              <tr className="border-b border-border bg-bg/50">
                <th scope="row" className={`${TD} font-bold text-primary`}>{copy.brand}</th>
                <td className={TD}>
                  <p className="whitespace-nowrap font-bold">{AI_PRICE ? `NT$${AI_PRICE}${c.once}` : c.us.noPrice}</p>
                  <p className="text-muted">{c.us.ai}{!AI_ON_SALE && `（${c.us.soon}）`}</p>
                  {AI_PRICE && AI_LATER_PRICE && <p className="text-muted">{c.us.later(AI_LATER_PRICE)}</p>}
                  <p className="text-muted">{c.us.basic}</p>
                </td>
                <Rest r={c.us} />
              </tr>
              {rivals.map((r) => (
                <tr key={r.name} className="border-b border-border last:border-0">
                  <th scope="row" className={`${TD} font-bold`}>
                    <a href={r.url} target="_blank" rel="noopener nofollow" className="text-primary underline underline-offset-4">{r.name}</a>
                  </th>
                  <td className={TD}>
                    {r.prices.map((p) => (
                      <p key={p.what} className="mb-2 last:mb-0">
                        <span className="whitespace-nowrap font-bold">{c.about(twd(p.usd))}{p.monthly ? c.month : c.once}</span>
                        <span className="block text-muted">{p.what}（US${p.usd}）</span>
                      </p>
                    ))}
                  </td>
                  <Rest r={r} />
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="leading-relaxed">{c.human}</p>
      </section>
      <div className="grid gap-10 lg:grid-cols-3">
        <Points title={c.worthTitle} items={copy.pricing.aiItems} />
        <Points title={c.fitTitle} items={c.fit} />
        <Points title={c.notFitTitle} items={c.notFit} />
      </div>
      <p className="max-w-3xl text-sm leading-relaxed text-muted">
        {c.note}{c.fixNote}<a href={CONTACT_URL} className="break-words text-primary underline underline-offset-4">{CONTACT_LABEL}</a>
      </p>
      <Link href="/pricing" className="self-start font-medium text-primary underline underline-offset-4">{copy.compare.costLink}</Link>
    </>
  );
}
