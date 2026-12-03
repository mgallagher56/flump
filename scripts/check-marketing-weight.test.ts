import { afterEach, describe, expect, it } from "bun:test";
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { gzipSync } from "node:zlib";
import { PAGE_NAMES } from "../apps/marketing/src/pageSet";
import {
  BASELINE_FILE,
  chunksEveryPageLoads,
  chunksShared,
  compareWeights,
  ENGINE_MARKER,
  firstLoadAssets,
  hashedNames,
  loweredBaseline,
  measureClientBuild,
  NO_SCENE_PAGES,
  reachableHolding,
  THREE_MARKER,
  withoutHashes,
} from "./check-marketing-weight";
import type { WeightBaseline, WeightFile } from "./check-marketing-weight";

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
        dynamicImports: ["src/pages/HomePage/index.ts", "src/pages/PricingPage/index.ts"],
      },
      "src/pages/HomePage/index.ts": {
        file: "assets/HomePage.js",
        imports: ["_Card.js", "index.html"],
        dynamicImports: ["src/motion/gsap.ts"],
      },
      "src/pages/PricingPage/index.ts": { file: "assets/PricingPage.js", imports: ["_Card.js"] },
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
      "has no src/pages/AreaPage/index.ts",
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
          dynamicImports: ["src/pages/PricingPage/index.ts"],
        },
        "src/pages/PricingPage/index.ts": {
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
        dynamicImports: ["src/pages/HomePage/index.ts", "src/pages/AreaPage/index.ts"],
      },
      "src/pages/HomePage/index.ts": { file: "assets/HomePage.js", imports: ["_Sample.js"] },
      "src/pages/AreaPage/index.ts": { file: "assets/AreaPage.js", imports: ["_Sample.js"] },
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
        dynamicImports: ["src/pages/HomePage/index.ts", "src/pages/PricingPage/index.ts"],
      },
      "src/pages/HomePage/index.ts": { file: "assets/HomePage.js", dynamicImports: ["_scene.js"] },
      "src/pages/PricingPage/index.ts": { file: "assets/PricingPage.js", imports: ["_Orbs.js"] },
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
        dynamicImports: ["src/pages/PreviewPage/index.ts", "src/pages/PricingPage/index.ts"],
      },
      "src/pages/PreviewPage/index.ts": {
        file: "assets/PreviewPage.js",
        imports: ["_Header.js", "_engine.js"],
      },
      "src/pages/PricingPage/index.ts": { file: "assets/PricingPage.js", imports: ["_Header.js"] },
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

const family = (first: number, lazy: number) => ({
  firstLoadJsGzip: first,
  cssGzip: 25_000,
  lazyJsGzip: lazy,
});

