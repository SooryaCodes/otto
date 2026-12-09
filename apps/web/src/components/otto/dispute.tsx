import Link from "next/link";
import type { getTranslations } from "next-intl/server";
import { Avatar } from "@/components/otto/avatar";
import { Grams } from "@/components/otto/grams";
import { Status } from "@/components/otto/status";
import type { Locale } from "@/i18n/locales";
import type { Dispute, DisputeStage, KarigarDispute, WeighingStatus } from "@/lib/api";
import { formatDateTime } from "@/lib/format";
import type { Tone } from "@/lib/labels";

/** The "disputes" namespace, in the owner's language or his. */
export type DisputeWords = Awaited<ReturnType<typeof getTranslations<"disputes">>>;

/** Open steps wait on someone, so they read as "watch"; a close is done unless the agreed weighing still waits for his OK. */
export function stageTone(stage: DisputeStage, correction?: { status: WeighingStatus } | null): Tone {
  if (stage !== "closed") return "watch";
  if (correction?.status === "pending") return "watch";
  if (correction?.status === "disputed") return "bad";
  return "good";
}

/** The words for a step: a touch dispute starts at the usual touch gap, not the scale gap. */
export function stageKey(stage: DisputeStage, kind: Dispute["kind"]): DisputeStage | "scale_gap_touch" {
  return stage === "scale_gap" && kind === "touch" ? "scale_gap_touch" : stage;
}

/** "12.000 g" for a weight dispute, "touch 75.00" for a touch one: what the two sides differ on. */
export function disputedValue(d: { kind: Dispute["kind"]; weighing: { weight: string | null; touch: string | null } }, t: DisputeWords): React.ReactNode {
  if (d.kind === "touch" && d.weighing.touch) return t("owner.touchRead", { touch: d.weighing.touch });
  return <Grams value={d.weighing.weight} />;
}

/** One dispute as a list row: who, which lot and what, then the step it is at. */
export function DisputeRow({ d, t, locale }: { d: Dispute; t: DisputeWords; locale: Locale }) {
  const closed = d.stage === "closed";
  return (
    <li>
      <Link href={`/disputes/${encodeURIComponent(d.id)}`} className="flex min-h-16 items-center gap-3 rounded-[14px] px-3 py-3 transition-colors hover:bg-surface-2">
        <Avatar name={d.party.name} id={d.party.id} />
        <div className="min-w-0 flex-1">
          <p className="font-medium">{d.party.name}</p>
          <p className="text-sm text-ink-2">
            {d.lot.ref} {d.lot.item} · {disputedValue(d, t)}
          </p>
          {closed && d.correction ? (
            <p className="text-sm text-ink-2">
              {t("owner.agreedWeight", { weight: d.correction.weight ?? "" })}
              {d.kind === "touch" && d.correction.touch ? ` · ${t("owner.agreedTouch", { touch: d.correction.touch })}` : ""} · {t(`owner.agreedStatus.${d.correction.status}`)}
            </p>
          ) : null}
          <Status tone={stageTone(d.stage, d.correction)} className="mt-1 whitespace-normal sm:hidden">
            {t(`stage.${stageKey(d.stage, d.kind)}`)}
          </Status>
        </div>
        <div className="hidden shrink-0 text-right sm:block">
          <Status tone={stageTone(d.stage, d.correction)}>{t(`stage.${stageKey(d.stage, d.kind)}`)}</Status>
          <p className="mt-0.5 text-sm text-ink-2">
            {closed ? t("owner.closedOn", { date: formatDateTime(d.closedAt, locale) }) : t("owner.since", { date: formatDateTime(d.createdAt, locale) })}
          </p>
        </div>
      </Link>
    </li>
  );
}

/** The agreed value as he reads it: "12.480 g", or "12.000 g, Touch 74.60" when the touch was agreed. */
function agreedValue(c: NonNullable<KarigarDispute["correction"]>, kind: KarigarDispute["kind"], t: DisputeWords): string {
  const weight = c.weight ? `${c.weight}\u202Fg` : "";
  return kind === "touch" && c.touch ? [weight, t("owner.touchRead", { touch: c.touch })].filter(Boolean).join(", ") : weight;
}

/**
 * For the karigar, on his account and his confirm link: that this weighing is in dispute, the step
 * it is at, and, once an agreed weighing waits for his OK, the button that opens it.
 */
export function KarigarDisputeNote({ d, t, check, className }: { d: KarigarDispute; t: DisputeWords; check: React.ReactNode; className?: string }) {
  const c = d.correction;
  return (
    <div className={className}>
      {d.stage === "closed" ? (
        <p className="text-[15px] font-semibold">{t("karigar.closed")}</p>
      ) : (
        <p className="text-[15px]">
          <span className="font-semibold">{t("karigar.inDispute")}</span>
          <span className="text-ink-2">
            {" · "}
            {t("karigar.nowAt", { stage: t(`stage.${stageKey(d.stage, d.kind)}`) })}
            {d.stage === "assay" && d.assayCentre ? ` · ${t("karigar.assayAt", { centre: d.assayCentre })}` : ""}
          </span>
        </p>
      )}
      {c ? (
        <p className="mt-1 text-[15px] text-ink-2">
          {c.status === "pending"
            ? t("karigar.agreedWaits", { value: agreedValue(c, d.kind, t) })
            : c.status === "locked"
              ? t("karigar.agreedLocked", { value: agreedValue(c, d.kind, t) })
              : t("karigar.agreedProblem", { value: agreedValue(c, d.kind, t) })}
        </p>
      ) : d.stage !== "closed" ? (
        <p className="mt-1 text-sm text-ink-2">{t("karigar.nothingLocked")}</p>
      ) : null}
      {c?.status === "pending" && c.confirmUrl ? (
        <a
          href={c.confirmUrl}
          className="mt-3 flex min-h-12 w-full items-center justify-center rounded-full bg-ink px-5 py-2.5 text-center text-base leading-snug font-semibold text-ground active:translate-y-px"
        >
          {check}
        </a>
      ) : null}
    </div>
  );
}
