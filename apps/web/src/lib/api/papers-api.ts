import { createFakePapersApi } from "./fixtures-papers";
import { isFakeApi } from "./index";
import { createHttpPapersApi, type PapersApi } from "./papers";

export type * from "./papers";

/** The papers client for this request: the sample workshop in fixtures mode, else the API with the owner's token. */
export function getPapersApi(token?: string | null): PapersApi {
  return isFakeApi() ? createFakePapersApi() : createHttpPapersApi({ token });
}
