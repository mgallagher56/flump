import { afterEach, describe, expect, it } from "bun:test";
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { gzipSync } from "node:zlib";
import { PAGE_NAMES } from "../apps/marketing/src/pageNames";
import {
  BASELINE_FILE,
  budgetFor,
  chunkRing,
  chunksEveryPageLoads,
  chunksShared,
  compareWeights,
  ENGINE_MARKER,
  firstLoadAssets,
  hashedNames,
  loweredBaseline,
  measureClientBuild,
  NO_SCENE_PAGES,
  percentBudget,
  reachableHolding,
  PICTURE_MARKER,
  THREE_MARKER,
  unhashedManifestFiles,
  withoutHashes,
} from "./check-marketing-weight";
import type { WeightBaseline, WeightFile, Weights } from "./check-marketing-weight";

describe("firstLoadAssets", () => {
  it("reads the module entry, modulepreloads and stylesheets, and leaves the rest", () => {
    const html = `<!doctype html><head>
      <link rel="icon" type="image/svg+xml" href="/favicon.svg" />
      <script data-flump-theme>/* inline */</script>
      <script type="module" data-src="/assets/decoy.js" src="/assets/index-abc.js"></script>
      <link rel="modulepreload" crossorigin href="/assets/vendor-def.js">
      <link rel="stylesheet" data-href="/assets/decoy.css" href="/assets/index-ghi.css?v=1">
      <link rel="preload" as="font" href="/assets/inter.woff2">
      <script src="https://example.com/analytics.js"></script>
    </head>`;
    expect(firstLoadAssets(html)).toEqual({
      scripts: ["assets/index-abc.js", "assets/vendor-def.js"],
      styles: ["assets/index-ghi.css"],
    });
  });
});

const gz = (text: string) => gzipSync(text).length;
/** Named files of a build gzipped as they are on disk, hashes and all. */
const raw = (root: string, names: ReadonlyArray<string>, ext: string) =>
  names
    .map((name) =>
      readdirSync(join(root, "assets")).find((f) => f.startsWith(`${name}-`) && f.endsWith(ext)),
    )
    .reduce((total, file) => total + gz(readFileSync(join(root, "assets", `${file}`), "utf8")), 0);

