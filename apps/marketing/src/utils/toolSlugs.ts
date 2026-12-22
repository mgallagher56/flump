import { LEGAL_PAGES } from "@flump/business-details";
import { FEATURES, FEATURES_INDEX } from "./featureAreas";
import { FIGURES_PAGE } from "./figuresPage";
import { MOBILE_APP } from "./mobileApp";

/**
 * Every real page. Pure data (no React) so the Express server can read it for the sitemap, the 404
 * status and the page key of a counted visit. `/mcp`, `/tools` and the former calculator pages are not
 * here: they answer 301 (`server/redirects.ts`).
 */
export const STATIC_PATHS: ReadonlyArray<string> = [
  "/",
  FEATURES_INDEX.path,
  ...FEATURES.map((feature) => feature.path),
  "/pricing",
  "/security",
  FIGURES_PAGE.path,
  MOBILE_APP.path,
  "/contact",
  ...LEGAL_PAGES.map((page) => page.path),
];

/**
 * The canonical path for a request URL, or undefined when it is not a real page. Query, hash,
 * duplicate and trailing slashes, case and percent-encoding are normalised. The result always comes
 * from the known route list.
 */
export function canonicalPath(requestUrl: string): string | undefined {
  let raw = requestUrl.split(/[?#]/)[0] || "/";
  try {
    raw = decodeURIComponent(raw);
  } catch {
    return undefined;
  }
  const lower = raw.toLowerCase().replaceAll(/\/{2,}/g, "/");
  const path = lower.length > 1 ? lower.replace(/\/+$/, "") || "/" : lower;
  return STATIC_PATHS.includes(path) ? path : undefined;
}
