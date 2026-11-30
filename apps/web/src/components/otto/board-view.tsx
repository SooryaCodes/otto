import { ArrowRight } from "lucide-react";
import Link from "next/link";
import type { Board, Lot } from "@/lib/api";
import { localeNames } from "@/i18n/locales";
import { formatDay, karat } from "@/lib/format";
import { riskLabel, riskTone, verdictLabel, verdictTone } from "@/lib/labels";
import { Grams } from "./grams";
import { Money } from "./money";
import { Pill } from "./pill";
import { Simulated } from "./simulated";

/** The owner's and jeweller's board: totals, one row per karigar, open lots. Shows only what GET /board returns. */
export function BoardView({ board, lots, today }: { board: Board; lots: Lot[]; today: string }) {
  const { totals } = board;
  const needsYou = totals.needsYou;
  return (
    <div className="space-y-10">
      <div className="flex flex-col items-center gap-2 text-center">
        <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">Karigars</h1>
        <p className="text-muted-foreground">
          {formatDay(today)} · {board.karigars.length} karigars · {totals.openLots} open lots
        </p>
      </div>

      <section aria-label="Totals" className="grid grid-cols-2 gap-x-6 gap-y-6 lg:grid-cols-4">
        <Stat label="Gold out with karigars, pure" value={<Grams value={totals.heldFine} />} note="every gram confirmed by both sides" />
        <Stat label="Open lots" value={<span className="num">{totals.openLots}</span>} />
        <Stat
          label="At risk"
          value={<span className={totals.atRisk > 0 ? "num text-alert" : "num"}>{totals.atRisk}</span>}
          note="lots on watch or late"
        />
        <Stat label="Owed to karigars" value={<Money paise={totals.owedPaise} />} />
      </section>

      {board.alerts.length > 0 || needsYou ? (
        <section aria-labelledby="needs-you" className="space-y-4">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 id="needs-you" className="text-xl font-semibold">
              Needs you
            </h2>
            <Link href="/approvals" className="inline-flex items-center gap-1 text-sm font-medium text-gold hover:underline">
              {needsYou ? `${needsYou} drafts from Otto AI` : "Otto AI drafts"} <ArrowRight className="size-4" />
            </Link>
          </div>
          <p className="-mt-2 text-sm text-muted-foreground">Otto AI drafted these. Nothing goes out until you approve.</p>
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {board.alerts.map((alert, i) => (
              <li key={alert.id ?? `${alert.kind}-${i}`} className="rounded-xl border bg-card p-4">
                <p className="font-medium">
                  {alert.title ?? alert.text}
                  {alert.simulated ? <Simulated className="ml-2" /> : null}
                </p>
                {alert.title && alert.body ? <p className="mt-1 text-sm text-muted-foreground">{alert.body}</p> : null}
                {alert.lotId ? (
                  <Link href={`/lots/${alert.lotId}`} className="mt-2 inline-block text-sm font-medium text-gold hover:underline">
                    See the lot
                  </Link>
                ) : null}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section aria-labelledby="karigars" className="space-y-3">
        <h2 id="karigars" className="sr-only">
          One row per karigar
        </h2>
        <div className="overflow-x-auto rounded-xl border bg-card">
          <table className="w-full min-w-[760px] text-sm">
            <thead>
              <tr className="border-b-2 border-foreground/80 text-left text-muted-foreground">
                <th className="px-4 py-3 font-normal">Karigar</th>
                <th className="px-4 py-3 text-right font-normal">Held, pure</th>
                <th className="px-4 py-3 text-right font-normal">Open lots</th>
                <th className="px-4 py-3 font-normal">Next due</th>
                <th className="px-4 py-3 font-normal">Risk</th>
                <th className="px-4 py-3 font-normal">Loss against terms</th>
                <th className="px-4 py-3 text-right font-normal">Owed</th>
              </tr>
            </thead>
            <tbody>
              {board.karigars.map((row) => (
                <tr key={row.party.id} className="border-b last:border-0">
                  <td className="px-4 py-3">
                    <div className="font-medium">{row.party.name}</div>
                    <div className="text-xs text-muted-foreground">
                      {row.party.type === "specialist" ? "Specialist" : "Karigar"} · {localeNames[row.party.language] ?? row.party.language}
                    </div>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <Grams value={row.heldFine} />
                  </td>
                  <td className="num px-4 py-3 text-right">{row.openLots}</td>
                  <td className="px-4 py-3">{row.nextDue ? formatDay(row.nextDue) : <span className="text-muted-foreground">None</span>}</td>
                  <td className="px-4 py-3">
                    <Pill tone={riskTone[row.risk]}>{riskLabel[row.risk]}</Pill>
                  </td>
                  <td className="px-4 py-3">
                    {row.lossVerdict ? (
                      <Pill tone={verdictTone[row.lossVerdict]}>{verdictLabel[row.lossVerdict]}</Pill>
                    ) : (
                      <span className="text-muted-foreground">No piece back yet</span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-right">
                    {row.owedPaise > 0 ? <Money paise={row.owedPaise} /> : <span className="text-muted-foreground">nil</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="text-center text-xs text-muted-foreground">
          Each karigar sees only his own row, in his own language. Pure gold is weight × purity, worked out by the API.
        </p>
      </section>

      <section aria-labelledby="open-lots" className="space-y-3">
        <h2 id="open-lots" className="text-xl font-semibold">
          Open lots
        </h2>
        {lots.length === 0 ? (
          <p className="text-sm text-muted-foreground">No open lots.</p>
        ) : (
          <ul className="grid gap-3 sm:grid-cols-2">
            {lots.map((lot) => (
              <li key={lot.id}>
                <Link href={`/lots/${lot.id}`} className="flex items-center justify-between gap-4 rounded-xl border bg-card p-4 transition-colors hover:border-gold-accent">
                  <div className="min-w-0">
                    <p className="truncate font-medium">{lot.item}</p>
                    <p className="text-sm text-muted-foreground">
                      {lot.ref} · {lot.karigar.name} · {karat(lot.purityPpt)}
                      {lot.dueDate ? ` · due ${formatDay(lot.dueDate)}` : ""}
                    </p>
                    <p className="mt-1 text-sm">
                      Issued <Grams value={lot.issued} /> · back <Grams value={lot.returned} />
                    </p>
                  </div>
                  <Pill tone={riskTone[lot.risk]}>{riskLabel[lot.risk]}</Pill>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function Stat({ label, value, note }: { label: string; value: React.ReactNode; note?: string }) {
  return (
    <div className="border-t-2 border-foreground/85 pt-3">
      <p className="text-sm text-muted-foreground">{label}</p>
      <p className="mt-1 text-2xl font-semibold sm:text-3xl">{value}</p>
      {note ? <p className="mt-1 text-xs text-muted-foreground">{note}</p> : null}
    </div>
  );
}
