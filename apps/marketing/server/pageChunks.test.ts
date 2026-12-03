// @vitest-environment node
import { describe, expect, it } from "vite-plus/test";
import {
  entryKey,
  fontPreloadLinks,
  pageFiles,
  pageLazyFiles,
  pagePreloadLinks,
  staticClosure,
} from "./pageChunks";
import type { BuildManifest, ManifestChunk } from "./pageChunks";

// A small build as Vite's manifest describes it: the entry loads every page by dynamic import;
// home and pricing share a card chunk; home loads GSAP later, and GSAP shares the card chunk too.
const MANIFEST: BuildManifest = {
  "index.html": {
    file: "assets/index.js",
    isEntry: true,
    imports: ["_react.js"],
    dynamicImports: ["src/pages/HomePage/index.ts", "src/pages/PricingPage/index.ts"],
  },
  "_react.js": { file: "assets/react.js" },
  "src/pages/HomePage/index.ts": {
    file: "assets/HomePage.js",
    imports: ["index.html", "_Card.js"],
    dynamicImports: ["src/motion/gsapKit.ts"],
  },
  "src/pages/PricingPage/index.ts": { file: "assets/PricingPage.js", imports: ["_Card.js"] },
  "_Card.js": { file: "assets/Card.js", imports: ["_react.js"] },
  "src/motion/gsapKit.ts": { file: "assets/gsapKit.js", imports: ["_Card.js", "_gsap.js"] },
  "_gsap.js": { file: "assets/gsap.js" },
};

describe("pageChunks", () => {
  it("finds the one entry", () => {
    expect(entryKey(MANIFEST)).toBe("index.html");
  });

  it("lists a chunk's static imports before the chunk, each once", () => {
    expect(staticClosure(MANIFEST, "_Card.js")).toEqual(["assets/react.js", "assets/Card.js"]);
  });

  it("gives a page its own files, less what the entry already loads", () => {
    expect(pageFiles(MANIFEST, "src/pages/HomePage/index.ts")).toEqual([
      "assets/Card.js",
      "assets/HomePage.js",
    ]);
  });

  it("counts as lazy only what the page imports later, never another page's chunk", () => {
    expect(pageLazyFiles(MANIFEST, "src/pages/HomePage/index.ts")).toEqual([
      "assets/gsap.js",
      "assets/gsapKit.js",
    ]);
    expect(pageLazyFiles(MANIFEST, "src/pages/PricingPage/index.ts")).toEqual([]);
  });

  it("preloads a page's own scripts, and nothing for a page the build does not know", () => {
    expect(pagePreloadLinks(MANIFEST, "src/pages/PricingPage/index.ts")).toBe(
      '<link rel="modulepreload" crossorigin href="/assets/Card.js"><link rel="modulepreload" crossorigin href="/assets/PricingPage.js">',
    );
    expect(pagePreloadLinks(MANIFEST, "src/pages/Missing/index.ts")).toBe("");
  });

  it("preloads the entry's Latin Inter and Plus Jakarta Sans files, and no other subset", () => {
    const manifest: BuildManifest = {
      ...MANIFEST,
      "index.html": {
        ...(MANIFEST["index.html"] as ManifestChunk),
        assets: [
          "assets/inter-cyrillic-wght-normal-Dq.woff2",
          "assets/inter-latin-ext-wght-normal-DO.woff2",
          "assets/inter-latin-wght-normal-Dx4k.woff2",
          "assets/plus-jakarta-sans-latin-ext-wght-normal-Dm.woff2",
          "assets/plus-jakarta-sans-latin-wght-normal-eX_d.woff2",
        ],
      },
    };
    expect(fontPreloadLinks(manifest)).toBe(
      '<link rel="preload" as="font" type="font/woff2" crossorigin href="/assets/inter-latin-wght-normal-Dx4k.woff2">' +
        '<link rel="preload" as="font" type="font/woff2" crossorigin href="/assets/plus-jakarta-sans-latin-wght-normal-eX_d.woff2">',
    );
  });

  it("refuses a build that lost either Latin font file, rather than preloading nothing", () => {
    expect(() => fontPreloadLinks(MANIFEST)).toThrow(
      "The build manifest has no Latin font file for inter, plus-jakarta-sans",
    );
  });

  it("refuses a manifest that names a chunk it does not hold", () => {
    expect(() => staticClosure({ a: { file: "a.js", imports: ["gone"] } }, "a")).toThrow(
      "The build manifest has no chunk gone",
    );
  });
});

describe("pageLazyFiles with assets", () => {
  it("counts a lazy chunk's stylesheet and images, not the first-load ones", () => {
    const manifest: BuildManifest = {
      ...MANIFEST,
      // The entry links the site's stylesheet and its font; a lazy chunk that shares them does
      // not load them again.
      "index.html": {
        ...(MANIFEST["index.html"] as ManifestChunk),
        css: ["assets/index.css"],
        assets: ["assets/inter.woff2"],
      },
      "_gsap.js": { file: "assets/gsap.js", imports: ["index.html"], css: ["assets/index.css"] },
      "src/motion/gsapKit.ts": {
        file: "assets/gsapKit.js",
        imports: ["_Card.js", "_gsap.js"],
        css: ["assets/scene.css"],
        assets: ["assets/env.png"],
      },
    };
    expect(pageLazyFiles(manifest, "src/pages/HomePage/index.ts")).toEqual([
      "assets/gsap.js",
      "assets/gsapKit.js",
      "assets/scene.css",
      "assets/env.png",
    ]);
  });
});
