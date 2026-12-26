import { BackendError, callBackend, kindFromStatus, versionedPath } from "@flump/api-client";
import type { ContractSchema, QueryValue, RawUpload, TransportConfig } from "@flump/api-client";
import {
  AccountListResponse,
  BankConnectionListResponse,
  BudgetEntryListResponse,
  SnapshotCheckInsResponse,
  TaxRecordListResponse,
  UserProfileResponse,
  WorkspaceResponse,
} from "@flump/api-contract";
import { loadFinancialPicture, splitClosedAccounts } from "@flump/finance-engine";
import type {
  FinancialPicture,
  LoadedFinancialPicture,
  PictureRowSource,
  RawAccount,
} from "@flump/finance-engine";
import type { LoaderFunctionArgs } from "react-router";
import { apiConfig } from "~/config.server";
import { getRequestId, getRequestMemo, withRequestIdHeader } from "~/security/request-id.server";
import type { RequestMemoEntry } from "~/security/request-id.server";
import { getAuthSession } from "~/utils/auth.server";
import { withClientIpHeaders } from "./client-ip.server";
import { throwRouteError } from "./route-error.server";
import { fetchForSession } from "./standInSession.server";

type HttpMethod = "GET" | "POST" | "PATCH" | "PUT" | "DELETE";

interface BackendFetchBase {
  accessToken: string;
  method?: HttpMethod;
  body?: unknown;
  /** Caller cancellation, for example the loader's request.signal. */
  signal?: AbortSignal;
  /** Per-attempt timeout in milliseconds. Defaults to 8000. */
  timeoutMs?: number;
  /** Extra attempts after the first. Defaults to 1 for GET and 0 for everything else. */
  retries?: number;
  /** Appended to the path; `null` and `undefined` values are left out. */
  query?: Record<string, QueryValue>;
  /** `Idempotency-Key` for a POST: generated once per call (and reused by its retries) by default. */
  idempotencyKey?: string | false;
  /** Called when the answer is a stored one: an earlier request with this key and body landed. */
  onReplayed?: () => void;
  /** Sent as `If-Match` on a conditional update. */
  ifMatch?: string;
  /** Raw bytes in place of a JSON body (a receipt upload); see `callBackend`. */
  upload?: RawUpload;
}

/** The 2xx body must match `schema`, the route's contract `*Response`. */
export interface BackendFetchSchemaOptions<T> extends BackendFetchBase {
  schema: ContractSchema<T>;
  allowEmpty?: false;
}
/** As above, but an empty body resolves `undefined`. */
export interface BackendFetchMaybeEmptyOptions<T> extends BackendFetchBase {
  schema: ContractSchema<T>;
  allowEmpty: true;
}
/** A route with no response body. */
export interface BackendFetchEmptyOptions extends BackendFetchBase {
  schema: null;
  allowEmpty: true;
}
export type BackendFetchOptions<T> =
  | BackendFetchSchemaOptions<T>
  | BackendFetchMaybeEmptyOptions<T>
  | BackendFetchEmptyOptions;

const DEFAULT_TIMEOUT_MS = 8000;
const RETRY_DELAY_MS = 250;

const sleep = (ms: number, signal?: AbortSignal) =>
  new Promise<void>((resolve) => {
    const timer = setTimeout(resolve, ms);
    signal?.addEventListener(
      "abort",
      () => {
        clearTimeout(timer);
        resolve();
      },
      { once: true },
    );
  });

const transport = (accessToken: string): TransportConfig => ({
  baseUrl: apiConfig.apiBaseUrl,
  // Read through a wrapper so tests that replace globalThis.fetch are honoured.
  fetch: (input: RequestInfo | URL, init?: RequestInit) =>
    fetchForSession(accessToken)(input, init),
  headers: () =>
    withClientIpHeaders(withRequestIdHeader({ Authorization: `Bearer ${accessToken}` })),
});

/**
 * GETs answered once per incoming request: the gates, the root loader and the page loaders all
 * read the profile, and every caller in the same request after the first gets that first answer,
 * whether it is still in flight or already back. The memo is the request's own
 * (`getRequestMemo()`), so nothing is shared outside a request or between requests. Any write in
 * the request clears it first, so a read after a write is fresh; a failed read is dropped, so a
 * later caller tries again.
 */
