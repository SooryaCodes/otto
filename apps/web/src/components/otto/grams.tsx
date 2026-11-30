import { cn } from "@/lib/utils";

/** A weight from the API, always with three decimals and "g", in Geist Mono. */
export function Grams({ value, className, empty = "Not read" }: { value: string | null | undefined; className?: string; empty?: string }) {
  if (value == null || value === "") return <span className={cn("text-muted-foreground", className)}>{empty}</span>;
  return <span className={cn("num whitespace-nowrap", className)}>{value} g</span>;
}
