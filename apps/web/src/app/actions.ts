"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect, unstable_rethrow } from "next/navigation";
import { parseRupees } from "@otto/domain";
import { ApiError, getApi, isFakeApi, type Decision } from "@/lib/api";
import { getPapersApi } from "@/lib/api/papers-api";
import { SESSION_COOKIE, clearSession, getSessionToken, orLogin, ownerApi, setSessionToken } from "@/lib/session";
import { DEMO_COOKIE } from "@/lib/demo";
import { isLocale } from "@/i18n/locales";

/**
 * Server actions. They pass what a person chose to the API and nothing more:
 * no sums, no rules. Forms work without JavaScript.
 */

function text(form: FormData, key: string): string {
  const v = form.get(key);
  return typeof v === "string" ? v.trim() : "";
}

function decisionOf(form: FormData): Decision {
  return text(form, "decision") === "problem" ? "problem" : "ok";
}

function errorCode(error: unknown): string {
  return error instanceof ApiError ? error.code : "ERROR";
}

function withLang(path: string, lang: string): string {
  if (!lang) return path;
  return `${path}${path.includes("?") ? "&" : "?"}lang=${encodeURIComponent(lang)}`;
}

// Karigar: one weighing by link

export async function confirmWeighing(token: string, form: FormData): Promise<void> {
  const decision = decisionOf(form);
  const note = text(form, "note") || undefined;
  const lang = text(form, "lang");
  const base = `/c/${encodeURIComponent(token)}`;
  let failed: string | null = null;
  try {
    await getApi().postConfirm(token, { decision, note });
  } catch (error) {
    failed = errorCode(error);
  }
  revalidatePath(base);
  redirect(withLang(failed ? `${base}?error=${failed}` : base, lang));
}

// Karigar: settlement on his account

export async function decideSettlement(t: string, settlementId: string, form: FormData): Promise<void> {
  const decision = text(form, "decision") === "question" ? "question" : "approve";
  const note = text(form, "note") || undefined;
  const lang = text(form, "lang");
  let failed: string | null = null;
  try {
    await getApi().decideSettlement(t, settlementId, { decision, note });
  } catch (error) {
    failed = errorCode(error);
  }
  const base = `/a?t=${encodeURIComponent(t)}${failed ? `&error=${failed}` : ""}`;
  revalidatePath("/a");
  redirect(withLang(base, lang));
}

// Bench tablet

export type BenchState = { id: string; status?: string; error?: string } | null;

/** The bench signs a weighing, money he was given, or his new number: the form says which. */
export async function benchDecide(_prev: BenchState, form: FormData): Promise<BenchState> {
  const id = text(form, "id");
  const subject = (["weighingId", "moneyId", "numberChangeId"] as const).find((s) => s === text(form, "subject")) ?? "weighingId";
  const partyId = text(form, "partyId");
  const pin = text(form, "pin");
  const decision = decisionOf(form);
  try {
    const result = await getApi(await getSessionToken()).benchConfirm({ [subject]: id, partyId, pin, decision });
    // No revalidate here: the tablet keeps showing "Locked" for this item; the list refreshes on the next visit.
    return { id, status: result.status };
  } catch (error) {
    return { id, error: errorCode(error) };
  }
}

// Owner: Otto AI approvals

export async function approveDraft(id: string, form: FormData): Promise<void> {
  const editedText = text(form, "editedText") || undefined;
  await getApi(await getSessionToken()).approveAgentAction(id, { editedText });
  revalidatePath("/approvals");
  revalidatePath("/demo");
}

export async function rejectDraft(id: string, form: FormData): Promise<void> {
  const reason = text(form, "reason") || undefined;
  await getApi(await getSessionToken()).rejectAgentAction(id, { reason });
  revalidatePath("/approvals");
  revalidatePath("/demo");
}

// Demo

export async function startDemo(form?: FormData): Promise<void> {
  // Someone signed in to their own workshop is asked first, on /demo: opening the sample signs them out of it.
  const jar = await cookies();
  const ownSession = !!jar.get(SESSION_COOKIE)?.value && jar.get(DEMO_COOKIE)?.value !== "1";
  if (ownSession && !isFakeApi() && (form ? text(form, "confirm") : "") !== "1") redirect("/demo");
  let failed: string | null = null;
  try {
    const session = await getApi().demoSession();
    await setSessionToken(session.accessToken);
    (await cookies()).set(DEMO_COOKIE, "1", { httpOnly: true, sameSite: "lax", path: "/", maxAge: 60 * 60 * 12 });
  } catch (error) {
    failed = errorCode(error);
  }
  redirect(failed ? `/demo?error=${failed}` : "/demo");
}

