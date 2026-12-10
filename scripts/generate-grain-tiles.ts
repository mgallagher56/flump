/**
 * The grain tiles (G1, G2; docs/design/app-redesign/PRODUCTION-PLAN.md, W1). The approved prototype
 * drew grain with an SVG turbulence filter that each browser rasterised for itself, slightly
 * differently between engines. Production ships the same noise pre-rendered once, so every browser
 * draws the same speckle and the contrast tests know the worst pixel.
 *
 * For each strength (`material.grain.standard`, `material.grain.figure`) this renders the
 * prototype's filter in Chromium (fractal noise, base frequency 1.1, three octaves, seed 7, grey,
 * alpha through the table `0 0 mid peak`) and stores it as a one-colour tile per theme. Dark is what
 * the prototype's speckle does to the Midnight card: off-white ink, since it only lightens there.
 * Light is the same speckle as black ink, set so each pixel moves the light card as far in
 * lightness (CIE L*) as it moves the dark card. Copying the prototype's own light result is what
 * made light grain hard to see: the noise is a light grey (about 175 to 195 of 255), so over the
 * off-white card it moved each pixel about a third as far as over charcoal (peak 2.7 L* against
 * 7.2). Light is then held under the strongest speckle its contrast floors allow (text and controls
 * on the grain's darkest pixel, the G4 matrix in packages/tokens/src/contrast.ts), so the few
 * strongest dark levels share one light level. The alpha is held to a few levels so each tile
 * stays small.
 *
 *   bun scripts/generate-grain-tiles.ts          # writes the tiles and grain.manifest.json
 *
 * Needs Playwright's Chromium (`cd apps/e2e && bunx playwright install chromium`) and `cwebp`
 * (`brew install webp`). Run it again after changing a grain token; `generate-grain-tiles.test.ts`
 * fails until you do.
 */

import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { PASSING_PAIRS, pairContrast } from "../packages/tokens/src/contrast";
import type { Pair } from "../packages/tokens/src/contrast";
import { colors, semanticTokens } from "../packages/tokens/src/index";
import { light as nativeLight } from "../packages/tokens/src/native.generated";
import { colourReference } from "./lib/colourReference";

export const GRAIN_DIR = resolve(import.meta.dir, "../packages/ui/src/assets/grain");
export const GRAIN_MANIFEST = join(GRAIN_DIR, "grain.manifest.json");
/**
 * The same tiles for the mobile app (E12 M1), whose bundler takes images from its own folder: byte
 * for byte copies of the ones above, written by this script and checked by its test.
 */
export const MOBILE_GRAIN_DIR = resolve(import.meta.dir, "../apps/mobile/assets/grain");
/** Bump when anything below changes what the tiles look like. */
const GRAIN_SCENE_VERSION = 2;
const GRAIN_TILE_PX = 160;
/**
 * The dark tile's alpha is kept in steps of 4 (out of 255), which keeps it under 6 KB. Each light
 * level is worked out from a dark level, so the light tile has as few levels as the dark one.
 */
const GRAIN_ALPHA_STEP = 4;
export const GRAIN_STRENGTHS = ["standard", "figure"] as const;
export const GRAIN_THEMES = ["light", "dark"] as const;
export type GrainStrength = (typeof GRAIN_STRENGTHS)[number];
export type GrainTheme = (typeof GRAIN_THEMES)[number];

interface ThemeValue {
  readonly base: string;
  readonly _dark: string;
}

/**
 * The prototype's noise, its alpha table `0 0 mid peak` (prototype-textures/grain-soft.svg and
 * grain-faint.svg at commit 08bdad7c5). The tokens hold the result, not these.
 */
const PROTOTYPE_NOISE: Record<GrainStrength, { mid: number; peak: number }> = {
  standard: { mid: 0.05, peak: 0.11 },
  figure: { mid: 0.03, peak: 0.065 },
};

/** The one ink per theme: black speckle in light, the off-white mint.950 in dark. */
const GRAIN_INK: Record<GrainTheme, readonly [number, number, number]> = {
  light: [0, 0, 0],
  dark: [248, 252, 250],
};

