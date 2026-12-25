// The app's orb images (app redesign PRODUCTION-PLAN rows A4 and G6, W1's performance limits): one
// 256px WebP per orb tone and theme, drawn by the marketing site's own three.js glass orb
// (apps/marketing/src/motion/heroOrbs/heroOrbScene.ts: its material, rim, lights, RoomEnvironment
// and ACES tone mapping) in headless Chromium, so the app shows the marketing orb with no three.js.
//
// Light orbs are the paler glass of the marketing site's background bubbles instead (`lightGlass`;
// owner, 25 December 2026), so the app and the site show one glass. In dark that glass looks dull, so
// dark keeps the three.js orb, and everything below about the scene is for dark only.
//
// Transparent background. Glass refracts what is behind it, so the picture is matted from three
// renders over a flat, untonemapped backdrop (as the marketing scene's backdrop plane):
//   black B, white W and the theme's canvas colour C.
// The share of the backdrop the glass lets through is t = min over channels of (W - B); the alpha
// is 1 - t and the premultiplied colour is R_C - t * C. Composited on the theme's canvas this gives
// back R_C exactly (the colour the approved prototype baked), and on any nearby surface it is
// close. The plain "1 - max(W - B), B / alpha" matte loses the tint the glass puts on the canvas
// behind it (in Mint most of the orb's colour), so it is not used. Then masked to the disc.
//
// Encoder: cwebp (libwebp; brew install webp), fed a lossless PNG from the page, with fixed flags
// (CWEBP_ARGS). Chromium's canvas.toBlob("image/webp") cannot set the alpha quality: its lossless
// alpha alone came to about 8 KB a file, so eight files were 78 KB against W1's 25 KB. The cwebp
// version and flags are recorded in the manifest.
// WebGL runs on SwiftShader (software), so a GPU or its driver cannot change the pixels.
//
// Run: bun apps/marketing/scripts/generate-app-orbs.ts
// With `large` after it, the phone's larger set instead (LARGE_ORBS), into apps/mobile/assets/orbs.
// It writes packages/ui/src/assets/orbs/{tone}-{theme}.webp and manifest.json. The manifest holds a
// SHA-256 of every input that decides the pictures (the orb tone tokens and the canvas token in both
// themes, and ORB_SCENE_VERSION); scripts/generate-app-orbs.test.ts fails when it is stale.

import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { colors, semanticTokens } from "../../../packages/tokens/src/index";
import { colourReference } from "../../../scripts/lib/colourReference";

const ROOT = resolve(import.meta.dir, "../../..");

/** Raise this whenever a scene parameter below changes the pictures (camera, lights, material, size). */
const ORB_SCENE_VERSION = 2;

export const ORB_DIR = join(ROOT, "packages/ui/src/assets/orbs");
export const ORB_MANIFEST = join(ORB_DIR, "manifest.json");
export const ORB_SIZE = 256;
/** W1: the eight images together. */
export const ORB_TOTAL_LIMIT_BYTES = 25 * 1024;
export const ORB_THEMES = ["light", "dark"] as const;
export type OrbTheme = (typeof ORB_THEMES)[number];

/** Each tone's orb token, as GlassOrb's `glassOrb` recipe in apps/marketing maps them. */
const ORB_TONE_TOKENS = {
  teal: ["skyTeal", "shade"],
  sky: ["skyTeal", "core"],
  violet: ["violetRose", "core"],
  rose: ["violetRose", "shade"],
} as const;
export type AppOrbTone = keyof typeof ORB_TONE_TOKENS;
const isAppOrbTone = (tone: string): tone is AppOrbTone => Object.hasOwn(ORB_TONE_TOKENS, tone);
export const APP_ORB_TONES = Object.keys(ORB_TONE_TOKENS).filter(isAppOrbTone);

export interface OrbSet {
  dir: string;
  size: number;
  tones: ReadonlyArray<AppOrbTone>;
  limitBytes: number;
}
const APP_ORBS: OrbSet = {
  dir: ORB_DIR,
  size: ORB_SIZE,
  tones: APP_ORB_TONES,
  limitBytes: ORB_TOTAL_LIMIT_BYTES,
};
/** The phone's intro draws orbs up to 330 points wide, where the 256px files are soft. */
export const LARGE_ORBS: OrbSet = {
  dir: join(ROOT, "apps/mobile/assets/orbs"),
  size: 896,
  tones: ["teal", "sky", "violet"],
  limitBytes: 90 * 1024,
};

