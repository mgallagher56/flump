// @vitest-environment node
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { BUSINESS_DETAILS } from "@flump/business-details";
import type { BusinessDetails } from "@flump/business-details";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { STATIC_PATHS } from "../src/utils/toolSlugs";
import { BRAND_BOOK_FILE } from "./brandBook";
import { parsedInlineScripts } from "./parsedScripts";
import { prerender } from "./prerender";
import { NOT_FOUND_FILE, pageOutputFile, scriptHash, STATIC_DIR } from "./staticSite";

type Env = Record<string, string | undefined>;

const NOW = new Date("2026-12-11T12:00:00Z");

const TEMPLATE = [
  "<!doctype html><html><head><!--head-meta-->",
  "<script data-flump-theme>document.documentElement.dataset.theme='light';</script>",
  '</head><body><div id="root"><!--app-html--></div>',
  '<script type="module" src="/assets/index-abc.js"></script></body></html>',
].join("");

const BRAND_BOOK = `<!doctype html><html><head><title>Brand book</title><script>window.brand=1;</script></head><body><img src="assets/logo.png" alt=""></body></html>`;

const MANIFEST = {
  "index.html": {
    file: "assets/index-abc.js",
    isEntry: true,
    assets: [
      "assets/inter-latin-wght-normal-abc.woff2",
      "assets/plus-jakarta-sans-latin-wght-normal-abc.woff2",
    ],
  },
};

// The SSR bundle's render (src/entry-server.tsx): the not-found page answers 404.
const ENTRY_SERVER = `export function render(url) {
  const status = url === "/${NOT_FOUND_FILE}" ? 404 : 200;
  return { html: "<title>" + url + "</title><main>" + url + "</main>", helmet: null, status };
}
`;

const write = (file: string, content: string) => {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, content);
};

/** A tiny dist/ with the files prerender reads: the client and SSR builds and the brand book. */
function fixtureDist(brandBook = BRAND_BOOK, openAreas?: ReadonlyArray<string>): string {
  const dist = fs.mkdtempSync(path.join(os.tmpdir(), "flump-prerender-"));
  write(path.join(dist, "client/index.html"), TEMPLATE);
  write(path.join(dist, "client/.vite/manifest.json"), JSON.stringify(MANIFEST));
  write(path.join(dist, "client/assets/index-abc.js"), "console.log(1);");
  write(path.join(dist, "client/favicon.ico"), "icon");
  write(path.join(dist, "server/entry-server.js"), ENTRY_SERVER);
  if (openAreas) {
    write(path.join(dist, "open-areas.json"), JSON.stringify(openAreas));
  }
  write(path.join(dist, "brand-book", BRAND_BOOK_FILE), brandBook);
  write(path.join(dist, "brand-book/assets/logo.png"), "png");
  return dist;
}

const done = <T>(field: { value: T }) => ({ value: field.value, isPlaceholder: false });

const FINISHED: BusinessDetails = {
  legalName: done(BUSINESS_DETAILS.legalName),
  tradingName: done(BUSINESS_DETAILS.tradingName),
  companyNumber: done(BUSINESS_DETAILS.companyNumber),
  icoRegistration: done(BUSINESS_DETAILS.icoRegistration),
  registeredOffice: done(BUSINESS_DETAILS.registeredOffice),
  supportEmail: done(BUSINESS_DETAILS.supportEmail),
  securityContact: done(BUSINESS_DETAILS.securityContact),
  price: done(BUSINESS_DETAILS.price),
  priceForTwo: done(BUSINESS_DETAILS.priceForTwo),
};

const LAUNCH = {
  ALLOW_INDEXING: "true",
  FLUMP_LAUNCH: "true",
  SITE_URL: "https://flump.test",
  VITE_APP_URL: "https://app.flump.test",
} satisfies Env;

const read = (dist: string, file: string) =>
  fs.readFileSync(path.join(dist, STATIC_DIR, file), "utf8");

const exists = (dist: string, file: string) => fs.existsSync(path.join(dist, STATIC_DIR, file));

