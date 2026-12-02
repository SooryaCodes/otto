"use server";

import { parseRupees } from "@otto/domain";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { ApiError } from "@/lib/api";
import { getPapersApi, type HuidItem, type HuidStatus } from "@/lib/api/papers-api";
import { getSessionToken } from "@/lib/session";

/**
 * Papers actions. They pass what the owner typed to the API and nothing more: the API and
 * @otto/domain check HUIDs, work out values and decide on the e-way bill. Forms work without JavaScript.
 */

function text(form: FormData, key: string): string {
  const v = form.get(key);
  return typeof v === "string" ? v.trim() : "";
}

/** Rupees typed by the owner to paise (@otto/domain); anything else stops with BAD_AMOUNT. */
function paise(text: string): number {
  const v = parseRupees(text);
  if (v == null) throw new RangeError(`Not an amount: ${text}`);
  return v;
}

function code(error: unknown): string {
  return error instanceof ApiError ? error.code : error instanceof RangeError ? "BAD_AMOUNT" : "ERROR";
}

async function api() {
  return getPapersApi(await getSessionToken());
}

/** Only paths inside the app, so a form cannot send someone elsewhere. */
function backTo(form: FormData, fallback: string): string {
  const back = text(form, "back");
  return back.startsWith("/") && !back.startsWith("//") ? back : fallback;
}

function withParam(path: string, key: string, value: string): string {
  return `${path}${path.includes("?") ? "&" : "?"}${key}=${encodeURIComponent(value)}`;
}

export async function saveRates(form: FormData): Promise<void> {
  let failed: string | null = null;
  try {
    const gold = text(form, "gold");
    const silver = text(form, "silver");
    const pin = text(form, "pin");
    await (await api()).updateSettings({
      gold: gold ? { paisePerGram: paise(gold) } : undefined,
      silver: silver ? { paisePerGram: paise(silver) } : undefined,
      pinCode: pin || undefined,
    });
  } catch (error) {
    failed = code(error);
  }
  revalidatePath("/papers");
  redirect(failed ? `/papers?error=${failed}#rate` : "/papers?saved=rate#rate");
}

/**
 * The status comes bound, not from the form: a button with a server action as its formAction loses
 * its own name and value (React renames it), so "Mark sold" used to arrive with no status at all.
 */
export async function moveHuid(id: string, status: HuidStatus, form: FormData): Promise<void> {
  const back = backTo(form, "/papers");
  let failed: string | null = null;
  try {
    await (await api()).setHuidStatus(id, { status, soldTo: status === "sold" ? "jeweller" : undefined });
  } catch (error) {
    failed = code(error);
  }
  revalidatePath(back.split("?")[0]!);
  redirect(failed ? withParam(back, "error", failed) : back);
}

/** One piece per line: "AB12CD 14.320 Bangle". The weight and the name are optional. */
function huidLines(raw: string): HuidItem[] {
  return raw
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
    .map((l) => {
      const [huid = "", ...rest] = l.split(/\s+/);
      const weight = rest[0] && /^\d{1,5}\.\d{3}$/.test(rest[0]) ? rest.shift() : undefined;
      const article = rest.join(" ") || undefined;
      return { huid, weight, article };
    });
}

export async function addHuids(lotId: string, form: FormData): Promise<void> {
  const path = `/lots/${encodeURIComponent(lotId)}`;
  let failed: string | null = null;
  try {
    const photo = form.get("photo");
    const items = huidLines(text(form, "lines"));
    if (!(photo instanceof Blob) || photo.size === 0) throw new ApiError(400, "PHOTO_MISSING", "Add a photo of the receipt");
    if (!items.length) throw new ApiError(400, "BAD_HUID", "Add at least one HUID");
    await (await api()).addHuids(lotId, { centre: text(form, "centre") || undefined, items }, photo);
  } catch (error) {
    failed = code(error);
  }
  revalidatePath(path);
  redirect(failed ? `${path}?error=${failed}#huids` : `${path}?saved=huids#huids`);
}

export async function makeSaleBill(form: FormData): Promise<void> {
  let failed: string | null = null;
  let done = "";
  try {
    const huidIds = form.getAll("huid").filter((v): v is string => typeof v === "string");
    const charges = text(form, "hallmarking");
    const bill = await (await api()).createSaleBill({ huidIds, hallmarkingPaise: charges ? paise(charges) : undefined });
    done = `bill=${encodeURIComponent(bill.number)}&total=${encodeURIComponent(bill.totalText)}`;
  } catch (error) {
    failed = code(error);
  }
  revalidatePath("/papers");
  redirect(failed ? `/papers?error=${failed}#huids` : `/papers?${done}#huids`);
}

/** Checks the e-way limit first; a trip at or over it is saved only after the owner confirms. */
export async function sendTrip(lotId: string, form: FormData): Promise<void> {
  const path = `/lots/${encodeURIComponent(lotId)}`;
  const centre = text(form, "centre");
  const pieces = Number.parseInt(text(form, "pieces"), 10);
  const weight = text(form, "weight");
  const confirmed = text(form, "confirm") === "1";
  let target = `${path}?saved=trip#hallmarking`;
  try {
    const papers = await api();
    if (!confirmed) {
      const check = await papers.checkEway({ purpose: "hallmarking", items: [{ lotId, weight }] });
      if (check.warn) {
        const q = new URLSearchParams({ tripCheck: check.level, w: weight, c: centre, p: String(pieces) });
        target = `${path}?${q.toString()}#hallmarking`;
      }
    }
    if (!target.includes("tripCheck")) await papers.sendTrip({ lotId, centre, pieces: Number.isFinite(pieces) ? pieces : 1, weight });
  } catch (error) {
    target = `${path}?error=${code(error)}#hallmarking`;
  }
  revalidatePath(path);
  redirect(target);
}

export async function tripBack(tripId: string, lotId: string, form: FormData): Promise<void> {
  const path = `/lots/${encodeURIComponent(lotId)}`;
  let failed: string | null = null;
  try {
    await (await api()).tripBack(tripId, { weight: text(form, "weight") });
  } catch (error) {
    failed = code(error);
  }
  revalidatePath(path);
  redirect(failed ? `${path}?error=${failed}#hallmarking` : `${path}?saved=trip#hallmarking`);
}