export async function resetDemo(): Promise<void> {
  let failed: string | null = null;
  try {
    await getApi().demoReset();
  } catch (error) {
    failed = errorCode(error);
  }
  revalidatePath("/", "layout");
  redirect(failed ? `/demo?error=${failed}` : "/demo?reset=1");
}

export async function simulateReply(form: FormData): Promise<void> {
  const weighingId = text(form, "weighingId");
  let failed: string | null = null;
  try {
    await getApi().simulateReply({ weighingId, decision: decisionOf(form) });
  } catch (error) {
    failed = errorCode(error);
  }
  revalidatePath("/", "layout");
  // Back to the sample's controls, which say what the reply did to this weight.
  redirect(failed ? `/demo?error=${failed}` : `/demo?did=${encodeURIComponent(weighingId)}#simulate`);
}

// Sign in and out

export type LoginState = { error?: string } | null;

export async function login(_prev: LoginState, form: FormData): Promise<LoginState> {
  const phone = text(form, "phone");
  const password = text(form, "password");
  const next = text(form, "next");
  if (!phone || !password) return { error: "Enter your phone number and password." };
  try {
    const result = await getApi().login(phone, password);
    await setSessionToken(result.accessToken);
    (await cookies()).delete(DEMO_COOKIE);
  } catch (error) {
    if (error instanceof ApiError && error.code === "NETWORK") return { error: "Otto cannot be reached right now. Check the internet and try again." };
    return { error: "That phone number and password did not match. To try Otto without an account, open the sample workshop above." };
  }
  redirect(next.startsWith("/") && !next.startsWith("//") ? next : "/board");
}

export async function logout(): Promise<void> {
  await clearSession();
  (await cookies()).delete(DEMO_COOKIE);
  redirect("/login");
}

// Karigar: who sees his record

/** The date `months` from today in India, as YYYY-MM-DD. */
function monthsFromToday(months: number): string {
  const d = new Date(Date.now() + 5.5 * 3_600_000);
  d.setUTCMonth(d.getUTCMonth() + months);
  return d.toISOString().slice(0, 10);
}

export async function shareRecord(t: string, form: FormData): Promise<void> {
  const viewer = text(form, "viewer").slice(0, 120);
  const months = [1, 3, 6].includes(Number(text(form, "months"))) ? Number(text(form, "months")) : 3;
  const lang = text(form, "lang");
  let failed: string | null = null;
  // The share words shown beside the button, so the consent records exactly what he read.
  const textLang = text(form, "textLang");
  const words = isLocale(textLang) ? { lang: textLang, textVersion: text(form, "textVersion"), textSha256: text(form, "textSha256") } : {};
  if (viewer.length < 2) {
    failed = "VIEWER";
  } else {
    try {
      await getApi().grantConsent(t, { viewer, until: monthsFromToday(months), ...words });
    } catch (error) {
      failed = errorCode(error);
    }
  }
  revalidatePath("/a");
  redirect(`${withLang(`/a?t=${encodeURIComponent(t)}${failed ? `&error=${failed}` : ""}`, lang)}#record`);
}

export async function stopSharing(t: string, consentId: string, form: FormData): Promise<void> {
  const lang = text(form, "lang");
  let failed: string | null = null;
  try {
    await getApi().revokeConsent(t, consentId);
  } catch (error) {
    failed = errorCode(error);
  }
  revalidatePath("/a");
  redirect(`${withLang(`/a?t=${encodeURIComponent(t)}${failed ? `&error=${failed}` : ""}`, lang)}#record`);
}

// Karigar: days away and voice receipts, from his own page

function accountBack(t: string, lang: string, extra = ""): string {
  return `${withLang(`/a?t=${encodeURIComponent(t)}${extra}`, lang)}#away`;
}

export async function addAwayDays(t: string, form: FormData): Promise<void> {
  const from = text(form, "from");
  const to = text(form, "to");
  const lang = text(form, "lang");
  let extra = "";
  try {
    const res = await getApi().setAway(t, { from, to });
    if (res.affected.length) extra = `&moved=${res.affected.length}`;
  } catch (error) {
    extra = `&awayError=${errorCode(error)}`;
  }
  revalidatePath("/a");
  redirect(accountBack(t, lang, extra));
}

export async function confirmAwayDays(t: string, id: string, form: FormData): Promise<void> {
  const lang = text(form, "lang");
  let extra = "";
  try {
    const res = await getApi().confirmAway(t, id);
    if (res.affected.length) extra = `&moved=${res.affected.length}`;
  } catch (error) {
    extra = `&awayError=${errorCode(error)}`;
  }
  revalidatePath("/a");
  redirect(accountBack(t, lang, extra));
}

