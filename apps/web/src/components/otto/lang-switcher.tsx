import Link from "next/link";
import { localeNames, switcherOrder, type Locale } from "@/i18n/locales";
import { cn } from "@/lib/utils";

/** Plain links, no script: each keeps the page's own query and sets ?lang=. */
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
    <nav aria-label="Language" className={cn("flex flex-wrap items-center justify-end gap-x-3 gap-y-1 text-sm", className)}>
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
            className={cn("font-medium text-gold hover:underline", active && "text-foreground underline underline-offset-4")}
          >
            {localeNames[locale]}
          </Link>
        );
      })}
    </nav>
  );
}
