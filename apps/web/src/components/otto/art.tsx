import Image from "next/image";
import { cn } from "@/lib/utils";
import "./art.css";

/** The ten pieces in public/art, with their pixel sizes. See docs/engineering/ART.md. */
export const ART = {
  "hero-scale": { width: 1536, height: 1024 },
  bench: { width: 800, height: 1000 },
  "scale-rest": { width: 1000, height: 1000 },
  pouches: { width: 1000, height: 1000 },
  handover: { width: 1000, height: 1000 },
  slips: { width: 1000, height: 1000 },
  stools: { width: 1000, height: 1000 },
  chai: { width: 1000, height: 1000 },
  bead: { width: 1000, height: 1000 },
  touchstone: { width: 1000, height: 1000 },
} as const;

export type ArtName = keyof typeof ART;

/**
 * spot: beside one line of text (80 px, 96 px from 640 px up).
 * empty: an empty state (168 px, 208 px).
 * moment: a whole-screen moment, such as done, not found or an error (224 px, 288 px).
 */
export type ArtSize = "spot" | "empty" | "moment";

const SIZES: Record<ArtSize, string> = {
  spot: "96px",
  empty: "(min-width: 640px) 208px, 168px",
  moment: "(min-width: 640px) 288px, 224px",
};

/** The `art` message key for each piece, for the rare place where the picture itself carries meaning. */
export const ART_ALT_KEY = {
  "hero-scale": "heroScale",
  bench: "bench",
  "scale-rest": "scaleRest",
  pouches: "pouches",
  handover: "handover",
  slips: "slips",
  stools: "stools",
  chai: "chai",
  bead: "bead",
  touchstone: "touchstone",
} as const satisfies Record<ArtName, string>;

interface ArtProps {
  name: ArtName;
  /** Empty (the default) marks it as decoration. Pass a short text from the `art` messages only when the picture says something the words do not. */
  alt?: string;
  size?: ArtSize;
  /** Fill a positioned parent instead of a size step; the picture is contained, never cropped. Needs `sizes`. */
  fill?: boolean;
  /** Overrides the size step's `sizes`, for a width set by `className`. */
  sizes?: string;
  /** For art above the fold. */
  preload?: boolean;
  /** Fade and rise on entry. On by default; off for anyone who prefers reduced motion. */
  enter?: boolean;
  /** Entry delay in ms, to follow the text it belongs to. */
  delay?: number;
  className?: string;
}

/** One of Otto's illustrations, served through next/image at the size it is shown. */
export function Art({ name, alt = "", size = "empty", fill = false, sizes, preload = false, enter = true, delay, className }: ArtProps) {
  const { width, height } = ART[name];
  const common = {
    src: `/art/${name}.webp`,
    preload,
    loading: preload ? undefined : ("lazy" as const),
    draggable: false,
    "data-enter": enter ? "" : undefined,
    style: delay != null ? ({ "--art-delay": `${delay}ms` } as React.CSSProperties) : undefined,
    className: cn("otto-art", className),
  };
  if (fill) return <Image {...common} alt={alt} fill sizes={sizes ?? "100vw"} data-fill="" />;
  return <Image {...common} alt={alt} width={width} height={height} sizes={sizes ?? SIZES[size]} data-size={size} />;
}
