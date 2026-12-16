import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { SiteTop } from "@/components/landing/site-top";
import "@/components/landing/landing.css";
import { Simulated } from "@/components/otto/simulated";
import { isFakeApi } from "@/lib/api";
import handsEngraving from "../../../public/photos/hands-engraving-goa.jpg";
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
          <p className="lp-lead mt-6">For workshop owners and staff. Karigars open their own page from the WhatsApp link.</p>
          {isFakeApi() ? (
            <p className="mt-4">
              <Simulated>Sample workshop: any phone and password opens it</Simulated>
            </p>
          ) : null}
          <div className="mt-10 rounded-[24px] bg-surface p-5 sm:p-6">
            <LoginForm next={target} />
          </div>
          <Link href="/demo" className="lp-link mt-6">
            No account yet? Try the sample workshop
          </Link>
        </div>
        <figure className="lp-photo hidden h-[min(78svh,760px)] lg:block">
          <Image src={handsEngraving} alt="An old goldsmith's hands engraving a gold ring at a wooden bench" sizes="50vw" placeholder="blur" priority />
        </figure>
      </main>
    </div>
  );
}
