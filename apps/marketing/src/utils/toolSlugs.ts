import { LEGAL_PAGE_LINKS } from "@flump/business-details";
import { FEATURE_LINKS, FEATURES_INDEX_LINK, MOBILE_APP_LINK } from "./featureLinks";
import { FIGURES_PAGE } from "./figuresPage";
import { HELP_LINK } from "./helpLink";
import { isHelpOpen } from "./openAreas";
import { openPages } from "./switchedPages";

/**
 * Every page that always shows. Pure data (no React) so the Express server can read it for the sitemap, the 404
 * status and the page key of a counted visit. `/mcp`, `/tools` and the former calculator pages are not
 * here: they answer 301 (`server/redirects.ts`).
 */
export const STATIC_PATHS: ReadonlyArray<string> = [
  "/",
  FEATURES_INDEX_LINK.path,
  ...FEATURE_LINKS.map((feature) => feature.path),
  "/pricing",
  "/security",
  FIGURES_PAGE.path,
  MOBILE_APP_LINK.path,
  "/contact",
  ...LEGAL_PAGE_LINKS.map((page) => page.path),
];

/** Every real page now but the help articles, which `sitePaths.ts` adds. */
export const realPaths = (): ReadonlyArray<string> => [
  ...STATIC_PATHS,
  ...openPages().map((page) => page.path),
  ...(isHelpOpen() ? [HELP_LINK.path] : []),
];

/**
 * The canonical path for a request URL, or undefined when it is not a real page. Query, hash,
 * duplicate and trailing slashes, case and percent-encoding are normalised. The result always comes
 * from the known route list.
 */
export function canonicalPath(
  requestUrl: string,
  paths: ReadonlyArray<string> = realPaths(),
): string | undefined {
  let raw = requestUrl.split(/[?#]/)[0] || "/";
  try {
    raw = decodeURIComponent(raw);
  } catch {
    return undefined;
  }
  const lower = raw.toLowerCase().replaceAll(/\/{2,}/g, "/");
  const path = lower.length > 1 ? lower.replace(/\/+$/, "") || "/" : lower;
  return paths.includes(path) ? path : undefined;
}
