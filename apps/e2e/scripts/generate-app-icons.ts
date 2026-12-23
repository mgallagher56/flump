// Draws the mobile app icon from the logo "K2" (owner, 27 Nov 2026) and saves it as PNG with the
// Chromium that Playwright already installs: no image library, nothing downloaded. Run with
// `bun run generate:app-icons` in apps/e2e after changing the logo's geometry or tokens.
//
// - apps/mobile/assets/icon.png: 1024 square, opaque, the dark (Midnight) drawing on the Midnight
//   canvas, for iOS and the store listing.
// - apps/mobile/assets/adaptive-icon.png: 1024 square, transparent, the same drawing kept inside
//   Android's safe zone (the middle 66 of 108 dp, a circle), over a Midnight background layer.
// - apps/mobile/assets/splash-icon.png and splash-icon-dark.png: 1024 square, transparent, the
//   light and the dark drawing with the name "Flump" under it (owner, 9 Dec 2026), for the splash
//   screen on each theme's canvas (app.config.ts).
// - apps/marketing/public/email/logo.png: 120 square, transparent, the light drawing on its flat
//   light floor, for the header of every email (email-layout.ts shows it at 40).
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { chromium } from "@playwright/test";
import { dark, light } from "../../../packages/tokens/src/native.generated";
import {
  floorLayout,
  LOGO_FLOOR,
  LOGO_OPACITY,
  LOGO_ORBS,
  orbLayout,
} from "../../../packages/ui/src/primitives/FlumpLogo/FlumpLogo.art";

const REPO = resolve(import.meta.dirname, "../../..");
const SIDE = 1024;
type Theme = "light" | "dark";
const COLOURS = { light: light.colors, dark: dark.colors } as const;

/** The drawing's extent in view box units, the dark floor shadow included. */
const floor = floorLayout(LOGO_FLOOR);
const box = {
  left: Math.min(floor.contact.cx - floor.contact.rx, ...LOGO_ORBS.map((o) => o.cx - o.r)),
  right: Math.max(floor.contact.cx + floor.contact.rx, ...LOGO_ORBS.map((o) => o.cx + o.r)),
  top: Math.min(...LOGO_ORBS.map((o) => o.cy - o.r)),
  bottom: floor.contact.cy + floor.contact.ry,
};