const DEDUPED_GETS = new Set(["/user-profile"]);
const MEMO_PREFIX = "GET ";

function clearRequestMemo(memo: Map<string, RequestMemoEntry> | undefined) {
  if (!memo) {
    return;
  }
  for (const key of memo.keys()) {
    if (key.startsWith(MEMO_PREFIX)) {
      memo.delete(key);
    }
  }
}

/**
 * The single server-side client for the Flump backend, a thin wrapper on `callBackend` from
 * `@flump/api-client`: it calls `/v1`, adds the bearer token, the current request's id
 * (`x-request-id`, BE-07, M14) and the signed client address, bounds each attempt with a timeout,
 * retries GETs once on transient failures, and validates the body with the route's contract
 * schema. Every failure is a BackendError whose message never contains the token, base URL or
 * response body.
 */
export function backendFetch(endpoint: string, opts: BackendFetchEmptyOptions): Promise<undefined>;
export function backendFetch<T>(
  endpoint: string,
  opts: BackendFetchMaybeEmptyOptions<T>,
): Promise<T | undefined>;
export function backendFetch<T>(endpoint: string, opts: BackendFetchSchemaOptions<T>): Promise<T>;
export function backendFetch<T>(
  endpoint: string,
  opts: BackendFetchOptions<T>,
): Promise<T | undefined>;
export async function backendFetch<T>(
  endpoint: string,
  opts: BackendFetchOptions<T>,
): Promise<T | undefined> {
  const method = opts.method ?? "GET";
  const memo = getRequestMemo();
  if (method !== "GET") {
    // Clear before the write, and again once it settles: a read started while the write was in
    // flight may have seen the old state, so it must not be served for the rest of the request.
    // Both handlers return normally, so the derived promise never rejects (the caller still gets
    // the write's own rejection from `write`).
    clearRequestMemo(memo);
    const write = runWithRetries(endpoint, opts);
    const clearAfter = () => clearRequestMemo(memo);
    void write.then(clearAfter, clearAfter);
    return write;
  }
  if (!memo || !DEDUPED_GETS.has(endpoint) || opts.query) {
    return runWithRetries(endpoint, opts);
  }
  const key = `${MEMO_PREFIX}${endpoint}`;
  const existing = memo.get(key);
  if (existing && existing.accessToken === opts.accessToken && existing.schema === opts.schema) {
    // The shared body was parsed by this same schema; parsing it again types it without a cast
    // (the deduped schemas have no transforms, so a second parse is a pure check).
    const shared = await existing.promise;
    if (shared === undefined || opts.schema === null) {
      return undefined;
    }
    const parsed = opts.schema.safeParse(shared);
    if (!parsed.success) {
      const error = new BackendError("bad-response", endpoint);
      error.requestId = getRequestId();
      throw error;
    }
    return parsed.data;
  }
  const promise = runWithRetries(endpoint, opts);
  const entry: RequestMemoEntry = { accessToken: opts.accessToken, schema: opts.schema, promise };
  memo.set(key, entry);
  promise.catch(() => {
    if (memo.get(key) === entry) {
      memo.delete(key);
    }
  });
  return promise;
}

async function runWithRetries<T>(
  endpoint: string,
  opts: BackendFetchOptions<T>,
): Promise<T | undefined> {
  const method = opts.method ?? "GET";
  const retries = opts.retries ?? (method === "GET" ? 1 : 0);
  // One key for the call, so a retried POST replays instead of creating twice.
  const idempotencyKey =
    method === "POST" && opts.idempotencyKey === undefined
      ? crypto.randomUUID()
      : opts.idempotencyKey;
  const { accessToken, retries: _retries, timeoutMs = DEFAULT_TIMEOUT_MS, ...rest } = opts;
  const cfg = transport(accessToken);

  let attempt = 0;
  while (true) {
    let failure: BackendError;
    try {
      const { data } = await callBackend<T>(cfg, endpoint, {
        ...rest,
        method,
        timeoutMs,
        idempotencyKey,
      });
      return data;
    } catch (error) {
      if (!(error instanceof BackendError)) {
        throw error;
      }
      failure = error;
    }
    const transient =
      failure.kind === "unavailable" ||
      failure.status === 502 ||
      failure.status === 503 ||
      failure.status === 504;
    if (method !== "GET" || !transient || attempt >= retries) {
      throw failure;
    }
    attempt += 1;
    await sleep(RETRY_DELAY_MS, opts.signal);
    if (opts.signal?.aborted) {
      throw opts.signal.reason;
    }
  }
}

