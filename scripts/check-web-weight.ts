/**
 * The app weight ratchet (app redesign PRODUCTION-PLAN section 2 G11, section 3 W1 "Performance
 * limits"). Runs after the apps/web build and measures every page route as a direct load of it
 * brings it in, gzipped:
 *
 * - first-load script: what React Router modulepreloads for a direct load of the route: the entry
 *   client and its imports, then each route from root down to this one, its module and its imports;
 * - first-load CSS: the stylesheets linked for it: the entry's and each matched route's `css`, and
 *   any stylesheet a matched route's module names itself (a `links` export of a `?url` import, as
 *   root does with `index.css`).
 *
 * Both are read from the route manifest React Router writes into the client build
 * (`assets/manifest-<hash>.js`, `window.__reactRouterManifest`). A page route is one with a
 * default export; resource and redirect routes render nothing, so they are not measured.
 *
 * Each route has its own baseline in the baseline file, keyed by route id, and each measure must stay
 * at or under the route's baseline plus its budget. The budget is not a figure per route: it is
 * worked out here from the baseline by one rule (`budgetFor`):
 *
 * - first-load script: 5% of the baseline, rounded up to the next 1,000 bytes;
 * - first-load CSS: 10% of the baseline, rounded up to the next 500 bytes;
 * - never less than W1's limits (`W1_BUDGET`, 3,072 bytes script and 6,144 bytes CSS).
 *
 * It is a percentage because the check exists to catch real regressions, such as a new library or a
 * whole module landing in first load, not byte noise: a budget of a few hundred bytes failed CI on
 * every route for changes nobody would call growth (owner, 3 Dec 2026).
 *
 * A page route with no entry, or an entry for a route the build no longer has, fails too;
 * `--write-baseline` adds the one at its measured size and drops the other. `--write-baseline` only
 * ever lowers a baseline. Raising a baseline, or changing the rule or W1's limits, is a guard change
 * (AGENTS.md section 15) and needs sign-off.
 *
 *   bun scripts/check-web-weight.ts apps/web/build/client [--write-baseline]
 */
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { gzipSync } from "node:zlib";

export const MEASURES = ["firstLoadJsGzip", "cssGzip"] as const;
export type Measure = (typeof MEASURES)[number];
export type Weights = Record<Measure, number>;

/** A route's baseline and the budget `budgetFor` gives it: its ceiling is the two added. */
export interface WeightBaseline {
  readonly baseline: Weights;
  readonly budget: Weights;
}

/** A route's entry in the committed file: its baseline only, as the budget is worked out from it. */
export interface RouteEntry {
  readonly baseline: Weights;
}

/** The committed file: one baseline per page route, by route id. */
export interface WeightFile {
  readonly routes: Readonly<Record<string, RouteEntry>>;
}

/** W1's limits: the least growth over the baseline any route is allowed, gzipped bytes. */
export const W1_BUDGET: Weights = { firstLoadJsGzip: 3072, cssGzip: 6144 };

/** The budget rule: a percentage of the baseline, rounded up to the next multiple of `step` bytes. */
export const BUDGET_RULE: Record<Measure, { readonly percent: number; readonly step: number }> = {
  firstLoadJsGzip: { percent: 5, step: 1000 },
  cssGzip: { percent: 10, step: 500 },
};

/** `percent`% of `bytes`, rounded up to the next multiple of `step` (a multiple stays as it is). */
export function percentBudget(bytes: number, percent: number, step: number): number {
  return Math.ceil((bytes * percent) / (100 * step)) * step;
}

/** A route's budget per measure: the rule's percentage of its baseline, never under W1's limits. */
export function budgetFor(baseline: Weights): Weights {
  const one = (m: Measure) => {
    const { percent, step } = BUDGET_RULE[m];
    return Math.max(percentBudget(baseline[m], percent, step), W1_BUDGET[m]);
  };
  return { firstLoadJsGzip: one("firstLoadJsGzip"), cssGzip: one("cssGzip") };
}

/** The parts of React Router's route manifest this check reads. */
export interface ManifestEntry {
  readonly module: string;
  readonly imports?: ReadonlyArray<string>;
  readonly css?: ReadonlyArray<string>;
}
export interface ManifestRoute extends ManifestEntry {
  readonly id: string;
  readonly parentId?: string;
  readonly path?: string;
  readonly hasDefaultExport?: boolean;
}
export interface RouteManifest {
  readonly entry: ManifestEntry;
  readonly routes: Readonly<Record<string, ManifestRoute>>;
}

const LABELS: Record<Measure, string> = {
  firstLoadJsGzip: "First-load script",
  cssGzip: "First-load CSS",
};

