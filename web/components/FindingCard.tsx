"use client";
import { copy, lessonFor, withScore } from "@/lib/copy";
import type { Finding } from "@/lib/types";
import { CopyButton } from "./CopyButton";

const SEV_STYLE: Record<string, string> = {
  critical: "text-critical border-critical",
  high: "text-high border-high",
  medium: "text-medium border-medium",
  low: "text-muted border-border",
};
// 嚴重度不只靠顏色，也要有文字與圖示（SPEC 底線規則）
const SEV_ICON: Record<string, string> = { critical: "▲", high: "●", medium: "◆", low: "○" };

/** 說明文字裡的 `xxx` 顯示成程式碼樣式，不要讓使用者看到反引號。 */
function Inline({ text }: { text: string }) {
  return (
    <>
      {text.split(/(`[^`]+`)/).map((part, i) =>
        part.startsWith("`") && part.endsWith("`") && part.length > 2 ? (
          <code key={i} className="rounded bg-bg px-1 py-0.5 font-mono text-[0.85em] text-primary">{part.slice(1, -1)}</code>
        ) : (
          part
        ),
      )}
    </>
  );
}

export function FindingCard({ f, id, advanced, open, context }: { f: Finding; id?: string; advanced: boolean; open?: boolean; context?: string }) {
  const lesson = lessonFor(f);
  const terms = lesson.terms;
  const loc = f.file_path ? `${f.file_path}${f.line ? `：第 ${f.line} 行` : ""}` : null;
  return (
    <details id={id} open={open}
      className={`group scroll-mt-6 rounded-card border bg-surface ${f.severity === "critical" ? "animate-critical border-critical/60" : "border-border"}`}>
      <summary className="grid cursor-pointer list-none grid-cols-[auto_1fr_auto] items-center gap-3 p-4 [&::-webkit-details-marker]:hidden">
        <span className={`whitespace-nowrap rounded border px-2 py-1 font-mono text-xs font-semibold ${SEV_STYLE[f.severity]}`}>
          {SEV_ICON[f.severity]} {copy.severities[f.severity]}
        </span>
        <span className="min-w-0 font-semibold">{f.title}</span>
        <span className="hidden whitespace-nowrap text-xs text-muted sm:inline">
          {copy.categories[f.category]}{f.source === "ai" ? "・AI" : ""}
        </span>
      </summary>
      <div className="flex flex-col gap-3 px-4 pb-4">
        <p className="whitespace-pre-line leading-relaxed"><Inline text={f.plain_explanation} /></p>
        {advanced && (
          <div className="flex flex-col gap-2 text-sm text-muted">
            <p className="whitespace-pre-line"><Inline text={f.advanced_explanation} /></p>
            {loc && <p className="font-mono text-xs">{loc}</p>}
            {f.masked_snippet && <pre className="overflow-x-auto rounded-md border border-border bg-bg p-2 font-mono text-xs text-text">{f.masked_snippet}</pre>}
          </div>
        )}
        {(lesson.risk || terms.length > 0) && (
          <details open className="rounded-md border border-border bg-bg p-3 text-sm">
            <summary className="cursor-pointer font-semibold">{copy.learn.heading}</summary>
            <div className="mt-2 flex flex-col gap-3 leading-relaxed">
              <p className="text-muted">{copy.learn.lead}</p>
              {terms.length > 0 && (
                <div>
                  <p className="font-semibold">{copy.learn.terms}</p>
                  <dl className="mt-1 flex flex-col gap-1">
                    {terms.map((g) => (
                      <div key={g.term}><dt className="inline font-mono text-primary">{g.term}</dt><dd className="inline">：{g.meaning}</dd></div>
                    ))}
                  </dl>
                </div>
              )}
              {lesson.risk && (
                <>
                  <div><p className="font-semibold">{copy.learn.risk}</p><p>{lesson.risk}</p></div>
                  <div><p className="font-semibold">{copy.learn.cause}</p><p>{lesson.cause}</p></div>
                </>
              )}
            </div>
          </details>
        )}
        <div className="rounded-md border border-border bg-bg">
          <div className="flex items-center justify-between gap-2 border-b border-border px-3 py-2 text-xs text-muted">
            <span>{copy.report.fix}</span>
            <CopyButton text={context ? withScore(context, f.fix_prompt) : f.fix_prompt} />
          </div>
          <pre className="whitespace-pre-wrap break-words p-3 font-sans text-sm leading-relaxed">{f.fix_prompt}</pre>
        </div>
        {copy.course.units[f.category] && (
          <p className="text-sm text-muted">
            {copy.course.lead}
            <a href={copy.course.base + copy.course.units[f.category].path} target="_blank" rel="noopener"
              className="text-primary underline-offset-4 hover:underline">
              {copy.course.name}{copy.course.units[f.category].title} →
            </a>
            {copy.course.free}
          </p>
        )}
      </div>
    </details>
  );
}