export type BackendFetchAllOptions<T> = Omit<
  BackendFetchSchemaOptions<Array<T>>,
  "method" | "body" | "idempotencyKey" | "ifMatch" | "upload"
>;

export type BackendFetchAllEnvelopeOptions<Page, T> = Omit<
  BackendFetchSchemaOptions<Page>,
  "method" | "body" | "idempotencyKey" | "ifMatch" | "upload"
> & {
  items: (page: Page) => ReadonlyArray<T>;
};

/** At most this many pages per list; more is a `bad-response` (a cursor that never ends). */
const MAX_LIST_PAGES = 100;

/**
 * GETs every page of a list route: follows `X-Next-Cursor` (sent back as `cursor=`) until it is
 * absent, each page through `backendFetch`'s retry. The rows are joined in order.
 */
export function backendFetchAll<T>(
  endpoint: string,
  opts: BackendFetchAllOptions<T>,
): Promise<Array<T>>;
export function backendFetchAll<Page, T>(
  endpoint: string,
  opts: BackendFetchAllEnvelopeOptions<Page, T>,
): Promise<Array<T>>;
export function backendFetchAll<Page, T>(
  endpoint: string,
  opts: BackendFetchAllOptions<T> | BackendFetchAllEnvelopeOptions<Page, T>,
): Promise<Array<T>> {
  // A list route answers a bare array, or an object carrying it (`{ entries, nextCursor }`).
  if ("items" in opts) {
    const { items, ...pageOpts } = opts;
    return fetchAllPages(endpoint, pageOpts, items);
  }
  return fetchAllPages(endpoint, opts, (rows: Array<T>) => rows);
}

type PageOptions<Page> = Omit<
  BackendFetchSchemaOptions<Page>,
  "method" | "body" | "idempotencyKey" | "ifMatch" | "upload"
>;

async function fetchAllPages<Page, T>(
  endpoint: string,
  opts: PageOptions<Page>,
  items: (page: Page) => ReadonlyArray<T>,
): Promise<Array<T>> {
  const rows: Array<T> = [];
  let cursor: string | null = null;
  for (let page = 0; page < MAX_LIST_PAGES; page++) {
    const query: Record<string, QueryValue> = cursor
      ? { ...opts.query, cursor }
      : { ...opts.query };
    const result = await pageWithRetries<Page>(endpoint, { ...opts, query });
    rows.push(...items(result.data));
    cursor = result.nextCursor;
    if (!cursor) {
      // A body that says there is another page while the header does not is a broken answer:
      // stopping here would show a short list as if it were the whole one.
      if (bodyHasNextCursor(result.data)) {
        throw new BackendError("bad-response", endpoint);
      }
      return rows;
    }
  }
  throw new BackendError("bad-response", endpoint);
}

/** True when an envelope-shaped page body names a next cursor (a bare array never does). */
function bodyHasNextCursor(body: unknown): boolean {
  return (
    typeof body === "object" && body !== null && "nextCursor" in body && body.nextCursor != null
  );
}

/** One page of a list, with the GET retry; returns the next cursor too. */
async function pageWithRetries<Page>(
  endpoint: string,
  opts: PageOptions<Page>,
): Promise<{ data: Page; nextCursor: string | null }> {
  const { accessToken, retries = 1, timeoutMs = DEFAULT_TIMEOUT_MS, ...rest } = opts;
  const cfg = transport(accessToken);
  let attempt = 0;
  while (true) {
    let failure: BackendError;
    try {
      return await callBackend<Page>(cfg, endpoint, { ...rest, method: "GET", timeoutMs });
    } catch (error) {
      if (!(error instanceof BackendError)) {
        throw error;
      }
      failure = error;
    }
    const transient =
      failure.kind === "unavailable" ||
      failure.status === 502 ||
      failure.status === 503 ||
      failure.status === 504;
    if (!transient || attempt >= retries) {
      throw failure;
    }
    attempt += 1;
    await sleep(RETRY_DELAY_MS, opts.signal);
    if (opts.signal?.aborted) {
      throw opts.signal.reason;
    }
  }
}

