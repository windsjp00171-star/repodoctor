import { copy } from "@/lib/copy";
import { CopyButton } from "./CopyButton";

/** 一包處方：貼給 Claude Code 的修復指令。text 是實際複製出去的內容（可以比畫面上多帶健檢背景）。 */
export function Prescription({ body, text = body }: { body: string; text?: string }) {
  const p = copy.prescription;
  const row = "grid gap-x-4 gap-y-0.5 border-b border-rx/25 px-4 py-3 sm:grid-cols-[4.5rem_1fr] sm:px-5";
  return (
    <div className="rounded-card border-2 border-rx bg-rx-tint text-sm">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-rx px-4 py-2.5 sm:px-5">
        <span className="font-serif text-xl font-black tracking-[0.2em] text-rx">{p.title}</span>
        <CopyButton text={text} rx />
      </div>
      <dl className="leading-relaxed">
        <div className={row}><dt className="font-bold text-rx">{p.usage}</dt><dd>{p.usageBody}</dd></div>
        <div className={row}><dt className="font-bold text-rx">{p.body}</dt>
          <dd className="min-w-0 whitespace-pre-wrap break-words">{body}</dd></div>
        <div className={`${row} border-b-0`}><dt className="font-bold text-rx">{p.recheck}</dt><dd>{p.recheckBody}</dd></div>
      </dl>
    </div>
  );
}
