import { LogOut, Menu } from "lucide-react";
import { logout } from "@/app/actions";
import { Avatar } from "@/components/otto/avatar";
import { Logo } from "@/components/otto/logo";
import { DemoLine, OwnerNav } from "@/components/otto/owner-nav";
import { OwnerHelp } from "@/components/otto/owner-help";
import { ownerHelpCopy } from "@/i18n/help";
import { pickLocale } from "@/i18n/locales";
import { getApi, isFakeApi, type User } from "@/lib/api";
import { inDemo } from "@/lib/demo";
import { getSessionToken } from "@/lib/session";

const ROLE: Record<User["role"], string> = { owner: "Owner", staff: "Staff", jeweller: "Jeweller" };

/** Who is signed in and how many drafts wait. Both optional: each page handles its own sign-in and errors. */
async function shellData(token: string | null): Promise<{ me: User | null; pending: number | null }> {
  if (!token) return { me: null, pending: null };
  const api = getApi(token);
  const [me, pending] = await Promise.allSettled([api.me(), api.listAgentActions("pending")]);
  return {
    me: me.status === "fulfilled" ? me.value : null,
    pending: pending.status === "fulfilled" ? pending.value.length : null,
  };
}

export default async function OwnerLayout({ children }: LayoutProps<"/">) {
  const demo = await inDemo();
  const token = await getSessionToken();
  const signedIn = !isFakeApi() && !!token;
  const { me, pending } = await shellData(token);
  const workshop = me?.workshop?.name ?? (demo ? "Sample workshop" : "Your workshop");
  // The "?" speaks in the signed-in person's own language.
  const lang = pickLocale(me?.language);
  const help = await ownerHelpCopy(lang);

  const signOut = signedIn ? (
    <form action={logout}>
      <button aria-label="Sign out" className="flex size-10 items-center justify-center rounded-full text-ink-2 hover:bg-surface-3 hover:text-ink">
        <LogOut className="size-[18px]" />
      </button>
    </form>
  ) : null;

  const person = me ? (
    <div className="flex items-center gap-3">
      <Avatar name={me.name} id={me.id} className="size-9 text-sm" />
      <div className="min-w-0 flex-1 leading-tight">
        <p className="truncate text-[15px] font-medium">{me.name}</p>
        <p className="text-sm text-ink-2">{ROLE[me.role] ?? me.role}</p>
      </div>
      {signOut}
    </div>
  ) : (
    signOut
  );

  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[256px_minmax(0,1fr)]">
      <div className="hidden bg-surface-2 lg:block">
      <aside className="sticky top-0 flex h-dvh flex-col px-4 py-7">
        <div className="px-3">
          <div className="flex items-center justify-between gap-3">
            <Logo href="/board" />
            <OwnerHelp copy={help} lang={lang} align="start" />
          </div>
          <p className="mt-3 truncate text-sm text-ink-2">{workshop}</p>
        </div>
        <nav aria-label="Main" className="mt-8">
          <OwnerNav pending={pending} />
        </nav>
        <div className="mt-auto px-3">{person}</div>
      </aside>
      </div>

      <header className="flex h-16 items-center justify-between gap-3 px-5 lg:hidden">
        <Logo href="/board" />
        <div className="flex items-center gap-2">
        <OwnerHelp copy={help} lang={lang} />
        <details className="group relative">
          <summary aria-label="Menu" className="flex size-12 items-center justify-center rounded-full bg-surface-2 hover:bg-surface-3">
            <Menu className="size-5" />
          </summary>
          <div className="absolute right-0 z-30 mt-2 w-72 rounded-[20px] bg-surface-2 p-3 shadow-float">
            <p className="px-3 pt-1 pb-3 text-sm text-ink-2">{workshop}</p>
            <nav aria-label="Main">
              <OwnerNav pending={pending} />
            </nav>
            {person ? <div className="mt-3 px-3 pb-1">{person}</div> : null}
          </div>
        </details>
        </div>
      </header>

      <main className="mx-auto w-full max-w-[1100px] px-5 pt-4 pb-16 sm:px-8 lg:px-12 lg:pt-12">
        {demo ? <DemoLine text={isFakeApi() ? "Fixtures mode. Names and numbers are placeholders." : "Sample workshop. Names and numbers are placeholders."} /> : null}
        {children}
      </main>
    </div>
  );
}
