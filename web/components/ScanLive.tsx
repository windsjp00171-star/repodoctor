"use client";
import { copy } from "@/lib/copy";
import { type StepState, stepStates } from "@/lib/steps";
import type { ScanRow } from "@/lib/types";

const STATE_COLOR: Record<StepState, string> = { past: "text-healthy", now: "text-rx", waiting: "text-muted" };

/** 掃描中的檢查單：步驟、檔名、問題數都是 worker 真的回報的進度，不是假動畫。 */
export function ScanLive({ project, scan, recentFiles }: { project: string; scan: ScanRow; recentFiles: string[] }) {
  const s = copy.scanning;
  const queued = scan.status === "queued";
  const steps = stepStates(scan.progress, scan.use_ai, queued);
  return (
    <section className="sheet px-4 py-6 sm:px-10 sm:py-9">
      <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2 border-b-[3px] border-double border-text pb-4">
        <div className="min-w-0">
          <p className="font-serif text-lg font-black tracking-[0.12em] text-muted">{s.title}</p>
          <h1 className="font-serif text-2xl font-black [overflow-wrap:anywhere] sm:text-4xl">{project}</h1>
        </div>
        <p className="whitespace-nowrap">
          <span className="text-sm text-muted">{s.found} </span>
          <span className={`font-serif text-5xl font-black tabular-nums ${scan.found ? "text-critical" : ""}`}>{scan.found}</span>
          <span className="text-sm text-muted"> {s.unit}</span>
        </p>
      </header>

      <p role="status" className="py-4 leading-relaxed">{queued ? s.queued : s.running}</p>
      <div className="h-2 overflow-hidden rounded-full bg-border/60" role="progressbar" aria-label={s.progress}
        aria-valuenow={scan.progress} aria-valuemin={0} aria-valuemax={100}>
        <div className="h-full bg-primary transition-[width] duration-500" style={{ width: `${scan.progress}%` }} />
      </div>

      <ol className="mt-6 border-t border-text">
        {steps.map(({ key, state }) => (
          <li key={key} aria-current={state === "now" ? "step" : undefined}
            className={`relative grid grid-cols-[1fr_auto] gap-x-4 overflow-hidden border-b border-border py-3 sm:grid-cols-[13rem_1fr_auto] ${state === "now" ? "bg-rx-tint" : ""}`}>
            {state === "now" && <span aria-hidden className="animate-scanline pointer-events-none absolute inset-0 bg-gradient-to-r from-transparent via-rx/15 to-transparent" />}
            <span className={`font-bold ${state === "now" ? "pl-3" : ""} ${state === "waiting" ? "text-muted" : ""}`}>{s.steps[key].title}</span>
            <span className={`order-last col-span-2 min-w-0 text-sm leading-relaxed text-muted sm:order-none sm:col-span-1 ${state === "now" ? "pl-3 sm:pl-0" : ""}`}>
              {s.steps[key].body}
              {state === "now" && scan.current_file && <span className="block truncate font-mono text-xs text-rx">{scan.current_file}</span>}
            </span>
            <span className={`whitespace-nowrap text-sm font-bold ${state === "now" ? "pr-3" : ""} ${STATE_COLOR[state]}`}>
              {state === "past" && <span aria-hidden>✓ </span>}{s.states[state]}
            </span>
          </li>
        ))}
      </ol>
      <p className="pt-3 text-xs leading-relaxed text-muted">{s.note}</p>

      {recentFiles.length > 0 && (
        <details className="mt-4 text-sm">
          <summary className="cursor-pointer text-muted">{s.files}</summary>
          <ul className="mt-2 flex flex-col gap-1 font-mono text-xs">
            {recentFiles.map((f) => <li key={f} className="truncate">{f}</li>)}
          </ul>
        </details>
      )}
    </section>
  );
}
