import { cn } from "@/lib/utils";

/** The visible label every simulated thing carries. */
export function Simulated({ className, children = "Simulated" }: { className?: string; children?: React.ReactNode }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full border border-dashed border-gold-accent/70 bg-gold-soft/40 px-2 py-0.5 align-middle text-[11px] font-medium text-gold",
        className,
      )}
    >
      <span aria-hidden className="size-1.5 rounded-full bg-gold-accent" />
      {children}
    </span>
  );
}
