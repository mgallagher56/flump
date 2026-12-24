import { LEARN_SLUGS } from "@repo/ui/learn";
import { resolveToolSlug, TOOL_SLUG_ALIASES, TOOL_SLUGS } from "@repo/ui/tools";
import type { RequestHandler } from "express";
import { AI_CONNECTION_LINK } from "../src/utils/featureLinks";
import { resolveAppUrl } from "./security";

/**
 * The former marketing calculator pages, each to the same calculator in the web app (feature
 * review, 9 Dec 2026: calculators have one home, the web app's `/tools`, open to signed-out
 * visitors). Every canonical slug and every alias resolves through the shared catalogue, so a new
 * calculator cannot be left out.
 */
const toolRedirects = (appUrl: string) =>
  [...TOOL_SLUGS, ...Object.keys(TOOL_SLUG_ALIASES)].flatMap((slug) => {
    const canonical = resolveToolSlug(slug);
    return canonical
      ? [[`/tools/${slug.toLowerCase()}`, `${appUrl}/tools/${canonical}`] as const]
      : [];
  });

/**
 * Old marketing addresses and where they now live (E42: the AI connection page in PR 1; the
 * calculators, now in the web app), as [old, new] pairs. Old addresses are normalised paths (lower
 * case, no trailing slash). The address a request is sent to is always the second item of a pair
 * here, built from the configured app address and never from anything read from the request, so
 * the redirect cannot be pointed at another site. Any other `/tools/...` path still answers 404.
 * The server matches it per request (`redirectMiddleware`); the static build writes it to the host's
 * `_redirects` file (`server/staticSite.ts`).
 */
export const redirectTable = (appUrl: string): ReadonlyArray<readonly [string, string]> => [
  ["/mcp", AI_CONNECTION_LINK.path],
  // The interactive preview page was dropped for Join the waitlist (owner, 20 Dec 2026).
  ["/preview", "/"],
  ["/tools", `${appUrl}/tools`],
  ...toolRedirects(appUrl),
  // The money guides live in the web app too, so a marketing address for one lands on it.
  ["/learn", `${appUrl}/learn`],
  ["/learn/help", `${appUrl}/learn/help`],
  ...LEARN_SLUGS.map((slug) => [`/learn/${slug}`, `${appUrl}/learn/${slug}`] as const),
];

/**
 * A request path in the form the table uses: query and fragment dropped, percent-decoded, lower
 * case, repeated slashes collapsed and no trailing slash, like the router. Undefined when the path
 * cannot be decoded.
 */
function normalisePath(requestUrl: string): string | undefined {
  let raw = requestUrl.split(/[?#]/)[0] || "/";
  try {
    raw = decodeURIComponent(raw);
  } catch {
    return undefined;
  }
  const lower = raw.toLowerCase().replaceAll(/\/{2,}/g, "/");
  return lower.length > 1 ? lower.replace(/\/+$/, "") || "/" : lower;
}

/** The page an old address moved to, or undefined when the path is not an old address. */
export function redirectTarget(
  requestUrl: string,
  appUrl: string = resolveAppUrl(),
): string | undefined {
  const path = normalisePath(requestUrl);
  return redirectTable(appUrl).find(([from]) => from === path)?.[1];
}

/**
 * 301 from an old address to its new page. The query string is not carried over: the target comes
 * from the table alone. GET and HEAD only; any other method falls through to the 404 page. Mounted
 * in `server.ts` after the security headers and `registerOps` (so each 301 still carries HSTS and
 * the other headers) and before SSR.
 */
export function redirectMiddleware(appUrl: string = resolveAppUrl()): RequestHandler {
  const table = redirectTable(appUrl);
  return (req, res, next) => {
    if (req.method !== "GET" && req.method !== "HEAD") {
      return next();
    }
    const path = normalisePath(req.originalUrl);
    for (const [from, to] of table) {
      if (from === path) {
        return res.redirect(301, to);
      }
    }
    return next();
  };
}
