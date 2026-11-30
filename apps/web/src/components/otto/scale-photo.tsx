import { cn } from "@/lib/utils";

/**
 * A scale photo. Photos come from API storage (signed or local URLs) or the
 * sample generator, so a plain img keeps them light and avoids image config.
 */
export function ScalePhoto({ src, alt, className }: { src: string; alt: string; className?: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={src} alt={alt} loading="lazy" decoding="async" className={cn("block rounded-[14px] bg-surface-2 object-cover", className)} />
  );
}