export interface WorkspaceSnapshot {
  user: any;
  /** Server-only. Must never be returned from a loader (it would be serialised into the page). */
  accessToken?: string;
  /** The open accounts: what every list and figure of today reads. */
  accounts: Array<any>;
  /**
   * The ones the user closed, at £0. Only a page that looks back (net worth history, a tax year)
   * adds them to `accounts`. Their months are in `accountDetails` with the rest.
   */
  closedAccounts: Array<RawAccount>;
  accountDetails: Array<any>;
  userProfile: any | null;
  budgetEntries: Array<any>;
  taxRecords: Array<any>;
  bankConnections: Array<any>;
  /**
   * The newest month with a completed monthly check-in ("YYYY-MM"), from `snapshot_checkins`
   * (CH-3). `null` when there has never been one; `undefined` when not asked for or when the
   * call failed, which callers treat as unknown and so show the check-in reminder.
   */
  latestCheckInMonth?: string | null;
  /**
   * The newest month a check-in was started for, finished or not (CH-3, "Continue check-in"), with
   * the same `null` and `undefined` meanings.
   */
  latestStartedCheckInMonth?: string | null;
}

export interface BackendBytes {
  body: ArrayBuffer;
  contentType: string;
  /** Decoded from the backend's `Content-Disposition: ...; filename*=UTF-8''...`, when present. */
  filename: string | null;
}

/**
 * Fetches a binary resource (a receipt) from the backend with the bearer token. One attempt, no
 * retry, bounded by the same timeout as `backendFetch`. Failures are BackendErrors that never
 * carry the token, URL or body.
 */
export async function backendFetchBytes(
  endpoint: string,
  opts: { accessToken: string; signal?: AbortSignal; timeoutMs?: number },
): Promise<BackendBytes> {
  const controller = new AbortController();
  const onCallerAbort = () => controller.abort(opts.signal?.reason);
  if (opts.signal?.aborted) {
    onCallerAbort();
  } else {
    opts.signal?.addEventListener("abort", onCallerAbort, { once: true });
  }
  const timer = setTimeout(
    () => controller.abort(new Error("timeout")),
    opts.timeoutMs ?? DEFAULT_TIMEOUT_MS,
  );
  try {
    const res = await fetchForSession(opts.accessToken)(
      `${apiConfig.apiBaseUrl}${versionedPath(endpoint)}`,
      {
        method: "GET",
        headers: withClientIpHeaders(
          withRequestIdHeader({ Authorization: `Bearer ${opts.accessToken}` }),
        ),
        signal: controller.signal,
        redirect: "error",
      },
    );
    if (!res.ok) {
      throw new BackendError(kindFromStatus(res.status), endpoint, res.status);
    }
    // Headers are read through a name variable so the route-inventory scan never mistakes them for calls.
    const header = (name: string) => res.headers.get(name);
    const disposition = header("Content-Disposition") ?? "";
    const encoded = /filename\*=UTF-8''([^;]+)/i.exec(disposition)?.[1];
    let filename: string | null = null;
    if (encoded) {
      try {
        filename = decodeURIComponent(encoded);
      } catch {
        filename = null;
      }
    }
    return {
      body: await res.arrayBuffer(),
      contentType: header("Content-Type") ?? "application/octet-stream",
      filename,
    };
  } catch (error) {
    if (error instanceof BackendError) {
      throw error;
    }
    if (opts.signal?.aborted) {
      throw error;
    }
    throw new BackendError("unavailable", endpoint, undefined, { cause: error });
  } finally {
    clearTimeout(timer);
    opts.signal?.removeEventListener("abort", onCallerAbort);
  }
}

export interface WorkspaceFetchOptions {
  includeBudget?: boolean;
  includeTax?: boolean;
  includeConnections?: boolean;
  /** Also read the latest completed check-in month. A failure here never fails the page. */
  includeCheckIns?: boolean;
  ensureSignedIn?: boolean;
}

/**
 * Canonical server loader helper for fetching Flump workspace data.
 * Unifies auth, parallel fetching and error reporting across routes. Any failing requested endpoint
 * throws a route error via throwRouteError; an empty array is a valid empty account.
 */