/** The inputs that decide the tiles, hashed into the manifest so a change is noticed. */
function grainInputs() {
  return {
    version: GRAIN_SCENE_VERSION,
    tile: GRAIN_TILE_PX,
    step: GRAIN_ALPHA_STEP,
    noise: PROTOTYPE_NOISE,
    ink: GRAIN_INK,
    card: semanticTokens.colors.surface.card.value,
    ceiling: Object.fromEntries(GRAIN_STRENGTHS.map((s) => [s, lightGrainCeiling(s)])),
  };
}

export const grainInputHash = () =>
  createHash("sha256").update(JSON.stringify(grainInputs())).digest("hex");

export const grainFileName = (strength: GrainStrength, theme: GrainTheme) =>
  `grain-${strength}-${theme}.webp`;

/** The mobile tiles that are missing or differ from the generated ones; empty when in step. */
export function mobileGrainDrift(): Array<string> {
  const drift: Array<string> = [];
  for (const strength of GRAIN_STRENGTHS) {
    for (const theme of GRAIN_THEMES) {
      const name = grainFileName(strength, theme);
      const source = readFileSync(join(GRAIN_DIR, name));
      let copy: Buffer | null = null;
      try {
        copy = readFileSync(join(MOBILE_GRAIN_DIR, name));
      } catch {
        // Missing: reported below.
      }
      if (!copy || !copy.equals(source)) {
        drift.push(name);
      }
    }
  }
  return drift;
}

/** Writes the mobile copies of every tile; returns the names it had to change. */
function syncMobileGrainTiles(): Array<string> {
  const changed = mobileGrainDrift();
  for (const name of changed) {
    writeFileSync(join(MOBILE_GRAIN_DIR, name), readFileSync(join(GRAIN_DIR, name)));
  }
  return changed;
}

/** Resolves a token reference such as `{colors.mint.950}` to its stored colour. */
const resolveColour = (value: string): string => {
  const ref = colourReference(value);
  if (!ref) {
    return value;
  }
  let node: unknown = colors;
  for (const part of ref.split(".")) {
    node = (node as Record<string, unknown>)[part];
  }
  return resolveColour((node as { value: string }).value);
};
const channelsOf = (value: string) => {
  const n = Number.parseInt(resolveColour(value).slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255] as const;
};

type Rgb = readonly [number, number, number];

const linear = (channel: number) => {
  const c = channel / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
};

/** CIE L* (0 to 100) of an sRGB colour: how light it looks. */
export const lightnessOf = ([r, g, b]: Rgb): number => {
  const y = 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);
  return y > 216 / 24_389 ? 116 * Math.cbrt(y) - 16 : (24_389 / 27) * y;
};

/** `ground` with `ink` laid over it at `alpha`, as the browser blends it (in sRGB). */
export const over = (ground: Rgb, ink: Rgb, alpha: number): Rgb => [
  ground[0] + alpha * (ink[0] - ground[0]),
  ground[1] + alpha * (ink[1] - ground[1]),
  ground[2] + alpha * (ink[2] - ground[2]),
];

/** The alpha of `ink` over `ground` that moves its lightness by `delta` L* (bisection). */
const alphaForLightnessShift = (ground: Rgb, ink: Rgb, delta: number): number => {
  if (delta <= 0) {
    return 0;
  }
  const start = lightnessOf(ground);
  let low = 0;
  let high = 1;
  for (let i = 0; i < 30; i += 1) {
    const midAlpha = (low + high) / 2;
    if (Math.abs(lightnessOf(over(ground, ink, midAlpha)) - start) < delta) {
      low = midAlpha;
    } else {
      high = midAlpha;
    }
  }
  return (low + high) / 2;
};

const mentions = (pair: Pair, path: string): boolean => {
  const layers =
    pair.under === undefined ? [] : typeof pair.under === "string" ? [pair.under] : pair.under;
  return (
    pair.fg === path ||
    pair.bg === path ||
    pair.veil?.path === path ||
    layers.some((layer) => (typeof layer === "string" ? layer : layer.path) === path)
  );
};

