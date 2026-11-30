import type { Tone } from "@/lib/labels";
import { cn } from "@/lib/utils";

const tones: Record<Tone, string> = {
  neutral: "bg-sand text-foreground/80",
  gold: "bg-gold-soft/70 text-gold",
  dark: "bg-ink text-ivory",
  alert: "bg-alert/10 text-alert",
};

/** A small status pill for rows and cards. Never placed above a heading. */
export function Pill({ tone = "neutral", children, className }: { tone?: Tone; children: React.ReactNode; className?: string }) {
  return (
    <span className={cn("inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium whitespace-nowrap", tones[tone], className)}>
      {children}
    </span>
  );
}
