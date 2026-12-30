import { copy } from "@/lib/copy";
import type { VerdictLevel } from "@/lib/verdict";

const COLOR: Record<VerdictLevel, string> = {
  stop: "text-critical", fix: "text-high", partial: "text-rx", unknown: "text-muted", ready: "text-healthy",
};

/** 總評的章。同一句結論旁邊一定有文字版，所以這裡對螢幕閱讀器隱藏。 */
export function Stamp({ level }: { level: VerdictLevel }) {
  return (
    <span aria-hidden
      className={`animate-stamp shrink-0 -rotate-6 select-none whitespace-nowrap border-4 border-current px-3 py-2.5 font-serif text-xl font-black leading-none tracking-[0.08em] sm:px-4 sm:text-[1.7rem] ${COLOR[level]}`}>
      {copy.verdict.stamp[level]}
    </span>
  );
}
