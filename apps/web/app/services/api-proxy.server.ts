import {
  ErrorResponse,
  ETAG_HEADER,
  IDEMPOTENCY_KEY_HEADER,
  IdempotencyKey,
  IF_MATCH_HEADER,
  IF_NONE_MATCH_HEADER,
  NEXT_CURSOR_HEADER,
  PageCursor,
  parseEtag,
  parseEtagList,
  RECEIPT_IMAGE_MIME_TYPES,
  RECEIPT_READING_SOURCES,
  receiptMaxBytes,
} from "@flump/api-contract";
import { HEADERS } from "@flump/product";
import type { ActionFunctionArgs, LoaderFunctionArgs } from "react-router";
import { apiConfig } from "~/config.server";
import { expectedOrigin } from "~/security/csrf.server";
import { withRequestIdHeader } from "~/security/request-id.server";
import { readSetCookies } from "~/security/session-cookies.server";
import { getAuthSession } from "~/utils/auth.server";
import { BackendError, kindFromStatus } from "./backend-error";
import { signedClientIpHeaders } from "./client-ip.server";
import { fetchForSession } from "./standInSession.server";

/**
 * Same-origin `/api/*` proxy (E20-N4). The browser never holds the access token: it calls
 * `/api/...` with a same-origin cookie session and this module attaches the Bearer token
 * server-side. It is a strict allow-list, not a relay: anything not listed is a 404.
 */

// Hex digits match in either case; the literal path segments are case-sensitive.
const UUID = "[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}";

/** Checks one query value; the proxy forwards a parameter only when its check passes. */
type QueryCheck = (value: string) => boolean;

/** The paging parameters every GET may carry: `limit` (digits) and `cursor` (an X-Next-Cursor). */
const PAGE_QUERY: Readonly<Record<string, QueryCheck>> = {
  limit: (value) => /^\d{1,4}$/.test(value),
  cursor: (value) => PageCursor.safeParse(value).success,
};

export interface ProxyRule {
  methods: ReadonlyArray<string>;
  /** Path pattern relative to `/api`, matched against the whole normalised path. */
  pattern: string;
  /**
   * Query parameters this route forwards, each with its check. Default: the paging parameters on a
   * GET, and none on a write.
   */
  query?: Readonly<Record<string, QueryCheck>>;
  /** Raw bytes this route takes in place of JSON: the most bytes of each Content-Type, by type. */
  upload?: Readonly<Record<string, number>>;
  /** How long the proxy waits for the backend, when longer than the default. */
  timeoutMs?: number;
}

/**
 * The browser calls, each a contract route. A snapshot test fails if this changes, and
 * api-proxy.allowlist.test.ts fails when a browser `apiFetch` call is not listed here.
 */
