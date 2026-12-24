import fs from "node:fs";
import path from "node:path";
import { assertLaunchReady, BUSINESS_DETAILS } from "@flump/business-details";
import type { BusinessDetails } from "@flump/business-details";
import { pageForPath, pageSource } from "../src/pageSet";
import { realPaths } from "../src/utils/toolSlugs";
import { BRAND_BOOK_FILE } from "./brandBook";
import { provideOpenAreas } from "./openAreas";
import { HEALTH_BODY, robotsTxt, securityTxtBody } from "./ops";
import { fontPreloadLinks, pagePreloadLinks } from "./pageChunks";
import type { BuildManifest } from "./pageChunks";
import { pageDocument } from "./renderPage";
import type { RenderOutput } from "./renderPage";
import { buildCsp, resolveAppUrl } from "./security";
import { buildSitemap, indexingFlagWarning, isIndexingAllowed, normaliseSiteUrl } from "./sitemap";
import {
  BRAND_BOOK_DIR,
  headersFile,
  NOT_FOUND_FILE,
  pageOutputFile,
  redirectsFile,
  STATIC_DIR,
  uniqueHashes,
} from "./staticSite";
import { marketingUmamiConfig, umamiScriptTag } from "./umami";

type Env = Record<string, string | undefined>;

export interface PrerenderOptions {
  /** The build folder holding client/, server/ and brand-book/; dist/static is written in it. */
  readonly dist?: string;
  /** The business details the launch check reads (tests pass finished ones). */
  readonly details?: BusinessDetails;
}

const DIST = path.resolve(import.meta.dirname, "../dist");

const isObject = (value: unknown): value is object => typeof value === "object" && value !== null;

const isBuildManifest = (value: unknown): value is BuildManifest =>
  isObject(value) &&
  Object.values(value).every(
    (chunk: unknown) => isObject(chunk) && "file" in chunk && typeof chunk.file === "string",
  );

const hasRender = (entry: unknown): entry is { render: (url: string) => RenderOutput } =>
  isObject(entry) && "render" in entry && typeof entry.render === "function";

/**
 * Builds dist/static, the whole site as files for a static host (Railway's static websites), from
 * the client, SSR and brand book builds. Every page is rendered once here with the same code the
 * server runs per request (renderPage.ts), the CSP lists the hash of each inline script in place of
 * the server's per-request nonce, and the server's headers, redirects, robots.txt, sitemap and
 * security.txt are written as files. Variables are read at build time: a change to SITE_URL,
 * ALLOW_INDEXING, FLUMP_LAUNCH, VITE_APP_URL, SECURITY_CONTACT, UMAMI_URL or UMAMI_SITE_ID needs a
 * new build.
 */
