import { cn } from "@/lib/utils";

// Pale, warm-leaning hues. Each person keeps one, picked from their id.
const HUES = [36, 88, 150, 192, 214, 350, 20, 120];

function hueFor(key: string): number {
  let h = 0;
  for (let i = 0; i < key.length; i++) h = (h * 31 + key.charCodeAt(i)) >>> 0;
  return HUES[h % HUES.length]!;
}

/** A round avatar: the person's initial on a pale tint of their own hue. */
export function Avatar({ name, id, className }: { name: string; id?: string; className?: string }) {
  const hue = hueFor(id ?? name);
  return (
    <span
      aria-hidden
      className={cn("inline-flex size-10 shrink-0 items-center justify-center rounded-full text-base font-semibold", className)}
      style={{ backgroundColor: `hsl(${hue} 36% 89%)`, color: `hsl(${hue} 34% 27%)` }}
    >
      {Array.from(name.trim())[0]?.toUpperCase() ?? "?"}
    </span>
  );
}
