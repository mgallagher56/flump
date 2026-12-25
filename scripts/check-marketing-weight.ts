/**
 * The marketing page-weight ratchet (ROLLOUT-PLAN section 2, OTHER-PAGES-PLAN section 4,
 * UX-GUIDELINES MK12). Runs after the marketing build and measures every page as the browser loads
 * it, gzipped:
 *
 * - first-load script: the module entry and its modulepreloads in index.html, plus the page's own
 *   chunk and the shared chunks it imports. Each page is its own chunk (M1,
 *   `apps/marketing/src/lazyPages.tsx`); the server preloads the requested page's chunks, read
 *   from Vite's build manifest (`apps/marketing/server/pageChunks.ts`), and so does this check;
 * - first-load CSS: the stylesheets index.html links (one stylesheet for the whole site);
 * - lazy script: what the page may load later by dynamic import (GSAP, three.js), from the same
 *   manifest. Other pages' chunks are never loaded by it, so they do not count. A build with no
 *   manifest counts every chunk index.html does not load, an upper bound.
 *
 * Each page has its own entry in the baseline file, and each measure must stay at or under the
 * page's baseline (main before the page's new design) plus its budget. The budget is worked out
 * here from the baseline by one rule (`budgetFor`):
 *
 * - first-load script: 5% of the baseline, rounded up to the next 1,000 bytes, and at least 5,000;
 * - first-load CSS: 10% of the baseline, rounded up to the next 500 bytes;
 * - lazy script: no percentage (its baseline is 0); the plan's figure is the budget.
 *
 * The page's `budgetFloor` in the baseline file holds the absolute figures the rule must not go
 * under: the lazy script figures, the plans' 25 KB of CSS, and the first-load script budgets of the
 * pages whose plan or signed figure is larger than the percentage. The budget is the larger of the
 * two.
 *
 * It is a percentage because the check exists to catch real regressions, such as a new library or a
 * whole module landing in first load, not byte noise: budgets of a few bytes failed CI on every page
 * for changes nobody would call growth (owner, 3 Dec 2026).
 *
 * `--write-baseline` only ever lowers a baseline. Raising a baseline or a floor, or changing the
 * rule, is a guard change (AGENTS.md section 15) and needs sign-off.
 *
 * What is measured is the code and the length of the file names it loads, not their content
 * hashes: in script and stylesheet text, every emitted file's hash is replaced by a fixed
 * placeholder of the same length before gzip, so a change in an unrelated chunk cannot move a
 * page by hash entropy alone. A placeholder compresses better than a real hash, so each chunk
 * reference measures a few bytes under what a visitor downloads: the check measures code growth,
 * not the exact transfer size.
 *
 *   bun scripts/check-marketing-weight.ts apps/marketing/dist/client [--write-baseline]
 */
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { basename, extname, join, resolve } from "node:path";
import { gzipSync } from "node:zlib";
import { pageFiles, pageLazyFiles } from "../apps/marketing/server/pageChunks";
import type { BuildManifest } from "../apps/marketing/server/pageChunks";

/** A page's module, the key Vite's build manifest gives its chunk (`pageSource` in `apps/marketing/src/pageSet.ts`). */
export const pageKey = (page: string) => `src/pages/${page}/${page}.tsx`;
const MANIFEST = ".vite/manifest.json";

/** The client build's Vite manifest. */
const readManifest = (dir: string) =>
  JSON.parse(readFileSync(join(dir, MANIFEST), "utf8")) as BuildManifest;

export const MEASURES = ["firstLoadJsGzip", "cssGzip", "lazyJsGzip"] as const;
export type Measure = (typeof MEASURES)[number];
export type Weights = Record<Measure, number>;

/** A page's baseline and the budget `budgetFor` gives it: its ceiling is the two added. */
export interface WeightBaseline {
  readonly baseline: Weights;
  readonly budget: Weights;
}

/** A page's entry in the committed file: its baseline, and the figures its budget never goes under. */
export interface PageEntry {
  readonly baseline: Weights;
  readonly budgetFloor: Partial<Weights>;
}

/** The committed file: one entry per page, by page name (`PageName`). */
export interface WeightFile {
  readonly pages: Readonly<Record<string, PageEntry>>;
}

