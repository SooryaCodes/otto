"use client";

import { ArrowRight, Ellipsis, FileText, Inbox, MessageSquareWarning, Package, Scale, Stamp, Sun, Tablet, Users, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

interface Item {
  href: string;
  label: string;
  icon: LucideIcon;
}

/** The daily work: what is out, the lots, the people, and what Otto AI drafted. */
const DAILY: Item[] = [
  { href: "/board", label: "Today", icon: Sun },
  { href: "/lots", label: "Lots", icon: Package },
  { href: "/people", label: "People", icon: Users },
  { href: "/approvals", label: "Otto AI", icon: Inbox },
];

/** The paperwork around the gold. */
const RECORDS: Item[] = [
  { href: "/disputes", label: "Disputes", icon: Scale },
  { href: "/hallmarking", label: "Hallmarking", icon: Stamp },
  { href: "/papers", label: "Papers", icon: FileText },
  { href: "/grievances", label: "Complaints", icon: MessageSquareWarning },
];

/** The workshop tablet: a screen of its own, opened at the scale. */
const BENCH: Item = { href: "/bench", label: "Bench tablet", icon: Tablet };

function isActive(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`);
}

function Count({ n }: { n: number }) {
  return (
    <span
      aria-label={`${n} waiting`}
      className="num inline-flex h-6 min-w-6 items-center justify-center rounded-full bg-ink px-2 text-xs font-semibold text-ground"
    >
      {n}
    </span>
  );
}

/** Closes the phone's "More" sheet (a <details>) once a page is chosen. */
function closeSheet(e: React.MouseEvent<HTMLElement>) {
  e.currentTarget.closest("details")?.removeAttribute("open");
}

function Row({ item, pending, pathname }: { item: Item; pending: number | null; pathname: string }) {
  const active = isActive(pathname, item.href);
  const Icon = item.icon;
  return (
    <li>
      <Link
        href={item.href}
        aria-current={active ? "page" : undefined}
        onClick={closeSheet}
        className={cn(
          "flex h-11 items-center gap-3 rounded-[12px] px-3 text-[15px] transition-colors",
          active ? "bg-surface font-medium text-ink" : "text-ink hover:bg-surface-3/70",
        )}
      >
        <Icon aria-hidden className={cn("size-[18px] shrink-0", active ? "text-gold" : "text-ink-2")} />
        <span className="min-w-0 flex-1 truncate">{item.label}</span>
        {item.href === "/approvals" && pending ? <Count n={pending} /> : null}
      </Link>
    </li>
  );
}

/** The sidebar's sections: the daily work, then the records, each a plain list. */
export function OwnerNav({ pending }: { pending: number | null }) {
  const pathname = usePathname();
  return (
    <div className="space-y-7">
      <ul className="space-y-0.5">
        {DAILY.map((item) => (
          <Row key={item.href} item={item} pending={pending} pathname={pathname} />
        ))}
      </ul>
      <div>
        <p className="px-3 pb-2 text-[13px] text-ink-2">Records</p>
        <ul className="space-y-0.5">
          {RECORDS.map((item) => (
            <Row key={item.href} item={item} pending={pending} pathname={pathname} />
          ))}
        </ul>
      </div>
    </div>
  );
}

/** The bench tablet, kept apart at the foot of the sidebar: it opens a screen of its own. */
export function BenchLink() {
  const pathname = usePathname();
  return (
    <ul>
      <Row item={BENCH} pending={null} pathname={pathname} />
    </ul>
  );
}

/**
 * The phone's bar: the four daily screens and "More", which opens a sheet with the records,
 * the bench tablet and who is signed in. No sidebar squeezed onto a phone.
 */
export function PhoneTabs({ pending, more }: { pending: number | null; more: React.ReactNode }) {
  const pathname = usePathname();
  const moreActive = [...RECORDS, BENCH].some((i) => isActive(pathname, i.href)) || pathname === "/demo";
  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-30 bg-surface pb-[env(safe-area-inset-bottom)] shadow-[0_-1px_0_rgba(28,20,11,0.06)] lg:hidden"
    >
      <ul className="mx-auto grid h-16 max-w-xl grid-cols-5">
        {DAILY.map(({ href, label, icon: Icon }) => {
          const active = isActive(pathname, href);
          return (
            <li key={href} className="relative">
              <Link
                href={href}
                aria-current={active ? "page" : undefined}
                className={cn("flex h-full flex-col items-center justify-center gap-1 text-xs", active ? "font-semibold text-ink" : "text-ink-2")}
              >
                <Icon aria-hidden className={cn("size-5", active ? "text-gold" : "text-ink-2")} />
                {label}
              </Link>
              {href === "/approvals" && pending ? (
                <span
                  aria-hidden
                  className="num pointer-events-none absolute top-1.5 left-1/2 ml-1.5 inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-ink px-1 text-[11px] font-semibold text-ground"
                >
                  {pending}
                </span>
              ) : null}
            </li>
          );
        })}
        <li>
          <details className="group h-full">
            <summary className={cn("flex h-full flex-col items-center justify-center gap-1 text-xs", moreActive ? "font-semibold text-ink" : "text-ink-2")}>
              <Ellipsis aria-hidden className={cn("size-5", moreActive ? "text-gold" : "text-ink-2")} />
              More
            </summary>
            {/* A tap outside the sheet closes it. */}
            <div aria-hidden onClick={closeSheet} className="fixed inset-x-0 top-0 bottom-[calc(4rem+env(safe-area-inset-bottom))] z-30 bg-ink/25" />
            <div className="fixed inset-x-0 bottom-[calc(4rem+env(safe-area-inset-bottom))] z-40 mx-auto max-w-xl rounded-t-[20px] bg-surface-2 p-3 shadow-float">
              <ul className="space-y-0.5">
                {[...RECORDS, BENCH].map((item) => (
                  <Row key={item.href} item={item} pending={null} pathname={pathname} />
                ))}
              </ul>
              {more}
            </div>
          </details>
        </li>
      </ul>
    </nav>
  );
}

/**
 * The quiet mark that this is the sample workshop: a gold dot, the words, and the way to the
 * sample's controls (reply as a karigar, start over). Hidden on that page itself.
 */
export function SampleMark({ className }: { className?: string }) {
  const pathname = usePathname();
  return (
    <div className={cn("rounded-[14px] bg-gold-wash px-3 py-3", className)}>
      <p className="flex items-center gap-2 text-sm font-medium text-ink">
        <span aria-hidden className="size-2 shrink-0 rounded-full bg-gold" />
        Sample workshop
      </p>
      <p className="mt-0.5 pl-4 text-[13px] text-ink-2">Made-up names and numbers.</p>
      {pathname === "/demo" ? null : (
        <Link
          href="/demo"
          onClick={closeSheet}
          className="mt-1 ml-4 inline-flex min-h-8 items-center gap-1 text-[13px] font-medium text-gold-deep hover:underline hover:underline-offset-4"
        >
          Reply as a karigar <ArrowRight aria-hidden className="size-3.5" />
        </Link>
      )}
    </div>
  );
}

/** The phone's one line for the sample workshop, under the top bar. */
export function SampleLine() {
  const pathname = usePathname();
  return (
    <p className="flex items-center gap-2 text-sm text-ink-2">
      <span aria-hidden className="size-1.5 shrink-0 rounded-full bg-gold" />
      <span className="min-w-0 truncate">Made-up names and numbers</span>
      {pathname === "/demo" ? null : (
        <Link
          href="/demo"
          className="ml-auto inline-flex min-h-10 shrink-0 items-center font-medium whitespace-nowrap text-gold-deep hover:underline hover:underline-offset-4"
        >
          Reply as a karigar
        </Link>
      )}
    </p>
  );
}
