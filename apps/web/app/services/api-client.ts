import { callBackend, callBackendAll } from "@flump/api-client";
import type { ContractSchema, HttpMethod, RawUpload, TransportConfig } from "@flump/api-client";
import { HEADERS } from "@flump/product";

import { reportExampleRefusal } from "./exampleRefusal";

interface ApiFetchBase {
  method?: HttpMethod;
  body?: unknown;
  /** Raw bytes in place of a JSON body, for the few routes the proxy lists an `upload` for. */
  upload?: RawUpload;
  /** Caller cancellation. A caller abort is rethrown as is, never reported as a backend failure. */
  signal?: AbortSignal;
  /** Timeout in milliseconds. Defaults to 15000. A timeout is reported as `unavailable`. */
  timeoutMs?: number;
  /** `Idempotency-Key` on a POST: a fresh UUID by default, `false` for none. */
  idempotencyKey?: string | false;
  /** Sent as `If-Match` (the entity's `ETag`, `"<updatedAt>"`) on a conditional update. */
  ifMatch?: string;
  /** Sent as `If-None-Match`: `*` when nothing has been read for what is being written. */
  ifNoneMatch?: "*";
}

/** The 2xx body must match `schema`, the route's contract `*Response`. */
export interface ApiFetchSchemaOptions<T> extends ApiFetchBase {
  schema: ContractSchema<T>;
  allowEmpty?: false;
}
/** As above, but an empty body resolves `undefined`. */
export interface ApiFetchMaybeEmptyOptions<T> extends ApiFetchBase {
  schema: ContractSchema<T>;
  allowEmpty: true;
}
/** An endpoint with no response body. */
export interface ApiFetchEmptyOptions extends ApiFetchBase {
  schema: null;
  allowEmpty: true;
}
export type ApiFetchOptions<T> =
  | ApiFetchSchemaOptions<T>
  | ApiFetchMaybeEmptyOptions<T>
  | ApiFetchEmptyOptions;

/**
 * Same-origin proxy prefix (E20-N4). The server attaches the credentials and adds `/v1` when it
 * forwards, so this client sends paths unversioned (`version: false`).
 */
const PROXY: TransportConfig = {
  baseUrl: "/api",
  version: false,
  credentials: "same-origin",
  // Read through a wrapper so tests that replace globalThis.fetch are honoured.
  fetch: (input: RequestInfo | URL, init?: RequestInit) => fetch(input, init),
  headers: () => ({ [HEADERS.webRequest]: "1" }),
};

/** Somebody looking around with an example is told why a save did nothing. */
async function sent<T>(call: Promise<T>): Promise<T> {
  try {
    return await call;
  } catch (error) {
    reportExampleRefusal(error);
    throw error;
  }
}

/**
 * Browser-side API client on the shared `callBackend` core. Calls the same-origin `/api` proxy
 * with no token, validates the body with the route's contract schema, and throws `BackendError`
 * for every failure so callers can show honest, generic messages.
 */
export function apiFetch(endpoint: string, opts: ApiFetchEmptyOptions): Promise<undefined>;
export function apiFetch<T>(
  endpoint: string,
  opts: ApiFetchMaybeEmptyOptions<T>,
): Promise<T | undefined>;
export function apiFetch<T>(endpoint: string, opts: ApiFetchSchemaOptions<T>): Promise<T>;
export async function apiFetch<T>(
  endpoint: string,
  opts: ApiFetchOptions<T>,
): Promise<T | undefined> {
  const { data } = await sent(callBackend<T>(PROXY, endpoint, opts));
  return data;
}

/** As `apiFetch`, also returning the response's `ETag`: the version of what was read or written. */
export async function apiFetchVersioned<T>(
  endpoint: string,
  opts: ApiFetchSchemaOptions<T>,
): Promise<{ data: T; etag: string | null }> {
  const { data, etag } = await sent(callBackend<T>(PROXY, endpoint, opts));
  return { data, etag };
}

/** GETs every page of a list: follows `X-Next-Cursor` until it is absent. */
export async function apiFetchAll<T>(
  endpoint: string,
  opts: { schema: ContractSchema<Array<T>>; signal?: AbortSignal; timeoutMs?: number },
): Promise<Array<T>> {
  const { data } = await callBackendAll<T>(PROXY, endpoint, opts);
  return data;
}
