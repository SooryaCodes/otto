import type { Stones, TouchInfo, WeightText } from "@/lib/api";
import { cn } from "@/lib/utils";
import { Grams } from "./grams";

export interface FactLabels {
  touch: (value: string) => string;
  fromLot: string;
  gross: string;
  stones: string;
  stonesCount: (count: number) => string;
  net: string;
  carats: (value: string) => string;
  seeSlip: string;
}

/** The owner screens are in English. */
export const ownerFactLabels: FactLabels = {
  touch: (value) => `Touch ${value}`,
  fromLot: "touch of the lot",
  gross: "Gross",
  stones: "Stones",
  stonesCount: (count) => `${count} stones`,
  net: "Net gold",
  carats: (value) => `${value} ct`,
  seeSlip: "See testing slip",
};

/**
 * Touch, stones and net for one weighing, as the API sent them. Shows nothing for a plain weighing
 * with no touch test of its own, so most rows stay one line.
 */
export function WeighingFacts({
  w,
  labels,
  className,
  showLotTouch = false,
}: {
  w: { touch?: TouchInfo; stones?: Stones | null; gross?: WeightText | null; net?: WeightText | null; direction?: string; kind?: string };
  labels: FactLabels;
  className?: string;
  showLotTouch?: boolean;
}) {
  const touch = w.touch && (w.touch.measured || showLotTouch) ? w.touch : null;
  const stones = w.stones ?? null;
  const returnedPiece = w.direction === "return" && w.kind === "piece";
  if (!touch && !stones) return null;
  return (
    <span className={cn("flex flex-col gap-0.5 text-sm text-ink-2", className)}>
      {touch ? (
        <span>
          <span className="num text-ink">{labels.touch(touch.value)}</span>
          {touch.measured ? null : <span> ({labels.fromLot})</span>}
          {touch.slipUrl ? (
            <>
              {" · "}
              <a href={touch.slipUrl} target="_blank" rel="noreferrer" className="-my-3 inline-block py-3 font-medium text-gold-deep hover:underline hover:underline-offset-4">
                {labels.seeSlip}
              </a>
            </>
          ) : null}
        </span>
      ) : null}
      {stones ? (
        <span>
          {labels.stones}{" "}
          <span className="num text-ink">
            {stones.count != null ? `${labels.stonesCount(stones.count)}, ` : ""}
            {labels.carats(stones.carats)}
          </span>
          {returnedPiece && w.net ? (
            <>
              {" · "}
              {labels.net} <Grams value={w.net} className="text-ink" />
            </>
          ) : null}
        </span>
      ) : null}
    </span>
  );
}
