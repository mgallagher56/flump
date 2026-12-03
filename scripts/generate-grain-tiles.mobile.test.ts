import { describe, expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import {
  GRAIN_DIR,
  GRAIN_STRENGTHS,
  GRAIN_THEMES,
  grainFileName,
  MOBILE_GRAIN_DIR,
  mobileGrainDrift,
} from "./generate-grain-tiles";

/*
 * The mobile app's grain tiles (E12 M1) are the generator's own, byte for byte: one source of truth
 * for the look, no second set to drift. The generator writes them; this proves they are in step.
 */

const names = GRAIN_STRENGTHS.flatMap((strength) =>
  GRAIN_THEMES.map((theme) => grainFileName(strength, theme)),
);

describe("mobile grain tiles", () => {
  test.each(names)("%s is byte-identical to the generated tile", (name) => {
    const mobile = readFileSync(join(MOBILE_GRAIN_DIR, name));
    const source = readFileSync(join(GRAIN_DIR, name));
    expect(mobile.length).toBe(source.length);
    expect(mobile.equals(source)).toBe(true);
  });

  test("the mobile folder holds exactly the four tiles, nothing else", () => {
    expect(readdirSync(MOBILE_GRAIN_DIR).sort()).toEqual([...names].sort());
  });

  // Read-only: syncMobileGrainTiles would write, so a test calling it could repair the drift it
  // should report. mobileGrainDrift is exactly what a sync would change.
  test("a sync would change nothing (run bun scripts/generate-grain-tiles.ts if this fails)", () => {
    expect(mobileGrainDrift()).toEqual([]);
  });
});