/** Every .html file under a folder, by its path relative to it. */
const htmlFilesIn = (dir: string): Array<string> =>
  fs
    .readdirSync(dir, { recursive: true, encoding: "utf8" })
    .filter((file) => file.endsWith(".html"));

/** The CSP line of the `_headers` file. */
const cspLine = (headers: string): string =>
  /Content-Security-Policy: (.*)/i.exec(headers)?.[1] ?? "";

const UMAMI_ID = "b59e9c65-ae32-47f1-8400-119fcf4861c4";

/** The `sha256-` sources in the script-src of the `_headers` CSP. */
const cspScriptHashes = (headers: string): Array<string> => {
  const csp = /Content-Security-Policy: (.*)/i.exec(headers)?.[1] ?? "";
  const scriptSrc = csp.split(";").find((d) => d.trim().startsWith("script-src ")) ?? "";
  return [...scriptSrc.matchAll(/'(sha256-[^']+)'/g)].map((m) => m[1] ?? "");
};

describe("prerender", () => {
  const dists: Array<string> = [];
  const savedAppUrl = process.env.VITE_APP_URL;

  const build = async (
    env: Env,
    details?: BusinessDetails,
    brandBook?: string,
    openAreas?: ReadonlyArray<string>,
  ) => {
    const dist = fixtureDist(brandBook, openAreas);
    dists.push(dist);
    await prerender(env, NOW, { dist, details });
    return dist;
  };

  beforeEach(() => {
    vi.spyOn(console, "log").mockImplementation(() => {});
    vi.spyOn(console, "warn").mockImplementation(() => {});
    // prerender() sets this from the build's own list; unstubbing puts back what was there.
    vi.stubGlobal("__FLUMP_OPEN_AREAS__", null);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    for (const dist of dists.splice(0)) {
      fs.rmSync(dist, { recursive: true, force: true });
    }
    if (savedAppUrl === undefined) {
      delete process.env.VITE_APP_URL;
    } else {
      process.env.VITE_APP_URL = savedAppUrl;
    }
  });

  it("writes every page, the not-found page and the brand book with its assets", async () => {
    const dist = await build({});
    for (const page of STATIC_PATHS) {
      expect(read(dist, pageOutputFile(page))).toContain(`<main>${page}</main>`);
    }
    expect(read(dist, NOT_FOUND_FILE)).toContain(`<main>/${NOT_FOUND_FILE}</main>`);
    expect(read(dist, "brand-book/index.html")).toBe(BRAND_BOOK);
    expect(exists(dist, "brand-book/assets/logo.png")).toBe(true);
    expect(exists(dist, "index.html")).toBe(true);
    expect(exists(dist, ".vite")).toBe(false);
  });

  it("writes a page with its own rollout switch only while that switch is on", async () => {
    const file = pageOutputFile("/features/group-expenses");
    const loc = "<loc>https://flump.test/features/group-expenses</loc>";
    for (const areas of [undefined, ["pay"]]) {
      const closed = await build(LAUNCH, FINISHED, undefined, areas);
      expect(exists(closed, file)).toBe(false);
      expect(read(closed, "sitemap.xml")).not.toContain(loc);
    }
    const open = await build(LAUNCH, FINISHED, undefined, ["splitCosts"]);
    expect(read(open, file)).toContain("<main>/features/group-expenses</main>");
    expect(read(open, "sitemap.xml")).toContain(loc);
  });

  it("marks every response noindex and writes no sitemap when the variables are empty", async () => {
    const dist = await build({});
    expect(read(dist, "_headers")).toContain("X-Robots-Tag: noindex, nofollow");
    expect(read(dist, "robots.txt")).toContain("Disallow: /");
    expect(exists(dist, "sitemap.xml")).toBe(false);
  });

  it("drops the site-wide noindex and writes the sitemap once indexing is allowed", async () => {
    const dist = await build(LAUNCH, FINISHED);
    const site = read(dist, "_headers").split("\n\n")[0] ?? "";
    expect(site.startsWith("/*\n")).toBe(true);
    expect(site).not.toContain("X-Robots-Tag");
    expect(read(dist, "sitemap.xml")).toContain("<loc>https://flump.test/pricing</loc>");
  });

  it("writes no sitemap without an https SITE_URL, even when indexing is allowed", async () => {
    const plain = await build({ ...LAUNCH, SITE_URL: "http://flump.test" }, FINISHED);
    expect(exists(plain, "sitemap.xml")).toBe(false);
    const none = await build({ ...LAUNCH, SITE_URL: undefined }, FINISHED);
    expect(exists(none, "sitemap.xml")).toBe(false);
  });

  it("writes no sitemap with an https SITE_URL while indexing is off", async () => {
    const dist = await build({ SITE_URL: "https://flump.test" });
    expect(exists(dist, "sitemap.xml")).toBe(false);
  });

  it("refuses a launch build with placeholder business details", async () => {
    const dist = fixtureDist();
    dists.push(dist);
    const details = { ...FINISHED, legalName: { value: "Stand-in Ltd", isPlaceholder: true } };
    await expect(prerender({ FLUMP_LAUNCH: "true" }, NOW, { dist, details })).rejects.toThrow(
      /Launch blocked/,
    );
    expect(exists(dist, "")).toBe(false);
  });

  it("lists in the CSP exactly the inline scripts an HTML parser finds in the written files", async () => {
    const dist = await build(LAUNCH, FINISHED);
    const out = path.join(dist, STATIC_DIR);
    const files = htmlFilesIn(out);
    expect(files).toHaveLength(STATIC_PATHS.length + 2);
    const parsed = new Set(
      files.flatMap((file) =>
        parsedInlineScripts(fs.readFileSync(path.join(out, file), "utf8")).map(scriptHash),
      ),
    );
    // The app address script, the theme script and the brand book's script.
    expect(parsed.size).toBe(3);
    expect(new Set(cspScriptHashes(read(dist, "_headers")))).toEqual(parsed);
  });

  it("with counting visits configured, adds the Umami tag to every page and its origin to the CSP", async () => {
    const umami = "https://stats.flump.test";
    const id = UMAMI_ID;
    const dist = await build({ UMAMI_URL: umami, UMAMI_SITE_ID: id });
    for (const page of [...STATIC_PATHS.map(pageOutputFile), NOT_FOUND_FILE]) {
      expect(read(dist, page), page).toContain(
        `<script defer src="${umami}/script.js" data-website-id="${id}"`,
      );
    }
    const csp = cspLine(read(dist, "_headers"));
    expect(csp).toContain(`script-src 'self' ${umami} 'sha256-`);
    expect(csp).toContain(`connect-src 'self' ${umami};`);
    // The tag is external: the inline script hashes are the same as with counting off.
    const off = await build({});
    expect(cspScriptHashes(read(dist, "_headers"))).toEqual(cspScriptHashes(read(off, "_headers")));
  });

  it.each([
    ["no site id", { UMAMI_URL: "https://stats.flump.test" }],
    ["an http URL", { UMAMI_URL: "http://stats.flump.test", UMAMI_SITE_ID: UMAMI_ID }],
    ["a bad id", { UMAMI_URL: "https://stats.flump.test", UMAMI_SITE_ID: "site" }],
  ])("with %s, writes no Umami tag and leaves the CSP alone", async (_name, env) => {
    const dist = await build(env);
    expect(read(dist, pageOutputFile("/"))).not.toContain("script.js");
    expect(read(dist, "_headers")).not.toContain("stats.flump.test");
  });

  it("lists a script whose attributes only look like a src, as the browser runs it", async () => {
    // `data-src=` is not a src: the browser runs the script inline, so the CSP must list its hash.
    const brandBook = BRAND_BOOK.replace("<script>", '<script data-src="x">');
    const dist = fixtureDist(brandBook);
    dists.push(dist);
    await prerender({}, NOW, { dist });
    const hashes = parsedInlineScripts(brandBook).map(scriptHash);
    expect(hashes).toHaveLength(1);
    expect(cspScriptHashes(read(dist, "_headers"))).toContain(hashes[0]);
  });
});
