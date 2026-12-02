import Link from "next/link";
import { cn } from "@/lib/utils";
import { Art, type ArtName } from "./art";

interface EmptyStateProps {
  /** The piece for this moment: scale-rest (nothing out), pouches (no lots), slips or chai (nothing to approve). */
  art?: ArtName;
  /** One sentence of what will appear here. */
  children: React.ReactNode;
  /** The action that makes it appear. */
  action?: { href: string; label: string };
  /** A small piece beside the sentence, for a part of a screen rather than the whole of it. */
  compact?: boolean;
  /** Lay it on the page ground instead of a white card. */
  bare?: boolean;
  className?: string;
}

/** An empty state as DESIGN.md has it: one sentence and its action, with the illustration that fits the moment. */
export function EmptyState({ art, children, action, compact = false, bare = false, className }: EmptyStateProps) {
  const ground = bare ? "" : "rounded-[20px] bg-surface";
  if (compact) {
    return (
      <div className={cn("flex items-center gap-4 p-4 sm:gap-5 sm:p-5", ground, className)}>
        {art ? <Art name={art} size="spot" className="shrink-0" /> : null}
        <div className="min-w-0">
          <p className="text-ink-2">{children}</p>
          {action ? <ActionLink {...action} className="-ml-0.5" /> : null}
        </div>
      </div>
    );
  }
  return (
    <div className={cn("flex flex-col items-center px-6 pt-8 pb-9 text-center sm:pt-10 sm:pb-11", ground, className)}>
      {art ? <Art name={art} size="empty" /> : null}
      <p className={cn("max-w-[36ch] text-[17px] leading-snug text-balance text-ink", art ? "mt-4" : null)}>{children}</p>
      {action ? <ActionLink {...action} className="mt-2" /> : null}
    </div>
  );
}

function ActionLink({ href, label, className }: { href: string; label: string; className?: string }) {
  return (
    <Link href={href} className={cn("inline-flex min-h-11 items-center font-medium text-gold-deep hover:underline hover:underline-offset-4", className)}>
      {label}
    </Link>
  );
}
