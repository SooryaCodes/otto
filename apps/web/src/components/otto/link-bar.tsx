import { Lock } from "lucide-react";
import Image from "next/image";

/**
 * The top of every page a karigar, a guardian or a lender opens from a link: whose page this is (the Otto
 * mark), then help and his language; under them, one full-width line that says the link is his and safe.
 * The line used to share the row with the buttons and broke into three short lines in Malayalam.
 */
export function LinkBar({ secure, children }: { secure: string; children?: React.ReactNode }) {
  return (
    <div className="pt-2 pb-1">
      <div className="flex min-h-14 items-center justify-between gap-3">
        <span className="inline-flex items-center gap-2" lang="en">
          <Image src="/otto.png" alt="" width={28} height={26} priority className="shrink-0" />
          <span className="display text-xl leading-none">Otto</span>
        </span>
        {children ? <div className="flex shrink-0 items-center gap-2">{children}</div> : null}
      </div>
      <p className="mt-1 flex items-start gap-1.5 text-[13px] leading-snug text-ink-2">
        <Lock className="mt-[3px] size-3.5 shrink-0" aria-hidden /> <span>{secure}</span>
      </p>
    </div>
  );
}