export const BASELINE_FILE = resolve(import.meta.dir, "web-weight-baseline.json");

const MANIFEST_PREFIX = "window.__reactRouterManifest=";

/** Parses the text of `assets/manifest-<hash>.js`. Throws on anything else. */
export function parseRouteManifest(text: string): RouteManifest {
  const start = text.indexOf(MANIFEST_PREFIX);
  if (start < 0) {
    throw new Error(`not a React Router manifest: no ${MANIFEST_PREFIX}`);
  }
  const json = text
    .slice(start + MANIFEST_PREFIX.length)
    .trim()
    .replace(/;$/, "");
  const manifest = JSON.parse(json) as RouteManifest;
  if (!manifest.entry?.module || !manifest.routes?.root) {
    throw new Error("React Router manifest has no entry module or no root route");
  }
  return manifest;
}

/** Reads the one route manifest in a client build directory. */
export function readRouteManifest(dir: string): RouteManifest {
  const assets = join(dir, "assets");
  if (!existsSync(assets)) {
    throw new Error(`${dir} has no assets folder`);
  }
  const found = readdirSync(assets).filter((name) => /^manifest-[\w-]+\.js$/.test(name));
  if (found.length !== 1) {
    throw new Error(`${assets} has ${found.length} route manifests, expected exactly one`);
  }
  return parseRouteManifest(readFileSync(join(assets, found[0] ?? ""), "utf8"));
}

/** The routes a direct load of `id` matches, root first. */
export function routeChain(manifest: RouteManifest, id: string): Array<ManifestRoute> {
  const chain: Array<ManifestRoute> = [];
  let current: string | undefined = id;
  while (current) {
    const route: ManifestRoute | undefined = manifest.routes[current];
    if (!route) {
      throw new Error(`route manifest has no route ${current}`);
    }
    if (chain.includes(route)) {
      throw new Error(`route manifest has a parent loop at ${current}`);
    }
    chain.unshift(route);
    current = route.parentId;
  }
  return chain;
}

/** Every route a page renders for: root, and each route with a default export. */
export function pageRouteIds(manifest: RouteManifest): Array<string> {
  return Object.values(manifest.routes)
    .filter((route) => route.id === "root" || route.hasDefaultExport === true)
    .map((route) => route.id)
    .sort();
}