export const API_ALLOW_LIST: ReadonlyArray<ProxyRule> = [
  { methods: ["PATCH"], pattern: "/user-profile" },
  { methods: ["PATCH"], pattern: "/user-profile/checklist" },
  { methods: ["POST"], pattern: "/user-profile/send-password-reset" },
  { methods: ["POST"], pattern: "/user-profile/reset-financial-data" },
  // The hours log for hourly pay (take-home page).
  { methods: ["GET", "POST"], pattern: "/user-profile/pay-hours" },
  { methods: ["DELETE"], pattern: `/user-profile/pay-hours/${UUID}` },
  // What the person was paid over time (Income page).
  { methods: ["GET", "POST"], pattern: "/user-profile/pay-history" },
  { methods: ["PATCH", "DELETE"], pattern: `/user-profile/pay-history/${UUID}` },
  { methods: ["GET", "POST"], pattern: "/budget-entries" },
  { methods: ["PATCH", "DELETE"], pattern: `/budget-entries/${UUID}` },
  { methods: ["GET", "POST"], pattern: "/accounts" },
  { methods: ["PATCH"], pattern: `/accounts/${UUID}` },
  // E30 monthly check-in and back-fill: one month (YYYY-MM) per request.
  { methods: ["PUT"], pattern: String.raw`/snapshots/\d{4}-(0[1-9]|1[0-2])` },
  // AI connections (settings): list, create and revoke tokens, and preview the context pack.
  { methods: ["GET", "POST"], pattern: "/mcp-tokens" },
  { methods: ["DELETE"], pattern: `/mcp-tokens/${UUID}` },
  {
    methods: ["GET"],
    pattern: "/mcp-tokens/context-pack",
    query: { anonymize: (value) => value === "true" || value === "false" },
  },
  // Connected apps (settings): AI apps that signed in with Flump. List them, approve a waiting
  // one, and disconnect.
  { methods: ["GET"], pattern: "/mcp-connections" },
  { methods: ["DELETE"], pattern: `/mcp-connections/${UUID}` },
  { methods: ["POST"], pattern: `/mcp-connections/${UUID}/approve` },
  // What AI can use (settings): read the choices, and save them with If-Match.
  { methods: ["GET", "PUT"], pattern: "/ai-data-access" },
  // Imports (E17): the review page's preview, commit and revert (the list and the batch load in
  // loaders, server-side). The backend answers 404 to a user the imports rollout does not include.
  { methods: ["POST"], pattern: `/imports/${UUID}/(preview|commit|revert|discard)` },
  // In-app AI questions (page help): ask one preset question, read the allowance, turn answers on
  // or off. An answer can take the backend's model budget (30 seconds) and its wait for a second
  // click, so the proxy waits longer for it.
  { methods: ["POST"], pattern: "/ask", timeoutMs: 40_000 },
  { methods: ["GET"], pattern: "/ask/status" },
  { methods: ["PUT"], pattern: "/me/ask-consent" },
  // Reading a receipt into an expense form: the file as raw bytes (a photo only, within
  // its size), then the opt-in. The backend may take 30 seconds to read it.
  {
    methods: ["POST"],
    pattern: "/tax-records/read-receipt",
    query: { source: (value) => RECEIPT_READING_SOURCES.some((source) => source === value) },
    upload: Object.fromEntries(
      RECEIPT_IMAGE_MIME_TYPES.map((type) => [type, receiptMaxBytes(type)]),
    ),
    timeoutMs: 40_000,
  },
  { methods: ["GET"], pattern: "/receipt-reading/status" },
  { methods: ["PUT"], pattern: "/me/receipt-reading-consent" },
  // The Child Benefit charge for two (Income page): whether the person is in a household, then
  // whose income is higher. Read once the section is opened; both answer about the person's own.
  { methods: ["GET"], pattern: "/household" },
  { methods: ["GET"], pattern: "/household/child-benefit-charge" },
  // Group expenses: a day's exchange rates, for a cost paid in another currency.
  { methods: ["GET"], pattern: String.raw`/exchange-rates/\d{4}-\d{2}-\d{2}` },
  // The monthly check-in for two: the joint accounts the other person shares, read once a check-in
  // with a joint account opens, and the person's own match to one of them.
  { methods: ["GET"], pattern: "/household/check-in" },
  { methods: ["POST"], pattern: "/household/account-matches" },
];

const COMPILED = API_ALLOW_LIST.map((rule) => ({
  methods: rule.methods,
  regex: new RegExp(`^${rule.pattern}$`),
  query: rule.query,
  upload: rule.upload,
  timeoutMs: rule.timeoutMs,
}));

export const MAX_BODY_BYTES = 64 * 1024;
const PROXY_TIMEOUT_MS = 10_000;

const WRITE_METHODS = new Set(["POST", "PATCH", "PUT", "DELETE"]);

// Rate limits (BE-07, M10): none here. The proxy used to keep its own per-process write window;
// the backend's per-user limits are authoritative (write 120 a minute, and the credential,
// destructive and other sensitive classes in the shared Postgres store), and its per-IP ceiling
// keys on the browser's address through the signed client-IP headers sent below (M9). A 429
// from the backend passes through to the browser with its message.

/**
 * Returns the normalised path below `/api`, or null when the raw path could be a traversal or
 * smuggling attempt (`..`, `%2e`, `%2f`, `%5c`, `//`, `\`) or is not under `/api/`.
 */