export const orbFileName = (tone: AppOrbTone, theme: OrbTheme) => `${tone}-${theme}.webp`;

type TokenValue = { value: string | { base: string; _dark: string } };

const isTokenValue = (node: unknown): node is TokenValue => {
  if (typeof node !== "object" || node === null || !("value" in node)) {
    return false;
  }
  const { value } = node;
  return (
    typeof value === "string" ||
    (typeof value === "object" &&
      value !== null &&
      "base" in value &&
      "_dark" in value &&
      typeof value.base === "string" &&
      typeof value._dark === "string")
  );
};

/** A colour token's value in one theme, with `{colors.x.y}` references followed to the hex. */
function resolveColour(token: TokenValue, theme: OrbTheme): string {
  const raw =
    typeof token.value === "string"
      ? token.value
      : token.value[theme === "dark" ? "_dark" : "base"];
  const ref = colourReference(raw);
  if (!ref) {
    return raw.toLowerCase();
  }
  let node: unknown = colors;
  for (const key of ref.split(".")) {
    node =
      typeof node === "object" && node !== null
        ? Object.entries(node).find(([name]) => name === key)?.[1]
        : undefined;
  }
  if (!isTokenValue(node)) {
    throw new Error(`Unknown colour reference ${raw}`);
  }
  return resolveColour(node, theme);
}

export interface OrbInputs {
  sceneVersion: number;
  canvas: Record<OrbTheme, string>;
  tones: Record<AppOrbTone, Record<OrbTheme, string>>;
}

/** Every token value that decides the pictures, read from packages/tokens now. */
export function orbInputs(): OrbInputs {
  const orb = semanticTokens.colors.orb as Record<string, Record<string, TokenValue>>;
  const both = (token: TokenValue) => ({
    light: resolveColour(token, "light"),
    dark: resolveColour(token, "dark"),
  });
  const tones = {} as OrbInputs["tones"];
  for (const tone of APP_ORB_TONES) {
    const [set, part] = ORB_TONE_TOKENS[tone];
    const token = orb[set]?.[part];
    if (!token) {
      throw new Error(`No orb token orb.${set}.${part}`);
    }
    tones[tone] = both(token);
  }
  return {
    sceneVersion: ORB_SCENE_VERSION,
    canvas: both(semanticTokens.colors.surface.canvas),
    tones,
  };
}

export const orbInputHash = (inputs: OrbInputs) =>
  createHash("sha256").update(JSON.stringify(inputs)).digest("hex");

export interface WebpInfo {
  width: number;
  height: number;
  alpha: boolean;
}

/** Reads a WebP's size and whether it carries alpha, or null when the bytes are not a WebP. */
export function readWebpInfo(bytes: Uint8Array): WebpInfo | null {
  const ascii = (from: number, length: number) =>
    String.fromCharCode(...bytes.subarray(from, from + length));
  if (bytes.length < 30 || ascii(0, 4) !== "RIFF" || ascii(8, 4) !== "WEBP") {
    return null;
  }
  const u24 = (at: number) =>
    (bytes[at] ?? 0) | ((bytes[at + 1] ?? 0) << 8) | ((bytes[at + 2] ?? 0) << 16);
  const chunk = ascii(12, 4);
  if (chunk === "VP8X") {
    // Flags byte: bit 4 is the alpha flag; the canvas size is stored minus one.
    return { alpha: ((bytes[20] ?? 0) & 0x10) !== 0, width: u24(24) + 1, height: u24(27) + 1 };
  }
  if (chunk === "VP8L") {
    const bits =
      (bytes[21] ?? 0) |
      ((bytes[22] ?? 0) << 8) |
      ((bytes[23] ?? 0) << 16) |
      ((bytes[24] ?? 0) << 24);
    return {
      width: (bits & 0x3f_ff) + 1,
      height: ((bits >>> 14) & 0x3f_ff) + 1,
      alpha: ((bits >>> 28) & 1) === 1,
    };
  }
  if (chunk === "VP8 ") {
    const u16 = (at: number) => ((bytes[at] ?? 0) | ((bytes[at + 1] ?? 0) << 8)) & 0x3f_ff;
    return { width: u16(26), height: u16(28), alpha: false };
  }
  return null;
}