/**
 * The strongest light speckle (alpha level, 0 to 255) that keeps every light contrast floor in the
 * G4 matrix that draws this grain: text and controls over the grain's darkest pixel. Each level
 * must pass both as the tile draws it (level / 255) and as the token stores it (to three places),
 * so rounding either way cannot slip under a floor.
 */
export function lightGrainCeiling(strength: GrainStrength): number {
  const path = `material.grain.${strength}`;
  const pairs = PASSING_PAIRS.filter(
    (pair) => pair.themes.includes("light") && mentions(pair, path),
  );
  const colours: Readonly<Record<string, string | undefined>> = nativeLight.colors;
  const passesAt = (alpha: string) => {
    const ink = `rgba(0, 0, 0, ${alpha})`;
    const resolve = (name: string) => {
      if (name === path) {
        return ink;
      }
      const value = colours[name.replace(/\.DEFAULT$/, "")];
      if (value === undefined) {
        throw new Error(`No native colour for ${name}`);
      }
      return value;
    };
    return pairs.every((pair) => pairContrast(pair, "light", resolve) >= pair.min);
  };
  const passes = (level: number) =>
    passesAt(String(level / 255)) && passesAt((level / 255).toFixed(3));
  let level = 0;
  while (level < 255 && passes(level + 1)) {
    level += 1;
  }
  return level;
}

/**
 * Each pixel's ink alpha level (0 to 255) per theme, from the prototype's noise (RGBA bytes). Dark
 * keeps what the prototype's speckle does to the Midnight card, card + a * (grey - card), as
 * off-white ink in steps of GRAIN_ALPHA_STEP. Light mirrors it: black ink that darkens the light
 * card by the same L* that the dark level lightens the dark card by, so the speckle reads as
 * strongly on either card, up to `lightCeiling` (lightGrainCeiling).
 */
export function grainTileAlphas(
  noise: ReadonlyArray<number>,
  lightCard: Rgb,
  darkCard: Rgb,
  lightCeiling: number,
): Record<GrainTheme, Array<number>> {
  const light: Array<number> = [];
  const dark: Array<number> = [];
  const darkInk = GRAIN_INK.dark;
  const darkStart = lightnessOf(darkCard);
  const lightLevelOf = new Map<number, number>();
  for (let i = 0; i < noise.length; i += 4) {
    const a = (noise[i + 3] ?? 0) / 255;
    const grey = noise[i] ?? 0;
    const shifted = darkCard[0] + a * (grey - darkCard[0]);
    const alpha = Math.max(0, (shifted - darkCard[0]) / (darkInk[0] - darkCard[0]));
    const level = Math.round((alpha * 255) / GRAIN_ALPHA_STEP) * GRAIN_ALPHA_STEP;
    dark.push(level);
    let lightLevel = lightLevelOf.get(level);
    if (lightLevel === undefined) {
      const delta = lightnessOf(over(darkCard, darkInk, level / 255)) - darkStart;
      lightLevel = Math.min(
        lightCeiling,
        Math.round(alphaForLightnessShift(lightCard, GRAIN_INK.light, delta) * 255),
      );
      lightLevelOf.set(level, lightLevel);
    }
    light.push(lightLevel);
  }
  return { light, dark };
}

/** The little of Playwright this script uses, typed here as Playwright is not a root dependency. */
interface ChromiumLike {
  launch(): Promise<{
    newPage(options: { viewport: { width: number; height: number } }): Promise<{
      setContent(html: string): Promise<void>;
      screenshot(options: {
        omitBackground: boolean;
        clip: { x: number; y: number; width: number; height: number };
      }): Promise<Buffer>;
      evaluate<A, R>(fn: (arg: A) => R | Promise<R>, arg: A): Promise<R>;
    }>;
    close(): Promise<void>;
  }>;
}