describe("measureClientBuild", () => {
  let dir = "";
  afterEach(() => {
    if (dir) {
      rmSync(dir, { recursive: true, force: true });
    }
    dir = "";
  });

  function build(files: Record<string, string>): string {
    dir = mkdtempSync(join(tmpdir(), "marketing-weight-"));
    for (const [rel, text] of Object.entries(files)) {
      mkdirSync(dirname(join(dir, rel)), { recursive: true });
      writeFileSync(join(dir, rel), text);
    }
    return dir;
  }

  it("sums first-load script, first-load CSS and the lazy chunks, each gzipped", () => {
    const entry = "console.log('entry');".repeat(40);
    const preload = "export const shared = 1;".repeat(30);
    const lazy = "export const scene = () => 'orb';".repeat(50);
    const lazyNested = "export const more = 2;";
    const css = ".a{color:red}".repeat(20);
    const root = build({
      "index.html": `<script type="module" src="/assets/index.js"></script><link rel="modulepreload" href="/assets/shared.js"><link rel="stylesheet" href="/assets/index.css">`,
      "assets/index.js": entry,
      "assets/shared.js": preload,
      "assets/scene.js": lazy,
      "assets/deep/more.mjs": lazyNested,
      "assets/index.css": css,
      "assets/font.woff2": "not counted",
    });
    expect(measureClientBuild(root)).toEqual({
      firstLoadJsGzip: gz(entry) + gz(preload),
      cssGzip: gz(css),
      lazyJsGzip: gz(lazy) + gz(lazyNested),
    });
  });

  it("with a build manifest, counts the home page's own chunks as first load and only what home imports later as lazy", () => {
    const entry = "console.log('entry');".repeat(40);
    const home = "export const home = 'hero';".repeat(30);
    const shared = "export const card = 1;".repeat(20);
    const motion = "export const gsap = () => 'tween';".repeat(50);
    const pricing = "export const price = 'later';".repeat(60);
    const css = ".a{color:red}".repeat(20);
    const manifest = {
      "index.html": {
        file: "assets/index.js",
        isEntry: true,
        dynamicImports: [
          "src/pages/HomePage/HomePage.tsx",
          "src/pages/PricingPage/PricingPage.tsx",
        ],
      },
      "src/pages/HomePage/HomePage.tsx": {
        file: "assets/HomePage.js",
        imports: ["_Card.js", "index.html"],
        dynamicImports: ["src/motion/gsap.ts"],
      },
      "src/pages/PricingPage/PricingPage.tsx": {
        file: "assets/PricingPage.js",
        imports: ["_Card.js"],
      },
      "_Card.js": { file: "assets/Card.js" },
      "src/motion/gsap.ts": { file: "assets/gsap.js", imports: ["_Card.js"] },
    };
    const root = build({
      "index.html": `<script type="module" src="/assets/index.js"></script><link rel="stylesheet" href="/assets/index.css">`,
      ".vite/manifest.json": JSON.stringify(manifest),
      "assets/index.js": entry,
      "assets/HomePage.js": home,
      "assets/Card.js": shared,
      "assets/gsap.js": motion,
      "assets/PricingPage.js": pricing,
      "assets/index.css": css,
    });
    // First load: the entry, home's chunk and the shared card chunk it imports. Lazy: GSAP only
    // (its shared import is already loaded). The pricing page's chunk counts nowhere.
    expect(measureClientBuild(root)).toEqual({
      firstLoadJsGzip: gz(entry) + gz(home) + gz(shared),
      cssGzip: gz(css),
      lazyJsGzip: gz(motion),
    });
    // A named page: the pricing page's own chunk and the card, and nothing lazy; home's chunk and
    // GSAP count nowhere for it.
    expect(measureClientBuild(root, "PricingPage")).toEqual({
      firstLoadJsGzip: gz(entry) + gz(pricing) + gz(shared),
      cssGzip: gz(css),
      lazyJsGzip: 0,
    });
    expect(() => measureClientBuild(root, "AreaPage")).toThrow(
      "has no src/pages/AreaPage/AreaPage.tsx",
    );
  });

  /**
   * A small hashed build: the entry imports the page chunk, which imports a shared chunk. The
   * stylesheet and its font are not in the manifest, as in the real build.
   */
  function hashedBuild(
    hashes: { entry: string; page: string; card: string; css: string; font: string },
    extra = "",
  ) {
    const files = {
      entry: `index-${hashes.entry}.js`,
      page: `PricingPage-${hashes.page}.js`,
      card: `Card-${hashes.card}.js`,
      css: `index-${hashes.css}.css`,
      font: `inter-latin-wght-normal-${hashes.font}.woff2`,
    };
    return build({
      "index.html": `<link rel="stylesheet" href="/assets/${files.css}"><script type="module" src="/assets/${files.entry}"></script>`,
      [`assets/${files.css}`]: `@font-face{font-family:Inter;src:url(/assets/${files.font}) format("woff2")}body{margin:0}`,
      [`assets/${files.font}`]: "font",
      ".vite/manifest.json": JSON.stringify({
        "index.html": {
          file: `assets/${files.entry}`,
          name: "index",
          isEntry: true,
          dynamicImports: ["src/pages/PricingPage/PricingPage.tsx"],
        },
        "src/pages/PricingPage/PricingPage.tsx": {
          file: `assets/${files.page}`,
          name: "PricingPage",
          imports: ["_Card.js"],
        },
        "_Card.js": { file: `assets/${files.card}`, name: "Card" },
      }),
      [`assets/${files.entry}`]: `const m=["assets/${files.page}","assets/${files.card}"];import("./${files.page}");`,
      [`assets/${files.page}`]: `import{c}from"./${files.card}";export const price=c+1;${extra}`,
      [`assets/${files.card}`]: "export const c = 1;".repeat(20),
    });
  }

  it("measures the same code the same, whatever its content hashes", () => {
    const scripts = ["index", "PricingPage", "Card"];
    const same = "aaaaaaaa";
    const repetitive = hashedBuild({ entry: same, page: same, card: same, css: same, font: same });
    const oneRaw = raw(repetitive, scripts, ".js");
    const oneSheet = raw(repetitive, ["index"], ".css");
    const one = measureClientBuild(repetitive, "PricingPage");
    rmSync(dir, { recursive: true, force: true });
    const varied = hashedBuild({
      entry: "C_yQHCyz",
      page: "P4SGvr-N",
      card: "ffkF0O82",
      css: "Bx-9qLm2",
      font: "D-4kXJAl",
    });
    // Without the placeholders these two builds would weigh differently, scripts and stylesheet.
    expect(raw(varied, scripts, ".js")).not.toBe(oneRaw);
    expect(raw(varied, ["index"], ".css")).not.toBe(oneSheet);
    expect(measureClientBuild(varied, "PricingPage")).toEqual(one);
  });

  it("still counts real growth: more code, and a reference to another chunk", () => {
    const hashes = {
      entry: "D-zqshdG",
      page: "Co8r7UBk",
      card: "C6PgI9el",
      css: "BnQ2sT7x",
      font: "Dx4kXJAl",
    };
    const before = measureClientBuild(hashedBuild(hashes), "PricingPage").firstLoadJsGzip;
    rmSync(dir, { recursive: true, force: true });
    const code = "export const more=()=>'a longer first-load chunk, all of it new';";
    const grown = measureClientBuild(hashedBuild(hashes, code), "PricingPage").firstLoadJsGzip;
    // The page chunk as measured (its import of the card under a placeholder), with and without.
    const page = 'import{c}from"./Card-________.js";export const price=c+1;';
    expect(grown - before).toBe(gz(page + code) - gz(page));
    rmSync(dir, { recursive: true, force: true });
    // A name the build did not emit keeps its characters: it is not a hash of this build.
    const reference = 'import("./Scene-AbCd1234.js");';
    const referenced = measureClientBuild(hashedBuild(hashes, reference), "PricingPage");
    expect(referenced.firstLoadJsGzip - before).toBe(gz(page + reference) - gz(page));
  });

  it("leaves a name whose eight-character tail is not a content hash", () => {
    const root = build({
      "assets/promo-sale%20x.js": "export {};",
      "assets/Card-C6PgI9el.js": "export {};",
    });
    const names = hashedNames(root, {
      "src/promo.ts": { file: "assets/promo-sale%20x.js", name: "promo" },
      "_Card.js": { file: "assets/Card-C6PgI9el.js", name: "Card" },
    });
    expect(names.has("promo-sale%20x.js")).toBe(false);
    expect(names.get("Card-C6PgI9el.js")).toBe("Card-________.js");
  });

  it("lists no manifest file when every script and stylesheet has its hash taken out", () => {
    const root = build({
      "assets/index-D-zqshdG.js": "export {};",
      "assets/index-BnQ2sT7x.css": "body{}",
      "assets/Card-C6PgI9el.js": "export {};",
    });
    const manifest = {
      "index.html": {
        file: "assets/index-D-zqshdG.js",
        name: "index",
        isEntry: true,
        css: ["assets/index-BnQ2sT7x.css"],
      },
      "_Card.js": { file: "assets/Card-C6PgI9el.js", name: "Card" },
    };
    expect(unhashedManifestFiles(root, manifest)).toEqual([]);
  });

  it("lists each manifest script or stylesheet whose name has no hash the check can take out", () => {
    const root = build({
      "assets/index.js": "export {};",
      "assets/Card.C6PgI9el.js": "export {};",
      "assets/index.css": "body{}",
      "assets/Card-C6PgI9el.js": "export {};",
      "assets/logo.svg": "<svg/>",
    });
    const manifest = {
      // No hash at all, and a hash after a dot where the check looks after a hyphen.
      "index.html": {
        file: "assets/index.js",
        name: "index",
        isEntry: true,
        css: ["assets/index.css"],
      },
      "_Card.js": { file: "assets/Card.C6PgI9el.js", name: "Card" },
      "_Ok.js": { file: "assets/Card-C6PgI9el.js", name: "Card" },
      // Not a script or stylesheet: never measured as text, so not listed.
      "logo.svg": { file: "assets/logo.svg" },
    };
    expect(unhashedManifestFiles(root, manifest)).toEqual([
      "assets/index.js",
      "assets/index.css",
      "assets/Card.C6PgI9el.js",
    ]);
  });

  it("keeps a hashed name's length, so a longer name still weighs more", () => {
    const names = new Map([["Card-C6PgI9el.js", "Card-________.js"]]);
    const text = 'import"./Card-C6PgI9el.js";import"./Card-C6PgI9el.js";';
    const out = withoutHashes(text, names);
    expect(out).toBe('import"./Card-________.js";import"./Card-________.js";');
    expect(out).toHaveLength(text.length);
  });

  it("tells whether a page's chunks holding a text are all ones another page also loads", () => {
    const manifest = {
      "index.html": {
        file: "assets/index.js",
        isEntry: true,
        dynamicImports: ["src/pages/HomePage/HomePage.tsx", "src/pages/AreaPage/AreaPage.tsx"],
      },
      "src/pages/HomePage/HomePage.tsx": { file: "assets/HomePage.js", imports: ["_Sample.js"] },
      "src/pages/AreaPage/AreaPage.tsx": { file: "assets/AreaPage.js", imports: ["_Sample.js"] },
      "_Sample.js": { file: "assets/Sample.js" },
    };
    const files = {
      "index.html": `<script type="module" src="/assets/index.js"></script>`,
      ".vite/manifest.json": JSON.stringify(manifest),
      "assets/index.js": "entry",
      "assets/HomePage.js": "home",
      "assets/AreaPage.js": "area",
      "assets/Sample.js": "Estimated paid off",
    };
    expect(chunksShared(build(files), "AreaPage", "HomePage", "Estimated paid off")).toEqual({
      holding: ["assets/Sample.js"],
      ok: true,
    });
    rmSync(dir, { recursive: true, force: true });
    // The sample moved into the area page's own chunk: home never loads it.
    const own = build({
      ...files,
      "assets/AreaPage.js": "area Estimated paid off",
      "assets/Sample.js": "shared",
    });
    expect(chunksShared(own, "AreaPage", "HomePage", "Estimated paid off")).toEqual({
      holding: ["assets/AreaPage.js"],
      ok: false,
    });
    // No chunk holds it at all: not passed unseen.
    expect(chunksShared(own, "AreaPage", "HomePage", "not there").ok).toBe(false);
  });

  it("finds three.js wherever a page can reach it, at once or later, and nowhere it cannot", () => {
    const manifest = {
      "index.html": {
        file: "assets/index.js",
        isEntry: true,
        dynamicImports: [
          "src/pages/HomePage/HomePage.tsx",
          "src/pages/PricingPage/PricingPage.tsx",
        ],
      },
      "src/pages/HomePage/HomePage.tsx": {
        file: "assets/HomePage.js",
        dynamicImports: ["_scene.js"],
      },
      "src/pages/PricingPage/PricingPage.tsx": {
        file: "assets/PricingPage.js",
        imports: ["_Orbs.js"],
      },
      "_Orbs.js": { file: "assets/Orbs.js" },
      "_scene.js": { file: "assets/scene.js" },
    };
    const files = {
      "index.html": `<script type="module" src="/assets/index.js"></script>`,
      ".vite/manifest.json": JSON.stringify(manifest),
      "assets/index.js": "entry",
      "assets/HomePage.js": "home",
      "assets/PricingPage.js": "pricing",
      "assets/Orbs.js": "still orbs",
      "assets/scene.js": `new ${THREE_MARKER}()`,
    };
    expect(reachableHolding(build(files), "HomePage", THREE_MARKER)).toEqual(["assets/scene.js"]);
    expect(reachableHolding(build(files), "PricingPage", THREE_MARKER)).toEqual([]);
    rmSync(dir, { recursive: true, force: true });
    // The still orbs' chunk picks up a dynamic import of the scene: now pricing reaches it.
    const leaked = {
      ...manifest,
      "_Orbs.js": { file: "assets/Orbs.js", dynamicImports: ["_scene.js"] },
    };
    expect(
      reachableHolding(
        build({ ...files, ".vite/manifest.json": JSON.stringify(leaked) }),
        "PricingPage",
        THREE_MARKER,
      ),
    ).toEqual(["assets/scene.js"]);
  });

  it("lists the first-load chunks every page loads, so engine code there is found", () => {
    const manifest = {
      "index.html": {
        file: "assets/index.js",
        isEntry: true,
        dynamicImports: [
          "src/pages/PreviewPage/PreviewPage.tsx",
          "src/pages/PricingPage/PricingPage.tsx",
        ],
      },
      "src/pages/PreviewPage/PreviewPage.tsx": {
        file: "assets/PreviewPage.js",
        imports: ["_Header.js", "_engine.js"],
      },
      "src/pages/PricingPage/PricingPage.tsx": {
        file: "assets/PricingPage.js",
        imports: ["_Header.js"],
      },
      "_Header.js": { file: "assets/Header.js" },
      "_engine.js": { file: "assets/engine.js" },
    };
    const files = {
      "index.html": `<script type="module" src="/assets/index.js"></script>`,
      ".vite/manifest.json": JSON.stringify(manifest),
      "assets/index.js": "entry",
      "assets/PreviewPage.js": "preview",
      "assets/PricingPage.js": "pricing",
      "assets/Header.js": "header",
      "assets/engine.js": `label("${ENGINE_MARKER}26/27")`,
    };
    const root = build(files);
    expect(chunksEveryPageLoads(root, ["PreviewPage", "PricingPage"])).toEqual([
      "assets/index.js",
      "assets/Header.js",
    ]);
    expect(reachableHolding(root, "PricingPage", ENGINE_MARKER)).toEqual([]);
    expect(reachableHolding(root, "PreviewPage", ENGINE_MARKER)).toEqual(["assets/engine.js"]);
  });

  it("marks the engine with text only its tax rules hold", () => {
    const rules = readFileSync(
      join(import.meta.dir, "../packages/finance-engine/src/tax-rules.ts"),
      "utf8",
    );
    expect(rules).toContain(ENGINE_MARKER);
  });

  it("marks the whole picture with a key its builder holds and the headline figures do not", () => {
    const picture = join(import.meta.dir, "../packages/finance-engine/src/picture");
    expect(readFileSync(join(picture, "build.ts"), "utf8")).toContain(`${PICTURE_MARKER}: `);
    expect(readFileSync(join(picture, "headline-figures.ts"), "utf8")).not.toContain(
      PICTURE_MARKER,
    );
  });

  it("names every page with no live scene: S0 and the legal pages, none of the scene pages", () => {
    const noScenePages: Array<string> = [...NO_SCENE_PAGES].sort();
    expect(noScenePages).toEqual(
      PAGE_NAMES.filter(
        (page) => !["HomePage", "FeaturesIndexPage", "AreaPage", "AiConnectionPage"].includes(page),
      ).sort(),
    );
  });

  it("refuses a build whose index.html loads no script, or loads a missing file", () => {
    expect(() => measureClientBuild(build({ "index.html": "<p>empty</p>" }))).toThrow(
      "loads no script",
    );
    rmSync(dir, { recursive: true, force: true });
    expect(() =>
      measureClientBuild(
        build({ "index.html": `<script type="module" src="/assets/gone.js"></script>` }),
      ),
    ).toThrow("loads a missing file: assets/gone.js");
  });
});