export async function takeOffAwayDays(t: string, id: string, form: FormData): Promise<void> {
  const lang = text(form, "lang");
  let extra = "";
  try {
    await getApi().cancelAway(t, id);
  } catch (error) {
    extra = `&awayError=${errorCode(error)}`;
  }
  revalidatePath("/a");
  redirect(accountBack(t, lang, extra));
}

export async function setVoiceReceipts(t: string, form: FormData): Promise<void> {
  const lang = text(form, "lang");
  let extra = "";
  try {
    await getApi().updateAccountSettings(t, { voiceReceipts: text(form, "voiceReceipts") === "on" });
  } catch (error) {
    extra = `&error=${errorCode(error)}`;
  }
  revalidatePath("/a");
  redirect(`${withLang(`/a?t=${encodeURIComponent(t)}${extra}`, lang)}#voice`);
}

// Owner: hallmarking trips

/** The time an owner typed in a datetime-local field, read as India time. */
function istTime(value: string): string | undefined {
  return /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value) ? `${value}:00+05:30` : undefined;
}

function receiptPhoto(form: FormData): File | null {
  const photo = form.get("photo");
  return photo instanceof File && photo.size > 0 ? photo : null;
}

/** "gold:916" from the purity select, for loose pieces with no lot. */
function loosePurity(form: FormData): { metal?: "gold" | "silver"; purityPpt?: number } {
  const m = /^(gold|silver):(\d{3})$/.exec(text(form, "purity"));
  return m ? { metal: m[1] as "gold" | "silver", purityPpt: Number(m[2]) } : {};
}

function withQuery(path: string, query: string): string {
  const [base, hash = ""] = path.split("#");
  return `${base}${base!.includes("?") ? "&" : "?"}${query}${hash ? `#${hash}` : ""}`;
}

/**
 * One hallmarking trip: centre, lot or pieces, the grams sent and the receipt photo. With a weight,
 * Kerala's e-way limit is checked first; at the limit the form comes back with the warning, and the
 * trip is saved only when the owner confirms.
 */
export async function recordHallmarkTrip(form: FormData): Promise<void> {
  const back = text(form, "back") || "/hallmarking";
  const pieces = Number(text(form, "pieces"));
  const weight = text(form, "weight");
  const lotId = text(form, "lotId") || undefined;
  const data = {
    centre: text(form, "centre"),
    lotId,
    pieces: Number.isInteger(pieces) && pieces > 0 ? pieces : undefined,
    sentAt: istTime(text(form, "sentAt")),
    ...(weight ? { weight, ...(lotId ? {} : loosePurity(form)) } : {}),
  };
  const token = await getSessionToken();
  let target: string | null = null;
  try {
    if (weight && text(form, "confirm") !== "1") {
      const check = await getPapersApi(token).checkEway({ purpose: "hallmarking", items: [lotId ? { lotId, weight } : { weight, ...loosePurity(form) }] });
      if (check.warn) {
        const q = new URLSearchParams({ ewayCheck: check.level, ewayTotal: check.totalText, centre: data.centre, weight, lotId: lotId ?? "", pieces: text(form, "pieces"), purity: text(form, "purity"), sentAt: text(form, "sentAt") });
        target = withQuery(back.includes("#") ? back : `${back}#record`, q.toString());
      }
    }
    if (!target) {
      const body = new FormData();
      body.set("data", JSON.stringify(data));
      const photo = receiptPhoto(form);
      if (photo) body.set("photo", photo, photo.name || "receipt.jpg");
      await getApi(token).sendHallmarkTrip(body);
      target = back;
    }
  } catch (error) {
    target = withQuery(back, `error=${errorCode(error)}`);
  }
  revalidatePath("/hallmarking");
  if (lotId) revalidatePath(`/lots/${lotId}`);
  redirect(target);
}

