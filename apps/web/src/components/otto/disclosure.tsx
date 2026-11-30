import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";

/** "Why?" or "Details": a text button that opens the explanation in place. Works without script. */
export function Disclosure({
  label = "Details",
  children,
  className,
  bodyClassName,
}: {
  label?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  bodyClassName?: string;
}) {
  return (
    <details className={cn("group", className)}>
      <summary className="inline-flex min-h-10 items-center gap-1 text-sm font-medium text-gold-deep hover:underline hover:underline-offset-4">
        {label}
        <ChevronDown aria-hidden className="size-4 transition-transform group-open:rotate-180" />
      </summary>
      <div className={cn("mt-2 text-sm leading-relaxed text-ink-2", bodyClassName)}>{children}</div>
    </details>
  );
}
