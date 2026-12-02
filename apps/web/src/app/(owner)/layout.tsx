import { LogOut } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { logout } from "@/app/actions";
import { Avatar } from "@/components/otto/avatar";
import { BenchLink, OwnerNav, PhoneTabs, SampleLine, SampleMark } from "@/components/otto/owner-nav";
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

/** The Otto mark and the workshop's name: whose ledger this is. */
function Workshop({ name }: { name: string }) {
  return (
    <Link href="/board" className="flex min-w-0 items-center gap-2.5 rounded-[12px]" aria-label={`Otto, ${name}`}>
      <Image src="/otto.png" alt="" width={36} height={33} priority className="h-auto w-9 shrink-0" />
      <span className="min-w-0 leading-tight">
        <span className="display block text-xl">Otto</span>
        <span className="block truncate text-[13px] text-ink-2">{name}</span>
      </span>
    </Link>
  );
}

/** The signed-in person: name, then role. When the name is only the role ("Owner"), the role is not said twice. */
function Person({ me, signOut }: { me: User; signOut: React.ReactNode }) {
  const role = ROLE[me.role] ?? me.role;
  const second = me.name.trim().toLowerCase() === role.toLowerCase() ? "Signed in" : role;
  return (
    <div className="flex items-center gap-3 px-3">
      <Avatar name={me.name} id={me.id} className="size-9 text-sm" />
      <div className="min-w-0 flex-1 leading-tight">
        <p className="truncate text-[15px] font-medium">{me.name}</p>
        <p className="truncate text-[13px] text-ink-2">{second}</p>
      </div>
      {signOut}
    </div>
  );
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

  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[264px_minmax(0,1fr)]">
      {/* Wide screens: a full-height sidebar that stays put while the page scrolls. */}
      <div className="hidden bg-surface-2 lg:block">
        <aside className="sticky top-0 flex h-dvh flex-col overflow-y-auto px-4 pt-6 pb-4">
          <div className="flex items-center justify-between gap-2 px-2">
            <Workshop name={workshop} />
            <OwnerHelp copy={help} lang={lang} align="start" />
          </div>
          <nav aria-label="Main" className="mt-8">
            <OwnerNav pending={pending} />
          </nav>
          <div className="mt-auto space-y-3 pt-8">
            {demo ? <SampleMark /> : null}
            <BenchLink />
            {me ? <Person me={me} signOut={signOut} /> : signOut ? <div className="px-3">{signOut}</div> : null}
          </div>
        </aside>
      </div>

      {/* Phones and tablets: a top bar with the workshop, and the tab bar at the bottom. */}
      <header className="sticky top-0 z-20 bg-ground lg:hidden">
        <div className="flex h-16 items-center justify-between gap-3 px-5 sm:px-8">
          <Workshop name={workshop} />
          <OwnerHelp copy={help} lang={lang} />
        </div>
      </header>
      <PhoneTabs
        pending={pending}
        more={
          me || signOut ? (
            <div className="mt-3 rounded-[14px] bg-surface py-2">{me ? <Person me={me} signOut={signOut} /> : <div className="px-3">{signOut}</div>}</div>
          ) : null
        }
      />

      <main className="mx-auto w-full max-w-[1100px] px-5 pt-2 pb-32 sm:px-8 lg:px-12 lg:pt-12 lg:pb-20">
        {demo ? (
          <div className="mb-6 lg:hidden">
            <SampleLine />
          </div>
        ) : null}
        {children}
      </main>
    </div>
  );
}
