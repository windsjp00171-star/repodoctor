import Link from "next/link";
import { copy } from "@/lib/copy";
import { AI_ON_SALE, AI_PRICE } from "@/lib/pricing";
import { mainPrice, onceRange, rivalCopy, rivals } from "@/lib/rivals";

const c = rivalCopy.home;
const TD = "px-2 py-3 align-top first:pl-0 last:pr-0 sm:px-4";

/** 首頁的精簡比較表：手機不用左右滑。完整版（含別家比較強的地方）在 /compare。 */
export function RivalsTable() {
  return (
    <section className="sheet flex flex-col gap-6 px-4 py-8 sm:px-10 sm:py-12">
      <div>
        <h2 className="font-serif text-[1.65rem] font-black leading-snug text-balance sm:text-4xl">{c.title}</h2>
        <p className="mt-3 text-lg text-muted">{c.lead(onceRange())}</p>
      </div>
      <table className="w-full table-fixed border-collapse text-left text-sm leading-relaxed sm:text-base">
        <thead>
          <tr className="border-b-2 border-text">
            {c.cols.map((x, i) => <th key={x} scope="col" className={`${TD} font-bold ${i === 0 ? "w-[34%]" : ""}`}>{x}</th>)}
          </tr>
        </thead>
        <tbody>
          <tr className="border-b-2 border-primary bg-bg/50 font-bold">
            <th scope="row" className={`${TD} pl-2 first:pl-2`}>
              <span className="block text-primary">{copy.brand}</span>
              <span className="block">{rivalCopy.us.basic}</span>
              {AI_PRICE && (
                <span className="block font-medium text-muted">
                  {rivalCopy.us.ai} NT${AI_PRICE}{rivalCopy.once}{!AI_ON_SALE && `（${rivalCopy.us.soon}）`}
                </span>
              )}
            </th>
            <td className={TD}>{c.us.free}</td>
            <td className={TD}>{c.us.target}</td>
            <td className={TD}>{c.us.zh}</td>
          </tr>
          {rivals.map((r) => (
            <tr key={r.name} className="border-b border-border">
              <th scope="row" className={`${TD} font-medium`}>
                <span className="block">{r.name}</span>
                <span className="block font-bold">{mainPrice(r)}</span>
              </th>
              <td className={TD}>{r.short.free}</td>
              <td className={TD}>{r.short.target}</td>
              <td className={`${TD} text-muted`}>{c.noZh}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="text-sm leading-relaxed text-muted">{c.note}</p>
      <Link href="/compare" className="self-start font-medium text-primary underline underline-offset-4">{c.more}</Link>
    </section>
  );
}
