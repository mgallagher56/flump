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
  grainTileAlphas,
  lightGrainCeiling,
  lightnessOf,
  over,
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

describe("light grain strength", () => {
  test("lightnessOf gives CIE L*: white 100, black 0, #777777 about 50", () => {
    // #777777: 119/255 = 0.4667, linear ((0.4667+0.055)/1.055)^2.4 = 0.1845, L* = 116 * 0.1845^(1/3) - 16 = 50.03.
    expect(lightnessOf([255, 255, 255])).toBeCloseTo(100, 5);
    expect(lightnessOf([0, 0, 0])).toBe(0);
    expect(lightnessOf([119, 119, 119])).toBeCloseTo(50.03, 2);
  });

  test("over blends ink into the ground in sRGB", () => {
    // 200 + 0.25 * (0 - 200) = 150; 100 + 0.25 * (200 - 100) = 125.
    expect(over([200, 100, 0], [0, 200, 0], 0.25)).toEqual([150, 125, 0]);
  });

  test("each light level moves the light card as far in L* as its dark level moves the dark card", () => {
    const light: [number, number, number] = [248, 252, 250];
    const dark: [number, number, number] = [29, 33, 40];
    // One pixel at the prototype's strongest standard alpha (0.11 of 255 is 28) with a light grey
    // of 190, and one transparent pixel.
    const { light: lightLevels, dark: darkLevels } = grainTileAlphas(
      [190, 190, 190, 28, 0, 0, 0, 0],
      light,
      dark,
      255,
    );
    expect(darkLevels[1]).toBe(0);
    expect(lightLevels[1]).toBe(0);
    const darkShift =
      lightnessOf(over(dark, [248, 252, 250], (darkLevels[0] ?? 0) / 255)) - lightnessOf(dark);
    const lightShift =
      lightnessOf(light) - lightnessOf(over(light, [0, 0, 0], (lightLevels[0] ?? 0) / 255));
    expect(darkShift).toBeGreaterThan(1);
    // Within one 8-bit level of ink (about 0.4 L* on the light card).
    expect(Math.abs(lightShift - darkShift)).toBeLessThan(0.4);
  });

  test("the light ceiling caps every light level", () => {
    const { light } = grainTileAlphas([190, 190, 190, 28], [248, 252, 250], [29, 33, 40], 3);
    expect(light[0]).toBe(3);
  });

  test("the light tiles stop at the strongest level the contrast floors allow", () => {
    for (const strength of GRAIN_STRENGTHS) {
      const ceiling = lightGrainCeiling(strength);
      expect(ceiling).toBeGreaterThan(0);
      expect(manifest.maxAlpha[`${strength}-light`]).toBeLessThanOrEqual(ceiling);
    }
  });
});