describe("chunkRing", () => {
  it("finds chunks that import each other, however long the way round", () => {
    const manifest = {
      page: { imports: ["parts"] },
      parts: { imports: ["header"] },
      header: { imports: ["index", "parts"] },
      index: {},
    };
    expect(chunkRing(manifest)).toEqual(["parts", "header"]);
  });

  it("passes chunks that share one without a ring", () => {
    const manifest = {
      page: { imports: ["parts", "header"] },
      parts: { imports: ["header"] },
      header: { imports: ["index"] },
      index: {},
    };
    expect(chunkRing(manifest)).toEqual([]);
  });
});

describe("compareWeights and loweredBaseline", () => {
  const file: WeightBaseline = {
    baseline: { firstLoadJsGzip: 1000, cssGzip: 500, lazyJsGzip: 0 },
    budget: { firstLoadJsGzip: 100, cssGzip: 50, lazyJsGzip: 2000 },
  };

  it("passes at exactly the ceiling and fails one byte over, per measure", () => {
    const atCeiling = { firstLoadJsGzip: 1100, cssGzip: 550, lazyJsGzip: 2000 };
    expect(compareWeights(atCeiling, file).map((r) => [r.ceiling, r.ok])).toEqual([
      [1100, true],
      [550, true],
      [2000, true],
    ]);
    const over = { firstLoadJsGzip: 1101, cssGzip: 551, lazyJsGzip: 2001 };
    expect(compareWeights(over, file).map((r) => r.ok)).toEqual([false, false, false]);
  });

  it("only ever lowers a baseline", () => {
    expect(
      loweredBaseline({ firstLoadJsGzip: 900, cssGzip: 700, lazyJsGzip: 10 }, file.baseline),
    ).toEqual({ firstLoadJsGzip: 900, cssGzip: 500, lazyJsGzip: 0 });
  });
});

