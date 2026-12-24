import { describe, expect, test } from "bun:test";
import { existsSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import {
  APP_ORB_TONES,
  LARGE_ORBS,
  ORB_DIR,
  ORB_MANIFEST,
  ORB_SIZE,
  ORB_THEMES,
  ORB_TOTAL_LIMIT_BYTES,
  orbFileName,
  orbInputHash,
  orbInputs,
  readWebpInfo,
} from "../apps/marketing/scripts/generate-app-orbs";

const REGENERATE =
  "run `bun apps/marketing/scripts/generate-app-orbs.ts` and commit the images and manifest";

describe("the app's orb images", () => {
  test("name a regenerate command whose script exists, run from the repo root", () => {
    const script = /`bun ([^`]+)`/.exec(REGENERATE)?.[1] ?? "";
    expect(existsSync(join(import.meta.dir, "..", script))).toBe(true);
  });

  test("were drawn from the current orb and canvas tokens and scene version", () => {
    const manifest = JSON.parse(readFileSync(ORB_MANIFEST, "utf8")) as { inputHash: string };
    const now = orbInputHash(orbInputs());
    if (manifest.inputHash !== now) {
      throw new Error(`The orb images are older than the orb tokens or the scene: ${REGENERATE}`);
    }
    expect(manifest.inputHash).toBe(now);
  });

  test("read the tone and canvas tokens for each theme", () => {
    const inputs = orbInputs();
    // Values from packages/tokens: orb.skyTeal.shade, orb.violetRose.core, surface.canvas.
    expect(inputs.tones.teal).toEqual({ light: "#0b6b5d", dark: "#6fd0ba" });
    expect(inputs.tones.violet).toEqual({ light: "#7e67a8", dark: "#a98fe0" });
    expect(inputs.canvas).toEqual({ light: "#eef6f3", dark: "#14171c" });
  });

  test("the input hash changes when any one input changes", () => {
    const inputs = orbInputs();
    const base = orbInputHash(inputs);
    expect(orbInputHash({ ...inputs, sceneVersion: inputs.sceneVersion + 1 })).not.toBe(base);
    expect(orbInputHash({ ...inputs, canvas: { ...inputs.canvas, dark: "#14171d" } })).not.toBe(
      base,
    );
    expect(
      orbInputHash({
        ...inputs,
        tones: { ...inputs.tones, rose: { ...inputs.tones.rose, light: "#b03f6b" } },
      }),
    ).not.toBe(base);
  });

  test("are eight 256px WebPs with alpha, at most 25 KB together", () => {
    let total = 0;
    const names: Array<string> = [];
    for (const theme of ORB_THEMES) {
      for (const tone of APP_ORB_TONES) {
        const file = join(ORB_DIR, orbFileName(tone, theme));
        if (!existsSync(file)) {
          throw new Error(`Missing ${file}: ${REGENERATE}`);
        }
        expect(readWebpInfo(readFileSync(file))).toEqual({
          width: ORB_SIZE,
          height: ORB_SIZE,
          alpha: true,
        });
        total += statSync(file).size;
        names.push(orbFileName(tone, theme));
      }
    }
    expect(names).toHaveLength(8);
    expect(total).toBeLessThanOrEqual(ORB_TOTAL_LIMIT_BYTES);
  });
});

const riff = (chunk: string, body: Array<number>) =>
  new Uint8Array([
    ...Buffer.from("RIFF"),
    0,
    0,
    0,
    0,
    ...Buffer.from("WEBP"),
    ...Buffer.from(chunk),
    ...body,
    ...new Array(30).fill(0),
  ]);

describe("readWebpInfo", () => {
  test("reads a VP8X header's size and alpha flag", () => {
    // Flags 0x10 (alpha), reserved 3 bytes, width - 1 = 255, height - 1 = 127 (24-bit little endian).
    const head = [18, 0, 0, 0, 0x10, 0, 0, 0, 255, 0, 0, 127, 0, 0];
    expect(readWebpInfo(riff("VP8X", head))).toEqual({ width: 256, height: 128, alpha: true });
    head[4] = 0x08; // animation only, no alpha
    expect(readWebpInfo(riff("VP8X", head))).toEqual({ width: 256, height: 128, alpha: false });
  });

  test("a plain lossy VP8 has no alpha, and other bytes are not a WebP", () => {
    // Chunk size 4 bytes, frame tag 3 bytes, start code 9d 01 2a, width 300, height 200.
    const vp8 = [0, 0, 0, 0, 0, 0, 0, 0x9d, 0x01, 0x2a, 44, 1, 200, 0];
    expect(readWebpInfo(riff("VP8 ", vp8))).toEqual({ width: 300, height: 200, alpha: false });
    expect(readWebpInfo(new Uint8Array(40))).toBeNull();
    expect(readWebpInfo(riff("ABCD", []))).toBeNull();
  });

  test("have a larger set for the phone's intro, drawn from the same inputs, within its limit", () => {
    const large = `${REGENERATE.replace(".ts`", ".ts large`")}`;
    const manifest = readFileSync(join(LARGE_ORBS.dir, "manifest.json"), "utf8");
    if (!manifest.includes(`"inputHash": "${orbInputHash(orbInputs())}"`)) {
      throw new Error(
        `The phone's larger orbs are older than the orb tokens or the scene: ${large}`,
      );
    }
    let total = 0;
    for (const theme of ORB_THEMES) {
      for (const tone of LARGE_ORBS.tones) {
        const bytes = readFileSync(join(LARGE_ORBS.dir, orbFileName(tone, theme)));
        expect(readWebpInfo(bytes)).toEqual({
          width: LARGE_ORBS.size,
          height: LARGE_ORBS.size,
          alpha: true,
        });
        total += bytes.length;
      }
    }
    expect(total).toBeLessThanOrEqual(LARGE_ORBS.limitBytes);
  });
});
