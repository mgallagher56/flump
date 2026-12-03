import { afterEach, describe, expect, it } from "bun:test";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { gzipSync } from "node:zlib";
import {
  BASELINE_FILE,
  budgetFor,
  bytes,
  compareWeights,
  inlinedImages,
  loweredBaseline,
  measureClientBuild,
  namedStylesheets,
  pageRouteIds,
  parseRouteManifest,
  percentBudget,
  routeAssets,
  routeChain,
  routeDrift,
  W1_BUDGET,
} from "./check-web-weight";
import type { RouteManifest, WeightBaseline, WeightFile, Weights } from "./check-web-weight";

const manifest: RouteManifest = {
  entry: {
    module: "/assets/entry.client-a.js",
    imports: ["/assets/react-dom-b.js", "/assets/shared-c.js"],
    css: [],
  },
  routes: {
    root: {
      id: "root",
      module: "/assets/root-d.js",
      imports: ["/assets/shared-c.js", "/assets/ui-e.js"],
      css: ["/assets/root-f.css"],
      hasDefaultExport: true,
    },
    "routes/app.accounts._index": {
      id: "routes/app.accounts._index",
      parentId: "root",
      path: "app/accounts",
      module: "/assets/app.accounts._index-g.js",
      imports: ["/assets/ui-e.js", "/assets/table-h.js"],
      css: [],
      hasDefaultExport: true,
    },
    "routes/app.onboarding": {
      id: "routes/app.onboarding",
      parentId: "root",
      module: "/assets/app.onboarding-i.js",
      imports: [],
      css: ["/assets/onboarding-j.css"],
      hasDefaultExport: true,
    },
    "routes/app.onboarding.step": {
      id: "routes/app.onboarding.step",
      parentId: "routes/app.onboarding",
      module: "/assets/app.onboarding.step-k.js",
      imports: ["/assets/table-h.js"],
      hasDefaultExport: true,
    },
    "routes/app.forecast": {
      id: "routes/app.forecast",
      parentId: "root",
      module: "/assets/app.forecast-l.js",
      imports: [],
      css: [],
      hasDefaultExport: false,
    },
  },
};

describe("parseRouteManifest", () => {
  it("reads the manifest React Router writes into the client build", () => {
    const text = `window.__reactRouterManifest=${JSON.stringify(manifest)};`;
    expect(parseRouteManifest(text)).toEqual(manifest);
  });

  it("refuses any other file, and a manifest with no root route", () => {
    expect(() => parseRouteManifest("export const x = 1;")).toThrow(/not a React Router manifest/);
    const noRoot = { entry: manifest.entry, routes: {} };
    expect(() =>
      parseRouteManifest(`window.__reactRouterManifest=${JSON.stringify(noRoot)}`),
    ).toThrow(/no root route/);
  });
});

describe("routeChain and pageRouteIds", () => {
  it("walks from root down to the route a direct load matches", () => {
    expect(routeChain(manifest, "routes/app.onboarding.step").map((r) => r.id)).toEqual([
      "root",
      "routes/app.onboarding",
      "routes/app.onboarding.step",
    ]);
    expect(routeChain(manifest, "root").map((r) => r.id)).toEqual(["root"]);
  });

  it("refuses an unknown route and a parent loop", () => {
    expect(() => routeChain(manifest, "routes/nope")).toThrow(/no route routes\/nope/);
    const loop: RouteManifest = {
      entry: manifest.entry,
      routes: {
        root: manifest.routes.root as RouteManifest["routes"][string],
        a: { id: "a", parentId: "b", module: "/assets/a.js" },
        b: { id: "b", parentId: "a", module: "/assets/b.js" },
      },
    };
    expect(() => routeChain(loop, "a")).toThrow(/parent loop/);
  });

  it("measures root and every route with a default export, and no resource route", () => {
    expect(pageRouteIds(manifest)).toEqual([
      "root",
      "routes/app.accounts._index",
      "routes/app.onboarding",
      "routes/app.onboarding.step",
    ]);
  });
});

describe("namedStylesheets", () => {
  it("finds the stylesheets a module names as string literals, and nothing else", () => {
    const text =
      'const a=`/assets/index-Cg.css`,b=()=>[{rel:"stylesheet",href:a}];const c="/assets/x.js";const d="/other/y.css";';
    expect(namedStylesheets(text)).toEqual(["/assets/index-Cg.css"]);
  });
});