export async function prerender(
  env: Env = process.env,
  now: Date = new Date(),
  { dist = DIST, details = BUSINESS_DETAILS }: PrerenderOptions = {},
): Promise<void> {
  // A public launch build must not ship placeholder business details, as the server refuses to boot.
  assertLaunchReady(env, details);
  const indexingWarning = indexingFlagWarning(env);
  if (indexingWarning) {
    // oxlint-disable-next-line eslint/no-console -- build log: the warning the server prints at boot.
    console.warn(indexingWarning);
  }
  // Counting visits (server/umami.ts): off unless UMAMI_URL and UMAMI_SITE_ID are both valid.
  const umami = marketingUmamiConfig(env);
  const umamiScript = umamiScriptTag(umami);

  // The static site is always the production site: resolve the app address as the server does in
  // production, and let the SSR bundle read it (src/utils/url.ts getAppUrl).
  const appUrl = resolveAppUrl({ ...env, NODE_ENV: "production" });
  process.env.VITE_APP_URL = appUrl;

  const client = path.join(dist, "client");
  const out = path.join(dist, STATIC_DIR);
  fs.rmSync(out, { recursive: true, force: true });
  // Everything the client build emitted except the page template and Vite's manifest folder.
  fs.cpSync(client, out, {
    recursive: true,
    filter: (src) => {
      const rel = path.relative(client, src);
      return rel !== "index.html" && rel !== ".vite" && !rel.startsWith(`.vite${path.sep}`);
    },
  });

  const manifest: unknown = JSON.parse(
    fs.readFileSync(path.join(client, ".vite/manifest.json"), "utf8"),
  );
  if (!isBuildManifest(manifest)) {
    throw new Error("Prerender: dist/client/.vite/manifest.json is not a Vite build manifest");
  }
  const template = fs.readFileSync(path.join(client, "index.html"), "utf8");
  const serverEntry: unknown = await import(path.join(dist, "server/entry-server.js"));
  if (!hasRender(serverEntry)) {
    throw new Error("Prerender: dist/server/entry-server.js exports no render function");
  }
  const { render } = serverEntry;
  const fontPreload = fontPreloadLinks(manifest);

  const writePage = (url: string, file: string, expectedStatus: number): string => {
    const rendered = render(url);
    const status = rendered.status ?? 200;
    if (status !== expectedStatus) {
      throw new Error(`Prerender: ${url} rendered ${status}, expected ${expectedStatus}`);
    }
    const html = pageDocument({
      template,
      rendered,
      url,
      appUrl,
      siteUrl: env.SITE_URL,
      fontPreload,
      pagePreload: pagePreloadLinks(manifest, pageSource(pageForPath(url))),
      nonceAttr: "",
      umamiScript,
    });
    const target = path.join(out, file);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, html);
    return html;
  };

  // The same list both bundles were built with, so a page has a file only if it has a route.
  provideOpenAreas(path.join(dist, "open-areas.json"));
  const pagePaths = realPaths();
  const documents = pagePaths.map((page) => writePage(page, pageOutputFile(page), 200));
  documents.push(writePage(`/${NOT_FOUND_FILE}`, NOT_FOUND_FILE, 404));

  // The brand book (copied by server/copyBrandBook.ts) at its folder address, unchanged.
  const brandBookSource = path.join(dist, "brand-book");
  const brandBookOut = path.join(out, BRAND_BOOK_DIR);
  fs.mkdirSync(brandBookOut, { recursive: true });
  fs.copyFileSync(
    path.join(brandBookSource, BRAND_BOOK_FILE),
    path.join(brandBookOut, "index.html"),
  );
  fs.cpSync(path.join(brandBookSource, "assets"), path.join(brandBookOut, "assets"), {
    recursive: true,
  });
  documents.push(fs.readFileSync(path.join(brandBookOut, "index.html"), "utf8"));

  fs.writeFileSync(path.join(out, "robots.txt"), robotsTxt(env));
  const origin = normaliseSiteUrl(env.SITE_URL);
  if (isIndexingAllowed(env) && origin) {
    fs.writeFileSync(path.join(out, "sitemap.xml"), buildSitemap(origin));
  }
  fs.writeFileSync(path.join(out, "healthz"), JSON.stringify(HEALTH_BODY));
  const securityTxt = securityTxtBody(env, now);
  if (securityTxt !== undefined) {
    fs.mkdirSync(path.join(out, ".well-known"), { recursive: true });
    fs.writeFileSync(path.join(out, ".well-known/security.txt"), securityTxt);
  }

  // Every inline script in the written documents, found with an HTML parser (inlineScriptHashes).
  const scriptHashes = uniqueHashes(documents);
  const csp = buildCsp({ isProd: true, scriptHashes, umamiOrigin: umami?.origin });
  fs.writeFileSync(
    path.join(out, "_headers"),
    headersFile({ csp, indexingAllowed: isIndexingAllowed(env) }),
  );
  fs.writeFileSync(path.join(out, "_redirects"), redirectsFile({ appUrl, pagePaths }));

  // oxlint-disable-next-line eslint/no-console -- build log: what the static build wrote.
  console.log(
    `Static site: ${pagePaths.length} pages, the not-found page and the brand book in ${path.relative(process.cwd(), out)}, ${scriptHashes.length} inline script hashes in the CSP, counting visits ${umami ? "on" : "off"}.`,
  );
}

if (import.meta.main) {
  await prerender();
}
