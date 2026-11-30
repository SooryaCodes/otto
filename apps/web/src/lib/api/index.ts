import { createHttpApi, type OttoApi } from "./client";
import { createFakeApi } from "./fixtures";

export { ApiError, apiBaseUrl, type OttoApi } from "./client";
export type * from "./types";

/** Fixtures mode: sample data, no API needed. Server-side setting. */
export function isFakeApi(): boolean {
  return process.env.OTTO_FAKE_API === "1";
}

/** The API client for this request. Pass the owner's bearer token for owner and staff calls. */
export function getApi(token?: string | null): OttoApi {
  return isFakeApi() ? createFakeApi({ token }) : createHttpApi({ token });
}
