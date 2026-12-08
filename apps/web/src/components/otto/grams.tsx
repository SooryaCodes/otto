import { cn } from "@/lib/utils";

/** A weight from the API: three decimals, then a narrow no-break space (U+202F) and a smaller ink-2 "g", so the unit never wraps alone. */
export function Grams({ value, className, empty = "Not read" }: { value: string | null | undefined; className?: string; empty?: string }) {
  if (value == null || value === "") return <span className={cn("text-ink-2", className)}>{empty}</span>;
  return (
    <span className={cn("num whitespace-nowrap", className)}>
      {value}
      <span className="unit">{"\u202F"}g</span>
    </span>
  );
}
