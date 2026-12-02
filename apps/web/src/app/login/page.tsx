import type { Metadata } from "next";
import Link from "next/link";
import { Art } from "@/components/otto/art";
import { Logo } from "@/components/otto/logo";
import { Simulated } from "@/components/otto/simulated";
import { isFakeApi } from "@/lib/api";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Sign in" };

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const { next } = await searchParams;
  const target = typeof next === "string" && next.startsWith("/") ? next : "/board";
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="flex h-16 shrink-0 items-center px-5 sm:px-8">
        <Logo />
      </header>
      <main className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center px-5 pb-12">
        <Art name="bench" preload sizes="(min-width: 640px) 200px, 128px" className="mx-auto w-32 sm:w-[200px]" />
        <div className="mt-5 text-center">
          <h1 className="title">Sign in</h1>
          <p className="mt-2 text-ink-2">For owners and staff. Karigars use their WhatsApp link.</p>
        </div>
        {isFakeApi() ? (
          <p className="mt-4 text-center">
            <Simulated>Sample workshop: any phone and password opens it</Simulated>
          </p>
        ) : null}
        <div className="mt-8 rounded-[20px] bg-surface p-5 sm:p-6">
          <LoginForm next={target} />
        </div>
        <Link href="/demo" className="mt-6 inline-flex min-h-12 items-center justify-center font-medium text-gold-deep hover:underline hover:underline-offset-4">
          Try the sample workshop
        </Link>
      </main>
    </div>
  );
}
