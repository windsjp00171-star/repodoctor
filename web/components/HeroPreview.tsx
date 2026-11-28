import Link from "next/link";
import { copy } from "@/lib/copy";
import { demoReport } from "@/lib/demo";
import { CopyButton } from "./CopyButton";
import { ScoreRing } from "./ScoreRing";

/** 首頁右邊的報告預覽：直接用 /demo 那一份假資料（只有一份來源，範例報告改了這裡跟著變）。 */
export function HeroPreview() {
  const h = copy.landing.preview;
  const f = demoReport.findings[0];
  const cats = (["secrets", "database", "auth"] as const).map((k) => [k, demoReport.category_scores[k]] as const);
  return (
    <figure className="flex flex-col gap-4 rounded-card border border-border bg-surface p-5 shadow-[0_0_0_1px_rgb(var(--primary)/0.08),0_20px_60px_-30px_rgb(var(--primary)/0.45)]">
      <figcaption className="flex items-center justify-between gap-2 text-xs text-muted">
        <span className="rounded-full border border-border px-2 py-0.5">{h.tag}</span>
        <Link href="/demo" className="text-primary underline-offset-4 hover:underline">{h.full}</Link>
      </figcaption>
      <div className="flex items-center gap-4">
        <ScoreRing score={demoReport.score} size={88} />
        <div className="flex min-w-0 flex-col gap-1">
          <span className="text-xs text-muted">{h.scoreLabel}</span>
          <span className="truncate font-semibold">{demoReport.project}</span>
          <div className="flex gap-3 pt-1">
            {cats.map(([k, v]) => (
              <div key={k} className="flex items-center gap-1.5 text-xs text-muted">
                <ScoreRing score={v} size={28} label={copy.categories[k]} />
                <span className="hidden sm:inline">{copy.categories[k]}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
      <div className="flex flex-col gap-2 rounded-md border border-critical/60 bg-bg p-3">
        <div className="flex items-center gap-2">
          <span className="whitespace-nowrap rounded border border-critical px-2 py-0.5 font-mono text-xs font-semibold text-critical">
            ▲ {copy.severities[f.severity]}
          </span>
          <span className="min-w-0 truncate text-sm font-semibold">{f.title}</span>
        </div>
        <p className="line-clamp-2 text-sm leading-relaxed text-muted">{f.plain_explanation}</p>
        <div className="flex items-start justify-between gap-3 rounded-md border border-border bg-surface p-2">
          <pre className="line-clamp-3 min-w-0 whitespace-pre-wrap break-words font-sans text-xs leading-relaxed">{f.fix_prompt}</pre>
          <CopyButton text={f.fix_prompt} className="shrink-0" />
        </div>
      </div>
    </figure>
  );
}
