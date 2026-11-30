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
