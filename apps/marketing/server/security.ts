import { SITE_ORIGINS } from "@flump/business-details";

type Env = Record<string, string | undefined>;

/**
 * Resolves the app URL once at boot. The Host header is never consulted: it is request
 * controlled, and the value is injected into the HTML and into SSR links.
 */
export function resolveAppUrl(env: Env = process.env): string {
  if (env.VITE_APP_URL) {
    return env.VITE_APP_URL;
  }
  if (env.APP_URL) {
    return env.APP_URL;
  }
  if (env.NODE_ENV !== "production") {
    return "http://localhost:5173";
  }
  return SITE_ORIGINS.app;
}

interface CspOptions {
  isProd: boolean;
  /** Per-request nonce: the server's production mode. */
  nonce?: string;
  /**
   * `sha256-...` sources for every inline script, worked out at build time: the static site's
   * production mode (server/staticSite.ts). Used when there is no nonce.
   */
  scriptHashes?: ReadonlyArray<string>;
  /**
   * The Umami origin (server/umami.ts), when counting visits is on: added to `script-src` (its
   * `/script.js`) and `connect-src` (its `/api/send`), and nowhere else.
   */
  umamiOrigin?: string | null;
}

/**
 * Production: all scripts are same-origin or carry the nonce (server) or match a build-time hash
 * (static site), and the marketing site makes no cross-origin fetches, so script-src and
 * connect-src are tight. Neither production form allows 'unsafe-inline' scripts. Development keeps
 * the relaxed policy Vite HMR needs (inline and eval scripts, websockets). With counting visits on,
 * exactly the Umami origin joins script-src and connect-src.
 */
export function buildCsp({ isProd, nonce, scriptHashes, umamiOrigin }: CspOptions): string {
  if (isProd && !nonce && !scriptHashes) {
    throw new Error("A production CSP needs a nonce or the inline script hashes");
  }
  const inlineSources = nonce
    ? [`'nonce-${nonce}'`]
    : (scriptHashes ?? []).map((hash) => `'${hash}'`);
  const umami = umamiOrigin ? [umamiOrigin] : [];
  const scriptSrc = isProd
    ? ["script-src 'self'", ...umami, ...inlineSources].join(" ")
    : "script-src 'self' 'unsafe-inline' 'unsafe-eval' https:";
  const connectSrc = isProd
    ? ["connect-src 'self'", ...umami].join(" ")
    : "connect-src 'self' https: ws:";
  return [
    "default-src 'self'",
    scriptSrc,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: https: blob:",
    "font-src 'self' data:",
    connectSrc,
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    "upgrade-insecure-requests",
  ].join("; ");
}

/**
 * The response headers every page and file carries, in both modes: the server sets them per
 * request (server.ts) and the static build writes them to the host's `_headers` file
 * (server/staticSite.ts). One list, so the two modes cannot drift.
 */
export function securityHeaders(csp: string) {
  return {
    "Strict-Transport-Security": "max-age=31536000; includeSubDomains",
    "Content-Security-Policy": csp,
    "X-Frame-Options": "DENY",
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "strict-origin-when-cross-origin",
    "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
  } as const satisfies Readonly<Record<string, string>>;
}

/** Year-long immutable caching for Vite's content-hashed `/assets/*` files. */
export const IMMUTABLE_CACHE = "public, max-age=31536000, immutable";

/**
 * sirv `setHeaders`: Vite's `/assets/*` files have a content hash in the name, so they can be
 * cached for a year. Everything else (favicon, illustrations, /.well-known) keeps sirv's default.
 */
export function setStaticCacheHeaders(
  res: { setHeader: (name: string, value: string) => void },
  pathname: string,
): void {
  if (pathname.startsWith("/assets/")) {
    res.setHeader("Cache-Control", IMMUTABLE_CACHE);
  }
  // sirv's type table has no .ico, and with nosniff a browser drops an icon sent with no type.
  if (pathname.endsWith(".ico")) {
    res.setHeader("Content-Type", "image/x-icon");
  }
}

export const CLIENT_FILE_OPTIONS = { extensions: [], setHeaders: setStaticCacheHeaders };

/** Logs the error server-side and returns the only body a client may see. */
export function genericServerError(
  err: unknown,
  // oxlint-disable-next-line eslint/no-console -- server log: the default sink for raw SSR errors, kept server-side.
  log: (...args: Array<unknown>) => void = console.error,
): string {
  log("Raw SSR Error:", err);
  return "Internal Server Error";
}

/**
 * Validates SECURITY_CONTACT: an email (becomes mailto:), a mailto: URI or an https URL.
 * Anything else, including whitespace or control characters (header-injection into the file),
 * returns null so the file is not served.
 */
export function normaliseSecurityContact(raw: string | undefined): string | null {
  const value = raw?.trim();
  if (!value) {
    return null;
  }
  // oxlint-disable-next-line eslint/no-control-regex -- rejecting control characters is the point
  if (/[\s\u0000-\u001f\u007f]/.test(value)) {
    return null;
  }
  if (/^https:\/\/[^/]+/i.test(value)) {
    return value;
  }
  if (/^mailto:[^@]+@[^@]+\.[^@]+$/i.test(value)) {
    return value;
  }
  if (/^[^@:/]+@[^@/:]+\.[^@/:]+$/.test(value)) {
    return `mailto:${value}`;
  }
  return null;
}

/** RFC 9116 security.txt body. Expires one year after `now`. */
export function buildSecurityTxt(contact: string, now: Date): string {
  const expires = new Date(now);
  expires.setUTCFullYear(expires.getUTCFullYear() + 1);
  return [
    `Contact: ${contact}`,
    `Expires: ${expires.toISOString()}`,
    "Preferred-Languages: en",
    "",
  ].join("\n");
}

const THEME_MARKER = "<script data-flump-theme>";

/** Adds the CSP nonce attribute to the inline theme script. `nonceAttr` is ` nonce="..."` or "". */
export function injectThemeNonce(template: string, nonceAttr: string): string {
  return template.replace(THEME_MARKER, `<script${nonceAttr}>`);
}

export { THEME_MARKER };
