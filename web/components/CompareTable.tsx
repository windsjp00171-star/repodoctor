import Link from "next/link";
import { copy } from "@/lib/copy";
import { AI_ON_SALE, AI_PRICE } from "@/lib/pricing";

/** 「有」「沒有」用文字講，不只靠符號與顏色。 */
function Cell({ v }: { v: string | boolean }) {
  if (typeof v === "string") return <>{v}</>;
  return v ? (
    <span className="whitespace-nowrap text-healthy"><span aria-hidden>✓ </span>{copy.compare.yes}</span>
  ) : (
    <span className="whitespace-nowrap text-muted"><span aria-hidden>－ </span>{copy.compare.no}</span>
  );
}

export function CompareTable() {
  const c = copy.compare;
  return (
    <section id="compare" className="flex scroll-mt-6 flex-col gap-4">
      <h2 className="font-serif text-[1.65rem] font-black leading-snug text-balance sm:text-4xl">{c.title}</h2>
      <p className="text-muted">{c.lead}</p>
      <div className="sheet">
        <table className="w-full table-fixed border-collapse text-left text-sm leading-relaxed">
          <thead>
            <tr className="border-b-2 border-text">
              <th scope="col" className="w-[36%] p-3 sm:p-4"><span className="sr-only">{c.item}</span></th>
              <th scope="col" className="p-3 text-base font-semibold sm:p-4">{c.basic}</th>
              <th scope="col" className="p-3 text-base font-semibold text-primary sm:p-4">{c.ai}</th>
            </tr>
          </thead>
          <tbody>
            {[...c.rows, { label: c.cost, basic: c.costBasic, ai: AI_PRICE ? c.costAi(AI_PRICE, AI_ON_SALE) : c.costInvite }].map((r) => (
              <tr key={r.label} className="border-b border-border align-top last:border-0">
                <th scope="row" className="p-3 font-normal text-muted sm:p-4">{r.label}</th>
                <td className="p-3 sm:p-4"><Cell v={r.basic} /></td>
                <td className="p-3 sm:p-4"><Cell v={r.ai} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-sm text-muted">{c.note}{" "}
        <Link href="/pricing" className="text-primary underline underline-offset-4">{c.costLink}</Link>
      </p>
    </section>
  );
}
