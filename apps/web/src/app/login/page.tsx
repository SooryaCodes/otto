import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { SiteTop } from "@/components/landing/site-top";
import "@/components/landing/landing.css";
import { Simulated } from "@/components/otto/simulated";
import { ArrowRight } from "lucide-react";
import { startDemo } from "@/app/actions";
import { isFakeApi } from "@/lib/api";
import karigar from "../../../public/landing/karigar.jpg";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Sign in", alternates: { canonical: "/login" } };

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const { next } = await searchParams;
  const target = typeof next === "string" && next.startsWith("/") ? next : "/board";
  return (
    <div className="lp flex min-h-dvh flex-col">
      <SiteTop>
        <Link href="/demo">Try the sample</Link>
      </SiteTop>
      <main className="lp-frame grid flex-1 items-center gap-12 py-12 lg:grid-cols-2 lg:py-16">
        <div className="mx-auto w-full max-w-sm">
          <h1 className="lp-display">Sign in</h1>
          <div className="mt-8 rounded-[24px] bg-ink p-5 text-ground sm:p-6">
            <p className="text-lg font-semibold">Trying Otto? No account needed.</p>
            <p className="mt-1 text-[15px] leading-relaxed opacity-80">
              Open the live sample workshop in one tap: weigh, say OK as the karigar, settle and see the papers.
            </p>
            <form action={startDemo} className="mt-4">
              <button type="submit" className="lp-btn lp-btn-gold w-full">
                Open the sample workshop <ArrowRight aria-hidden className="size-[18px]" />
              </button>
            </form>
          </div>
          <p className="lp-lead mt-8">Have a workshop account? Sign in. Karigars open their own page from the WhatsApp link.</p>
          {isFakeApi() ? (
            <p className="mt-4">
              <Simulated>Sample workshop: any phone and password opens it</Simulated>
            </p>
          ) : null}
          <div className="mt-10 rounded-[24px] bg-surface p-5 sm:p-6">
            <LoginForm next={target} />
          </div>
          <Link href="/demo" className="lp-link mt-6">
            Or see everything the sample workshop has to try
          </Link>
        </div>
        <figure className="lp-photo hidden h-[min(78svh,760px)] lg:block">
          <Image src={karigar} alt="A goldsmith at his bench, reading his phone" sizes="50vw" placeholder="blur" priority className="object-[50%_30%]" />
        </figure>
      </main>
    </div>
  );
}