describe("routeAssets", () => {
  const modules: Record<string, string> = {
    "assets/root-d.js": 'const s="/assets/index-m.css";',
    "assets/app.accounts._index-g.js": "export default 1;",
    "assets/app.onboarding-i.js": "export default 2;",
    "assets/app.onboarding.step-k.js": "export default 3;",
  };
  const read = (rel: string) => modules[rel] ?? "";

  it("loads the entry, root and the route with their imports once each, and the linked stylesheets", () => {
    expect(routeAssets(manifest, "routes/app.accounts._index", read)).toEqual({
      scripts: [
        "assets/entry.client-a.js",
        "assets/react-dom-b.js",
        "assets/shared-c.js",
        "assets/root-d.js",
        "assets/ui-e.js",
        "assets/app.accounts._index-g.js",
        "assets/table-h.js",
      ],
      styles: ["assets/root-f.css", "assets/index-m.css"],
    });
  });

  it("includes a parent layout's module and CSS for a nested route", () => {
    const { scripts, styles } = routeAssets(manifest, "routes/app.onboarding.step", read);
    expect(scripts).toContain("assets/app.onboarding-i.js");
    expect(scripts).toContain("assets/app.onboarding.step-k.js");
    expect(scripts).not.toContain("assets/app.accounts._index-g.js");
    expect(styles).toEqual(["assets/root-f.css", "assets/index-m.css", "assets/onboarding-j.css"]);
  });
});

const gz = (text: string) => gzipSync(text).length;

describe("measureClientBuild", () => {
  let dir = "";
  afterEach(() => {
    if (dir) {
      rmSync(dir, { recursive: true, force: true });
    }
    dir = "";
  });

  function build(files: Record<string, string>): string {
    dir = mkdtempSync(join(tmpdir(), "web-weight-"));
    for (const [rel, text] of Object.entries(files)) {
      mkdirSync(dirname(join(dir, rel)), { recursive: true });
      writeFileSync(join(dir, rel), text);
    }
    return dir;
  }

  const small: RouteManifest = {
    entry: { module: "/assets/entry.js", imports: ["/assets/shared.js"], css: [] },
    routes: {
      root: {
        id: "root",
        module: "/assets/root.js",
        imports: ["/assets/shared.js"],
        css: ["/assets/root.css"],
      },
      "routes/app.accounts._index": {
        id: "routes/app.accounts._index",
        parentId: "root",
        module: "/assets/accounts.js",
        imports: ["/assets/table.js"],
        css: [],
        hasDefaultExport: true,
      },
      "routes/healthz": { id: "routes/healthz", parentId: "root", module: "/assets/healthz.js" },
    },
  };
  const entry = "console.log('entry');".repeat(40);
  const shared = "export const shared = 1;".repeat(30);
  const root = `const s="/assets/index.css";${"export const root = 2;".repeat(20)}`;
  const accounts = "export const accounts = 'rows';".repeat(25);
  const table = "export const table = 'cells';".repeat(35);
  const rootCss = ".a{color:red}".repeat(20);
  const indexCss = ".b{margin:0}".repeat(30);
  const files = {
    "assets/manifest-abc.js": `window.__reactRouterManifest=${JSON.stringify(small)};`,
    "assets/entry.js": entry,
    "assets/shared.js": shared,
    "assets/root.js": root,
    "assets/accounts.js": accounts,
    "assets/table.js": table,
    "assets/healthz.js": "not measured",
    "assets/root.css": rootCss,
    "assets/index.css": indexCss,
    "assets/unused.js": "never loaded".repeat(100),
  };

  it("sums each page route's first-load script and CSS, gzipped, counting a shared chunk once", () => {
    const base = gz(entry) + gz(shared) + gz(root);
    expect(measureClientBuild(build(files))).toEqual({
      root: { firstLoadJsGzip: base, cssGzip: gz(rootCss) + gz(indexCss) },
      "routes/app.accounts._index": {
        firstLoadJsGzip: base + gz(accounts) + gz(table),
        cssGzip: gz(rootCss) + gz(indexCss),
      },
    });
  });

  it("refuses a build missing a file the manifest names, and one with no manifest or two", () => {
    const { "assets/table.js": _, ...missing } = files;
    expect(() => measureClientBuild(build(missing))).toThrow(/missing assets\/table\.js/);
    rmSync(dir, { recursive: true, force: true });
    const { "assets/manifest-abc.js": __, ...none } = files;
    expect(() => measureClientBuild(build(none))).toThrow(/0 route manifests/);
    rmSync(dir, { recursive: true, force: true });
    const two = { ...files, "assets/manifest-def.js": files["assets/manifest-abc.js"] };
    expect(() => measureClientBuild(build(two))).toThrow(/2 route manifests/);
  });
});

