import express from "express";
import type { Router } from "express";
import { STATIC_PATHS } from "../src/utils/toolSlugs";

type Env = Record<string, string | undefined>;

/**
 * Indexing is deliberate: it needs BOTH ALLOW_INDEXING and FLUMP_LAUNCH set to exactly "true"
 * (E24-T6). Either alone stays noindex.
 */
export const isIndexingAllowed = (env: Env): boolean =>
  env.ALLOW_INDEXING === "true" && env.FLUMP_LAUNCH === "true";

/**
 * Returns a warning when the two indexing flags disagree, or when either is set to something other
 * than exactly "true" (e.g. "1", "TRUE"), which silently stays noindex. Undefined when fine.
 */
export function indexingFlagWarning(env: Env): string | undefined {
  const flags = ["ALLOW_INDEXING", "FLUMP_LAUNCH"] as const;
  const bad = flags.filter((f) => env[f] !== undefined && env[f] !== "" && env[f] !== "true");
  if (bad.length > 0) {
    return `[ops] Indexing stays OFF: ${bad.join(" and ")} must be exactly "true" (got ${bad.map((f) => JSON.stringify(env[f])).join(", ")}).`;
  }
  const allow = env.ALLOW_INDEXING === "true";
  const launch = env.FLUMP_LAUNCH === "true";
  if (allow === launch) {
    return undefined;
  }
  const set = allow ? "ALLOW_INDEXING" : "FLUMP_LAUNCH";
  const missing = allow ? "FLUMP_LAUNCH" : "ALLOW_INDEXING";
  return `[ops] Indexing stays OFF: ${set} is set but ${missing} is not. Both must be exactly "true" to allow indexing.`;
}

/** Returns the origin from SITE_URL when it is a valid https URL, otherwise undefined. */
export function normaliseSiteUrl(raw: string | undefined): string | undefined {
  if (!raw) {
    return undefined;
  }
  try {
    const url = new URL(raw.trim());
    return url.protocol === "https:" ? url.origin : undefined;
  } catch {
    return undefined;
  }
}

export function buildSitemap(origin: string): string {
  const urls = STATIC_PATHS.map((p) => `  <url><loc>${origin}${p}</loc></url>`).join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`;
}

const escapeAttr = (s: string) =>
  s
    .replaceAll("&", "&amp;")
    .replaceAll('"', "&quot;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");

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

/**
 * `<link rel="canonical">` for a request URL. Returns "" when SITE_URL is not a valid https origin
 * (canonicals were removed until a domain exists) or the URL is not a real page (404s).
 */
export function canonicalLinkTag(siteUrl: string | undefined, requestUrl: string): string {
  const origin = normaliseSiteUrl(siteUrl);
  const path = canonicalPath(requestUrl);
  if (!origin || !path) {
    return "";
  }
  return `<link rel="canonical" href="${escapeAttr(origin + path)}" />`;
}

/** `<meta property="og:url">` for a request URL; same rules as the canonical (needs SITE_URL, real page). */
export function ogUrlTag(siteUrl: string | undefined, requestUrl: string): string {
  const origin = normaliseSiteUrl(siteUrl);
  const path = canonicalPath(requestUrl);
  if (!origin || !path) {
    return "";
  }
  return `<meta property="og:url" content="${escapeAttr(origin + path)}" />`;
}

/** The share image's path in public/ (drawn by `bun run generate:site-images` in apps/e2e). */
const SHARE_IMAGE = { path: "/share-image.png", width: 1200, height: 630 } as const;
// The tagline as SITE_TAGLINE has it (src/utils/site.ts pulls browser code into the server build).
const SHARE_IMAGE_ALT = "Flump: finance without the fog";

/**
 * The image link previews show (og:image and twitter:image). Previews need an absolute URL, so
 * these need SITE_URL, as og:url does; unlike og:url they go on every page, a 404 included.
 */
export function shareImageTags(siteUrl: string | undefined): string {
  const origin = normaliseSiteUrl(siteUrl);
  if (!origin) {
    return "";
  }
  const url = escapeAttr(origin + SHARE_IMAGE.path);
  return [
    `<meta property="og:image" content="${url}" />`,
    `<meta property="og:image:width" content="${SHARE_IMAGE.width}" />`,
    `<meta property="og:image:height" content="${SHARE_IMAGE.height}" />`,
    `<meta property="og:image:alt" content="${SHARE_IMAGE_ALT}" />`,
    `<meta name="twitter:image" content="${url}" />`,
    `<meta name="twitter:image:alt" content="${SHARE_IMAGE_ALT}" />`,
  ].join("\n        ");
}

/** GET /sitemap.xml: real 404 unless indexing is allowed and SITE_URL is a valid https origin. */
export function sitemapRouter(env: Env = process.env): Router {
  const router = express.Router();
  router.get("/sitemap.xml", (_req, res) => {
    const origin = normaliseSiteUrl(env.SITE_URL);
    if (!isIndexingAllowed(env) || !origin) {
      res.status(404).type("text/plain").send("Not Found");
      return;
    }
    res.status(200).type("application/xml").send(buildSitemap(origin));
  });
  return router;
}
