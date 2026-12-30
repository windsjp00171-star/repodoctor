"use client";
import { useEffect, useState } from "react";
import { copy } from "@/lib/copy";
import { createClient } from "@/lib/supabase/client";

type Quote = { price: number; test: boolean };

/** 買一次 AI 健檢：價錢和能不能買都由後端決定，付款在綠界的頁面完成。 */
export function BuyAi({ scans, rechecks, orderStatus }: { scans: number; rechecks: number; orderStatus: string | null }) {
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

  async function buy() {
    setBusy(true);
    setFailed(false);
    const { data } = await createClient().functions.invoke("ecpay/checkout", { method: "POST" });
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

  if (!quote && !scans && !rechecks && !orderStatus) return null;
  return (
    <section className="sheet flex flex-wrap items-center justify-between gap-x-8 gap-y-4 px-4 py-6 sm:px-10">
      <div className="min-w-0 max-w-prose flex-1 basis-80 leading-relaxed">
        <h2 className="font-serif text-xl font-black sm:text-2xl">{p.title}</h2>
        {orderStatus === "paid" && <p role="status" className="mt-1 font-bold text-healthy">{p.paid}</p>}
        {orderStatus === "pending" && <p role="status" className="mt-1 text-rx">{p.waiting}</p>}
        {scans > 0 && <p className="mt-1 font-bold">{p.left(scans)}</p>}
        {rechecks > 0 && <p className="mt-1 text-sm">{p.recheck(rechecks)}</p>}
        <p className="mt-1 text-sm text-muted">{scans > 0 ? p.how : p.body}</p>
      </div>
      {quote && (
        <div className="flex max-w-xs flex-col gap-2">
          <button type="button" onClick={buy} disabled={busy}
            className="self-start rounded-md bg-primary px-5 py-3 font-bold text-surface transition hover:brightness-110 disabled:opacity-60">
            {busy ? p.going : p.buy(quote.price)}
          </button>
          <p className="text-xs leading-relaxed text-muted">{p.where}</p>
          {quote.test && <p className="text-xs font-bold text-high">{p.test}</p>}
          {failed && <p role="alert" className="text-sm text-critical">{p.failed}</p>}
        </div>
      )}
    </section>
  );
}
