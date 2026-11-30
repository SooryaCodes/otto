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
    <main className="mx-auto flex min-h-dvh w-full max-w-sm flex-col justify-center px-5 py-12">
      <Link href="/" className="self-center">
        <Image src="/otto.png" alt="Otto" width={64} height={59} priority className="h-auto w-16" />
      </Link>
      <div className="mt-6 text-center">
        <h1 className="title">Sign in</h1>
        <p className="mt-2 text-ink-2">For owners and staff. Karigars use their WhatsApp link.</p>
      </div>
      {isFakeApi() ? (
        <p className="mt-4 text-center">
          <Simulated>Fixtures mode: any phone and password works</Simulated>
        </p>
      ) : null}
      <div className="mt-8 rounded-[20px] bg-surface p-5 sm:p-6">
        <LoginForm next={target} />
      </div>
      <Link href="/demo" className="mt-6 inline-flex min-h-12 items-center justify-center font-medium text-gold-deep hover:underline hover:underline-offset-4">
        Try the sample workshop
      </Link>
    </main>
  );
}
