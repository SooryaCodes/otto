import { Check, ChevronDown, Languages } from "lucide-react";
import Link from "next/link";
import { localeNames, switcherOrder, type Locale } from "@/i18n/locales";
import { cn } from "@/lib/utils";

/**
 * The language menu: the current language as a quiet button, the others in a
 * small floating sheet. Plain links, no script: each keeps the page's query and sets ?lang=.
 */
export function LangSwitcher({
  current,
  path,
  query = {},
  className,
}: {
  current: Locale;
  path: string;
  query?: Record<string, string | undefined>;
  className?: string;
}) {
  return (
    // Keyed by language so the menu is closed again after a switch.
    <details key={current} className={cn("group relative", className)}>
      <summary
        aria-label={`Language: ${localeNames[current]}`}
        className="inline-flex h-12 items-center gap-2 rounded-full bg-surface-2 pr-3 pl-4 text-[15px] font-medium hover:bg-surface-3"
      >
        <Languages aria-hidden className="size-4 text-ink-2" />
        <span lang={current}>{localeNames[current]}</span>
        <ChevronDown aria-hidden className="size-4 text-ink-2 transition-transform group-open:rotate-180" />
      </summary>
      <nav aria-label="Language" className="absolute right-0 z-20 mt-2 w-48 rounded-[14px] bg-surface p-1.5 shadow-float">
        {switcherOrder.map((locale) => {
          const params = new URLSearchParams();
          for (const [k, v] of Object.entries(query)) if (v) params.set(k, v);
          params.set("lang", locale);
          const active = locale === current;
          return (
            <Link
              key={locale}
              href={`${path}?${params.toString()}`}
              lang={locale}
              aria-current={active ? "true" : undefined}
              prefetch={false}
              className={cn("flex h-12 items-center justify-between rounded-[10px] px-3 text-base hover:bg-surface-2", active && "font-semibold")}
            >
              {localeNames[locale]}
              {active ? <Check aria-hidden className="size-4 text-gold" /> : null}
            </Link>
          );
        })}
      </nav>
    </details>
  );
}
