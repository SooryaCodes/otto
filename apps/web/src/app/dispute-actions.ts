"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { ApiError, getApi, type DisputeStep } from "@/lib/api";
import { getSessionToken } from "@/lib/session";

/**
 * The owner's moves on a dispute: move it on with a note (naming the assay centre for an assay),
 * write the assay touch, or close it with what both agree. The API keeps the rules (forward only,
 * the disputed weighing never changes); these only pass the form on. Forms work without JavaScript.
 */

const STEPS: readonly DisputeStep[] = ["third_scale", "assay", "neutral_person"];
const WEIGHT = /^\d{1,5}\.\d{3}$/;
const TOUCH = /^\d{1,3}(\.\d{1,2})?$/;

function text(form: FormData, key: string, max = 500): string {
  const v = form.get(key);
  return typeof v === "string" ? v.trim().slice(0, max) : "";
}

function errorCode(error: unknown): string {
  return error instanceof ApiError ? error.code : "ERROR";
}

async function api() {
  return getApi(await getSessionToken());
}

function done(id: string, failed: string | null, ok: string): never {
  const path = `/disputes/${encodeURIComponent(id)}`;
  revalidatePath(path);
  revalidatePath("/disputes");
  revalidatePath("/board");
  redirect(failed ? `${path}?error=${failed}#next` : `${path}?done=${ok}`);
}

export async function moveDisputeOn(id: string, form: FormData): Promise<void> {
  const stage = text(form, "stage") as DisputeStep;
  const note = text(form, "note");
  const centre = text(form, "assayCentre", 120);
  let failed: string | null = null;
  if (!STEPS.includes(stage)) failed = "BAD_STAGE";
  else if (stage === "assay" && centre.length < 2) failed = "ASSAY_CENTRE";
  else {
    try {
      await (await api()).advanceDispute(id, { stage, note, ...(stage === "assay" ? { assayCentre: centre } : {}) });
    } catch (error) {
      failed = errorCode(error);
    }
  }
  done(id, failed, "moved");
}

export async function writeAssayTouch(id: string, form: FormData): Promise<void> {
  const touch = text(form, "touch", 6);
  const note = text(form, "note");
  let failed: string | null = null;
  if (!TOUCH.test(touch)) failed = "BAD_TOUCH";
  else {
    try {
      await (await api()).recordAssay(id, { touch, ...(note ? { note } : {}) });
    } catch (error) {
      failed = errorCode(error);
    }
  }
  done(id, failed, "assayed");
}

export async function closeDispute(id: string, form: FormData): Promise<void> {
  const outcome = text(form, "outcome");
  const agreedWeight = text(form, "agreedWeight", 9);
  const agreedTouch = text(form, "agreedTouch", 6);
  let failed: string | null = null;
  if (outcome.length < 3) failed = "SHORT";
  else if (agreedWeight && !WEIGHT.test(agreedWeight)) failed = "BAD_WEIGHT";
  else if (agreedTouch && !TOUCH.test(agreedTouch)) failed = "BAD_TOUCH";
  else {
    try {
      await (await api()).closeDispute(id, { outcome, ...(agreedWeight ? { agreedWeight } : {}), ...(agreedTouch ? { agreedTouch } : {}) });
    } catch (error) {
      failed = errorCode(error);
    }
  }
  done(id, failed, agreedWeight || agreedTouch ? "closedAgreed" : "closed");
}
