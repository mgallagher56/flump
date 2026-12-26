import { HEADERS } from "@flump/product";
import { BackendError } from "./backend-error.js";
import { callBackend, DEFAULT_TIMEOUT_MS, stringField } from "./transport.js";
import type {
  CallOptions,
  CallResult,
  ContractSchema,
  EmptyCallOptions,
  ListCallOptions,
  MaybeEmptyCallOptions,
  SchemaCallOptions,
  TransportConfig,
} from "./transport.js";

export type ClientPlatform = "ios" | "android";

export interface ClientInfo {
  version: string;
  platform: ClientPlatform | (string & Record<never, never>);
}

/**
 * `refreshed`: a new token is available, retry once. `ended`: the session is over.
 * `retryable`: refresh failed transiently, so report `unavailable`, never `unauthorised`.
 */
export type RefreshOutcome = "refreshed" | "ended" | "retryable";

export interface ApiClientOptions {
  baseUrl: string;
  getAccessToken: () => string | null | undefined | Promise<string | null | undefined>;
  /** Called once for all concurrent 401s. Without it a 401 is `unauthorised`. */
  onUnauthorised?: () => Promise<RefreshOutcome>;
  /** Sent as `X-Flump-Client: mobile/<version> (<platform>)` on every request. */
  client?: ClientInfo;
  fetch?: typeof fetch;
  /** Defaults to 15000. A timeout is reported as `unavailable`. */
  timeoutMs?: number;
}

type ClientOwned = "timeoutMs";
/** Options of one request: a contract schema for the body, or `schema: null` with `allowEmpty`. */
export type RequestOptions<T = unknown> =
  | Omit<SchemaCallOptions<T>, ClientOwned>
  | Omit<MaybeEmptyCallOptions<T>, ClientOwned>
  | Omit<EmptyCallOptions, ClientOwned>;

export interface ClientPolicy {
  minVersion: string;
  recommendedVersion: string;
}

/** A policy failure is its own result so callers can fail open. */
export type ClientPolicyResult =
  | { ok: true; policy: ClientPolicy }
  | { ok: false; error: BackendError };

export interface ApiClient {
  /** Calls `/v1<path>`. The body is validated with `options.schema`. */
  request(path: string, options: Omit<EmptyCallOptions, ClientOwned>): Promise<undefined>;
  request<T>(
    path: string,
    options: Omit<MaybeEmptyCallOptions<T>, ClientOwned>,
  ): Promise<T | undefined>;
  request<T>(path: string, options: Omit<SchemaCallOptions<T>, ClientOwned>): Promise<T>;
  /**
   * GETs one page of a list at `/v1<path>`: its rows and the `X-Next-Cursor` header (null on the
   * last page), with the same token and 401 refresh as `request`. The caller sends the cursor back
   * as `query.cursor` and decides what a page that fails means (a partial list is never a list).
   */
  requestPage<T>(
    path: string,
    options: Omit<ListCallOptions<T>, ClientOwned>,
  ): Promise<{ data: Array<T>; nextCursor: string | null }>;
  /**
   * Calls a route of `/v1<path>` that the backend answers for anybody. No access token is asked for
   * or sent, so it works with nobody signed in, and it never refreshes or ends a session.
   */
  requestPublic<T>(path: string, options: Omit<SchemaCallOptions<T>, ClientOwned>): Promise<T>;
  getClientPolicy(signal?: AbortSignal): Promise<ClientPolicyResult>;
}

/**
 * `app.clientPolicy` in the contract manifest (`ClientPolicyResponse`, one policy per platform).
 * This package does not depend on the contract, and the version gate must fail open, so the body
 * is read by `policyFrom` field by field: the platform's entry, or a flat policy.
 */
const POLICY_PATH = "/app/client-policy";

/** Accepts any JSON body; `policyFrom` then reads it without casts. */
const ANY_JSON: ContractSchema<unknown> = {
  safeParse: (u: unknown) => ({ success: true, data: u }),
};

function parseVersion(version: string): Array<number> {
  const core = version.trim().replace(/^v/i, "").split(/[-+]/)[0] ?? "";
  return core.split(".").map((part) => {
    const n = Number.parseInt(part, 10);
    return Number.isNaN(n) ? 0 : n;
  });
}

/** True when `version` is strictly lower than `policy.minVersion` (numeric semver compare). */
export function isBelowMin(version: string, policy: Pick<ClientPolicy, "minVersion">): boolean {
  const a = parseVersion(version);
  const b = parseVersion(policy.minVersion);
  const len = Math.max(a.length, b.length, 3);
  for (let i = 0; i < len; i++) {
    const diff = (a[i] ?? 0) - (b[i] ?? 0);
    if (diff !== 0) {
      return diff < 0;
    }
  }
  return false;
}

function policyFrom(u: unknown): ClientPolicy | null {
  const minVersion = stringField(u, "minVersion");
  const recommendedVersion = stringField(u, "recommendedVersion");
  return minVersion !== undefined && recommendedVersion !== undefined
    ? { minVersion, recommendedVersion }
    : null;
}

