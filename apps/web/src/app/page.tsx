import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { ConfirmSample } from "@/components/otto/confirm-sample";
import { Logo } from "@/components/otto/logo";
import { Simulated } from "@/components/otto/simulated";
import { Button } from "@/components/ui/button";
import { getSampleLinks } from "@/lib/demo";

const steps = [
  { word: "Photograph", note: "The owner snaps the scale" },
  { word: "Check", note: "Two readings must agree" },
  { word: "Confirm", note: "The karigar says OK" },
  { word: "Locked", note: "Kept, and no one can edit it" },
];

export default async function Home() {
  const sampleLinks = await getSampleLinks();
  return (
    <main className="flex min-h-dvh flex-col">
      <header className="mx-auto flex h-18 w-full max-w-6xl items-center justify-between px-5 sm:px-8">
        <Logo />
        <Link href="/login" className="inline-flex h-11 items-center rounded-full px-4 text-[15px] font-medium hover:bg-surface-2">
          Sign in
        </Link>
      </header>

      <section className="mx-auto grid w-full max-w-6xl flex-1 items-center gap-12 px-5 py-8 sm:px-8 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] lg:gap-16 lg:py-6">
        <div>
          <h1 className="font-serif text-[46px] leading-[1.02] tracking-[-0.015em] sm:text-[60px] xl:text-[72px]">
            <span className="block">Gold moves on trust.</span>
            <span className="block">We make it signed.</span>
          </h1>
          <p className="mt-6 max-w-[30rem] text-lg text-ink-2">
            Every gram between a workshop and its karigars, photographed on the scale and confirmed by both sides.
          </p>
          <Button asChild size="lg" className="mt-10 w-full sm:w-auto">
            <Link href="/demo">
              Try the sample workshop <ArrowRight />
            </Link>
          </Button>
        </div>

        <div className="flex flex-col items-center gap-4 rounded-[28px] bg-surface-2 px-5 py-8 sm:px-10">
          <ConfirmSample />
          <Simulated>A sample of what the karigar sees. Try it.</Simulated>
        </div>
      </section>

      <section aria-label="How it works" className="mx-auto w-full max-w-6xl px-5 pt-6 pb-10 sm:px-8">
        <ol className="grid grid-cols-2 gap-x-6 gap-y-6 lg:flex lg:items-start lg:justify-between">
          {steps.map((step, i) => (
            <li key={step.word} className="flex items-start gap-6">
              <div>
                <p className="font-serif text-[26px] leading-tight">{step.word}</p>
                <p className="mt-1 text-sm text-ink-2">{step.note}</p>
              </div>
              {i < steps.length - 1 ? <ArrowRight aria-hidden className="mt-2.5 hidden size-5 text-ink-3 lg:block" /> : null}
            </li>
          ))}
        </ol>
      </section>

      <footer className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-x-6 gap-y-2 px-5 pb-8 text-sm text-ink-2 sm:px-8">
        <p>Sample data only. Every name and number is a placeholder.</p>
        <nav aria-label="More" className="flex flex-wrap gap-x-5 gap-y-1">
          <Link href={sampleLinks.account} className="font-medium text-gold-deep hover:underline hover:underline-offset-4">
            A karigar&apos;s account
          </Link>
          <Link href="/accuracy" className="font-medium text-gold-deep hover:underline hover:underline-offset-4">
            Reading accuracy
          </Link>
        </nav>
      </footer>
    </main>
  );
}
