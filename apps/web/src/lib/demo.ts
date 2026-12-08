import { cookies } from "next/headers";
import { apiBaseUrl, isFakeApi, type DemoLinks } from "@/lib/api";

/** Set when someone opens the sample workshop, so owner pages show the demo banner. */
export const DEMO_COOKIE = "otto_demo";

export async function inDemo(): Promise<boolean> {
  if (isFakeApi()) return true;
  return (await cookies()).get(DEMO_COOKIE)?.value === "1";
}

export interface SampleLinks {
  account: string;
  confirm: string;
  record: string;
  /** The guardian page for the sample under-18 helper, when the API has one. */
  guardian?: string | null;
}

const FIXTURE_LINKS: SampleLinks = {
  account: "/a?t=demo-manoj",
  confirm: "/c/demo-w120",
  record: "/records/demo-record-biswajit",
  guardian: "/g/demo-guardian-rahul",
};

/**
 * Sample links used on the landing and demo pages. Fixtures tokens in fixtures mode; otherwise
 * signed links from the API's sample workshop (GET /demo/links), with env overrides if set.
 */
export async function getSampleLinks(): Promise<SampleLinks> {
  const env = {
    account: process.env.OTTO_SAMPLE_ACCOUNT_PATH,
    confirm: process.env.OTTO_SAMPLE_CONFIRM_PATH,
    record: process.env.OTTO_SAMPLE_RECORD_PATH,
  };
  if (isFakeApi()) return { ...FIXTURE_LINKS, ...Object.fromEntries(Object.entries(env).filter(([, v]) => v)) };
  try {
    // The landing page waits for these links; a slow API must not hold the page, it falls back to /demo.
    const res = await fetch(`${apiBaseUrl()}/demo/links`, { cache: "no-store", signal: AbortSignal.timeout(5_000) });
    if (!res.ok) throw new Error(String(res.status));
    const links = (await res.json()) as DemoLinks;
    return {
      account: env.account ?? links.account,
      confirm: env.confirm ?? links.confirm ?? "/demo",
      record: env.record ?? links.record,
      guardian: links.guardian ?? null,
    };
  } catch {
    return { account: env.account ?? "/demo", confirm: env.confirm ?? "/demo", record: env.record ?? "/demo" };
  }
}
