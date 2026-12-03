import { describe, expect, test } from "bun:test";
import { readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { semanticTokens } from "../packages/tokens/src/index";
import {
  GRAIN_DIR,
  GRAIN_MANIFEST,
  GRAIN_STRENGTHS,
  GRAIN_THEMES,
  grainFileName,
  grainInputHash,
} from "./generate-grain-tiles";

/*
 * The checked-in grain tiles match their generator, stay within the W1 limits (at most 6 KB each,
 * PRODUCTION-PLAN W1) and agree with the grain tokens the contrast tests read.
 */

const manifest = JSON.parse(readFileSync(GRAIN_MANIFEST, "utf8")) as {
  inputs: string;
  maxAlpha: Record<string, number>;
};

const tokenAlpha = (strength: string, theme: string) => {
  const value = (
    semanticTokens.colors.material.grain as unknown as Record<
      string,
      { value: { base: string; _dark: string } }
    >
  )[strength]?.value;
  const colour = theme === "light" ? value?.base : value?._dark;
  const alpha = /,\s*([\d.]+)\)$/.exec(colour ?? "")?.[1];
  return Number(alpha);
};

describe("grain tiles", () => {
  test("were generated from the current inputs (run bun scripts/generate-grain-tiles.ts)", () => {
    expect(manifest.inputs).toBe(grainInputHash());
  });

  for (const strength of GRAIN_STRENGTHS) {
    for (const theme of GRAIN_THEMES) {
      const file = join(GRAIN_DIR, grainFileName(strength, theme));

      test(`${strength} ${theme} is a lossless WebP with alpha, at most 6 KB`, () => {
        const bytes = readFileSync(file);
        expect(bytes.subarray(0, 4).toString("ascii")).toBe("RIFF");
        expect(bytes.subarray(8, 12).toString("ascii")).toBe("WEBP");
        // VP8L is the lossless format; it always carries an alpha channel.
        expect(bytes.subarray(12, 16).toString("ascii")).toBe("VP8L");
        expect(statSync(file).size).toBeLessThanOrEqual(6144);
      });

      test(`material.grain.${strength} in ${theme} is the tile's strongest speckle`, () => {
        const max = manifest.maxAlpha[`${strength}-${theme}`];
        expect(max).toBeGreaterThan(0);
        // The token is stored to three places: within half a level of the tile's own maximum.
        expect(Math.abs(tokenAlpha(strength, theme) * 255 - (max ?? 0))).toBeLessThanOrEqual(0.5);
      });
    }
  }

  test("the figure tile is fainter than the standard tile in both themes", () => {
    for (const theme of GRAIN_THEMES) {
      expect(tokenAlpha("figure", theme)).toBeLessThan(tokenAlpha("standard", theme));
    }
  });
});
