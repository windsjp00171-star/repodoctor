"use client";
import { useState } from "react";
import { copy } from "@/lib/copy";
import { motion } from "@/lib/motion";

export function CopyButton({ text, label = copy.report.copy, className = "", rx = false }: { text: string; label?: string; className?: string; rx?: boolean /* 處方用藍色 */ }) {
  const [state, setState] = useState<"idle" | "done" | "fallback">("idle");
  const onClick = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setState("done");
    } catch {
      setState("fallback");
    }
    setTimeout(() => setState("idle"), motion.copiedMs);
  };
  return (
    <button type="button" onClick={onClick}
      className={`rounded-md border px-4 py-2 text-sm font-bold transition ${state === "done" ? "border-healthy bg-surface text-healthy" : rx ? "border-rx bg-rx text-surface hover:brightness-110" : "border-primary bg-primary text-surface hover:brightness-110"} ${className}`}>
      {state === "done" ? `✓ ${copy.report.copied}` : state === "fallback" ? copy.report.copyFallback : label}
    </button>
  );
}