function logo(theme: Theme, floorKind: "soft" | "flat" = "soft"): string {
  const c = COLOURS[theme];
  const tone = {
    teal: c["logo.teal"],
    sky: c["logo.sky"],
    violet: c["logo.violet"],
  };
  // The theme's glass.
  const O = LOGO_OPACITY[theme];
  const defs = [
    `<radialGradient id="contact"><stop offset="0" stop-color="${c["logo.shadow"]}" stop-opacity="0.75"/><stop offset="0.6" stop-color="${c["logo.shadow"]}" stop-opacity="0.4"/><stop offset="1" stop-color="${c["logo.shadow"]}" stop-opacity="0"/></radialGradient>`,
    `<radialGradient id="pool"><stop offset="0" stop-color="${tone.teal}" stop-opacity="0.5"/><stop offset="0.45" stop-color="${tone.teal}" stop-opacity="0.2"/><stop offset="1" stop-color="${tone.teal}" stop-opacity="0"/></radialGradient>`,
  ];
  const flat = `<ellipse cx="${floor.light.cx}" cy="${floor.light.cy}" rx="${floor.light.rx}" ry="${floor.light.ry}" fill="${c["logo.shadow"]}" opacity="${floor.light.opacity}"/>`;
  const soft = [
    `<ellipse cx="${floor.contact.cx}" cy="${floor.contact.cy}" rx="${floor.contact.rx}" ry="${floor.contact.ry}" fill="url(#contact)"/>`,
    `<ellipse cx="${floor.pool.cx}" cy="${floor.pool.cy}" rx="${floor.pool.rx}" ry="${floor.pool.ry}" fill="url(#pool)"/>`,
  ];
  const shapes = floorKind === "flat" ? [flat] : soft;
  LOGO_ORBS.forEach((orb, i) => {
    const { body, sheen, glint } = orbLayout(orb);
    const t = tone[orb.tone];
    defs.push(
      `<radialGradient id="b${i}" gradientUnits="userSpaceOnUse" cx="${body.cx}" cy="${body.cy}" r="${body.r}"><stop offset="0" stop-color="${t}" stop-opacity="${O.core}"/><stop offset="0.62" stop-color="${t}" stop-opacity="${O.mid}"/><stop offset="1" stop-color="${t}"/></radialGradient>`,
      `<radialGradient id="s${i}" gradientUnits="userSpaceOnUse" cx="${sheen.cx}" cy="${sheen.cy}" r="${sheen.r}"><stop offset="0" stop-color="${c["logo.glint"]}" stop-opacity="${O.sheen}"/><stop offset="1" stop-color="${c["logo.glint"]}" stop-opacity="0"/></radialGradient>`,
    );
    const circle = `cx="${orb.cx}" cy="${orb.cy}" r="${orb.r}"`;
    shapes.push(
      `<circle ${circle} fill="${c["logo.backing"]}" opacity="${O.backing}"/>`,
      `<circle ${circle} fill="url(#b${i})"/>`,
      `<circle ${circle} fill="url(#s${i})"/>`,
    );
    if (orb.glint) {
      shapes.push(
        `<ellipse cx="${glint.cx}" cy="${glint.cy}" rx="${glint.rx}" ry="${glint.ry}" transform="${glint.transform}" fill="${c["logo.glint"]}" opacity="${O.glint}"/>`,
      );
    }
  });
  return `<defs>${defs.join("")}</defs>${shapes.join("")}`;
}

/** The drawing scaled by `scale` pixels per unit and centred on the square. */
function icon(scale: number, background: string | null, theme: Theme = "dark"): string {
  const w = box.right - box.left;
  const h = box.bottom - box.top;
  const x = SIDE / 2 - (box.left + w / 2) * scale;
  const y = SIDE / 2 - (box.top + h / 2) * scale;
  const ground = background ? `<rect width="${SIDE}" height="${SIDE}" fill="${background}"/>` : "";
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${SIDE}" height="${SIDE}" viewBox="0 0 ${SIDE} ${SIDE}">${ground}<g transform="translate(${x} ${y}) scale(${scale})">${logo(theme)}</g></svg>`;
}

const EMAIL_SIDE = 120;

/** The email logo: the drawing and its flat floor, filling the square (the light theme only). */
const emailLogo = `<svg xmlns="http://www.w3.org/2000/svg" width="${EMAIL_SIDE}" height="${EMAIL_SIDE}" viewBox="24 28 156 156" style="display:block">${logo("light", "flat")}</svg>`;

// The heading font the apps set the name in, resolved from @repo/ui, which depends on it.
const headingFont = readFileSync(
  createRequire(resolve(import.meta.dirname, "../../../packages/ui/package.json")).resolve(
    "@fontsource-variable/plus-jakarta-sans/files/plus-jakarta-sans-latin-wght-normal.woff2",
  ),
).toString("base64");

/**
 * Android 12 and later draw the splash image in a 288 dp square and show only a 192 dp circle in
 * its middle (the SplashScreen API's icon without a background). app.config.ts sets the Android
 * image width to the whole 288 dp, so every drawn pixel must sit inside this radius, less a hair.
 */
const SPLASH_RADIUS = (SIDE / 2) * (192 / 288) * 0.98;

/**
 * The splash image: the drawing with "Flump" under it in the heading font and the theme's text
 * colour, scaled until its farthest drawn pixel touches `SPLASH_RADIUS` (measured, not the box's
 * corners, which are empty: the pair is as large as Android's circle allows).
 */
