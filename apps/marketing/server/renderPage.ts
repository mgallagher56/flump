import { buildHeadMeta, splitHoistables } from "./headMeta";
import type { HeadMetaInput } from "./headMeta";
import { injectThemeNonce } from "./security";

/** What the SSR bundle's `render(url)` returns (src/entry-server.tsx). */
export interface RenderOutput {
  html: string;
  helmet: HeadMetaInput["helmet"];
  status?: number;
}

export interface PageDocumentInput {
  /** index.html as built (or as Vite transforms it in development). */
  template: string;
  rendered: RenderOutput;
  url: string;
  /** The web app address the page links to, resolved once (security.ts resolveAppUrl). */
  appUrl: string;
  siteUrl: string | undefined;
  /** Font preloads, first in <head> (pageChunks.ts fontPreloadLinks). */
  fontPreload: string;
  /** The page's own modulepreload links (pageChunks.ts pagePreloadLinks). */
  pagePreload: string;
  /** ` nonce="..."` on the server in production; "" for the static build, whose CSP lists hashes. */
  nonceAttr: string;
  /** The Umami script tag when counting visits is on, else "" (server/umami.ts umamiScriptTag). */
  umamiScript?: string;
}

/** The empty marker that closes the home hero (HomeHero.tsx). */
const HERO_END_ID = "home-hero-end";

/**
 * Holds the first paint until the home hero's HTML has all arrived. The hero ends over 100 KB into
 * the document, so a browser could paint with its dashboard half parsed; the dashboard then grew as
 * the rest came in and, being centred beside the copy, moved up (29px at 1440px). The browser stops
 * waiting when the document ends, and one without `rel="expect"` (Firefox) paints as before. It
 * waits for a marker after the hero, not the hero itself: Chromium 159 stops at an element's start
 * tag. Only for a page that has the hero: the others have nothing to wait for.
 */
const firstPaintHold = (appHtml: string): string =>
  appHtml.includes(` id="${HERO_END_ID}"`)
    ? `<link rel="expect" href="#${HERO_END_ID}" blocking="render">`
    : "";

/**
 * The full HTML document for one page: the rendered app, its head tags and the two inline scripts
 * (the app address and the pre-paint theme script). The server builds it per request (server.ts)
 * and the static build once per page (server/prerender.ts), so both modes serve the same markup.
 */
export function pageDocument({
  template,
  rendered,
  url,
  appUrl,
  siteUrl,
  fontPreload,
  pagePreload,
  nonceAttr,
  umamiScript = "",
}: PageDocumentInput): string {
  const { hoisted, rest: appHtml } = splitHoistables(rendered.html);
  // JSON.stringify leaves `<` as is, so `</script>` in the address would close the tag: escape it.
  const appUrlLiteral = JSON.stringify(appUrl).replaceAll("<", String.raw`\u003c`);
  const appUrlScript = `<script${nonceAttr}>window.__FLUMP_APP_URL__=${appUrlLiteral};</script>`;
  const helmetMeta = buildHeadMeta({
    hoisted,
    helmet: rendered.helmet,
    appUrlScript,
    siteUrl,
    url,
    status: rendered.status ?? 200,
  });
  return injectThemeNonce(
    template
      .replace(`<!--app-html-->`, appHtml)
      .replace(
        `<!--head-meta-->`,
        fontPreload + firstPaintHold(appHtml) + helmetMeta + pagePreload + umamiScript,
      ),
    nonceAttr,
  );
}