const strip = (p: string) => p.replace(/^\//, "").replace(/[?#].*$/, "");

/** Stylesheet paths a module's text names as string literals, as a `links` export does. */
export function namedStylesheets(text: string): Array<string> {
  return [...text.matchAll(/["'`](\/assets\/[\w./-]+\.css)["'`]/g)].map((m) => m[1] ?? "");
}

type RouteAssets = { scripts: Array<string>; styles: Array<string> };

/**
 * The script and stylesheet files a direct load of `id` brings in, as paths relative to the client
 * build. `readModule` returns a route module's text, to find the stylesheets it links itself.
 */
export function routeAssets(
  manifest: RouteManifest,
  id: string,
  readModule: (rel: string) => string,
): RouteAssets {
  const scripts: Array<string> = [manifest.entry.module, ...(manifest.entry.imports ?? [])];
  const styles: Array<string> = [...(manifest.entry.css ?? [])];
  for (const route of routeChain(manifest, id)) {
    scripts.push(route.module, ...(route.imports ?? []));
    styles.push(...(route.css ?? []), ...namedStylesheets(readModule(strip(route.module))));
  }
  return { scripts: [...new Set(scripts.map(strip))], styles: [...new Set(styles.map(strip))] };
}

const gzipSize = (dir: string, rel: string) => gzipSync(readFileSync(join(dir, rel))).length;

/** Measures every page route of a client build. Throws on a missing file, so a stale read fails. */
export function measureClientBuild(dir: string): Record<string, Weights> {
  const manifest = readRouteManifest(dir);
  const read = (rel: string) => {
    if (!existsSync(join(dir, rel))) {
      throw new Error(`${dir} is missing ${rel}`);
    }
    return readFileSync(join(dir, rel), "utf8");
  };
  const sum = (files: Array<string>) =>
    files.reduce((total, rel) => {
      read(rel);
      return total + gzipSize(dir, rel);
    }, 0);
  const out: Record<string, Weights> = {};
  for (const id of pageRouteIds(manifest)) {
    const { scripts, styles } = routeAssets(manifest, id, read);
    out[id] = { firstLoadJsGzip: sum(scripts), cssGzip: sum(styles) };
  }
  return out;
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

/** Page routes the build has and the baseline does not, and entries for routes it no longer has. */
export function routeDrift(measured: Record<string, Weights>, file: WeightFile) {
  return {
    unlisted: Object.keys(measured).filter((id) => !file.routes[id]),
    gone: Object.keys(file.routes).filter((id) => !measured[id]),
  };
}

const kb = (bytes: number) => `${(bytes / 1024).toFixed(1)} KB`;
/** The exact bytes behind a row, so a CI run and a local build can be compared byte for byte. */
export const bytes = (row: Pick<WeightRow, "measured" | "ceiling">) =>
  `[${row.measured} bytes, ceiling ${row.ceiling}, headroom ${row.ceiling - row.measured}]`;

/**
 * Images a client build has turned into base64 inside a script or stylesheet (W1 limits: orb
 * images and grain tiles are separate, cached files, never inlined). Returns `file: image type`.
 */
export function inlinedImages(files: ReadonlyArray<{ name: string; text: string }>): Array<string> {
  const found: Array<string> = [];
  for (const { name, text } of files) {
    for (const [, type] of text.matchAll(/data:image\/(webp|png|avif|jpe?g)/g)) {
      found.push(`${name}: ${type}`);
    }
  }
  return found;
}

if (import.meta.main) {
  const dir = process.argv[2];
  if (!dir) {
    console.error("Usage: bun scripts/check-web-weight.ts <client build dir> [--write-baseline]");
    process.exit(2);
  }
  const file = JSON.parse(readFileSync(BASELINE_FILE, "utf8")) as WeightFile &
    Record<string, unknown>;
  const measuredAll = measureClientBuild(resolve(dir));
  const next: Record<string, RouteEntry> = {};
  const writing = process.argv.includes("--write-baseline");
  const over: Array<string> = [];
  for (const [id, measured] of Object.entries(measuredAll)) {
    const entry = file.routes[id];
    if (!entry) {
      console.log(
        `FAIL ${id}: no baseline entry (${kb(measured.firstLoadJsGzip)} script, ${kb(measured.cssGzip)} CSS)`,
      );
      if (!writing) {
        over.push(`${id} has no baseline entry`);
      }
      next[id] = { baseline: measured };
      continue;
    }
    console.log(id);
    const budget = budgetFor(entry.baseline);
    for (const row of compareWeights(measured, { baseline: entry.baseline, budget })) {
      const extra = row.measured - entry.baseline[row.measure];
      console.log(
        `  ${row.ok ? "ok  " : "FAIL"} ${LABELS[row.measure]}: ${kb(row.measured)} gzip (baseline ${kb(entry.baseline[row.measure])}, ${extra >= 0 ? "+" : ""}${kb(extra)} of the ${kb(budget[row.measure])} budget; ceiling ${kb(row.ceiling)}) ${bytes(row)}`,
      );
      if (!row.ok) {
        over.push(`${id} ${LABELS[row.measure]}`);
      }
    }
    next[id] = { baseline: loweredBaseline(measured, entry.baseline) };
  }
  for (const id of routeDrift(measuredAll, file).gone) {
    console.log(`FAIL ${id}: in the baseline but not a page route of this build`);
    if (!writing) {
      over.push(`${id} is gone from the build`);
    }
  }
  const assetsDir = join(resolve(dir), "assets");
  const inlined = existsSync(assetsDir)
    ? inlinedImages(
        readdirSync(assetsDir)
          .filter((name) => /\.(js|css)$/.test(name))
          .map((name) => ({ name, text: readFileSync(join(assetsDir, name), "utf8") })),
      )
    : [];
  for (const entry of inlined) {
    console.log(`FAIL inlined image in ${entry} (keep it a separate file with ?no-inline)`);
    over.push(`inlined image in ${entry}`);
  }
  if (writing) {
    const routes = Object.fromEntries(Object.entries(next).sort(([a], [b]) => a.localeCompare(b)));
    writeFileSync(BASELINE_FILE, `${JSON.stringify({ ...file, routes }, null, 2)}\n`);
    console.log(
      "Baselines lowered where the build is lighter, new routes added, gone ones dropped. Raising one is a hand edit and a guard change; budgets come from the rule in scripts/check-web-weight.ts.",
    );
  }
  if (over.length > 0) {
    console.error(
      `FAIL web weight: ${over.join(", ")} (PRODUCTION-PLAN G11, W1 performance limits). Make it lighter, load it after first paint, or get sign-off to raise the baseline in scripts/web-weight-baseline.json (AGENTS.md section 15). For a new or removed route, run with --write-baseline.`,
    );
    process.exit(1);
  }
}