export async function loadWorkspaceSnapshot(
  args: LoaderFunctionArgs,
  options: WorkspaceFetchOptions = {},
): Promise<WorkspaceSnapshot> {
  const {
    ensureSignedIn = true,
    includeBudget = false,
    includeTax = false,
    includeConnections = false,
    includeCheckIns = false,
  } = options;

  const { user, accessToken } = await getAuthSession(args, { ensureSignedIn });

  if (!user) {
    return {
      user: null,
      accessToken,
      accounts: [],
      closedAccounts: [],
      accountDetails: [],
      userProfile: null,
      budgetEntries: [],
      taxRecords: [],
      bankConnections: [],
    };
  }

  if (!accessToken) {
    throwRouteError(new BackendError("unauthorised", "/accounts"));
  }
  const signal = args.request.signal;
  const list = <T>(endpoint: string, schema: ContractSchema<Array<T>>) =>
    backendFetchAll(endpoint, { accessToken, signal, schema });

  let accounts: AccountListResponse;
  let userProfile: UserProfileResponse;
  let budgetEntries: BudgetEntryListResponse;
  let taxRecords: TaxRecordListResponse;
  let bankConnections: BankConnectionListResponse;
  const checkIns = includeCheckIns
    ? fetchCheckInMonths(accessToken, signal)
    : Promise.resolve<CheckInMonths | undefined>(undefined);
  try {
    [accounts, userProfile, budgetEntries, taxRecords, bankConnections] = await Promise.all([
      list("/accounts", AccountListResponse),
      backendFetch("/user-profile", { accessToken, signal, schema: UserProfileResponse }),
      includeBudget
        ? list("/budget-entries", BudgetEntryListResponse)
        : Promise.resolve<BudgetEntryListResponse>([]),
      includeTax
        ? list("/tax-records", TaxRecordListResponse)
        : Promise.resolve<TaxRecordListResponse>([]),
      includeConnections
        ? list("/bank-connections", BankConnectionListResponse)
        : Promise.resolve<BankConnectionListResponse>([]),
    ]);
  } catch (error) {
    throwRouteError(error);
  }

  // Every account read carries its monthly history (M24): no separate /account-details call.
  const accountDetails = accounts.flatMap((a) => a.details || []);
  const { open, closed } = splitClosedAccounts(accounts);
  const checkInMonths = await checkIns;

  return {
    user,
    accessToken,
    accounts: open,
    closedAccounts: closed,
    accountDetails,
    userProfile,
    budgetEntries,
    taxRecords,
    bankConnections,
    ...(includeCheckIns && checkInFields(checkInMonths)),
  };
}

interface CheckInMonths {
  completed: string | null;
  /** Undefined when the backend does not say (an older backend). */
  started: string | null | undefined;
}

/**
 * The latest finished and started check-in months (`GET /snapshots/check-ins`, system audit slice
 * 4, CH-3). Fails soft: the reminder is only a way in, so an unknown answer (undefined) shows it.
 */
function fetchCheckInMonths(
  accessToken: string,
  signal: AbortSignal,
): Promise<CheckInMonths | undefined> {
  return backendFetch("/snapshots/check-ins", {
    accessToken,
    signal,
    schema: SnapshotCheckInsResponse,
  }).then(
    (res) => ({ completed: res.latestCompletedMonth, started: res.latestStartedMonth }),
    () => undefined,
  );
}

/** The workspace fields for the check-in months; both undefined when unknown. */
const checkInFields = (months: CheckInMonths | undefined) => ({
  latestCheckInMonth: months?.completed,
  latestStartedCheckInMonth: months?.started,
});

/** A workspace load with the financial picture built from it (decision 10, option B). */
export interface WorkspacePicture extends WorkspaceSnapshot {
  /** The engine's picture of the saved rows, or null when nobody is signed in. */
  picture: FinancialPicture | null;
}

/** A workspace list with the rest of its rows, read from its list route when there are more. */
async function complete<T>(
  list: { items: Array<T>; nextCursor?: string | null },
  rest: (cursor: string) => Promise<Array<T>>,
): Promise<Array<T>> {
  return list.nextCursor ? [...list.items, ...(await rest(list.nextCursor))] : list.items;
}