describe("compareWeights, loweredBaseline and routeDrift", () => {
  const entry: WeightBaseline = {
    baseline: { firstLoadJsGzip: 400_000, cssGzip: 35_000 },
    budget: { firstLoadJsGzip: 3072, cssGzip: 6144 },
  };

  it("passes at exactly the ceiling and fails one byte over, per measure", () => {
    const at = { firstLoadJsGzip: 403_072, cssGzip: 41_144 };
    expect(compareWeights(at, entry).map((r) => [r.measure, r.ceiling, r.ok])).toEqual([
      ["firstLoadJsGzip", 403_072, true],
      ["cssGzip", 41_144, true],
    ]);
    const js = compareWeights({ ...at, firstLoadJsGzip: 403_073 }, entry);
    expect(js.map((r) => r.ok)).toEqual([false, true]);
    const css = compareWeights({ ...at, cssGzip: 41_145 }, entry);
    expect(css.map((r) => r.ok)).toEqual([true, false]);
  });

  it("only ever lowers a baseline", () => {
    expect(loweredBaseline({ firstLoadJsGzip: 399_000, cssGzip: 36_000 }, entry.baseline)).toEqual({
      firstLoadJsGzip: 399_000,
      cssGzip: 35_000,
    });
  });

  it("names page routes with no entry and entries with no route", () => {
    const file: WeightFile = { routes: { root: entry, "routes/old": entry } };
    const measured = { root: entry.baseline, "routes/new": entry.baseline };
    expect(routeDrift(measured, file)).toEqual({ unlisted: ["routes/new"], gone: ["routes/old"] });
  });
});

describe("the committed baseline file", () => {
  const committed = JSON.parse(readFileSync(BASELINE_FILE, "utf8")) as WeightFile & {
    $comment: string;
  };

  it("records the main commit and date it was measured at", () => {
    expect(committed.$comment).toMatch(/measured on \d{1,2} \w+ 20\d\d at commit [0-9a-f]{40}/);
  });

  it("has root and every app route the redesign must match", () => {
    for (const id of [
      "root",
      "routes/_index",
      "routes/app.accounts._index",
      "routes/app.accounts.$account",
      "routes/app.accounts.history",
      "routes/app.take-home",
      "routes/app.debt",
      "routes/app.savings",
      "routes/app.pension",
    ]) {
      expect(committed.routes[id]?.baseline.firstLoadJsGzip).toBeGreaterThan(0);
    }
  });

  it("gives every route the budget rule: 5% script to the next 1,000 bytes, 10% CSS to the next 500, never under W1", () => {
    expect(W1_BUDGET).toEqual({ firstLoadJsGzip: 3072, cssGzip: 6144 });
    for (const [id, entry] of Object.entries(committed.routes)) {
      const { firstLoadJsGzip: js, cssGzip: css } = entry.baseline;
      const budget = budgetFor(entry.baseline);
      expect([id, budget]).toEqual([
        id,
        {
          firstLoadJsGzip: Math.max(Math.ceil(js / 20 / 1000) * 1000, 3072),
          cssGzip: Math.max(Math.ceil(css / 10 / 500) * 500, 6144),
        },
      ]);
      // No ceiling is lower than under the hand-set budgets the rule replaced (3 Dec 2026): at most
      // 4,537 bytes of script on any route (W4, PR 1024), and a CSS ceiling of 41,491 everywhere.
      expect(budget.firstLoadJsGzip).toBeGreaterThanOrEqual(4537);
      expect(css + budget.cssGzip).toBeGreaterThanOrEqual(41_491);
    }
  });

  it("carries the CSS baseline re-set on 3 Dec 2026 on every route", () => {
    expect(committed.$comment).toContain("CSS baselines re-set once, on 3 Dec 2026");
    for (const [id, entry] of Object.entries(committed.routes)) {
      expect([id, entry.baseline.cssGzip]).toEqual([id, 41_406]);
    }
  });

  it("stores baselines only, so no budget is set by hand", () => {
    for (const entry of Object.values(committed.routes)) {
      expect(Object.keys(entry)).toEqual(["baseline"]);
    }
  });

  it("fails a planted 20 KB growth on a typical shell route and passes a 2 KB one", () => {
    const baseline = committed.routes["routes/app._index"]?.baseline;
    if (!baseline) {
      throw new Error("no routes/app._index baseline");
    }
    const resolved = { baseline, budget: budgetFor(baseline) };
    const grown = (by: number) => ({ ...baseline, firstLoadJsGzip: baseline.firstLoadJsGzip + by });
    expect(compareWeights(grown(20 * 1024), resolved).map((r) => r.ok)).toEqual([false, true]);
    expect(compareWeights(grown(2 * 1024), resolved).map((r) => r.ok)).toEqual([true, true]);
  });
});

