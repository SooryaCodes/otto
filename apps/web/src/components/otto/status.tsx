import type { Tone } from "@/lib/labels";
import { cn } from "@/lib/utils";

const dot: Record<Tone, string> = {
  good: "bg-good",
  watch: "bg-watch",
  bad: "bg-bad",
  quiet: "bg-ink-3",
};

/** Status: an 8px dot in the status colour, then the word in ink. No pill, no outline. */
export function Status({ tone = "quiet", children, className }: { tone?: Tone; children: React.ReactNode; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-2 text-sm whitespace-nowrap text-ink", className)}>
      <span aria-hidden className={cn("size-2 shrink-0 rounded-full", dot[tone])} />
      {children}
    </span>
  );
}