export function createApiClient(options: ApiClientOptions): ApiClient {
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const doFetch = (...args: Parameters<typeof fetch>) => (options.fetch ?? fetch)(...args);
  const clientHeader = options.client
    ? `mobile/${options.client.version} (${options.client.platform})`
    : undefined;

  let refreshing: Promise<RefreshOutcome> | null = null;
  function refreshOnce(): Promise<RefreshOutcome> {
    if (!refreshing) {
      const onUnauthorised = options.onUnauthorised;
      const run = onUnauthorised
        ? Promise.resolve().then(onUnauthorised)
        : Promise.resolve<RefreshOutcome>("ended");
      refreshing = run
        .catch((): RefreshOutcome => "retryable")
        .finally(() => {
          refreshing = null;
        });
    }
    return refreshing;
  }

  /** Waits for the shared refresh, bounded by the caller's signal and `timeoutMs`. */
  function waitForRefresh(path: string, signal?: AbortSignal): Promise<RefreshOutcome> {
    return new Promise<RefreshOutcome>((resolve, reject) => {
      const onAbort = () => finish(() => reject(signal?.reason));
      const finish = (settle: () => void) => {
        clearTimeout(timer);
        signal?.removeEventListener("abort", onAbort);
        settle();
      };
      // Set before the abort check, so an already aborted signal clears it at once.
      const timer = setTimeout(
        () => finish(() => reject(new BackendError("unavailable", path))),
        timeoutMs,
      );
      if (signal?.aborted) {
        onAbort();
        return;
      }
      signal?.addEventListener("abort", onAbort, { once: true });
      refreshOnce().then(
        (outcome) => finish(() => resolve(outcome)),
        (error: unknown) =>
          finish(() => reject(new BackendError("unavailable", path, undefined, { cause: error }))),
      );
    });
  }

  async function readToken(path: string): Promise<string | null> {
    try {
      return (await options.getAccessToken()) || null;
    } catch (error) {
      throw new BackendError("unavailable", path, undefined, { cause: error });
    }
  }

  function transportFor(token: string | null): TransportConfig {
    const headers: Record<string, string> = {};
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }
    if (clientHeader) {
      headers[HEADERS.client] = clientHeader;
    }
    return { baseUrl: options.baseUrl, fetch: doFetch, headers: () => headers };
  }

  async function attemptResult<T>(
    path: string,
    token: string | null,
    opts: CallOptions<T>,
  ): Promise<CallResult<T | undefined>> {
    return callBackend<T>(transportFor(token), path, { ...opts, timeoutMs });
  }

  async function attempt<T>(
    path: string,
    token: string | null,
    opts: CallOptions<T>,
  ): Promise<T | undefined> {
    const { data } = await attemptResult(path, token, opts);
    return data;
  }

  const isUnauthorised = (e: unknown) => e instanceof BackendError && e.status === 401;

  function request(path: string, opts: Omit<EmptyCallOptions, ClientOwned>): Promise<undefined>;
  function request<T>(
    path: string,
    opts: Omit<MaybeEmptyCallOptions<T>, ClientOwned>,
  ): Promise<T | undefined>;
  function request<T>(path: string, opts: Omit<SchemaCallOptions<T>, ClientOwned>): Promise<T>;
  async function request<T>(path: string, opts: RequestOptions<T>): Promise<T | undefined> {
    return withToken(path, opts.signal, (token) => attempt(path, token, opts));
  }

  async function requestPage<T>(
    path: string,
    opts: Omit<ListCallOptions<T>, ClientOwned>,
  ): Promise<{ data: Array<T>; nextCursor: string | null }> {
    const call: CallOptions<Array<T>> = { ...opts, method: "GET" };
    const { data, nextCursor } = await withToken(path, opts.signal, (token) =>
      attemptResult(path, token, call),
    );
    // A schema call never answers empty: `allowEmpty` is not offered on a page.
    return { data: data ?? [], nextCursor };
  }

  async function requestPublic<T>(
    path: string,
    opts: Omit<SchemaCallOptions<T>, ClientOwned>,
  ): Promise<T> {
    const { data } = await callBackend(transportFor(null), path, { ...opts, timeoutMs });
    return data;
  }

  /** Runs one call with the access token, refreshing once on a 401 and retrying exactly once. */
  async function withToken<R>(
    path: string,
    signal: AbortSignal | undefined,
    run: (token: string) => Promise<R>,
  ): Promise<R> {
    const token = await readToken(path);
    if (!token) {
      throw new BackendError("unauthorised", path);
    }
    try {
      return await run(token);
    } catch (error) {
      if (!isUnauthorised(error)) {
        throw error;
      }
    }

    // A request that raced a refresh may hold a stale token: retry with the new one, no second refresh.
    let current = await readToken(path);
    if (current === token || !current) {
      const outcome = await waitForRefresh(path, signal);
      if (outcome === "retryable") {
        throw new BackendError("unavailable", path);
      }
      if (outcome === "ended") {
        throw new BackendError("unauthorised", path, 401);
      }
      current = await readToken(path);
      if (!current) {
        throw new BackendError("unauthorised", path, 401);
      }
    }
    // Retry exactly once; a second 401 propagates as `unauthorised`.
    return run(current);
  }

  async function getClientPolicy(signal?: AbortSignal): Promise<ClientPolicyResult> {
    try {
      // Public, so a missing token cannot block the version gate.
      const raw = await requestPublic(POLICY_PATH, { schema: ANY_JSON, signal });
      const platform = options.client?.platform;
      const candidate: unknown =
        platform && typeof raw === "object" && raw !== null && platform in raw
          ? Reflect.get(raw, platform)
          : raw;
      const policy = policyFrom(candidate);
      if (!policy) {
        return { ok: false, error: new BackendError("bad-response", POLICY_PATH, 200) };
      }
      return { ok: true, policy };
    } catch (error) {
      if (error instanceof BackendError) {
        return { ok: false, error };
      }
      throw error;
    }
  }

  return { request, requestPage, requestPublic, getClientPolicy };
}
