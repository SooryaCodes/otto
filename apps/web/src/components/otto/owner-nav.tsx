"use client";

import { FileText, Inbox, MessageSquareWarning, Package, Stamp, Sun, Tablet } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

const ITEMS = [
  { href: "/board", label: "Today", icon: Sun },
  { href: "/lots", label: "Lots", icon: Package },
  { href: "/approvals", label: "Otto AI", icon: Inbox },
  { href: "/bench", label: "Bench", icon: Tablet },
  { href: "/grievances", label: "Complaints", icon: MessageSquareWarning },
  { href: "/hallmarking", label: "Hallmarking", icon: Stamp },
  { href: "/papers", label: "Papers", icon: FileText },
] as const;

/** The owner's nav: plain rows, the active one filled with the surface colour. */
export function OwnerNav({ pending }: { pending: number | null }) {
  const pathname = usePathname();
  return (
    <ul className="space-y-1">
      {ITEMS.map(({ href, label, icon: Icon }) => {
        const active = pathname === href || pathname.startsWith(`${href}/`);
        return (
          <li key={href}>
            <Link
              href={href}
              aria-current={active ? "page" : undefined}
              // Close the phone menu (a <details>) once a page is chosen.
              onClick={(e) => e.currentTarget.closest("details")?.removeAttribute("open")}
              className={cn(
                "flex h-12 items-center gap-3 rounded-[14px] px-3 text-[15px] transition-colors",
                active ? "bg-surface font-medium text-ink" : "text-ink hover:bg-surface-3/70",
              )}
            >
              <Icon aria-hidden className={cn("size-[18px]", active ? "text-gold" : "text-ink-2")} />
              <span className="flex-1">{label}</span>
              {href === "/approvals" && pending ? (
                <span aria-label={`${pending} waiting`} className="num inline-flex h-6 min-w-6 items-center justify-center rounded-full bg-ink px-2 text-xs font-semibold text-ground">
                  {pending}
                </span>
              ) : null}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

/** One quiet line saying this is the sample workshop. Hidden on the demo page itself. */
export function DemoLine({ text }: { text: string }) {
  const pathname = usePathname();
  if (pathname === "/demo") return null;
  return (
    <p className="mb-8 text-sm text-ink-2">
      <span aria-hidden className="mr-2 inline-block size-1.5 rounded-full bg-gold align-middle" />
      {text}{" "}
      <Link href="/demo" className="font-medium whitespace-nowrap text-gold-deep hover:underline hover:underline-offset-4">
        Demo controls
      </Link>
    </p>
  );
}