describe("the committed baseline file", () => {
  const committed = JSON.parse(readFileSync(BASELINE_FILE, "utf8")) as WeightFile;
  const budget = (page: string) => {
    const entry = committed.pages[page];
    return entry ? budgetFor(entry) : undefined;
  };

  it("has one entry for every page, and no other", () => {
    expect(Object.keys(committed.pages).sort()).toEqual([...PAGE_NAMES].sort());
    for (const entry of Object.values(committed.pages)) {
      for (const value of [...Object.values(entry.baseline), ...Object.values(entry.budgetFloor)]) {
        expect(Number.isInteger(value) && value >= 0).toBe(true);
      }
    }
  });

  it("records the plans' budgets: home 25 KB script, 25 KB CSS, 230 KB lazy (ROLLOUT-PLAN section 2)", () => {
    expect(budget("HomePage")).toEqual({
      firstLoadJsGzip: 25_000,
      cssGzip: 25_000,
      lazyJsGzip: 230_000,
    });
  });

  it("gives every page the budget rule, or its floor where that is larger", () => {
    for (const [page, entry] of Object.entries(committed.pages)) {
      const { firstLoadJsGzip: js, cssGzip: css } = entry.baseline;
      const floor = entry.budgetFloor;
      expect([page, budgetFor(entry)]).toEqual([
        page,
        {
          firstLoadJsGzip: Math.max(
            Math.ceil(js / 20 / 1000) * 1000,
            5000,
            floor.firstLoadJsGzip ?? 0,
          ),
          cssGzip: Math.max(Math.ceil(css / 10 / 500) * 500, floor.cssGzip ?? 0),
          lazyJsGzip: floor.lazyJsGzip ?? 0,
        },
      ]);
    }
  });

  it("keeps the plans' CSS and lazy figures, and the first-load floors larger than the rule", () => {
    // First-load script floors only where the hand-set figure is larger than 5% of the baseline:
    // home's plan figure, AreaPage as signed by the coordinator (27 and 28 Nov 2026, raised to
    // 40 KB on 4 Dec 2026 for W5's working sentences in the HomeClose chunk, and back to 32 KB
    // the same day once the marketing build left the workings out) and AI
    // connection's family figure. The preview page went with the page itself (20 Dec 2026). Every page keeps the plans' 25 KB of CSS and its lazy script figure.
    const css = 25_000;
    const floors = {
      HomePage: { firstLoadJsGzip: 25_000, cssGzip: css, lazyJsGzip: 230_000 },
      FeaturesIndexPage: { cssGzip: css, lazyJsGzip: 230_000 },
      AreaPage: { firstLoadJsGzip: 32_000, cssGzip: css, lazyJsGzip: 230_000 },
      AiConnectionPage: { firstLoadJsGzip: 15_000, cssGzip: css, lazyJsGzip: 230_000 },
      PricingPage: { cssGzip: css, lazyJsGzip: 80_000 },
      SecurityPage: { cssGzip: css, lazyJsGzip: 80_000 },
      FiguresPage: { cssGzip: css, lazyJsGzip: 80_000 },
      GroupExpensesPage: { cssGzip: css, lazyJsGzip: 80_000 },
      SelfEmployedPage: { cssGzip: css, lazyJsGzip: 80_000 },
      ForTwoPage: { cssGzip: css, lazyJsGzip: 80_000 },
      HelpPage: { cssGzip: css, lazyJsGzip: 80_000 },
      HelpArticlePage: { cssGzip: css, lazyJsGzip: 80_000 },
      ContactPage: { cssGzip: css, lazyJsGzip: 80_000 },
      NotFoundPage: { cssGzip: css, lazyJsGzip: 80_000 },
      MobileAppPage: { cssGzip: css, lazyJsGzip: 80_000 },
      PrivacyPage: { cssGzip: css, lazyJsGzip: 0 },
      TermsPage: { cssGzip: css, lazyJsGzip: 0 },
      CookiesPage: { cssGzip: css, lazyJsGzip: 0 },
      AccessibilityPage: { cssGzip: css, lazyJsGzip: 0 },
    };
    expect(Object.keys(floors).sort()).toEqual(Object.keys(committed.pages).sort());
    for (const [page, floor] of Object.entries(floors)) {
      expect([page, committed.pages[page]?.budgetFloor]).toEqual([page, floor]);
    }
  });

  it("lowers no page's ceiling below main's before the rule (c20a025ae, 3 Dec 2026)", () => {
    const before = {
      HomePage: 260_243,
      FeaturesIndexPage: 157_714,
      AreaPage: 246_569,
      AiConnectionPage: 232_787,
      PricingPage: 145_122,
      SecurityPage: 153_608,
      ContactPage: 146_463,
      NotFoundPage: 151_395,
      PrivacyPage: 143_859,
      TermsPage: 142_454,
      CookiesPage: 142_728,
      AccessibilityPage: 140_476,
    };
    for (const [page, ceiling] of Object.entries(before)) {
      const entry = committed.pages[page];
      const own = entry ? entry.baseline.firstLoadJsGzip + budgetFor(entry).firstLoadJsGzip : 0;
      expect([page, own >= ceiling]).toEqual([page, true]);
      expect(budget(page)?.cssGzip ?? 0).toBeGreaterThanOrEqual(25_000);
    }
  });

  it("has no entry for the dropped preview page (owner, 20 Dec 2026)", () => {
    expect(committed.pages.PreviewPage).toBeUndefined();
  });

  it("fails a planted 20 KB growth on a page's first-load script and passes a 2 KB one", () => {
    const entry = committed.pages.PricingPage;
    if (!entry) {
      throw new Error("no PricingPage entry");
    }
    const resolved = { baseline: entry.baseline, budget: budgetFor(entry) };
    const grown = (by: number) => ({
      ...entry.baseline,
      firstLoadJsGzip: entry.baseline.firstLoadJsGzip + by,
    });
    expect(compareWeights(grown(20_000), resolved).map((r) => r.ok)).toEqual([false, true, true]);
    expect(compareWeights(grown(2000), resolved).map((r) => r.ok)).toEqual([true, true, true]);
  });
});

