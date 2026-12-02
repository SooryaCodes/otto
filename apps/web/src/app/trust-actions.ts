"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { isLocale } from "@/i18n/locales";
import { ApiError, getApi, type Language, type TextAck } from "@/lib/api";
import { getSessionToken } from "@/lib/session";

/**
 * Server actions for the trust batch: reading the privacy notice, a guardian's answer, WhatsApp
 * opt-in, complaints and the owner's answers. Each passes what the person saw (the version and
 * SHA-256 of the exact words) and what they chose to the API. Forms work without JavaScript.
 */

function text(form: FormData, key: string): string {
  const v = form.get(key);
  return typeof v === "string" ? v.trim() : "";
}

function errorCode(error: unknown): string {
  return error instanceof ApiError ? error.code : "ERROR";
}

/** The words a person read: their version, hash and language, from hidden fields. */
function ackOf(form: FormData): TextAck | null {
  const version = text(form, "version");
  const sha256 = text(form, "sha256");
  const lang = text(form, "textLang");
  if (!version || !/^[0-9a-f]{64}$/i.test(sha256) || !isLocale(lang)) return null;
  return { version, sha256, lang: lang as Language };
}

/** Keeps the page's ?lang= when the person chose one. */
function withLang(path: string, lang: string): string {
  if (!isLocale(lang)) return path;
  const [base, hash] = path.split("#");
  return `${base}${base!.includes("?") ? "&" : "?"}lang=${lang}${hash ? `#${hash}` : ""}`;
}

function accountPath(t: string, extra = ""): string {
  return `/a?t=${encodeURIComponent(t)}${extra}`;
}

// Karigar: the privacy notice, read on /n from his account link

export async function readNoticeOnAccount(t: string, form: FormData): Promise<void> {
  const ack = ackOf(form);
  const lang = text(form, "lang");
  let failed: string | null = ack ? null : "BAD_REQUEST";
  if (ack) {
    try {
      await getApi().ackAccountNotice(t, ack);
    } catch (error) {
      failed = errorCode(error);
    }
  }
  revalidatePath("/a");
  revalidatePath("/n");
  redirect(withLang(failed ? `/n?t=${encodeURIComponent(t)}&error=${failed}` : accountPath(t), lang));
}

// Karigar: WhatsApp messages on his account

export async function setWhatsAppMessages(t: string, form: FormData): Promise<void> {
  const ack = ackOf(form);
  const decision = text(form, "decision") === "withdraw" ? "withdraw" : "agree";
  const lang = text(form, "lang");
  let failed: string | null = ack ? null : "BAD_REQUEST";
  if (ack) {
    try {
      await getApi().setAccountWhatsApp(t, { ...ack, decision });
    } catch (error) {
      failed = errorCode(error);
    }
  }
  revalidatePath("/a");
  redirect(withLang(accountPath(t, failed ? `&error=${failed}#whatsapp` : "#whatsapp"), lang));
}

// Karigar: a complaint on his account

export async function raiseComplaint(t: string, form: FormData): Promise<void> {
  const body = text(form, "text").slice(0, 1000);
  const lang = text(form, "lang");
  let failed: string | null = null;
  if (body.length < 5) {
    failed = "TOO_SHORT";
  } else {
    try {
      await getApi().raiseGrievance(t, { text: body });
    } catch (error) {
      failed = errorCode(error);
    }
  }
  revalidatePath("/a");
  redirect(withLang(accountPath(t, failed ? `&error=${failed}#complaints` : "&sent=complaint#complaints"), lang));
}

// Karigar: the notice before his first OK on a confirm link

export async function readNoticeOnConfirm(token: string, form: FormData): Promise<void> {
  const ack = ackOf(form);
  const lang = text(form, "lang");
  const base = `/c/${encodeURIComponent(token)}`;
  let failed: string | null = ack ? null : "BAD_REQUEST";
  if (ack) {
    try {
      await getApi().ackConfirmNotice(token, ack);
    } catch (error) {
      failed = errorCode(error);
    }
  }
  revalidatePath(base);
  redirect(withLang(failed ? `${base}?error=${failed}` : base, lang));
}

// A parent or guardian, on their own link

export async function answerAsGuardian(token: string, form: FormData): Promise<void> {
  const ack = ackOf(form);
  const decision = text(form, "decision") === "refuse" ? "refuse" : "agree";
  const lang = text(form, "lang");
  const base = `/g/${encodeURIComponent(token)}`;
  let failed: string | null = ack ? null : "BAD_REQUEST";
  if (ack) {
    try {
      await getApi().decideGuardian(token, { ...ack, decision });
    } catch (error) {
      failed = errorCode(error);
    }
  }
  revalidatePath(base);
  redirect(withLang(failed ? `${base}?error=${failed}` : base, lang));
}

// Bench tablet: the notice after the PIN, before the first OK

export type BenchNoticeState = { read?: true; error?: string } | null;

export async function readNoticeAtBench(_prev: BenchNoticeState, form: FormData): Promise<BenchNoticeState> {
  const ack = ackOf(form);
  if (!ack) return { error: "BAD_REQUEST" };
  try {
    await getApi(await getSessionToken()).benchNotice({ ...ack, partyId: text(form, "partyId"), pin: text(form, "pin") });
    return { read: true };
  } catch (error) {
    return { error: errorCode(error) };
  }
}

// Owner: answer a complaint

export async function answerComplaint(id: string, form: FormData): Promise<void> {
  const answer = text(form, "answer").slice(0, 1000);
  let failed: string | null = null;
  if (answer.length < 2) {
    failed = "TOO_SHORT";
  } else {
    try {
      await getApi(await getSessionToken()).answerGrievance(id, { answer });
    } catch (error) {
      failed = errorCode(error);
    }
  }
  revalidatePath("/grievances");
  revalidatePath("/board");
  const q = `g=${encodeURIComponent(id)}`;
  redirect(failed ? `/grievances?error=${failed}&${q}#${encodeURIComponent(id)}` : `/grievances?answered=1&${q}`);
}
