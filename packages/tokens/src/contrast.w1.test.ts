// @vitest-environment node
import { describe, expect, it } from "vite-plus/test";
import { KNOWN_FAILURES, PASSING_PAIRS, pairContrast } from "./contrast.js";
import type { Pair, Theme } from "./contrast.js";
import { MAIN_PAIR_RATIOS } from "./contrast.main.fixture.js";
import { W1_PAIR_RATIOS } from "./contrast.w1.fixture.js";
import { dark, light } from "./native.generated.js";

// Guard regression (app redesign W2): widening Pair.under from one surface to a bottom-up layer
// stack changed pairContrast's resolver. Every pair that existed on W1 (4682cf4bf) must still be in
// the matrix and give exactly the ratio it gave then. The fixture was captured by running W1's own
// resolver; see contrast.w1.fixture.ts. Colours come from the generated native theme, which
// native.test.ts keeps byte for byte in step with the authored tokens. The same holds for every
// pair on main after W1 merged (7b4e02c5c), including the veiled pairs: see contrast.main.fixture.ts.

const themes = { light, dark };
const nativeColor = (path: string, theme: Theme): string => {
  // Read through a string-keyed view: a token path that is not a native colour gives undefined.
  const colors: Readonly<Record<string, string | undefined>> = themes[theme].colors;
  const value = colors[path.replace(/\.DEFAULT$/, "")];
  if (value === undefined) {
    throw new Error(`No native colour for ${path}`);
  }
  return value;
};

const current: Array<Pair> = [...PASSING_PAIRS, ...KNOWN_FAILURES.map((row) => row.pair)];

describe("contrast pairs from W1 after the layer-stack change", () => {
  it("captured every W1 pair", () => {
    expect(W1_PAIR_RATIOS).toHaveLength(494);
  });

  it.each(W1_PAIR_RATIOS)("%s on %s over %s (%s) keeps ratio %s", (fg, bg, under, theme, ratio) => {
    const pair = current.find(
      (p) =>
        p.fg === fg &&
        p.bg === bg &&
        (p.under ?? "surface.card") === under &&
        p.themes.includes(theme),
    );
    if (pair === undefined) {
      throw new Error("the W1 pair is no longer in the matrix");
    }
    // Exact: the same doubles go through the same arithmetic for a single-layer under, so any
    // difference at all means the resolver changed what a W1 pair composites over.
    expect(pairContrast(pair, theme, nativeColor)).toBe(ratio);
  });
});

const veilKey = (pair: Pair): string | null =>
  pair.veil ? `${pair.veil.path}@${pair.veil.alpha}` : null;

describe("contrast pairs from main after the layer-stack change", () => {
  it("captured every pair on main", () => {
    expect(MAIN_PAIR_RATIOS).toHaveLength(503);
  });

  it.each(MAIN_PAIR_RATIOS)(
    "%s on %s over %s (veil %s, %s) keeps ratio %s",
    (fg, bg, under, veil, theme, ratio) => {
      const pair = current.find(
        (p) =>
          p.fg === fg &&
          p.bg === bg &&
          (p.under ?? "surface.card") === under &&
          veilKey(p) === veil &&
          p.themes.includes(theme),
      );
      if (pair === undefined) {
        throw new Error("the pair from main is no longer in the matrix");
      }
      expect(pairContrast(pair, theme, nativeColor)).toBe(ratio);
    },
  );
});