describe("percentBudget and budgetFor", () => {
  it("rounds up to the next step, and leaves an exact multiple as it is", () => {
    expect(percentBudget(100_000, 5, 1000)).toBe(5000);
    expect(percentBudget(100_001, 5, 1000)).toBe(6000);
    expect(percentBudget(32_094, 10, 500)).toBe(3500);
    expect(percentBudget(35_000, 10, 500)).toBe(3500);
    expect(percentBudget(35_001, 10, 500)).toBe(4000);
  });

  it("gives first-load script at least 5,000 bytes, and lazy script its floor alone", () => {
    const entry = {
      baseline: { firstLoadJsGzip: 40_000, cssGzip: 60_000, lazyJsGzip: 0 },
      budgetFloor: { lazyJsGzip: 80_000 },
    };
    expect(budgetFor(entry)).toEqual({ firstLoadJsGzip: 5000, cssGzip: 6000, lazyJsGzip: 80_000 });
    expect(budgetFor({ ...entry, budgetFloor: {} }).lazyJsGzip).toBe(0);
  });

  it("passes a page exactly at its ceiling and fails it one byte over", () => {
    const entry = {
      baseline: { firstLoadJsGzip: 145_686, cssGzip: 32_094, lazyJsGzip: 0 },
      budgetFloor: { cssGzip: 25_000, lazyJsGzip: 80_000 },
    };
    const resolved = { baseline: entry.baseline, budget: budgetFor(entry) };
    const at = { firstLoadJsGzip: 153_686, cssGzip: 57_094, lazyJsGzip: 80_000 };
    expect(compareWeights(at, resolved).map((r) => [r.ceiling, r.ok])).toEqual([
      [153_686, true],
      [57_094, true],
      [80_000, true],
    ]);
    const over = { firstLoadJsGzip: 153_687, cssGzip: 57_095, lazyJsGzip: 80_001 };
    expect(compareWeights(over, resolved).map((r) => r.ok)).toEqual([false, false, false]);
  });

  it("fails closed on a missing baseline or a budget that is not a number", () => {
    const missing: Weights = { firstLoadJsGzip: 145_108, cssGzip: 0, lazyJsGzip: 0 };
    Reflect.deleteProperty(missing, "cssGzip");
    const entry = { baseline: missing, budgetFloor: { lazyJsGzip: 80_000 } };
    const measured = { firstLoadJsGzip: 1, cssGzip: 1, lazyJsGzip: 1 };
    const rows = compareWeights(measured, { baseline: missing, budget: budgetFor(entry) });
    expect(rows.map((r) => r.ok)).toEqual([true, false, true]);
    const nan = Number.NaN;
    const broken = {
      baseline: { firstLoadJsGzip: 145_108, cssGzip: 32_005, lazyJsGzip: 0 },
      budget: { firstLoadJsGzip: nan, cssGzip: nan, lazyJsGzip: nan },
    };
    expect(compareWeights(measured, broken).map((r) => r.ok)).toEqual([false, false, false]);
  });
});
