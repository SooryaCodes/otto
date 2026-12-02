import { cn } from "@/lib/utils";

/** The visible label every made-up thing carries (a sample reply, a sample reading): a small gold dot and the word. */
export function Simulated({ className, children = "Sample" }: { className?: string; children?: React.ReactNode }) {
  return (
    <span className={cn("inline-flex items-center gap-1.5 align-middle text-sm whitespace-nowrap text-ink-2", className)}>
      <span aria-hidden className="size-1.5 shrink-0 rounded-full bg-gold" />
      {children}
    </span>
  );
}
