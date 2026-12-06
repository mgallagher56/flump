import fs from "node:fs";
import path from "node:path";
import express from "express";
import type { Router } from "express";
import rateLimit from "express-rate-limit";
import { pageRateLimit } from "./rateLimit";

/**
 * The brand book (docs/brand/BRAND-BOOK.html and docs/brand/assets) served at an unlisted address
 * the owner hands out (2 Dec 2026). The page loads its images and videos from the relative path
 * `assets/...`, so the page lives at `/brand-book/` and the bare address redirects there: without
 * the slash `assets/...` would resolve to the site's own `/assets/`.
 *
 * Unlisted, not secret (the repo is public): every response under the path carries
 * `X-Robots-Tag: noindex, nofollow` whatever ALLOW_INDEXING says, and the page carries the same
 * robots meta tag. No page, the sitemap or robots.txt names it; a robots.txt Disallow would
 * advertise the path and stop crawlers reading the noindex.
 */
const BRAND_BOOK_PATH = "/brand-book";
export const BRAND_BOOK_FILE = "BRAND-BOOK.html";
const BRAND_BOOK_ROBOTS = "noindex, nofollow";

/**
 * Adds the per-request CSP nonce to the page's own inline scripts, so the site-wide policy
 * (script-src 'self' 'nonce-...') runs them unchanged. Only attribute-less `<script>` tags are
 * touched: the generator writes exactly those. `nonceAttr` is ` nonce="..."` or "".
 */
export function stampScriptNonce(html: string, nonceAttr: string): string {
  return nonceAttr ? html.replaceAll("<script>", `<script${nonceAttr}>`) : html;
}

interface BrandBookOptions {
  /** Folder holding BRAND-BOOK.html and assets/: the build copy in production, docs/brand in development. */
  dir: string;
  /** Read the page once and keep it (production). Development re-reads it so a regenerated book shows. */
  cacheHtml: boolean;
}

/**
 * Mount before the static handler and the SSR catch-all. In production the page is read at boot,
 * so a build without it stops the server here rather than serving the 404 page.
 */
export function brandBookRouter({ dir, cacheHtml }: BrandBookOptions): Router {
  const file = path.join(dir, BRAND_BOOK_FILE);
  const cached = cacheHtml ? fs.readFileSync(file, "utf8") : undefined;
  const router = express.Router({ strict: true });

  router.use(BRAND_BOOK_PATH, (_req, res, next) => {
    res.setHeader("X-Robots-Tag", BRAND_BOOK_ROBOTS);
    next();
  });

  router.get(BRAND_BOOK_PATH, (_req, res) => {
    res.redirect(301, `${BRAND_BOOK_PATH}/`);
  });

  // Stamped per request, so the page is never stored: a cached copy would carry a stale nonce.
  // Limited per IP like the SSR pages: in development every request reads the file from disk.
  router.get(`${BRAND_BOOK_PATH}/`, rateLimit(pageRateLimit()), (_req, res, next) => {
    let html = cached;
    if (html === undefined) {
      if (!fs.existsSync(file)) {
        next();
        return;
      }
      html = fs.readFileSync(file, "utf8");
    }
    const nonceAttr = res.locals.nonce ? ` nonce="${res.locals.nonce}"` : "";
    res
      .status(200)
      .set({ "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" })
      .end(stampScriptNonce(html, nonceAttr));
  });

  router.use(
    `${BRAND_BOOK_PATH}/assets`,
    express.static(path.join(dir, "assets"), { index: false, redirect: false, dotfiles: "ignore" }),
  );

  return router;
}
