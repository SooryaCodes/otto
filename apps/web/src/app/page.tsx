import { Camera, CheckCheck, Lock, ScanSearch } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { getSampleLinks } from "@/lib/demo";

const steps = [
  { icon: Camera, title: "Photograph", text: "The owner photographs the scale. The phone reads the display." },
  { icon: ScanSearch, title: "Check", text: "A second reading of the same photo must agree to the last digit. Plain code decides." },
  { icon: CheckCheck, title: "Confirm", text: "The karigar says OK on WhatsApp, a web link or the bench tablet." },
  { icon: Lock, title: "Locked", text: "The entry joins a hash-chained log. Change one gram and the chain breaks." },
];

export default async function Home() {
  const sampleLinks = await getSampleLinks();
  return (
    <main className="grid-bg-dark flex min-h-dvh flex-col text-ivory">
      <div className="mx-auto flex w-full max-w-5xl flex-1 flex-col items-center justify-center px-4 py-14 text-center">
        <Image src="/otto.png" alt="Otto AI, a gold owl holding a magnifying glass" width={120} height={110} priority />
        <h1 className="mt-8 text-4xl font-semibold tracking-tight text-balance sm:text-6xl">
          Gold moves on trust. We make it signed.
        </h1>
        <p className="mt-5 max-w-2xl text-base text-pretty text-ivory/70 sm:text-lg">
          Otto records every gram of gold that changes hands between a jeweller, a workshop and a karigar, signed by
          both sides. Otto AI drafts the reminders, new plans and bills. The owner approves them.
        </p>

        <ol className="mt-12 grid w-full grid-cols-1 gap-3 text-left sm:grid-cols-2 lg:grid-cols-4">
          {steps.map((step, i) => (
            <li key={step.title} className="rounded-2xl border border-ivory/10 bg-ivory/[0.04] p-5">
              <div className="flex items-center gap-3">
                <span className="num text-sm text-gold-accent">{i + 1}</span>
                <step.icon className="size-5 text-gold-accent" aria-hidden />
                <span className="font-medium">{step.title}</span>
              </div>
              <p className="mt-3 text-sm leading-relaxed text-ivory/65">{step.text}</p>
            </li>
          ))}
        </ol>

        <div className="mt-10 flex w-full flex-col items-center justify-center gap-3 sm:flex-row">
          <Link
            href="/demo"
            className="inline-flex h-12 items-center justify-center rounded-full bg-gold-accent px-6 font-medium text-ink transition-colors hover:bg-gold-soft"
          >
            Try the sample workshop
          </Link>
          <Link
            href={sampleLinks.account}
            className="inline-flex h-12 items-center justify-center rounded-full border border-ivory/20 px-6 font-medium transition-colors hover:bg-ivory/10"
          >
            See a karigar&apos;s account
          </Link>
          <Link
            href="/accuracy"
            className="inline-flex h-12 items-center justify-center rounded-full px-6 font-medium text-ivory/80 underline-offset-4 hover:underline"
          >
            How accurate is the reading?
          </Link>
        </div>
      </div>
      <footer className="px-4 pb-6 text-center text-xs text-ivory/45">
        Sample data only. Every name and number is a placeholder.
      </footer>
    </main>
  );
}