export function normaliseApiPath(rawPathname: string): string | null {
  if (!rawPathname.startsWith("/api/")) {
    return null;
  }
  const rest = rawPathname.slice("/api".length);
  if (/%2e|%2f|%5c/i.test(rest)) {
    return null;
  }
  if (rest.includes("..") || rest.includes("\\") || rest.includes("//")) {
    return null;
  }
  // oxlint-disable-next-line eslint/no-control-regex -- rejecting control characters is the point
  if (/[\u0000-\u001f]/.test(rest)) {
    return null;
  }
  return rest.length > 1 && rest.endsWith("/") ? rest.slice(0, -1) : rest;
}

function findRule(method: string, path: string) {
  return COMPILED.find((rule) => rule.methods.includes(method) && rule.regex.test(path));
}

export function matchAllowList(method: string, path: string): boolean {
  return findRule(method, path) !== undefined;
}

/**
 * The query string forwarded upstream: only the parameters the matched rule lists (by default
 * `limit` and `cursor` on a GET, and none on a write), each passing its check. Empty string when there is
 * none; null when anything else is present, so the proxy stays an allow-list for query
 * parameters too.
 */
export function forwardedQuery(
  params: URLSearchParams,
  method: string,
  path: string,
): string | null {
  const allowed = findRule(method, path)?.query ?? (method === "GET" ? PAGE_QUERY : {});
  const out = new URLSearchParams();
  for (const [key, value] of params) {
    if (out.has(key)) {
      return null;
    }
    const check = Object.hasOwn(allowed, key) ? allowed[key] : undefined;
    if (check?.(value)) {
      out.set(key, value);
    } else {
      return null;
    }
  }
  const text = out.toString();
  return text === "" ? "" : `?${text}`;
}

function json(status: number, body: unknown, headers?: Headers): Response {
  const out = new Headers(headers);
  out.set("Content-Type", "application/json");
  out.set("Cache-Control", "no-store");
  return new Response(JSON.stringify(body), { status, headers: out });
}

/** The request's body, or null when it is over `maxBytes`, declared or read. */
async function readCappedBody(
  request: Request,
  maxBytes: number,
): Promise<Uint8Array<ArrayBuffer> | null> {
  const declared = Number(request.headers.get("content-length"));
  if (Number.isFinite(declared) && declared > maxBytes) {
    return null;
  }
  if (!request.body) {
    return new Uint8Array(0);
  }
  const reader = request.body.getReader();
  const chunks: Array<Uint8Array> = [];
  let total = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) {
      break;
    }
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel().catch(() => undefined);
      return null;
    }
    chunks.push(value);
  }
  const merged = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return merged;
}

type ProxyBody =
  | { kind: "none" }
  | { kind: "send"; body: string | Uint8Array<ArrayBuffer>; contentType: string }
  | { kind: "refused"; status: 400 | 413 | 415 };

/**
 * The body to forward: JSON up to `MAX_BODY_BYTES`, or, on a rule that lists an `upload`, raw bytes
 * of one of its types up to that type's own limit. An upload route takes nothing else.
 */
async function forwardedBody(request: Request, upload: ProxyRule["upload"]): Promise<ProxyBody> {
  const type = request.headers.get("content-type") ?? "";
  const uploadLimit = upload && Object.hasOwn(upload, type) ? upload[type] : undefined;
  if (upload && uploadLimit === undefined) {
    return { kind: "refused", status: 415 };
  }
  let bytes: Uint8Array<ArrayBuffer> | null;
  try {
    bytes = await readCappedBody(request, uploadLimit ?? MAX_BODY_BYTES);
  } catch {
    // The client aborted or the stream failed mid-body.
    return { kind: "refused", status: 400 };
  }
  if (bytes === null) {
    return { kind: "refused", status: 413 };
  }
  if (bytes.byteLength === 0) {
    return { kind: "none" };
  }
  if (upload) {
    return { kind: "send", body: bytes, contentType: type };
  }
  if (!/^application\/json(\s*;|$)/i.test(type)) {
    return { kind: "refused", status: 415 };
  }
  return { kind: "send", body: new TextDecoder().decode(bytes), contentType: "application/json" };
}

export interface ProxySession {
  userId: string;
  accessToken: string;
  /** Session-refresh Set-Cookie headers from the auth helper, forwarded to the browser. */
  cookies: Array<string>;
}

