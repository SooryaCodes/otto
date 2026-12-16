import Link from "next/link";
import type { ReactNode } from "react";

/** The top row of the public pages: the name on the left, at most a link or two on the right. */
export function SiteTop({ children }: { children?: ReactNode }) {
  return (
    <nav aria-label="Main" className="lp-frame flex items-center justify-between gap-6 pt-7 lg:pt-11">
      <Link href="/" className="lp-mark">
        Otto
      </Link>
      {children ? <div className="lp-top-links">{children}</div> : null}
    </nav>
  );
}
