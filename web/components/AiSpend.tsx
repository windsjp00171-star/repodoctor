import { copy } from "@/lib/copy";
import { FREE_PER_DAY, MAX_PER_SCAN, sumSpend, type SpendRow, type Sum } from "@/lib/spend";

const s = copy.admin.spend;

function Row({ label, free, paid }: { label: string; free: Sum; paid: Sum }) {
  return (
    <tr className="border-t border-border">
      <th scope="row" className="whitespace-nowrap px-4 py-3 font-semibold">{label}</th>
      {[free, paid].map((x, i) => (
        <td key={i} className="px-4 py-3">
          <span className="block font-semibold">{s.money(x.twd)}</span>
          <span className="text-xs text-muted">{s.times(x.count)}</span>
        </td>
      ))}
    </tr>
  );
}

/** rows 是 null 代表讀不到：不可以顯示成「沒有花費」。 */
export function AiSpend({ rows, partial, now }: { rows: SpendRow[] | null; partial: boolean; now: number }) {
  const t = rows && sumSpend(rows, now);
  return (
    <section className="flex flex-col gap-4">
      <h2 className="text-lg font-bold">{s.title}</h2>
      {!t ? (
        <p role="alert" className="rounded-card border border-critical/60 bg-surface p-4 text-sm text-critical">{s.loadFailed}</p>
      ) : (
        <>
          <div className="rounded-card border border-border bg-surface">
            <table className="w-full text-left text-sm">
              <thead>
                <tr>
                  <td className="px-4 py-3" />
                  {[s.free, s.paid].map((x) => <th key={x} scope="col" className="px-4 py-3 font-semibold">{x}</th>)}
                </tr>
              </thead>
              <tbody>
                <Row label={s.today} free={t.todayFree} paid={t.todayPaid} />
                <Row label={s.month} free={t.monthFree} paid={t.monthPaid} />
              </tbody>
            </table>
          </div>
          <p className="text-sm">{t.todayFree.twd + MAX_PER_SCAN > FREE_PER_DAY ? s.full(FREE_PER_DAY) : s.room(FREE_PER_DAY)}</p>
          {partial && <p role="alert" className="text-sm text-critical">{s.partial}</p>}
        </>
      )}
      <a href="https://console.anthropic.com/settings/billing" target="_blank" rel="noreferrer"
        className="self-start rounded-md border border-border bg-surface px-4 py-2.5 text-sm font-semibold text-primary">{s.balance}</a>
      <p className="text-xs text-muted">{s.note(MAX_PER_SCAN)}</p>
    </section>
  );
}