// --- The scene (runs in the page) -------------------------------------------------------------

/**
 * The marketing hero scene, cut down to one still orb in the middle of a square frame: the same
 * long lens, backdrop plane, key light, tone-coloured point light, glass material and rim, with the
 * dark `sceneLook` values of apps/marketing/src/motion/journey/journeyFrame.ts. The orb's
 * disc is 1/1.4 of the frame, as the prototype's sprites. Rendered at twice the size and averaged
 * down. Changing anything here changes the pictures: raise ORB_SCENE_VERSION.
 */
const pageScript = (size: number) => String.raw`
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";

const OUT = ${size};
const SCALE = 2;
const PX = OUT * SCALE;
const FOV = 10;
const DIST = 42;
const TAN = Math.tan((FOV * Math.PI) / 360);
const DISC = 1 / 1.4;

const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, preserveDrawingBuffer: true });
renderer.setPixelRatio(1);
renderer.setSize(PX, PX, false);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.outputColorSpace = THREE.SRGBColorSpace;
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 200);
camera.position.set(0, 0, DIST);
scene.add(camera);
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;

const backdropMaterial = new THREE.MeshBasicMaterial({ toneMapped: false, depthWrite: false });
const backdrop = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), backdropMaterial);
backdrop.position.z = -60;
backdrop.renderOrder = -10;
const h = 2 * (DIST + 60) * TAN;
backdrop.scale.set(h * 1.2, h * 1.2, 1);
camera.add(backdrop);

const key = new THREE.DirectionalLight(new THREE.Color(1, 1, 1), 1.6);
key.position.set(-4, 8, 6);
scene.add(key);

const rim = { colour: new THREE.Color(1, 1, 1), strength: { value: 0.9 }, glow: { value: 0 } };
const material = new THREE.MeshPhysicalMaterial({
  transmission: 1, ior: 1.5, roughness: 0.04, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.03,
  specularIntensity: 1, iridescence: 0.18, iridescenceIOR: 1.3, thickness: 1.1,
  attenuationDistance: 0.8, dispersion: 0.3,
});
material.onBeforeCompile = (shader) => {
  Object.assign(shader.uniforms, { uRimColour: { value: rim.colour }, uRimStrength: rim.strength, uGlow: rim.glow });
  shader.fragmentShader = shader.fragmentShader
    .replace("void main() {", "uniform vec3 uRimColour;\nuniform float uRimStrength;\nuniform float uGlow;\nvoid main() {")
    .replace("#include <opaque_fragment>", ${"`"}{
      float rimF = pow(1.0 - clamp(dot(normalize(normal), normalize(vViewPosition)), 0.0, 1.0), 2.2);
      outgoingLight += uRimColour * (rimF * uRimStrength + uGlow);
    }
    #include <opaque_fragment>${"`"});
};

// The sphere's radius for a silhouette of DISC of the frame under this perspective.
const r = DIST * Math.sin(Math.atan(DISC * TAN));
const orb = new THREE.Mesh(new THREE.SphereGeometry(1, 64, 44), material);
orb.scale.setScalar(r);
scene.add(orb);
const light = new THREE.PointLight(new THREE.Color(1, 1, 1), 0, r * 8, 1.6);
light.position.set(-r * 1.6, r, -r * 1.4);
scene.add(light);

const white = new THREE.Color(1, 1, 1);
function look(toneHex) {
  const tone = new THREE.Color(toneHex);
  material.transmission = 0.88;
  material.envMapIntensity = 1.05;
  material.roughness = 0.05;
  material.thickness = 0.9;
  material.attenuationDistance = 0.8;
  material.attenuationColor.copy(white).lerp(tone, 0.85);
  material.color.copy(white).lerp(tone, 0.9);
  material.emissive.copy(tone);
  material.emissiveIntensity = 0.08;
  rim.colour.copy(tone);
  rim.strength.value = 1.2;
  rim.glow.value = 0.06;
  key.intensity = 1.3;
  light.color.copy(tone);
  light.intensity = 10;
}

