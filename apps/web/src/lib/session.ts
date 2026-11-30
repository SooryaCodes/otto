import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { ApiError, getApi, isFakeApi, type OttoApi } from "@/lib/api";
import { FAKE_OWNER_TOKEN } from "@/lib/api/fixtures";

export const SESSION_COOKIE = "otto_session";

/** The owner or staff bearer token. In fixtures mode the sample owner is always signed in. */
export async function getSessionToken(): Promise<string | null> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value ?? null;
  if (token) return token;
  return isFakeApi() ? FAKE_OWNER_TOKEN : null;
}

export async function setSessionToken(token: string): Promise<void> {
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 12,
  });
}

export async function clearSession(): Promise<void> {
  (await cookies()).delete(SESSION_COOKIE);
}

/** An API client for owner and staff pages. Sends people to /login when there is no session. */
export async function ownerApi(nextPath: string): Promise<OttoApi> {
  const token = await getSessionToken();
  if (!token) redirect(`/login?next=${encodeURIComponent(nextPath)}`);
  return getApi(token);
}

/** Runs an owner call and turns a 401 into a trip to /login. */
export async function orLogin<T>(nextPath: string, work: () => Promise<T>): Promise<T> {
  try {
    return await work();
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) {
      redirect(`/login?next=${encodeURIComponent(nextPath)}`);
    }
    throw error;
  }
}
