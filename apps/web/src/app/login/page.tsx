import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { Simulated } from "@/components/otto/simulated";
import { isFakeApi } from "@/lib/api";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Sign in" };

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const { next } = await searchParams;
  const target = typeof next === "string" && next.startsWith("/") ? next : "/board";
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-sm flex-col items-center justify-center gap-6 px-4 py-10 text-center">
      <Link href="/">
        <Image src="/otto.png" alt="Otto" width={72} height={66} priority />
      </Link>
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Sign in to your workshop</h1>
        <p className="mt-1 text-sm text-muted-foreground">For owners and staff. Karigars never sign in: they use the link sent on WhatsApp.</p>
      </div>
      {isFakeApi() ? (
        <p className="text-sm text-muted-foreground">
          <Simulated>Fixtures mode</Simulated> Any phone and password opens the sample workshop.
        </p>
      ) : null}
      <div className="w-full rounded-2xl border bg-card p-5">
        <LoginForm next={target} />
      </div>
      <Link href="/demo" className="text-sm font-medium text-gold hover:underline">
        Or try the sample workshop
      </Link>
    </main>
  );
}