type SessionResolver = (
  args: LoaderFunctionArgs | ActionFunctionArgs,
) => Promise<ProxySession | null>;

/** Default resolver: reuses the loader auth helper. No session means null, never a redirect. */
const resolveSession: SessionResolver = async (args) => {
  const { user, accessToken, headers } = await getAuthSession(args, { ensureSignedIn: false });
  if (!user || !accessToken) {
    return null;
  }
  return { userId: String(user.id), accessToken, cookies: readSetCookies(headers) };
};

export interface ProxyDeps {
  resolveSession?: SessionResolver;
  fetchImpl?: typeof fetch;
  baseUrl?: string;
  now?: () => number;
  timeoutMs?: number;
  /** Where the client-IP signing key is read from (default process.env). */
  env?: Record<string, string | undefined>;
}

/** Handles one `/api/*` request. Never throws; every failure is a JSON response. */
export async function handleApiProxy(
  args: LoaderFunctionArgs | ActionFunctionArgs,
  deps: ProxyDeps = {},
): Promise<Response> {
  const { request } = args;
  const method = request.method.toUpperCase();
  const now = deps.now ?? Date.now;
  const doFetch = deps.fetchImpl ?? fetch;

  // 1. Path: normalise, then allow-list. Anything else is a 404 (also before any auth work).
  const path = normaliseApiPath(new URL(request.url).pathname);
  const rule = path === null ? undefined : findRule(method, path);
  if (path === null || rule === undefined) {
    return json(404, {});
  }
  const timeoutMs = deps.timeoutMs ?? rule.timeoutMs ?? PROXY_TIMEOUT_MS;
  const endpoint = path;

  // 2. CSRF: custom header always, same-origin Origin on writes (and on any request that sends one).
  if (request.headers.get(HEADERS.webRequest) !== "1") {
    return json(403, {});
  }
  // Defence in depth: a browser that sends Sec-Fetch-Site must say same-origin (or none, GET only).
  const fetchSite = request.headers.get("sec-fetch-site");
  if (
    fetchSite !== null &&
    fetchSite !== "same-origin" &&
    !(fetchSite === "none" && !WRITE_METHODS.has(method))
  ) {
    return json(403, {});
  }
  const origin = request.headers.get("origin");
  if (origin !== null ? origin !== expectedOrigin(request) : WRITE_METHODS.has(method)) {
    return json(403, {});
  }

  // 3. Session.
  let session: ProxySession | null;
  try {
    session = await (deps.resolveSession ?? resolveSession)(args);
  } catch {
    return json(401, {});
  }
  if (!session) {
    return json(401, {});
  }

  const cookieHeaders = new Headers();
  for (const cookie of session.cookies) {
    cookieHeaders.append("Set-Cookie", cookie);
  }

  // 4. Body: capped, JSON only, but for a rule's own upload types.
  const sent: ProxyBody =
    method === "GET" || method === "HEAD"
      ? { kind: "none" }
      : await forwardedBody(request, rule.upload);
  if (sent.kind === "refused") {
    return json(sent.status, {}, cookieHeaders);
  }

  // 5. Forward to the stable `/v1` surface (BE-10, D10). Only Content-Type, the Bearer token, the
  // request id, the signed client IP and the validated write-convention headers (Idempotency-Key
  // on POST, If-Match on updates, If-None-Match on the snapshot PUT) go upstream, and only the query parameters the rule lists.
  const headers: Record<string, string> = withRequestIdHeader({
    Authorization: `Bearer ${session.accessToken}`,
    ...signedClientIpHeaders(request, deps.env, now()),
  });
  if (sent.kind === "send") {
    headers["Content-Type"] = sent.contentType;
  }
  const idempotencyKey = request.headers.get(IDEMPOTENCY_KEY_HEADER);
  if (idempotencyKey !== null) {
    if (method !== "POST" || !IdempotencyKey.safeParse(idempotencyKey).success) {
      return json(400, { kind: "client" }, cookieHeaders);
    }
    headers[IDEMPOTENCY_KEY_HEADER] = idempotencyKey;
  }
  const ifMatch = request.headers.get(IF_MATCH_HEADER);
  if (ifMatch !== null) {
    // One ETag on a PATCH; a list (one per row the request writes) on the snapshot PUT.
    const valid = method === "PUT" ? parseEtagList(ifMatch) !== null : parseEtag(ifMatch) !== null;
    if (method === "GET" || method === "POST" || !valid) {
      return json(400, { kind: "client" }, cookieHeaders);
    }
    headers[IF_MATCH_HEADER] = ifMatch;
  }
  if (method === "PUT" && request.headers.get(IF_NONE_MATCH_HEADER) === "*") {
    headers[IF_NONE_MATCH_HEADER] = "*";
  }
  const query = forwardedQuery(new URL(request.url).searchParams, method, endpoint);
  if (query === null) {
    return json(400, { kind: "client" }, cookieHeaders);
  }
  const controller = new AbortController();
  const onAbort = () => controller.abort(request.signal.reason);
  if (request.signal.aborted) {
    onAbort();
  } else {
    request.signal.addEventListener("abort", onAbort, { once: true });
  }
  const timer = setTimeout(() => controller.abort(new Error("timeout")), timeoutMs);

  try {
    let res: Response;
    try {
      res = await fetchForSession(session.accessToken, doFetch)(
        `${deps.baseUrl ?? apiConfig.apiBaseUrl}/v1${endpoint}${query}`,
        {
          method,
          headers,
          body: sent.kind === "send" ? sent.body : undefined,
          signal: controller.signal,
          redirect: "manual",
        },
      );
    } catch (error) {
      const failure = new BackendError("unavailable", endpoint, undefined, { cause: error });
      return json(503, { kind: failure.kind }, cookieHeaders);
    }

    if (!res.ok) {
      // BackendError semantics: 401/403 keep their status, other 4xx may carry a validation
      // message, anything 5xx (or a redirect) is a generic 502. Never the body of a 5xx.
      const kind = kindFromStatus(res.status);
      if (kind === "server" || (res.status >= 300 && res.status < 400)) {
        return json(502, { kind: "server" }, cookieHeaders);
      }
      // From the BE-09 envelope only `code`, `requestId` and (not on 401/403) `message` pass.
      const out: { kind: string; code?: string; message?: string; requestId?: string } = { kind };
      const envelope = ErrorResponse.safeParse(await res.json().catch(() => null));
      if (envelope.success) {
        out.code = envelope.data.code;
        out.requestId = envelope.data.requestId;
        if (res.status !== 401 && res.status !== 403) {
          out.message = envelope.data.message;
        }
      }
      const errorHeaders = new Headers(cookieHeaders);
      // A backend 429 keeps its Retry-After, so the browser knows when to try again.
      const retryAfter = res.status === 429 ? res.headers.get("retry-after") : null;
      if (retryAfter && /^\d{1,6}$/.test(retryAfter)) {
        errorHeaders.set("Retry-After", retryAfter);
      }
      return json(res.status, out, errorHeaders);
    }

    if (res.status === 204) {
      const out = new Headers(cookieHeaders);
      out.set("Cache-Control", "no-store");
      return new Response(null, { status: 204, headers: out });
    }
    let text: string;
    try {
      text = await res.text();
    } catch {
      return json(502, { kind: "bad-response" }, cookieHeaders);
    }
    const out = new Headers(cookieHeaders);
    out.set("Content-Type", "application/json");
    out.set("Cache-Control", "no-store");
    // Paging and versioning headers the browser client reads; each is validated before it passes.
    const nextCursor = res.headers.get(NEXT_CURSOR_HEADER);
    if (nextCursor !== null && PageCursor.safeParse(nextCursor).success) {
      out.set(NEXT_CURSOR_HEADER, nextCursor);
    }
    const etag = res.headers.get(ETAG_HEADER);
    if (etag !== null && parseEtag(etag) !== null) {
      out.set(ETAG_HEADER, etag);
    }
    return new Response(text, { status: res.status, headers: out });
  } finally {
    clearTimeout(timer);
    request.signal.removeEventListener("abort", onAbort);
  }
}
