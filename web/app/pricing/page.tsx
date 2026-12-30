import Link from "next/link";
import { copy } from "@/lib/copy";
import { CONTACT_LABEL, CONTACT_URL, refundRules } from "@/lib/legal";
import { AI_LATER_PRICE, AI_ON_SALE, AI_PRICE } from "@/lib/pricing";
import { rivalCopy } from "@/lib/rivals";

export const metadata = { title: "費用說明 — RepoDoctor" };

const H2 = "font-serif text-xl font-black sm:text-2xl";

function Included({ items }: { items: string[] }) {
  return (
    <ul className="mt-3 flex flex-col gap-2 leading-relaxed">
      {items.map((x) => <li key={x} className="flex gap-2"><span aria-hidden className="text-healthy">✓</span>{x}</li>)}
    </ul>
  );
}

export default function Pricing() {
  const p = copy.pricing;
  return (
    <>
      <header className="flex max-w-3xl flex-col gap-3">
        <h1 className="font-serif text-3xl font-black sm:text-5xl">{p.title}</h1>
        <p className="text-lg leading-relaxed text-muted">{p.lead}</p>
        <Link href="/compare" className="self-start font-medium text-primary underline underline-offset-4">{rivalCopy.link}</Link>
      </header>
      <section className="sheet grid gap-10 px-4 py-8 sm:px-10 lg:grid-cols-[1fr_1.5fr] lg:gap-14">
        <div>
          <h2 className={H2}>{copy.compare.basic}</h2>
          <p className="mt-2 text-3xl font-bold">{p.free}</p>
          <Included items={p.freeItems} />
        </div>
        <div>
          <h2 className={H2}>{copy.pay.title}</h2>
          <p className="mt-2 flex flex-wrap items-baseline gap-x-3 text-3xl font-bold text-primary">
            {AI_PRICE ? p.price(AI_PRICE) : p.noPrice}
            {!AI_ON_SALE && AI_PRICE && <span className="text-base text-high">{p.soon}</span>}
          </p>
          {AI_PRICE && AI_LATER_PRICE && <p className="mt-1 text-sm text-muted">{p.later(AI_LATER_PRICE)}</p>}
          <p className="mt-2 font-bold">{p.trial}</p>
          <Included items={p.aiItems} />
          <Link href="/#compare" className="mt-4 inline-block font-medium text-primary underline underline-offset-4">{copy.compare.link}</Link>
        </div>
      </section>
      <section id="refund" className="flex max-w-3xl scroll-mt-6 flex-col gap-3">
        <h2 className={H2}>{p.refund}</h2>
        <ul className="flex list-disc flex-col gap-2 pl-5 leading-relaxed">
          {refundRules.map((x) => <li key={x}>{x}</li>)}
        </ul>
        <p className="leading-relaxed text-muted">
          {p.contact}<a href={CONTACT_URL} className="break-words text-primary underline underline-offset-4">{CONTACT_LABEL}</a>
        </p>
      </section>
    </>
  );
}