async function main() {
  // Playwright is apps/web's dev dependency (Storybook tests), not the root's.
  const webRequire = createRequire(resolve(import.meta.dir, "../apps/web/package.json"));
  const { chromium } = webRequire("playwright") as { chromium: ChromiumLike };
  const scratch = mkdtempSync(join(tmpdir(), "flump-grain-"));
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: GRAIN_TILE_PX, height: GRAIN_TILE_PX } });
  const maxAlpha: Record<string, number> = {};
  const card = semanticTokens.colors.surface.card.value as unknown as ThemeValue;
  const lightCard = channelsOf(card.base);
  const darkCard = channelsOf(card._dark);
  for (const strength of GRAIN_STRENGTHS) {
    const { peak, mid } = PROTOTYPE_NOISE[strength];
    const size = GRAIN_TILE_PX;
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}"><filter id="g" x="0" y="0"><feTurbulence type="fractalNoise" baseFrequency="1.1" numOctaves="3" stitchTiles="stitch" seed="7"/><feColorMatrix type="saturate" values="0"/><feComponentTransfer><feFuncA type="table" tableValues="0 0 ${mid} ${peak}"/></feComponentTransfer></filter><rect width="100%" height="100%" filter="url(#g)"/></svg>`;
    await page.setContent(`<html><body style="margin:0">${svg}</body></html>`);
    const shot = await page.screenshot({
      omitBackground: true,
      clip: { x: 0, y: 0, width: size, height: size },
    });
    const noise = await page.evaluate(
      async ({ b64, size }) => {
        const img = new Image();
        img.src = `data:image/png;base64,${b64}`;
        await img.decode();
        const c = document.createElement("canvas");
        c.width = size;
        c.height = size;
        const ctx = c.getContext("2d");
        if (!ctx) {
          throw new Error("no canvas");
        }
        ctx.drawImage(img, 0, 0);
        return Array.from(ctx.getImageData(0, 0, size, size).data);
      },
      { b64: shot.toString("base64"), size },
    );
    const tiles = grainTileAlphas(noise, lightCard, darkCard, lightGrainCeiling(strength));
    for (const theme of GRAIN_THEMES) {
      const levels = tiles[theme];
      maxAlpha[`${strength}-${theme}`] = Math.max(...levels);
      const png = await page.evaluate(
        ({ levels, size, ink }) => {
          const c = document.createElement("canvas");
          c.width = size;
          c.height = size;
          const ctx = c.getContext("2d");
          if (!ctx) {
            throw new Error("no canvas");
          }
          const out = ctx.createImageData(size, size);
          levels.forEach((level, p) => {
            out.data[p * 4] = ink[0] ?? 0;
            out.data[p * 4 + 1] = ink[1] ?? 0;
            out.data[p * 4 + 2] = ink[2] ?? 0;
            out.data[p * 4 + 3] = level;
          });
          ctx.putImageData(out, 0, 0);
          return c.toDataURL("image/png").split(",")[1] ?? "";
        },
        { levels, size, ink: [...GRAIN_INK[theme]] },
      );
      const pngPath = join(scratch, `${strength}-${theme}.png`);
      writeFileSync(pngPath, Buffer.from(png, "base64"));
      execFileSync("cwebp", [
        "-quiet",
        "-lossless",
        "-z",
        "9",
        "-exact",
        pngPath,
        "-o",
        join(GRAIN_DIR, grainFileName(strength, theme)),
      ]);
    }
  }
  await browser.close();
  writeFileSync(
    GRAIN_MANIFEST,
    `${JSON.stringify(
      { inputs: grainInputHash(), maxAlpha, generatedBy: "scripts/generate-grain-tiles.ts" },
      null,
      2,
    )}\n`,
  );
  for (const name of syncMobileGrainTiles()) {
    console.log(`apps/mobile/assets/grain/${name}: written`);
  }
  for (const strength of GRAIN_STRENGTHS) {
    for (const theme of GRAIN_THEMES) {
      const bytes = readFileSync(join(GRAIN_DIR, grainFileName(strength, theme))).length;
      console.log(`${grainFileName(strength, theme)}: ${bytes} bytes`);
    }
  }
}

if (import.meta.main) {
  await main();
}
