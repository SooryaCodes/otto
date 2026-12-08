import { ChevronRight } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { ApiProblem } from "@/components/otto/api-problem";
import { Avatar } from "@/components/otto/avatar";
import { EmptyState } from "@/components/otto/empty-state";
import { Grams } from "@/components/otto/grams";
import { Money } from "@/components/otto/money";
import { Status } from "@/components/otto/status";
import { localeEnglishNames, type Locale } from "@/i18n/locales";
import type { BoardRow, Party } from "@/lib/api";
import { formatDay, gramsNumber } from "@/lib/format";
import { riskLabel, riskTone } from "@/lib/labels";
import { load } from "@/lib/load";
import { orLogin, ownerApi } from "@/lib/session";

export const metadata: Metadata = { title: "People" };

const TYPE: Record<Party["type"], string> = { karigar: "Karigar", specialist: "Specialist", shop: "Shop" };

/**
 * Everyone the workshop hands gold to or works for: karigars first, by the gold each holds, then
 * the shops. Each row opens that person's account.
 */
export default async function PeoplePage() {
  const api = await ownerApi("/people");
  const res = await load(() => orLogin("/people", () => Promise.all([api.getBoard(), api.listParties()])));
  if (!res.ok) return <ApiProblem error={res.error} />;
  const [board, parties] = res.data;

  const rows = new Map(board.karigars.map((r) => [r.party.id, r]));
  const workers = parties
    .filter((p) => p.type !== "shop")
    .sort((a, b) => gramsNumber(rows.get(b.id)?.heldFine ?? "0") - gramsNumber(rows.get(a.id)?.heldFine ?? "0") || a.name.localeCompare(b.name));
  const shops = parties.filter((p) => p.type === "shop").sort((a, b) => a.name.localeCompare(b.name));

  return (
    <div className="space-y-10">
      <header className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
        <h1 className="title">People</h1>
        <p className="text-ink-2">
          {workers.length} {workers.length === 1 ? "karigar" : "karigars"}
          {shops.length ? `, ${shops.length} ${shops.length === 1 ? "shop" : "shops"}` : ""}
        </p>
      </header>

      {parties.length === 0 ? <EmptyState art="stools">No one yet. People show here once gold is given to them.</EmptyState> : null}

      {workers.length ? (
        <section aria-labelledby="karigars" className="space-y-4">
          <h2 id="karigars" className="text-lg font-semibold">
            Karigars
          </h2>
          <ul className="rounded-[20px] bg-surface p-2 sm:p-3">
            {workers.map((p) => (
              <PersonRow key={p.id} party={p} row={rows.get(p.id)} />
            ))}
          </ul>
        </section>
      ) : null}

      {shops.length ? (
        <section aria-labelledby="shops" className="space-y-4">
          <h2 id="shops" className="text-lg font-semibold">
            Shops
          </h2>
          <ul className="rounded-[20px] bg-surface p-2 sm:p-3">
            {shops.map((p) => (
              <PersonRow key={p.id} party={p} />
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}

function PersonRow({ party, row }: { party: Party; row?: BoardRow }) {
  const language = localeEnglishNames[party.language as Locale] ?? party.language;
  const due = row?.nextDue ? `due ${formatDay(row.nextDue)}` : null;
  const lots = row ? (row.openLots === 1 ? "1 open lot" : `${row.openLots} open lots`) : null;
  // Under the "Karigars" and "Shops" headings the kind says nothing again; only a specialist is named as one.
  const note = [party.type === "specialist" ? TYPE.specialist : null, language, lots, due].filter(Boolean).join(" · ");
  return (
    <li>
      <Link href={`/people/${party.id}`} className="flex min-h-16 items-center gap-4 rounded-[14px] px-3 py-3 transition-colors hover:bg-surface-2">
        <Avatar name={party.name} id={party.id} />
        <div className="min-w-0 flex-1">
          <p className="truncate font-medium">{party.name}</p>
          <p className="text-sm text-ink-2 sm:truncate">{note}</p>
        </div>
        {row ? (
          <div className="shrink-0 text-right">
            <p className="font-semibold">
              <Grams value={row.heldFine} />
            </p>
            <div className="mt-0.5 flex items-center justify-end gap-3">
              {row.owedPaise > 0 ? (
                <span className="hidden text-sm text-ink-2 sm:inline">
                  owed <Money paise={row.owedPaise} />
                </span>
              ) : null}
              <Status tone={riskTone[row.risk]}>{riskLabel[row.risk]}</Status>
            </div>
          </div>
        ) : null}
        <ChevronRight aria-hidden className="size-4 shrink-0 text-ink-3" />
      </Link>
    </li>
  );
}