/**
 * The budget rule: a percentage of the baseline, rounded up to the next multiple of `step` bytes,
 * and at least `least`. Lazy script has none: its budget is the page's floor alone.
 */
export const BUDGET_RULE: Record<
  Measure,
  { readonly percent: number; readonly step: number; readonly least: number } | null
> = {
  firstLoadJsGzip: { percent: 5, step: 1000, least: 5000 },
  cssGzip: { percent: 10, step: 500, least: 0 },
  lazyJsGzip: null,
};

/** `percent`% of `bytes`, rounded up to the next multiple of `step` (a multiple stays as it is). */
export function percentBudget(bytes: number, percent: number, step: number): number {
  return Math.ceil((bytes * percent) / (100 * step)) * step;
}

/** A page's budget per measure: the rule's figure for its baseline or its floor, the larger. */
export function budgetFor(entry: PageEntry): Weights {
  const one = (m: Measure) => {
    const rule = BUDGET_RULE[m];
    const byRule = rule
      ? Math.max(percentBudget(entry.baseline[m], rule.percent, rule.step), rule.least)
      : 0;
    return Math.max(byRule, entry.budgetFloor[m] ?? 0);
  };
  return {
    firstLoadJsGzip: one("firstLoadJsGzip"),
    cssGzip: one("cssGzip"),
    lazyJsGzip: one("lazyJsGzip"),
  };
}

const LABELS: Record<Measure, string> = {
  firstLoadJsGzip: "First-load script",
  cssGzip: "First-load CSS",
  lazyJsGzip: "Lazy script",
};

export const BASELINE_FILE = resolve(import.meta.dir, "marketing-weight-baseline.json");

const attr = (tag: string, name: string) =>
  new RegExp(String.raw`(?:^|\s)${name}\s*=\s*["']([^"']+)["']`).exec(tag)?.[1];

