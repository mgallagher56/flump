import crypto from "node:crypto";
import { redirectTable } from "./redirects";
import { IMMUTABLE_CACHE, securityHeaders } from "./security";

/**
 * The static form of the site (server/prerender.ts): what the Express server works out per request,
 * written once at build time for a static host. Railway serves a static website from its edge with
 * no container and reads `_headers` and `_redirects` from the output folder
 * (docs.railway.com/websites, "Configure routing and headers"). Pure: no file access.
 */

/** The folder, under dist/, that the static host serves. */
export const STATIC_DIR = "static";

/** The page shown, with HTTP 404, for any path with no file (the host's not-found file). */
export const NOT_FOUND_FILE = "404.html";

/** The brand book's address (server/brandBook.ts): the page lives at the folder, with the slash. */
export const BRAND_BOOK_DIR = "brand-book";

const NOINDEX = "noindex, nofollow";

/** Where a page's HTML goes in the output: `/` is `index.html`, `/pricing` is `pricing/index.html`. */
export function pageOutputFile(pagePath: string): string {
  if (!pagePath.startsWith("/") || pagePath.includes("..")) {
    throw new Error(`Not a page path: ${pagePath}`);
  }
  return pagePath === "/" ? "index.html" : `${pagePath.slice(1)}/index.html`;
}

const INLINE_SCRIPT = /<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi;

/**
 * The CSP hash source (`sha256-<base64>`) of each inline script in a document, in order. A script
 * with a `src` is same-origin and covered by 'self', so it has no hash. The hash is of the text
 * exactly as written between the tags, which is what the browser hashes.
 */
export function inlineScriptHashes(html: string): Array<string> {
  const hashes: Array<string> = [];
  for (const [, attributes = "", body = ""] of html.matchAll(INLINE_SCRIPT)) {
    if (/\bsrc\s*=/i.test(attributes)) {
      continue;
    }
    hashes.push(scriptHash(body));
  }
  return hashes;
}

/** The CSP hash source (`sha256-<base64>`) of one inline script's text. */
export function scriptHash(body: string): string {
  return `sha256-${crypto.createHash("sha256").update(body, "utf8").digest("base64")}`;
}

/** Each hash once, sorted, so the same pages always give the same policy. */
export function uniqueHashes(documents: ReadonlyArray<string>): Array<string> {
  return [...new Set(documents.flatMap(inlineScriptHashes))].sort();
}

interface HeaderRule {
  readonly path: string;
  readonly headers: Readonly<Record<string, string>>;
}

const formatRule = ({ path, headers }: HeaderRule): string =>
  [path, ...Object.entries(headers).map(([name, value]) => `  ${name}: ${value}`)].join("\n");

const formatHeaders = (rules: ReadonlyArray<HeaderRule>): string =>
  `${rules.map(formatRule).join("\n\n")}\n`;

interface HeadersFileInput {
  /** The production policy, with the inline script hashes (security.ts buildCsp). */
  readonly csp: string;
  /** sitemap.ts isIndexingAllowed: when false every response carries noindex, as on the server. */
  readonly indexingAllowed: boolean;
}

/**
 * The `_headers` file: every response gets the server's security headers (security.ts
 * securityHeaders) and, until indexing is allowed, the noindex header (ops.ts noindexMiddleware).
 * Hashed assets are cached for a year and the icon gets its type, as setStaticCacheHeaders does;
 * the brand book is always noindex (brandBook.ts). Each header name appears in one rule per path,
 * so no path gets two values for a header.
 */
export function headersFile({ csp, indexingAllowed }: HeadersFileInput): string {
  const site = indexingAllowed
    ? securityHeaders(csp)
    : { ...securityHeaders(csp), "X-Robots-Tag": NOINDEX };
  const rules: Array<HeaderRule> = [
    { path: "/*", headers: site },
    { path: "/assets/*", headers: { "Cache-Control": IMMUTABLE_CACHE } },
    // nosniff is on every response, and a browser drops an icon sent with no type.
    { path: "/favicon.ico", headers: { "Content-Type": "image/x-icon" } },
    {
      path: "/healthz",
      headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
    },
  ];
  if (indexingAllowed) {
    rules.push(
      { path: `/${BRAND_BOOK_DIR}`, headers: { "X-Robots-Tag": NOINDEX } },
      { path: `/${BRAND_BOOK_DIR}/*`, headers: { "X-Robots-Tag": NOINDEX } },
    );
  }
  return formatHeaders(rules);
}

interface RedirectsFileInput {
  /** The web app address (security.ts resolveAppUrl), the target of the calculator redirects. */
  readonly appUrl: string;
  /** Every real page (src/utils/toolSlugs.ts STATIC_PATHS). */
  readonly pagePaths: ReadonlyArray<string>;
}

/** A path and the same path with a trailing slash, as the server's matching ignores the slash. */
const withSlash = (path: string): Array<string> => (path === "/" ? [path] : [path, `${path}/`]);

/**
 * The `_redirects` file, first match wins: the server's 301s (redirects.ts redirectTable), the bare
 * brand book address to its folder (forced with `!`, as a file sits under that address), then each page's address (with or without the trailing slash)
 * rewritten (status 200) to its prerendered file. The host serves 404.html for anything else.
 */
export function redirectsFile({ appUrl, pagePaths }: RedirectsFileInput): string {
  const lines: Array<string> = [];
  for (const [from, to] of redirectTable(appUrl)) {
    for (const source of withSlash(from)) {
      lines.push(`${source} ${to} 301`);
    }
  }
  lines.push(
    // Forced (`!`): brand-book/index.html exists, and a host may serve a matching file before an
    // unforced rule, which would leave the bare address serving the page without its slash.
    `/${BRAND_BOOK_DIR} /${BRAND_BOOK_DIR}/ 301!`,
    `/${BRAND_BOOK_DIR}/ /${BRAND_BOOK_DIR}/index.html 200`,
  );
  for (const page of pagePaths) {
    for (const source of withSlash(page)) {
      lines.push(`${source} /${pageOutputFile(page)} 200`);
    }
  }
  return `${lines.join("\n")}\n`;
}
