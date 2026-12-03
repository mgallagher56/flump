/**
 * The grain tiles (G1, G2; docs/design/app-redesign/PRODUCTION-PLAN.md, W1). The approved prototype
 * drew grain with an SVG turbulence filter that each browser rasterised for itself, slightly
 * differently between engines. Production ships the same noise pre-rendered once, so every browser
 * draws the same speckle and the contrast tests know the worst pixel.
 *
 * For each strength (`material.grain.standard`, `material.grain.figure`) and theme, this renders the
 * prototype's filter in Chromium (fractal noise, base frequency 1.1, three octaves, seed 7, grey,
 * alpha through the table `0 0 mid peak`), works out what it does to the theme's card colour, and
 * stores that as a one-colour tile: black speckle in light (the noise only darkens there), off-white
 * in dark (it only lightens there). The alpha is held to a few levels so each tile stays small.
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
import { colors, semanticTokens } from "../packages/tokens/src/index";
import { colourReference } from "./lib/colourReference";

export const GRAIN_DIR = resolve(import.meta.dir, "../packages/ui/src/assets/grain");
export const GRAIN_MANIFEST = join(GRAIN_DIR, "grain.manifest.json");
/**
 * The same tiles for the mobile app (E12 M1), whose bundler takes images from its own folder: byte
 * for byte copies of the ones above, written by this script and checked by its test.
 */
export const MOBILE_GRAIN_DIR = resolve(import.meta.dir, "../apps/mobile/assets/grain");
/** Bump when anything below changes what the tiles look like. */
const GRAIN_SCENE_VERSION = 1;
const GRAIN_TILE_PX = 160;
/**
 * Alpha steps kept per tile (out of 255). Light speckle is faint (8 at most), so its levels are
 * kept in steps of 2; dark speckle is stronger and steps of 4 keep each tile under 6 KB.
 */
const GRAIN_ALPHA_STEP = { light: 2, dark: 4 } as const;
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
  for (const strength of GRAIN_STRENGTHS) {
    for (const theme of GRAIN_THEMES) {
      const key = theme === "light" ? "base" : "_dark";
      const { peak, mid } = PROTOTYPE_NOISE[strength];
      const [cardRed] = channelsOf(card[key]);
      const size = GRAIN_TILE_PX;
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}"><filter id="g" x="0" y="0"><feTurbulence type="fractalNoise" baseFrequency="1.1" numOctaves="3" stitchTiles="stitch" seed="7"/><feColorMatrix type="saturate" values="0"/><feComponentTransfer><feFuncA type="table" tableValues="0 0 ${mid} ${peak}"/></feComponentTransfer></filter><rect width="100%" height="100%" filter="url(#g)"/></svg>`;
      await page.setContent(`<html><body style="margin:0">${svg}</body></html>`);
      const noise = await page.screenshot({
        omitBackground: true,
        clip: { x: 0, y: 0, width: size, height: size },
      });
      const { png, most } = await page.evaluate(
        async ({ b64, size, cardRed, ink, step }) => {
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
          const src = ctx.getImageData(0, 0, size, size);
          const out = ctx.createImageData(size, size);
          let most = 0;
          for (let i = 0; i < src.data.length; i += 4) {
            const a = (src.data[i + 3] ?? 0) / 255;
            const grey = src.data[i] ?? 0;
            // What the prototype's speckle does to the card: card + a * (grey - card). The tile
            // gives the same result with one ink: card + A * (ink - card).
            const shifted = cardRed + a * (grey - cardRed);
            const alpha = Math.max(0, (shifted - cardRed) / ((ink[0] ?? 0) - cardRed));
            out.data[i] = ink[0] ?? 0;
            out.data[i + 1] = ink[1] ?? 0;
            out.data[i + 2] = ink[2] ?? 0;
            const level = Math.round((alpha * 255) / step) * step;
            out.data[i + 3] = level;
            most = Math.max(most, level);
          }
          ctx.putImageData(out, 0, 0);
          return { png: c.toDataURL("image/png").split(",")[1] ?? "", most };
        },
        {
          b64: noise.toString("base64"),
          size,
          cardRed,
          ink: [...GRAIN_INK[theme]],
          step: GRAIN_ALPHA_STEP[theme],
        },
      );
      maxAlpha[`${strength}-${theme}`] = most;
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
