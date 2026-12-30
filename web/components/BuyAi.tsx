"use client";
import Link from "next/link";
import { type FormEvent, useEffect, useState } from "react";
import { copy } from "@/lib/copy";
import type { Recheck } from "@/lib/credits";
import { shortTime } from "@/lib/receipt";
import { createClient } from "@/lib/supabase/client";

type Quote = { price: number; test: boolean };

/** 買一次 AI 健檢：價錢和能不能買都由後端決定，付款在綠界的頁面完成。 */
export function BuyAi({ unused, rechecks, repoNames, orderStatus }:
  { unused: string[]; rechecks: Recheck[]; repoNames: Record<number, string>; orderStatus: string | null }) {
  const p = copy.pay;
  const [quote, setQuote] = useState<Quote | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let alive = true;
    // 還沒開放（403）或還沒設定好時就不顯示購買按鈕
    createClient().functions.invoke("ecpay/quote", { method: "POST" })
      .then(({ data }) => { if (alive && data?.success) setQuote({ price: data.price, test: data.test }); });
    // 在綠界按上一頁回來時，瀏覽器會還原舊畫面：把按鈕恢復成可以按
    const back = (e: PageTransitionEvent) => { if (e.persisted) setBusy(false); };
    window.addEventListener("pageshow", back);
    return () => { alive = false; window.removeEventListener("pageshow", back); };
  }, []);

  async function buy(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setFailed(false);
    const { data } = await createClient().functions.invoke("ecpay/checkout", { method: "POST", body: { agreed: true } });
    if (!data?.success) {
      setFailed(true);
      setBusy(false);
      return;
    }
    // 綠界規定要用表單帶著簽章過去，不能只換網址
    const form = document.createElement("form");
    form.method = "post";
    form.action = data.action;
    for (const [name, value] of Object.entries(data.fields as Record<string, string>)) {
      const input = document.createElement("input");
      Object.assign(input, { type: "hidden", name, value });
      form.append(input);
    }
    document.body.append(form);
    form.submit();
  }

  if (!quote && !unused.length && !rechecks.length && !orderStatus) return null;
  return (
    <section className="sheet flex flex-wrap items-center justify-between gap-x-8 gap-y-4 px-4 py-6 sm:px-10">
      <div className="min-w-0 max-w-prose flex-1 basis-80 leading-relaxed">
        <h2 className="font-serif text-xl font-black sm:text-2xl">{p.title}</h2>
        {orderStatus === "paid" && <p role="status" className="mt-1 font-bold text-healthy">{p.paid}</p>}
        {orderStatus === "pending" && <p role="status" className="mt-1 text-rx">{p.waiting}</p>}
        {unused.length > 0 && <p className="mt-1 font-bold">{p.left(unused.length)}</p>}
        {rechecks.map((r) => (
          <p key={`${r.repo}${r.until}`} className="mt-1 text-sm [overflow-wrap:anywhere]">
            {p.recheck((r.repo && repoNames[r.repo]) || p.recheckGone, shortTime(r.until))}
          </p>
        ))}
        <p className="mt-1 text-sm text-muted">{unused.length > 0 ? p.how : p.body}</p>
        {unused.length > 0 && <p className="mt-1 text-xs text-muted [overflow-wrap:anywhere]">{p.orderNo(unused)}</p>}
      </div>
      {quote && (
        <form onSubmit={buy} className="flex max-w-sm flex-col gap-3">
          <div className="text-sm leading-relaxed">
            <label className="flex items-start gap-2">
              <input type="checkbox" required className="mt-1 size-4 shrink-0 accent-primary" />
              <span>{p.agree}</span>
            </label>
            <Link href="/pricing#refund" target="_blank" className="ml-6 text-primary underline underline-offset-4">{p.agreeLink}</Link>
          </div>
          <button disabled={busy}
            className="self-start rounded-md bg-primary px-5 py-3 font-bold text-surface transition hover:brightness-110 disabled:opacity-60">
            {busy ? p.going : p.buy(quote.price)}
          </button>
          <p className="text-xs leading-relaxed text-muted">{p.where}</p>
          {quote.test && <p className="text-xs font-bold text-high">{p.test}</p>}
          {failed && <p role="alert" className="text-sm text-critical">{p.failed}</p>}
        </form>
      )}
    </section>
  );
}
