import Link from "next/link";
import { logout } from "@/app/actions";
import { Logo } from "@/components/otto/logo";
import { Simulated } from "@/components/otto/simulated";
import { isFakeApi } from "@/lib/api";
import { inDemo } from "@/lib/demo";
import { getSessionToken } from "@/lib/session";

const nav = [
  { href: "/board", label: "Board" },
  { href: "/approvals", label: "Otto AI" },
  { href: "/bench", label: "Bench" },
];

export default async function OwnerLayout({ children }: LayoutProps<"/">) {
  const demo = await inDemo();
  const signedIn = !isFakeApi() && !!(await getSessionToken());
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="border-b bg-ivory/90 backdrop-blur">
        <div className="mx-auto flex h-14 w-full max-w-6xl items-center justify-between gap-4 px-4">
          <Logo />
          <nav className="flex items-center gap-1 text-sm">
            {nav.map((item) => (
              <Link key={item.href} href={item.href} className="rounded-full px-3 py-1.5 text-muted-foreground hover:bg-sand hover:text-foreground">
                {item.label}
              </Link>
            ))}
            {signedIn ? (
              <form action={logout}>
                <button className="rounded-full px-3 py-1.5 text-muted-foreground hover:bg-sand hover:text-foreground">Sign out</button>
              </form>
            ) : null}
          </nav>
        </div>
      </header>
      {demo ? (
        <div className="border-b border-dashed border-gold-accent/50 bg-gold-soft/25">
          <p className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-center gap-2 px-4 py-2 text-center text-sm text-gold">
            <Simulated />
            {isFakeApi() ? "Fixtures mode: sample workshop, placeholder names and numbers." : "Sample workshop: placeholder names and numbers."}
            <Link href="/demo" className="font-medium underline underline-offset-4">
              Demo controls
            </Link>
          </p>
        </div>
      ) : null}
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:py-10">{children}</main>
    </div>
  );
}
