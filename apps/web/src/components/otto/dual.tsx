import { cn } from "@/lib/utils";

/** Text in the reader's language, with a small English line under it when the language is not English. */
export function Dual({ main, gloss, className, glossClassName }: { main: React.ReactNode; gloss?: string | null; className?: string; glossClassName?: string }) {
  return (
    <span className={cn("flex flex-col", className)}>
      <span>{main}</span>
      {gloss ? (
        <span className={cn("font-sans text-sm font-normal text-ink-2", glossClassName)} lang="en">
          {gloss}
        </span>
      ) : null}
    </span>
  );
}

/** "ശരി · OK" for buttons: native first, English after a middle dot. */
export function dualInline(main: string, english: string | null | undefined): string {
  return english && english !== main ? `${main} · ${english}` : main;
}

/**
 * A button's label in two tiers: his language first, the English under it in small type. Long Malayalam,
 * Tamil or Bengali labels used to break at a random word ("ശരി, അംഗീകരിക്കുന്നു · / Approve"); now the
 * second line is meant. One line when the language is English.
 */
export function DualLabel({ main, english }: { main: string; english?: string | null }) {
  if (!english || english === main) return <>{main}</>;
  return (
    <span className="flex flex-col items-center text-center leading-tight">
      <span>{main}</span>
      <span lang="en" className="mt-0.5 text-[13px] font-medium">
        {english}
      </span>
    </span>
  );
}
