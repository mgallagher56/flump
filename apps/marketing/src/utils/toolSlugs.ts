import { LEGAL_PAGES } from "@flump/business-details";
import { FEATURES, FEATURES_INDEX } from "./featureAreas";
import { MOBILE_APP } from "./mobileApp";

/**
 * Every real page. Pure data (no React) so the Express server can read it for the sitemap, the 404
 * status and the analytics route keys. `/mcp`, `/tools` and the former calculator pages are not
 * here: they answer 301 (`server/redirects.ts`).
 */
export const STATIC_PATHS: ReadonlyArray<string> = [
  "/",
  FEATURES_INDEX.path,
  ...FEATURES.map((feature) => feature.path),
  "/preview",
  "/pricing",
  "/security",
  MOBILE_APP.path,
  "/contact",
  ...LEGAL_PAGES.map((page) => page.path),
];
