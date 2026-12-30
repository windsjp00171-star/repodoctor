"use client";
import { useState, type FormEvent } from "react";
import { copy } from "@/lib/copy";
import { createClient } from "@/lib/supabase/client";

type Tester = { github_login: string; created_at: string };

/** 貼網址、加 @、大小寫混用都收；回 null 代表不是合法的 GitHub 帳號。 */
export function cleanLogin(raw: string): string | null {
  const s = raw.trim().toLowerCase().replace(/^(https?:\/\/)?(www\.)?github\.com\//, "").replace(/^@/, "").replace(/\/$/, "");
  return /^[a-z0-9][a-z0-9-]{0,38}$/.test(s) ? s : null;
}

export function AiTesters({ initial }: { initial: Tester[] }) {
  const a = copy.admin;
  const [list, setList] = useState(initial);
  const [value, setValue] = useState("");
  const [busy, setBusy] = useState(false);
  const [asking, setAsking] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  async function add(e: FormEvent) {
    e.preventDefault();
    const login = cleanLogin(value);
    if (!login) return setMsg({ ok: false, text: a.invalid });
    if (list.some((t) => t.github_login === login)) return setMsg({ ok: true, text: a.exists(login) });
    setBusy(true);
    const { data, error } = await createClient().from("ai_testers").insert({ github_login: login }).select("github_login, created_at").single();
    setBusy(false);
    if (error || !data) return setMsg({ ok: false, text: error?.code === "23505" ? a.existsReload(login) : a.addFailed });
    setList((l) => [data, ...l]);
    setValue("");
    setMsg({ ok: true, text: a.added(login) });
  }

  async function remove(login: string) {
    setBusy(true);
    // 沒權限時 RLS 會回「刪了 0 筆」而不是錯誤，所以要看真的刪掉幾筆
    const { data, error } = await createClient().from("ai_testers").delete().eq("github_login", login).select("github_login");
    setBusy(false);
    setAsking(null);
    if (error || !data?.length) return setMsg({ ok: false, text: a.removeFailed });
    setList((l) => l.filter((t) => t.github_login !== login));
    setMsg({ ok: true, text: a.removed(login) });
  }

  return (
    <section className="flex flex-col gap-4">
      <form onSubmit={add} className="flex flex-col gap-2 rounded-card border border-border bg-surface p-4">
        <label htmlFor="github-login" className="font-semibold">{a.label}</label>
        <div className="flex flex-wrap gap-2">
          <input id="github-login" value={value} onChange={(e) => setValue(e.target.value)} placeholder={a.placeholder}
            autoComplete="off" autoCapitalize="none" spellCheck={false} aria-describedby="github-login-hint"
            className="min-w-0 flex-1 rounded-md border border-border bg-bg px-3 py-2.5 font-mono text-sm" />
          <button disabled={busy || !value.trim()}
            className="rounded-md bg-primary px-5 py-2.5 text-sm font-semibold text-surface transition hover:brightness-110 disabled:opacity-50">
            {a.add}
          </button>
        </div>
        <p id="github-login-hint" className="text-xs text-muted">{a.hint}</p>
      </form>
      {msg && (
        <p role={msg.ok ? "status" : "alert"}
          className={`rounded-card border bg-surface px-4 py-3 text-sm ${msg.ok ? "border-healthy/60 text-healthy" : "border-critical/60 text-critical"}`}>
          {msg.text}
        </p>
      )}
      <h2 className="text-lg font-bold">{a.listTitle(list.length)}</h2>
      {list.length === 0 ? <p className="text-muted">{a.empty}</p> : (
        <ul className="rounded-card border border-border bg-surface">
          {list.map((t) => (
            <li key={t.github_login} className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-4 py-3 last:border-0">
              <div className="min-w-0">
                <a href={`https://github.com/${t.github_login}`} target="_blank" rel="noreferrer"
                  className="break-all font-mono text-sm text-primary underline-offset-4 hover:underline">{t.github_login}</a>
                <div className="text-xs text-muted">
                  {a.addedOn} {new Date(t.created_at).toLocaleDateString("zh-TW", { timeZone: "Asia/Taipei" })}
                </div>
              </div>
              {asking === t.github_login ? (
                <div className="flex gap-2">
                  <button type="button" disabled={busy} onClick={() => remove(t.github_login)}
                    className="rounded-md bg-critical px-3 py-2 text-sm font-semibold text-surface disabled:opacity-50">{a.removeConfirm}</button>
                  <button type="button" onClick={() => setAsking(null)}
                    className="rounded-md border border-border px-3 py-2 text-sm text-muted">{a.cancel}</button>
                </div>
              ) : (
                <button type="button" disabled={busy} onClick={() => setAsking(t.github_login)} aria-label={`${a.remove} ${t.github_login}`}
                  className="rounded-md border border-border px-3 py-2 text-sm text-muted hover:text-text">{a.remove}</button>
              )}
            </li>
          ))}
        </ul>
      )}
      <p className="text-xs text-muted">{a.secretNote}</p>
    </section>
  );
}