describe("percentBudget and budgetFor", () => {
  it("rounds up to the next step, and leaves an exact multiple as it is", () => {
    expect(percentBudget(20_000, 5, 1000)).toBe(1000);
    expect(percentBudget(20_001, 5, 1000)).toBe(2000);
    expect(percentBudget(19_999, 5, 1000)).toBe(1000);
    expect(percentBudget(50_000, 10, 500)).toBe(5000);
    expect(percentBudget(50_001, 10, 500)).toBe(5500);
    expect(percentBudget(0, 5, 1000)).toBe(0);
  });

  it("takes the percentage where it is larger than W1's limits, and W1's limits where it is not", () => {
    expect(budgetFor({ firstLoadJsGzip: 265_939, cssGzip: 35_347 })).toEqual({
      firstLoadJsGzip: 14_000,
      cssGzip: 6144,
    });
    expect(budgetFor({ firstLoadJsGzip: 40_000, cssGzip: 70_001 })).toEqual({
      firstLoadJsGzip: 3072,
      cssGzip: 7500,
    });
  });

  it("passes a route exactly at its ceiling and fails it one byte over", () => {
    const baseline = { firstLoadJsGzip: 429_578, cssGzip: 35_347 };
    const resolved = { baseline, budget: budgetFor(baseline) };
    const at = { firstLoadJsGzip: 451_578, cssGzip: 41_491 };
    expect(compareWeights(at, resolved).map((r) => [r.ceiling, r.ok])).toEqual([
      [451_578, true],
      [41_491, true],
    ]);
    const js = compareWeights({ ...at, firstLoadJsGzip: 451_579 }, resolved);
    expect(js.map((r) => r.ok)).toEqual([false, true]);
    const css = compareWeights({ ...at, cssGzip: 41_492 }, resolved);
    expect(css.map((r) => r.ok)).toEqual([true, false]);
  });

  it("fails closed on a missing baseline or a budget that is not a number", () => {
    const missing: Weights = { firstLoadJsGzip: 265_939, cssGzip: 0 };
    Reflect.deleteProperty(missing, "cssGzip");
    const rows = compareWeights(
      { firstLoadJsGzip: 1, cssGzip: 1 },
      { baseline: missing, budget: budgetFor(missing) },
    );
    expect(rows.map((r) => r.ok)).toEqual([true, false]);
    const baseline = { firstLoadJsGzip: 265_939, cssGzip: 41_406 };
    const nan = { baseline, budget: { firstLoadJsGzip: Number.NaN, cssGzip: Number.NaN } };
    expect(compareWeights({ firstLoadJsGzip: 1, cssGzip: 1 }, nan).map((r) => r.ok)).toEqual([
      false,
      false,
    ]);
  });
});

describe("bytes", () => {
  it("prints the exact measured bytes, the ceiling and the headroom, so CI and local compare", () => {
    expect(bytes({ measured: 461_047, ceiling: 461_156 })).toBe(
      "[461047 bytes, ceiling 461156, headroom 109]",
    );
    expect(bytes({ measured: 10, ceiling: 4 })).toBe("[10 bytes, ceiling 4, headroom -6]");
  });
});

describe("inlinedImages", () => {
  it("names each base64 image in a script or stylesheet, and nothing else", () => {
    expect(
      inlinedImages([
        { name: "root-a.js", text: 'const o="data:image/webp;base64,UklGR";' },
        { name: "root-b.css", text: "a{background:url(data:image/png;base64,iVBOR)}" },
        { name: "chunk-c.js", text: 'const u="/assets/teal-light-1a2b.webp";' },
        { name: "chunk-d.js", text: 'const s="data:image/svg+xml,%3Csvg";' },
      ]),
    ).toEqual(["root-a.js: webp", "root-b.css: png"]);
  });
});
