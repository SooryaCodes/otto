import { rupees } from "@/lib/format";
import { cn } from "@/lib/utils";

/** Money from the API in paise, shown as rupees with even digits. */
export function Money({ paise, text, className }: { paise?: number | null; text?: string | null; className?: string }) {
  const shown = text ?? (paise == null ? "" : rupees(paise));
  return <span className={cn("num whitespace-nowrap", className)}>{shown}</span>;
}