const gl = renderer.getContext();
function shot(backdropColour) {
  backdropMaterial.color.copy(backdropColour);
  renderer.render(scene, camera);
  const px = new Uint8Array(PX * PX * 4);
  gl.readPixels(0, 0, PX, PX, gl.RGBA, gl.UNSIGNED_BYTE, px);
  return px; // bottom row first
}

window.renderOrb = async ({ tone, canvas }) => {
  look(tone);
  const C = new THREE.Color(canvas);
  const B = shot(new THREE.Color(0, 0, 0));
  const W = shot(new THREE.Color(1, 1, 1));
  const R = shot(C);
  const c = C.clone().convertLinearToSRGB();
  const cc = [c.r, c.g, c.b];
  // Matte at the render size: premultiplied colour P and alpha A, masked to the disc.
  const A = new Float32Array(PX * PX);
  const P = new Float32Array(PX * PX * 3);
  const radius = (PX / 2) * DISC;
  for (let y = 0; y < PX; y++) {
    for (let x = 0; x < PX; x++) {
      const i = y * PX + x;
      const dist = Math.hypot(x + 0.5 - PX / 2, y + 0.5 - PX / 2);
      const cover = Math.min(1, Math.max(0, radius + 0.5 - dist));
      let t = 1;
      for (let k = 0; k < 3; k++) t = Math.min(t, (W[i * 4 + k] - B[i * 4 + k]) / 255);
      t = Math.min(1, Math.max(0, t));
      const a = (1 - t) * cover;
      A[i] = a;
      for (let k = 0; k < 3; k++) {
        const p = R[i * 4 + k] / 255 - t * cc[k];
        P[i * 3 + k] = Math.min(1 - t, Math.max(0, p)) * cover;
      }
    }
  }
  // Average SCALE x SCALE blocks (premultiplied), flip to top row first, unpremultiply.
  const out = document.createElement("canvas");
  out.width = OUT;
  out.height = OUT;
  const ctx = out.getContext("2d");
  const img = ctx.createImageData(OUT, OUT);
  const n = SCALE * SCALE;
  for (let y = 0; y < OUT; y++) {
    for (let x = 0; x < OUT; x++) {
      let a = 0, pr = 0, pg = 0, pb = 0;
      for (let dy = 0; dy < SCALE; dy++) {
        for (let dx = 0; dx < SCALE; dx++) {
          const i = (y * SCALE + dy) * PX + (x * SCALE + dx);
          a += A[i]; pr += P[i * 3]; pg += P[i * 3 + 1]; pb += P[i * 3 + 2];
        }
      }
      a /= n;
      const o = ((OUT - 1 - y) * OUT + x) * 4;
      const un = (p) => (a > 0 ? Math.round(Math.min(1, p / n / a) * 255) : 0);
      img.data[o] = un(pr);
      img.data[o + 1] = un(pg);
      img.data[o + 2] = un(pb);
      img.data[o + 3] = Math.round(a * 255);
    }
  }
  ctx.putImageData(img, 0, 0);
  const blob = await new Promise((done) => out.toBlob(done, "image/png"));
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s);
};
window.orbReady = true;
`;

/** Each tone's far side, the other half of its orb set, as BubbleField's `--bubble-far`. */
const FAR_TONE: Record<AppOrbTone, AppOrbTone> = {
  teal: "sky",
  sky: "teal",
  violet: "rose",
  rose: "violet",
};

const mix = (colour: string, percent: number) =>
  `color-mix(in oklab, ${colour} ${percent}%, transparent)`;

/**
 * The marketing site's still bubble (BubbleField.styles.ts `bubble`, the same five layers), at 90%:
 * the highlight, the sheen, the glow near the edge, the far tone gathered low, and the body. Laid on
 * the canvas colour, so the alpha is one flat step: a see-through gradient either banded or cost
 * three times the bytes.
 */
const lightGlass = (tone: string, far: string, light: string, canvas: string) => {
  return [
    `radial-gradient(circle at 70% 26%, ${light} 0 3.5%, ${mix(light, 35)} 6%, transparent 11%)`,
    `radial-gradient(ellipse 60% 44% at 46% 28%, ${mix(light, 46)}, transparent 72%)`,
    `radial-gradient(circle at 50% 50%, transparent 0 60%, ${mix(light, 34)} 88%, ${mix(light, 12)} 100%)`,
    `radial-gradient(circle at 56% 82%, ${mix(far, 32)}, transparent 48%)`,
    `radial-gradient(circle at 46% 38%, ${mix(tone, 24)} 0, ${mix(tone, 42)} 66%, ${mix(tone, 64)} 100%)`,
    canvas,
  ].join(", ");
};
const LIGHT_OPACITY = 0.9;

/** Colour quality: the light glass is all soft gradient, which shows blocks at the dark one's. */
const COLOUR_QUALITY: Record<OrbTheme, string> = { light: "80", dark: "60" };

/** One light orb as a PNG: its disc is 1/1.4 of the frame, as the dark orbs' is. */
async function lightOrbPng(page: OrbPage, size: number, background: string): Promise<Buffer> {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(
    `<style>html,body{margin:0;background:transparent}i{position:absolute;inset:${(1 - 1 / 1.4) * 50}%;border-radius:50%;opacity:${LIGHT_OPACITY};background:${background}}</style><i></i>`,
  );
  return page.screenshot({ omitBackground: true });
}

/**
 * cwebp settings: lossy colour and lossy alpha (the glass alpha is a smooth gradient that lossless
 * alpha spends about 8 KB a file on), the slowest and best method, no metadata (no ICC profile).
 * PNG from the page goes in; libwebp's output for the same input and flags does not change.
 */
const CWEBP_ARGS = [
  "-quiet",
  "-alpha_q",
  "50",
  "-alpha_filter",
  "best",
  "-m",
  "6",
  "-metadata",
  "none",
];

function findCwebp(): string {
  const found =
    Bun.which("cwebp") ??
    (existsSync("/opt/homebrew/bin/cwebp") ? "/opt/homebrew/bin/cwebp" : null);
  if (!found) {
    throw new Error("cwebp not found: install libwebp (brew install webp) and run again");
  }
  return found;
}

/** The few Playwright calls used here (playwright is apps/web's dev dependency, loaded from there). */
interface OrbRoute {
  request(): { url(): string };
  fulfill(response: { status?: number; contentType?: string; body?: string }): Promise<void>;
}
interface OrbPage {
  on(event: "pageerror", listener: (error: Error) => void): void;
  on(event: "console", listener: (message: { type(): string; text(): string }) => void): void;
  route(url: string, handler: (route: OrbRoute) => Promise<void>): Promise<void>;
  goto(url: string): Promise<object | null>;
  setViewportSize(size: { width: number; height: number }): Promise<void>;
  setContent(html: string): Promise<void>;
  screenshot(options: { omitBackground: boolean }): Promise<Buffer>;
  waitForFunction(expression: string, arg: null, options: { timeout: number }): Promise<object>;
  evaluate<A, R>(fn: (arg: A) => Promise<R>, arg: A): Promise<R>;
}
interface OrbBrowser {
  newPage(): Promise<OrbPage>;
  version(): string;
  close(): Promise<void>;
}

async function generate(set: OrbSet) {
  const webRequire = createRequire(join(ROOT, "apps/web/package.json"));
  const marketingRequire = createRequire(join(ROOT, "apps/marketing/package.json"));
  const { chromium } = webRequire("playwright") as {
    chromium: { launch(options: { args: Array<string> }): Promise<OrbBrowser> };
  };
  const threeDir = dirname(marketingRequire.resolve("three/package.json"));
  const threePackage: unknown = JSON.parse(readFileSync(join(threeDir, "package.json"), "utf8"));
  if (
    typeof threePackage !== "object" ||
    threePackage === null ||
    !("version" in threePackage) ||
    typeof threePackage.version !== "string"
  ) {
    throw new Error("three's package.json has no version");
  }
  const threeVersion = threePackage.version;
  const cwebp = findCwebp();

  const browser = await chromium.launch({
    args: [
      "--use-gl=angle",
      "--use-angle=swiftshader",
      "--enable-unsafe-swiftshader",
      "--ignore-gpu-blocklist",
    ],
  });
  try {
    const page = await browser.newPage();
    const errors: Array<string> = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => {
      if (m.type() === "error") {
        errors.push(m.text());
      }
    });
    await page.route("http://orbs.local/**", async (route) => {
      const path = new URL(route.request().url()).pathname;
      if (path === "/") {
        await route.fulfill({
          contentType: "text/html",
          body: `<!doctype html><html><body><script type="importmap">{"imports":{"three":"/three/build/three.module.js","three/examples/jsm/":"/three/examples/jsm/"}}</script><script type="module" src="/orbs.js"></script></body></html>`,
        });
      } else if (path === "/orbs.js") {
        await route.fulfill({ contentType: "text/javascript", body: pageScript(set.size) });
      } else if (path.startsWith("/three/")) {
        const file = resolve(threeDir, path.slice("/three/".length));
        if (!file.startsWith(threeDir) || !existsSync(file)) {
          return route.fulfill({ status: 404 });
        }
        await route.fulfill({ contentType: "text/javascript", body: readFileSync(file, "utf8") });
      } else {
        await route.fulfill({ status: 404 });
      }
    });
    await page.goto("http://orbs.local/");
    await page.waitForFunction("window.orbReady === true", null, { timeout: 30_000 }).catch(() => {
      throw new Error(`The orb page did not start: ${errors.join("; ") || "no error reported"}`);
    });

    const inputs = orbInputs();
    mkdirSync(set.dir, { recursive: true });
    const work = mkdtempSync(join(tmpdir(), "app-orbs-"));
    const files: Record<string, number> = {};
    const flat = await browser.newPage();
    const offWhite = resolveColour(semanticTokens.colors.text.onContrast, "light");
    const draw = async (tone: AppOrbTone, theme: OrbTheme) => {
      const { [tone]: own, [FAR_TONE[tone]]: far } = inputs.tones;
      if (theme === "light") {
        return lightOrbPng(
          flat,
          set.size,
          lightGlass(own.light, far.light, offWhite, inputs.canvas.light),
        );
      }
      const base64 = await page.evaluate(
        (arg) =>
          (window as unknown as { renderOrb(a: typeof arg): Promise<string> }).renderOrb(arg),
        { tone: own.dark, canvas: inputs.canvas.dark },
      );
      return Buffer.from(base64, "base64");
    };
    for (const theme of ORB_THEMES) {
      for (const tone of set.tones) {
        const name = orbFileName(tone, theme);
        const png = join(work, `${tone}-${theme}.png`);
        writeFileSync(png, await draw(tone, theme));
        execFileSync(cwebp, [
          "-q",
          COLOUR_QUALITY[theme],
          ...CWEBP_ARGS,
          png,
          "-o",
          join(set.dir, name),
        ]);
        const bytes = readFileSync(join(set.dir, name));
        files[name] = bytes.length;
      }
    }
    if (errors.length) {
      throw new Error(`The orb page reported errors: ${errors.join("; ")}`);
    }

    const total = Object.values(files).reduce((sum, n) => sum + n, 0);
    const manifest = {
      generator: "apps/marketing/scripts/generate-app-orbs.ts",
      inputHash: orbInputHash(inputs),
      inputs,
      renderer: `Chromium ${browser.version()}, SwiftShader WebGL, three ${threeVersion}`,
      encoder: `cwebp ${execFileSync(cwebp, ["-version"], { encoding: "utf8" }).trim().split("\n")[0]} -q ${COLOUR_QUALITY.light} light, ${COLOUR_QUALITY.dark} dark, ${CWEBP_ARGS.join(" ")}`,
      totalBytes: total,
      files,
    };
    rmSync(work, { recursive: true, force: true });
    writeFileSync(join(set.dir, "manifest.json"), `${JSON.stringify(manifest, null, 2)}\n`);
    // oxlint-disable-next-line eslint/no-console -- CLI script: reports what it wrote.
    console.log(`Wrote ${Object.keys(files).length} orb images (${total} bytes) to ${set.dir}`);
    if (total > set.limitBytes) {
      // oxlint-disable-next-line eslint/no-console -- CLI script: stderr is its error channel.
      console.error(`FAIL the orb images total ${total} bytes, over ${set.limitBytes}`);
      process.exitCode = 1;
    }
  } finally {
    await browser.close();
  }
}

if (import.meta.main) {
  await generate(process.argv[2] === "large" ? LARGE_ORBS : APP_ORBS);
}