export async function markHallmarkBack(id: string, form: FormData): Promise<void> {
  const back = text(form, "back") || "/hallmarking";
  const body = new FormData();
  body.set("data", JSON.stringify({ receivedAt: istTime(text(form, "receivedAt")), weight: text(form, "weight") || undefined }));
  const photo = receiptPhoto(form);
  if (photo) body.set("photo", photo, photo.name || "receipt.jpg");
  let failed: string | null = null;
  try {
    await getApi(await getSessionToken()).receiveHallmarkTrip(id, body);
  } catch (error) {
    failed = errorCode(error);
  }
  revalidatePath("/hallmarking");
  revalidatePath(back.split(/[?#]/)[0]!);
  redirect(failed ? withQuery(back, `error=${failed}`) : back);
}

// Owner: money given to a karigar, and his WhatsApp number

function personPath(partyId: string, query: string, hash: string): string {
  return `/people/${encodeURIComponent(partyId)}${query ? `?${query}` : ""}${hash}`;
}

/** Records an advance or part payment. It waits for his OK; nothing is taken off until then. */
export async function recordMoney(partyId: string, form: FormData): Promise<void> {
  const amountPaise = parseRupees(text(form, "amount"));
  const kind = text(form, "kind") === "part_payment" ? "part_payment" : "advance";
  let failed: string | null = amountPaise == null ? "AMOUNT" : null;
  if (amountPaise != null) {
    try {
      const path = personPath(partyId, "", "");
      await orLogin(path, async () =>
        (await ownerApi(path)).recordMoney({
          partyId,
          kind,
          amountPaise,
          date: text(form, "date") || undefined,
          note: text(form, "note").slice(0, 200) || undefined,
          clientId: text(form, "clientId") || undefined,
        }),
      );
    } catch (error) {
      unstable_rethrow(error);
      failed = errorCode(error);
    }
  }
  revalidatePath(`/people/${partyId}`);
  redirect(personPath(partyId, failed ? `merror=${failed}` : "done=money", "#money"));
}

/** Proposes a new number. It takes effect when he confirms from the old number or at the bench. */
export async function proposeNumber(partyId: string, form: FormData): Promise<void> {
  let failed: string | null = null;
  try {
    const path = personPath(partyId, "", "");
    await orLogin(path, async () => (await ownerApi(path)).proposeNumber(partyId, text(form, "whatsapp")));
  } catch (error) {
    unstable_rethrow(error);
    failed = errorCode(error);
  }
  revalidatePath(`/people/${partyId}`);
  redirect(personPath(partyId, failed ? `nerror=${failed}` : "done=number", "#number"));
}

/** The old phone is lost: changes the number without his tap. The reason goes into the log and to both numbers. */
export async function forceNumber(partyId: string, form: FormData): Promise<void> {
  let failed: string | null = null;
  try {
    const path = personPath(partyId, "", "");
    await orLogin(path, async () => (await ownerApi(path)).forceNumber(partyId, text(form, "reason")));
  } catch (error) {
    unstable_rethrow(error);
    failed = errorCode(error);
  }
  revalidatePath(`/people/${partyId}`);
  redirect(personPath(partyId, failed ? `nerror=${failed}` : "done=forced", "#number"));
}

// Owner: the silver labour rate, and payments against a settlement he approved

/** Sets his silver labour rate. New silver lots keep it; he is told on WhatsApp in his language. */
export async function saveSilverRate(partyId: string, form: FormData): Promise<void> {
  const paise = parseRupees(text(form, "rate"));
  let failed: string | null = paise == null ? "RATE" : null;
  if (paise != null) {
    try {
      const path = personPath(partyId, "", "");
      await orLogin(path, async () => (await ownerApi(path)).updatePartyTerms(partyId, { silverLabourPaisePerGram: paise }));
    } catch (error) {
      unstable_rethrow(error);
      failed = errorCode(error);
    }
  }
  revalidatePath(`/people/${partyId}`);
  redirect(personPath(partyId, failed ? `terror=${failed}` : "done=terms", "#terms"));
}

/**
 * Records a payment against a settlement he approved: cash, bank transfer or UPI, part or whole, and
 * TDS if the owner took it off. It waits for his OK; `back` is the page the form was on.
 */
export async function recordPayment(settlementId: string, back: string, form: FormData): Promise<void> {
  const amountPaise = parseRupees(text(form, "amount"));
  const tdsText = text(form, "tds");
  const tdsPaise = tdsText ? parseRupees(tdsText) : null;
  const modeText = text(form, "mode");
  const mode = modeText === "bank_transfer" || modeText === "upi" ? modeText : "cash";
  let failed: string | null = amountPaise == null || (tdsText !== "" && tdsPaise == null) ? "AMOUNT" : null;
  if (!failed && amountPaise != null) {
    try {
      await orLogin(back, async () =>
        (await ownerApi(back)).recordPayment(settlementId, {
          amountPaise,
          mode,
          date: text(form, "date") || undefined,
          reference: text(form, "reference").slice(0, 60) || undefined,
          tdsPaise: tdsPaise ?? undefined,
          clientId: text(form, "clientId") || undefined,
        }),
      );
    } catch (error) {
      unstable_rethrow(error);
      failed = errorCode(error);
    }
  }
  revalidatePath(back);
  redirect(`${back}${back.includes("?") ? "&" : "?"}${failed ? `perror=${failed}&ps=${encodeURIComponent(settlementId)}` : `done=payment&ps=${encodeURIComponent(settlementId)}`}#pay-${encodeURIComponent(settlementId)}`);
}