const strip = (p: string) => p.replace(/^\//, "").replace(/[?#].*$/, "");

const local = (p: string) => !/^[a-z]+:\/\//i.test(p) && !p.startsWith("//");

/** The script and stylesheet files index.html loads, as paths relative to the client build. */
export function firstLoadAssets(html: string): { scripts: Array<string>; styles: Array<string> } {
  const scripts: Array<string> = [];
  const styles: Array<string> = [];
  for (const [tag] of html.matchAll(/<(?:script|link)\b[^>]*>/gi)) {
    const src = attr(tag, "src");
    const href = attr(tag, "href");
    const rel = attr(tag, "rel");
    if (tag.startsWith("<script") && src) {
      scripts.push(src);
    } else if (rel === "modulepreload" && href) {
      scripts.push(href);
    } else if (rel === "stylesheet" && href) {
      styles.push(href);
    }
  }
  return { scripts: scripts.filter(local).map(strip), styles: styles.filter(local).map(strip) };
}

function allFiles(dir: string, prefix = ""): Array<string> {
  const out: Array<string> = [];
  for (const entry of readdirSync(join(dir, prefix), { withFileTypes: true })) {
    const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
    if (entry.isDirectory()) {
      out.push(...allFiles(dir, rel));
    } else {
      out.push(rel);
    }
  }
  return out;
}

const allJs = (dir: string) => allFiles(dir).filter((rel) => /\.m?js$/.test(rel));

/** The characters of Vite's content hash in an emitted file name (`[name]-[hash].[ext]`). */
const HASH_CHARACTERS = new Set("ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789_-");
/** Eight characters, each a word character or a hyphen. */
function isContentHash(text: string): boolean {
  if (text.length !== 8) {
    return false;
  }
  for (const character of text) {
    if (!HASH_CHARACTERS.has(character)) {
      return false;
    }
  }
  return true;
}
/** An emitted file name with a hash, when the build gives no chunk name for it. */
const HASHED_FILE = /^(.+)-([\w-]{8})(\.[a-z\d]+)$/i;
const TEXT_FILE = /\.(?:m?js|css)$/;

/** `name-hash.ext` to `name-________.ext`, when `hash` is a content hash; otherwise nothing. */
function placeholderName(file: string, name: string): string | undefined {
  const ext = extname(file);
  const hash = file.slice(name.length + 1, file.length - ext.length);
  return file.startsWith(`${name}-`) && isContentHash(hash)
    ? `${name}-${"_".repeat(hash.length)}${ext}`
    : undefined;
}

/**
 * Every emitted file name that carries a content hash, mapped to the same name with the hash
 * replaced by a placeholder of the same length. The hash is read from the build itself: a manifest
 * entry's chunk name (or its source file's name) is the part before it; a file the manifest does
 * not name (the stylesheet, its fonts) is read as `name-hash.ext` from the emitted file list.
 */
export function hashedNames(dir: string, manifest?: BuildManifest): Map<string, string> {
  const names = new Map<string, string>();
  for (const chunk of Object.values(manifest ?? {})) {
    const file = basename(chunk.file);
    const name = chunk.name ?? (chunk.src ? basename(chunk.src, extname(chunk.src)) : undefined);
    const placeholder = name === undefined ? undefined : placeholderName(file, name);
    if (placeholder !== undefined) {
      names.set(file, placeholder);
    }
  }
  for (const rel of allFiles(dir)) {
    const file = basename(rel);
    const match = HASHED_FILE.exec(file);
    if (!names.has(file) && match?.[1] !== undefined) {
      const placeholder = placeholderName(file, match[1]);
      if (placeholder !== undefined) {
        names.set(file, placeholder);
      }
    }
  }
  return names;
}

/**
 * The script and stylesheet files the manifest names whose content hash `hashedNames` could not
 * find. The check relies on taking every hash out, so a naming change in the build (a new
 * `entryFileNames` pattern, say) that hid them would put hash entropy back into every page's
 * weight without a word; the check fails on any file listed here instead.
 */
export function unhashedManifestFiles(dir: string, manifest: BuildManifest): Array<string> {
  const names = hashedNames(dir, manifest);
  const files = Object.values(manifest).flatMap((chunk) => [chunk.file, ...(chunk.css ?? [])]);
  return [...new Set(files)].filter((rel) => TEXT_FILE.test(rel) && !names.has(basename(rel)));
}

/** A file's text with every hashed file name it mentions given its placeholder. */
export function withoutHashes(text: string, names: ReadonlyMap<string, string>): string {
  let out = text;
  for (const [file, placeholder] of names) {
    out = out.replaceAll(file, placeholder);
  }
  return out;
}

/** The gzipped size of one built file; script and stylesheet text is measured without hashes. */
function gzipSize(dir: string, rel: string, names: ReadonlyMap<string, string>): number {
  const bytes = readFileSync(join(dir, rel));
  const measured = TEXT_FILE.test(rel) ? withoutHashes(bytes.toString("utf8"), names) : bytes;
  return gzipSync(measured).length;
}

/**
 * Measures one page of a client build directory (the home page unless named). Throws when
 * index.html loads no script, so a read of the wrong folder cannot pass, and when the manifest has
 * no such page.
 */
export function measureClientBuild(dir: string, page = "HomePage"): Weights {
  const html = readFileSync(join(dir, "index.html"), "utf8");
  const { scripts, styles } = firstLoadAssets(html);
  if (scripts.length === 0) {
    throw new Error(`${dir}/index.html loads no script`);
  }
  for (const rel of [...scripts, ...styles]) {
    if (!existsSync(join(dir, rel))) {
      throw new Error(`${dir}/index.html loads a missing file: ${rel}`);
    }
  }
  const manifest = existsSync(join(dir, MANIFEST)) ? readManifest(dir) : undefined;
  const names = hashedNames(dir, manifest);
  const sum = (files: Array<string>) =>
    files.reduce((total, rel) => total + gzipSize(dir, rel, names), 0);
  if (manifest) {
    const key = pageKey(page);
    if (!manifest[key]) {
      throw new Error(`${dir}/${MANIFEST} has no ${key}`);
    }
    const own = pageFiles(manifest, key).filter((rel) => /\.m?js$/.test(rel));
    const first = [...new Set([...scripts, ...own])];
    // Everything the page loads later: scripts, and any stylesheet, image or font a lazy chunk brings.
    const lazy = pageLazyFiles(manifest, key);
    return { firstLoadJsGzip: sum(first), cssGzip: sum(styles), lazyJsGzip: sum(lazy) };
  }
  const first = new Set(scripts);
  return {
    firstLoadJsGzip: sum(scripts),
    cssGzip: sum(styles),
    lazyJsGzip: sum(allJs(dir).filter((rel) => !first.has(rel))),
  };
}

/** The script files a page loads at once: index.html's, and the page's own chunks from the manifest. */
export function firstLoadScripts(dir: string, page: string): Array<string> {
  const { scripts } = firstLoadAssets(readFileSync(join(dir, "index.html"), "utf8"));
  const manifest = readManifest(dir);
  const key = pageKey(page);
  if (!manifest[key]) {
    throw new Error(`${dir}/${MANIFEST} has no ${key}`);
  }
  const own = pageFiles(manifest, key).filter((rel) => /\.m?js$/.test(rel));
  return [...new Set([...scripts, ...own])];
}

/**
 * Text only the home journey's samples contain (`JourneySample.tsx`): the area pages' set piece.
 * Its chunk must be one home also loads, so after a home visit the area pages' extra weight is
 * already cached (coordinator's condition on the AreaPage budget, 27 Nov 2026).
 */
export const SET_PIECE_MARKER = "Estimated paid off";

/**
 * Whether `page`'s first-load chunks holding `marker` are all chunks `shared` also loads at once.
 * False when no first-load chunk of `page` holds it, so a renamed sample cannot pass unseen.
 */
export function chunksShared(dir: string, page: string, shared: string, marker: string) {
  const holding = firstLoadScripts(dir, page).filter((rel) =>
    readFileSync(join(dir, rel), "utf8").includes(marker),
  );
  const theirs = new Set(firstLoadScripts(dir, shared));
  return { holding, ok: holding.length > 0 && holding.every((rel) => theirs.has(rel)) };
}

/** Text only three.js's renderer holds: a chunk that has it is three.js, whatever it is named. */
export const THREE_MARKER = "WebGLRenderer";

/**
 * The pages with no live scene (OTHER-PAGES-PLAN section 4: pricing, security, contact
 * and not found at scene level S0, the figures, group expenses, self-employed, budget for two, mobile app and help pages, and the four legal pages): three.js must never be reachable
 * from them, not even later by dynamic import.
 */
export const NO_SCENE_PAGES = [
  "PricingPage",
  "SecurityPage",
  "FiguresPage",
  "GroupExpensesPage",
  "SelfEmployedPage",
  "ForTwoPage",
  "MobileAppPage",
  "HelpPage",
  "HelpArticlePage",
  "ContactPage",
  "NotFoundPage",
  "PrivacyPage",
  "TermsPage",
  "CookiesPage",
  "AccessibilityPage",
] as const;

/** Every script `page` may load, at once or later, that holds `marker`. Needs the build manifest. */
export function reachableHolding(dir: string, page: string, marker: string): Array<string> {
  const manifest = readManifest(dir);
  const files = [...firstLoadScripts(dir, page), ...pageLazyFiles(manifest, pageKey(page))];
  return [...new Set(files)].filter(
    (rel) => /\.m?js$/.test(rel) && readFileSync(join(dir, rel), "utf8").includes(marker),
  );
}

/**
 * Text only the finance engine's tax rules hold (`packages/finance-engine/src/tax-rules.ts`, each
 * tax year's label). Importing the package root pulls them in, because the engine's modules have
 * top-level code a bundler keeps, so the marker stands for the root's reach: a narrow subpath that
 * reaches other engine code without the tax rules is left to the weight ceilings.
 */
export const ENGINE_MARKER = "England, Wales and Northern Ireland, 20";

/**
 * A key only the engine's whole financial picture holds (`FinancialPicture` in
 * `packages/finance-engine/src/picture/build.ts`; a minifier keeps object keys). The site shows the
 * headline figures (`selectHeadlineFigures`) and a few selectors, so no page may reach the whole
 * picture: it brings every figure Flump works out, and each new one would add to every page here.
 */
export const PICTURE_MARKER = "budgetAccountLinkOffers";

/**
 * The first-load scripts every one of `pages` loads: the entry and the chunks all of them share,
 * such as the Header's. Engine code here is paid for on every page, so the check keeps it out. A
 * chunk only some pages load is not covered; the weight ceilings catch that.
 */
export function chunksEveryPageLoads(dir: string, pages: ReadonlyArray<string>): Array<string> {
  const [first, ...rest] = pages.map((page) => firstLoadScripts(dir, page));
  return (first ?? []).filter((rel) => rest.every((files) => files.includes(rel)));
}

/**
 * The first ring of chunks that import each other at load, as manifest keys, or [] when there is
 * none. The site groups some modules by hand (PAGE_PARTS in apps/marketing/vite.config.ts) without
 * the bundler's strict order, which would bring three.js to every page; in a ring, a chunk could
 * then run before one it needs.
 */
export function chunkRing(
  manifest: Readonly<Record<string, { readonly imports?: ReadonlyArray<string> }>>,
): Array<string> {
  const done = new Set<string>();
  const visit = (key: string, path: ReadonlyArray<string>): Array<string> => {
    const at = path.indexOf(key);
    if (at !== -1) {
      return path.slice(at);
    }
    if (done.has(key)) {
      return [];
    }
    for (const next of manifest[key]?.imports ?? []) {
      const ring = visit(next, [...path, key]);
      if (ring.length > 0) {
        return ring;
      }
    }
    done.add(key);
    return [];
  };
  for (const key of Object.keys(manifest)) {
    const ring = visit(key, []);
    if (ring.length > 0) {
      return ring;
    }
  }
  return [];
}

export interface WeightRow {
  readonly measure: Measure;
  readonly measured: number;
  readonly ceiling: number;
  readonly ok: boolean;
}

/** Each measure against its ceiling: baseline plus budget. */
export function compareWeights(measured: Weights, file: WeightBaseline): Array<WeightRow> {
  return MEASURES.map((measure) => {
    const ceiling = file.baseline[measure] + file.budget[measure];
    return { measure, measured: measured[measure], ceiling, ok: measured[measure] <= ceiling };
  });
}

/** The baselines lowered to what was measured where it is lower; never raised. */
export function loweredBaseline(measured: Weights, baseline: Weights): Weights {
  return Object.fromEntries(
    MEASURES.map((m) => [m, Math.min(measured[m], baseline[m])]),
  ) as Weights;
}

const kb = (bytes: number) => `${(bytes / 1000).toFixed(1)} KB`;

if (import.meta.main) {
  const dir = process.argv[2];
  if (!dir) {
    console.error(
      "Usage: bun scripts/check-marketing-weight.ts <client build dir> [--write-baseline]",
    );
    process.exit(2);
  }
  const file = JSON.parse(readFileSync(BASELINE_FILE, "utf8")) as WeightFile &
    Record<string, unknown>;
  const lowered: Record<string, PageEntry> = {};
  const over: Array<string> = [];
  for (const [page, entry] of Object.entries(file.pages)) {
    const measured = measureClientBuild(resolve(dir), page);
    console.log(page);
    const budget = budgetFor(entry);
    for (const row of compareWeights(measured, { baseline: entry.baseline, budget })) {
      const extra = row.measured - entry.baseline[row.measure];
      console.log(
        `  ${row.ok ? "ok  " : "FAIL"} ${LABELS[row.measure]}: ${kb(row.measured)} gzip (baseline ${kb(entry.baseline[row.measure])}, ${extra >= 0 ? "+" : ""}${kb(extra)} of the ${kb(budget[row.measure])} budget; ceiling ${kb(row.ceiling)})`,
      );
      if (!row.ok) {
        over.push(`${page} ${LABELS[row.measure]}`);
      }
    }
    lowered[page] = { ...entry, baseline: loweredBaseline(measured, entry.baseline) };
  }
  const manifest = readManifest(resolve(dir));
  const unhashed = unhashedManifestFiles(resolve(dir), manifest);
  console.log(
    `${unhashed.length === 0 ? "ok  " : "FAIL"} every script and stylesheet the manifest names has its content hash taken out${unhashed.length ? `; no hash found in: ${unhashed.join(", ")}` : ""}`,
  );
  if (unhashed.length > 0) {
    over.push("a manifest file name with no content hash the check can take out");
  }
  const ring = chunkRing(manifest);
  console.log(
    `${ring.length === 0 ? "ok  " : "FAIL"} no chunks import each other in a ring${ring.length ? `: ${ring.join(", ")}` : ""}`,
  );
  if (ring.length > 0) {
    over.push("chunks that import each other in a ring");
  }
  const setPiece = chunksShared(resolve(dir), "AreaPage", "HomePage", SET_PIECE_MARKER);
  console.log(
    `${setPiece.ok ? "ok  " : "FAIL"} AreaPage's set piece is in chunks home also loads: ${setPiece.holding.join(", ") || "none found"}`,
  );
  if (!setPiece.ok) {
    over.push("AreaPage set piece not shared with home");
  }
  // A positive control: a scene page must reach the marker, or the check below proves nothing (a
  // three.js upgrade or a minifier could drop the text).
  const control = reachableHolding(resolve(dir), "HomePage", THREE_MARKER);
  console.log(
    `${control.length > 0 ? "ok  " : "FAIL"} HomePage reaches three.js through the marker ${THREE_MARKER}: ${control.join(", ") || "none found"}`,
  );
  if (control.length === 0) {
    over.push(`the three.js marker ${THREE_MARKER} is in no chunk`);
  }
  for (const page of NO_SCENE_PAGES) {
    const three = reachableHolding(resolve(dir), page, THREE_MARKER);
    console.log(
      `${three.length === 0 ? "ok  " : "FAIL"} ${page} reaches no three.js${three.length ? `: ${three.join(", ")}` : ""}`,
    );
    if (three.length > 0) {
      over.push(`${page} reaches three.js`);
    }
  }
  // The finance engine stays out of the chunks every page loads (the Header reads the session
  // cookie from @flump/finance-engine/session-presence, not the package root). A positive control
  // first: the home page, whose hero and samples run the engine, must hold the marker (the preview
  // page, the control until 20 Dec 2026, was dropped).
  const engine = reachableHolding(resolve(dir), "HomePage", ENGINE_MARKER);
  console.log(
    `${engine.length > 0 ? "ok  " : "FAIL"} HomePage reaches the finance engine through the marker ${ENGINE_MARKER}: ${engine.join(", ") || "none found"}`,
  );
  if (engine.length === 0) {
    over.push(`the engine marker ${ENGINE_MARKER} is in no chunk`);
  }
  const everyPage = chunksEveryPageLoads(resolve(dir), Object.keys(file.pages)).filter((rel) =>
    readFileSync(join(resolve(dir), rel), "utf8").includes(ENGINE_MARKER),
  );
  console.log(
    `${everyPage.length === 0 ? "ok  " : "FAIL"} no chunk every page loads holds the finance engine${everyPage.length ? `: ${everyPage.join(", ")}` : ""}`,
  );
  if (everyPage.length > 0) {
    over.push("the finance engine is in a chunk every page loads");
  }
  const picture = Object.keys(file.pages).filter(
    (page) => reachableHolding(resolve(dir), page, PICTURE_MARKER).length > 0,
  );
  console.log(
    `${picture.length === 0 ? "ok  " : "FAIL"} no page reaches the engine's whole picture${picture.length ? `: ${picture.join(", ")}. Read selectHeadlineFigures or the one selector instead` : ""}`,
  );
  if (picture.length > 0) {
    over.push("a page reaches the engine's whole financial picture");
  }
  if (process.argv.includes("--write-baseline")) {
    writeFileSync(BASELINE_FILE, `${JSON.stringify({ ...file, pages: lowered }, null, 2)}\n`);
    console.log(
      "Baselines lowered where the build is lighter. Raising one is a hand edit and a guard change; budgets come from the rule in scripts/check-marketing-weight.ts.",
    );
  }
  if (over.length > 0) {
    console.error(
      `FAIL over the weight budget: ${over.join(", ")} (OTHER-PAGES-PLAN section 4, UX-GUIDELINES MK12). Make it lighter, load it after first paint, or get sign-off to raise the baseline in scripts/marketing-weight-baseline.json (AGENTS.md section 15)`,
    );
    process.exit(1);
  }
}