/**
 * The rows the picture is built from, read from the backend with the caller's own token, so the
 * backend scopes every list to that user. One call, `GET /workspace`: the profile and every list
 * from one read-only transaction, so the rows agree with each other. Each list is its list route's
 * first page; when the backend says there is more (`nextCursor`), the rest comes from that list
 * route, so a user over a page size never gets a short list. Accounts carry their monthly rows
 * (M24), so the details come from the same response.
 */
function backendPictureSource(accessToken: string, signal: AbortSignal): PictureRowSource {
  let workspace: Promise<WorkspaceResponse> | undefined;
  const read = () =>
    (workspace ??= backendFetch("/workspace", { accessToken, signal, schema: WorkspaceResponse }));
  const opts = { accessToken, signal };
  let accounts: Promise<AccountListResponse> | undefined;
  const loadAccounts = () =>
    (accounts ??= read().then(({ accounts: list }) =>
      complete(list, (cursor) =>
        backendFetchAll("/accounts", { ...opts, schema: AccountListResponse, query: { cursor } }),
      ),
    ));
  const source: PictureRowSource = {
    profile: async () => (await read()).profile,
    accounts: loadAccounts,
    accountDetails: async () => (await loadAccounts()).flatMap((a) => a.details || []),
    budgetEntries: async () =>
      complete((await read()).budgetEntries, (cursor) =>
        backendFetchAll("/budget-entries", {
          ...opts,
          schema: BudgetEntryListResponse,
          query: { cursor },
        }),
      ),
    // The contract infers its nullable fields as optional; the engine row holds null for each.
    taxRecords: async () =>
      (
        await complete((await read()).taxRecords, (cursor) =>
          backendFetchAll("/tax-records", {
            ...opts,
            schema: TaxRecordListResponse,
            query: { cursor },
          }),
        )
      ).map((record) => ({
        ...record,
        endDate: record.endDate ?? null,
        notes: record.notes ?? null,
        receiptFilename: record.receiptFilename ?? null,
        receiptMimeType: record.receiptMimeType ?? null,
      })),
  };
  // No cast: if a contract type stops fitting the engine's row types, check-types fails here.
  return source;
}

/**
 * The one loader helper for pages that show a derived figure. The engine's
 * `loadFinancialPicture` decides which rows the picture needs and asks this source for each, so
 * a page cannot leave a table out (PP-6). The page gets the rows it lists and the picture built
 * from those same rows.
 */
export async function loadWorkspacePicture(
  args: LoaderFunctionArgs,
  options: Pick<
    WorkspaceFetchOptions,
    "includeConnections" | "ensureSignedIn" | "includeCheckIns"
  > = {},
): Promise<WorkspacePicture> {
  const { ensureSignedIn = true, includeConnections = false, includeCheckIns = false } = options;
  const { user, accessToken } = await getAuthSession(args, { ensureSignedIn });
  if (!user) {
    return {
      user: null,
      accessToken,
      accounts: [],
      closedAccounts: [],
      accountDetails: [],
      userProfile: null,
      budgetEntries: [],
      taxRecords: [],
      bankConnections: [],
      picture: null,
    };
  }
  if (!accessToken) {
    throwRouteError(new BackendError("unauthorised", "/accounts"));
  }
  const signal = args.request.signal;

  let loaded: LoadedFinancialPicture;
  let bankConnections: BankConnectionListResponse;
  const checkIns = includeCheckIns
    ? fetchCheckInMonths(accessToken, signal)
    : Promise.resolve<CheckInMonths | undefined>(undefined);
  try {
    [loaded, bankConnections] = await Promise.all([
      loadFinancialPicture(backendPictureSource(accessToken, signal), { asOf: new Date() }),
      includeConnections
        ? backendFetchAll("/bank-connections", {
            accessToken,
            signal,
            schema: BankConnectionListResponse,
          })
        : Promise.resolve<BankConnectionListResponse>([]),
    ]);
  } catch (error) {
    throwRouteError(error);
  }

  return {
    user,
    accessToken,
    accounts: loaded.rows.accounts,
    closedAccounts: loaded.rows.closedAccounts,
    accountDetails: loaded.rows.accountDetails,
    userProfile: loaded.rows.profile,
    budgetEntries: loaded.rows.budgetEntries,
    taxRecords: loaded.rows.taxRecords,
    bankConnections,
    ...(includeCheckIns && checkInFields(await checkIns)),
    picture: loaded.picture,
  };
}