describe("the committed baseline file", () => {
  const committed = JSON.parse(readFileSync(BASELINE_FILE, "utf8")) as WeightFile;
  const budget = (page: string) => committed.pages[page]?.budget;

  it("has one entry for every page, and no other", () => {
    expect(Object.keys(committed.pages).sort()).toEqual([...PAGE_NAMES].sort());
    for (const entry of Object.values(committed.pages)) {
      for (const value of [...Object.values(entry.baseline), ...Object.values(entry.budget)]) {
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

  it("records the per-family budgets of OTHER-PAGES-PLAN section 4", () => {
    expect(budget("AiConnectionPage")).toEqual(family(15_000, 230_000));
    // AreaPage only, signed by the coordinator on 27 Nov 2026: its set piece, the home journey's
    // sample, is server-rendered (MK1) and measured +27.3 KB over main.
    // Raised to 32 KB, signed by the coordinator on 28 Nov 2026: 1.2 KB more from splitting the hero
    // so the no-scene pages cannot reach three.js.
    expect(budget("AreaPage")).toEqual(family(32_000, 230_000));
    // Re-set from measurement (MP3), signed by the coordinator on 28 Nov 2026: preview +10.3 KB,
    // security +14.8 KB (its document picture), contact +8.6 KB.
    // Raised for dependency drift (PR 995, below).
    expect(budget("SecurityPage")).toEqual(family(34, 80_000));
    expect(budget("ContactPage")).toEqual(family(13, 80_000));
    // Raised by the coordinator on 1 Dec 2026 (PR 991, the owner's 28 Nov requests: the header's
    // Reduce motion on every page, the card stack close, the sign-in line, glass bubbles), to
    // first-load ceilings of preview 221.5 KB, pricing 175.7 KB, not found 181.9 KB, privacy
    // 174.5 KB, terms 172.6 KB, cookies 173.1 KB and accessibility 170.9 KB.
    // Raised 50 bytes each by the coordinator on 3 Dec 2026 (PR 1014, the London month fix): the
    // Header chunk carries the debt-payoff engine through journeySamples, and main had 1 to 7 bytes
    // of headroom; ceilings preview 221,550, pricing 175,750 and not found 181,950 bytes.
    // Raised by the coordinator on 3 Dec 2026 (PR 1023): +278 bytes measured, of which +294 is the
    // Class 4 annual maximum in the engine chunk the Preview picture builder reaches (its estimated
    // tax due), a tax correctness fix; ceiling measured plus 100 bytes, 221,872.
    expect(budget("PreviewPage")).toEqual(family(13_406, 80_000));
    expect(budget("PricingPage")).toEqual(family(14, 80_000));
    expect(budget("NotFoundPage")).toEqual(family(47, 80_000));
    // Raised by the coordinator on 3 Dec 2026 (PR 1024, app redesign W4: the shared motion hook):
    // ceilings measured plus 100 bytes, privacy 144,342, terms 142,944, cookies 143,236 and
    // accessibility 140,957.
    expect(budget("PrivacyPage")).toEqual(family(221, 0));
    expect(budget("TermsPage")).toEqual(family(212, 0));
    expect(budget("CookiesPage")).toEqual(family(215, 0));
    expect(budget("AccessibilityPage")).toEqual(family(220, 0));
    // Raised for dependency drift (PR 995, the December non-major updates; signed by the
    // coordinator): every page's first-load script grew by 476 to 490 bytes, about 200 of them
    // react-router 7.18.7's redirect target check, to first-load ceilings of features index
    // 188.5 KB, security 184.5 KB and contact 177.2 KB.
    // Raised for the app redesign W1 (PR 1012, 3 Dec 2026, coordinator): the shared Icon, Card and
    // Button props and the data attributes the app's look keys on, no styling (the marketing site
    // does not import IconTile), and the cookies statement 0.3. Measured on top of PR 1014 and
    // rounded up to the next 50 bytes: ceilings preview 221,800, pricing 175,900, not found
    // 182,100, cookies 173,200, contact 177,250, features index 188,550 and accessibility
    // 170,950 bytes.
    // Lowered on 3 Dec 2026: the Header chunk reads the session cookie from
    // @flump/finance-engine/session-presence, so it no longer carries the engine. Where a page now
    // weighs less than its baseline, the baseline is lowered to the measurement; each ceiling is the
    // measurement rounded up to the next 50 bytes: features index 158,350, preview 221,750, pricing
    // 145,700, security 154,200, contact 147,050, not found 151,950, privacy 144,150, terms 172,550,
    // cookies 143,050 and accessibility 140,750 bytes.
    // Lowered on 3 Dec 2026 (PR 1023): Terms reads PROJECTION_NOTICE from
    // @flump/finance-engine/disclaimers, not the package root, so it no longer loads the engine.
    // Baseline 142,732 bytes measured; ceiling rounded up to the next 50 bytes, 142,750.
    // Raised by the coordinator on 3 Dec 2026 (PR 1023, the same value as PR 1022): the shared index
    // chunk's preload list names chunks by content hash, and the engine change renames them; the new
    // names gzip about 9 bytes larger, no code. Ceiling 158,350 to 158,450.
    expect(budget("FeaturesIndexPage")).toEqual(family(113, 230_000));
  });
});
