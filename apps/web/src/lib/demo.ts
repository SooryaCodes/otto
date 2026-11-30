import { cookies } from "next/headers";
import { isFakeApi } from "@/lib/api";

/** Set when someone opens the sample workshop, so owner pages show the demo banner. */
export const DEMO_COOKIE = "otto_demo";

export async function inDemo(): Promise<boolean> {
  if (isFakeApi()) return true;
  return (await cookies()).get(DEMO_COOKIE)?.value === "1";
}

/** Sample links used on the landing and demo pages. Fixtures tokens by default. */
export const sampleLinks = {
  account: process.env.OTTO_SAMPLE_ACCOUNT_PATH ?? "/a?t=demo-manoj",
  confirm: process.env.OTTO_SAMPLE_CONFIRM_PATH ?? "/c/demo-w120",
  record: process.env.OTTO_SAMPLE_RECORD_PATH ?? "/records/demo-record-biswajit",
};
