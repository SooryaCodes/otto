import { ArrowRight } from "lucide-react";
import Link from "next/link";
import type { MonthMeterView, OwnerGrievance } from "@/lib/api";
import { formatDate } from "@/lib/format";
import { Disclosure } from "./disclosure";
import { MeterRates, monthLine } from "./lot-messages";
import { Money } from "./money";
import { Simulated } from "./simulated";
import { Status } from "./status";

/** "2026-11" -> "November". */
function monthName(month: string): string {
  return new Intl.DateTimeFormat("en-IN", { month: "long", timeZone: "UTC" }).format(new Date(`${month}-01T00:00:00Z`));
}

/**
 * Two small cards under the board: open complaints (with the nearest answer date) and what
 * WhatsApp has cost this month. Either hides when its call failed.
 */
export function BoardTrust({ open, meter }: { open: OwnerGrievance[] | null; meter: MonthMeterView | null }) {
  if (!open && !meter) return null;
  const overdue = open?.filter((g) => g.overdue).length ?? 0;
  const next = open?.filter((g) => !g.overdue).sort((a, b) => a.daysLeft - b.daysLeft)[0];
  return (
    <section aria-label="Complaints and messages" className="mt-12 grid gap-4 md:grid-cols-2">
      {open ? (
        <Link href="/grievances" className="group flex flex-col rounded-[20px] bg-surface p-5 transition-colors hover:bg-surface-2 sm:p-6">
          <p className="text-ink-2">Open complaints</p>
          <p className="num mt-2 text-3xl font-semibold">{open.length}</p>
          <div className="mt-2 text-sm text-ink-2">
            {overdue > 0 ? (
              <Status tone="bad">{overdue === 1 ? "1 is late" : `${overdue} are late`}</Status>
            ) : next ? (
              `Next answer due ${formatDate(next.dueDate)}`
            ) : (
              "None waiting for an answer."
            )}
          </div>
          <span className="mt-auto inline-flex items-center gap-1 pt-4 text-sm font-medium text-gold-deep group-hover:underline group-hover:underline-offset-4">
            Answer complaints <ArrowRight className="size-4" />
          </span>
        </Link>
      ) : null}
      {meter ? (
        <div className="rounded-[20px] bg-surface p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-ink-2">WhatsApp in {monthName(meter.month)}</p>
            {meter.simulated ? <Simulated /> : null}
          </div>
          <p className="mt-2 text-3xl font-semibold">
            <Money paise={meter.totalWithGstPaise} text={meter.totalWithGstText} />
          </p>
          <p className="mt-2 text-sm text-ink-2">
            With GST. {monthLine(meter)}
            {meter.withheld > 0 ? `, ${meter.withheld} not sent` : ""}.
          </p>
          <Disclosure label="Rates" className="mt-2">
            <MeterRates meter={meter} />
          </Disclosure>
        </div>
      ) : null}
    </section>
  );
}