function splash(theme: Theme): string {
  const w = box.right - box.left;
  const h = box.bottom - box.top;
  const logoWidth = 400;
  const logoHeight = (logoWidth * h) / w;
  return `<style>
    @font-face { font-family: Heading; src: url(data:font/woff2;base64,${headingFont}); font-weight: 200 800; }
    html, body { margin: 0; background: transparent; }
    #stage { width: ${SIDE}px; height: ${SIDE}px; display: grid; place-items: center; }
    #pair { display: flex; flex-direction: column; align-items: center; gap: ${logoHeight * 0.06}px; }
    #name { font: 800 ${logoHeight * 0.42}px/1 Heading; letter-spacing: -0.03em;
      color: ${COLOURS[theme]["text.primary"]}; }
  </style>
  <div id="stage"><div id="pair">
    <svg width="${logoWidth}" height="${logoHeight}" viewBox="${box.left} ${box.top} ${w} ${h}">${logo(theme)}</svg>
    <div id="name">Flump</div>
  </div></div>`;
}

const w = box.right - box.left;
const h = box.bottom - box.top;
// iOS: the drawing two thirds of the icon's height. Android: its corners inside the safe circle.
const iosScale = (SIDE * 0.66) / h;
const safeDiameter = (SIDE * 66) / 108;
const androidScale = safeDiameter / Math.hypot(w, h);

// CHROMIUM_PATH: a Chromium other than the one Playwright installed (a cloud session has one).
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
const page = await browser.newPage({ viewport: { width: SIDE, height: SIDE } });
for (const [path, svg, transparent, side] of [
  ["apps/mobile/assets/icon.png", icon(iosScale, dark.colors["surface.canvas"]), false, SIDE],
  ["apps/mobile/assets/adaptive-icon.png", icon(androidScale, null), true, SIDE],
  ["apps/mobile/assets/splash-icon.png", splash("light"), true, SIDE],
  ["apps/mobile/assets/splash-icon-dark.png", splash("dark"), true, SIDE],
  ["apps/marketing/public/email/logo.png", emailLogo, true, EMAIL_SIDE],
] as const) {
  await page.setContent(
    svg.startsWith("<style")
      ? svg
      : `<style>html,body{margin:0;background:transparent}</style>${svg}`,
  );
  if (svg.startsWith("<style")) {
    await page.evaluate(() => document.fonts.ready);
    // The pair is centred, so scaling it about its centre scales every pixel's distance from the
    // middle: measure the farthest drawn pixel once, then scale to the radius.
    const shot = await page.screenshot({
      omitBackground: true,
      clip: { x: 0, y: 0, width: SIDE, height: SIDE },
    });
    const farthest = await page.evaluate(async (png) => {
      const image = new Image();
      image.src = `data:image/png;base64,${png}`;
      await image.decode();
      const canvas = document.createElement("canvas");
      canvas.width = image.width;
      canvas.height = image.height;
      const context = canvas.getContext("2d");
      if (!context) {
        throw new Error("No 2D canvas");
      }
      context.drawImage(image, 0, 0);
      const { data, width, height } = context.getImageData(0, 0, image.width, image.height);
      let max = 0;
      for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
          if ((data[(y * width + x) * 4 + 3] ?? 0) > 8) {
            max = Math.max(max, Math.hypot(x + 0.5 - width / 2, y + 0.5 - height / 2));
          }
        }
      }
      return max;
    }, shot.toString("base64"));
    const scale = SPLASH_RADIUS / farthest;
    await page.evaluate((value) => {
      const pair = document.querySelector<HTMLElement>("#pair");
      if (pair) {
        pair.style.transform = `scale(${value})`;
      }
    }, scale);
    console.log(`${path}: pair scaled by ${scale.toFixed(4)}`);
  }
  await page.screenshot({
    path: resolve(REPO, path),
    omitBackground: transparent,
    clip: { x: 0, y: 0, width: side, height: side },
  });
  console.log(`wrote ${path}`);
}
await browser.close();
