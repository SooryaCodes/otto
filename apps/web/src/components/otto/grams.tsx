import { cn } from "@/lib/utils";

/** A weight from the API: three decimals, then a thin space and a smaller ink-2 "g". */
export function Grams({ value, className, empty = "Not read" }: { value: string | null | undefined; className?: string; empty?: string }) {
  if (value == null || value === "") return <span className={cn("text-ink-2", className)}>{empty}</span>;
  return (
    <span className={cn("num whitespace-nowrap", className)}>
      {value}
      <span className="unit">{" "}g</span>
    </span>
  );
}
