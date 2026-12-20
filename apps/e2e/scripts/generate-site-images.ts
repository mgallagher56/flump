// Draws the marketing site's and the web app's icons and share image, and saves the same files
// into both apps' public folders, with the Chromium that Playwright already installs: no image
// library, nothing downloaded. Run with `bun run generate:site-images` in apps/e2e after
// `generate:app-icons`, or after changing the favicon, the tagline or the logo.
//
// - favicon.ico: 16 and 32 pixel PNGs of public/favicon.svg (light), for browsers and tools that
//   ask for /favicon.ico and cannot read the SVG.
// - apple-touch-icon.png (180) and icon-192.png, icon-512.png (the web manifest's icons): the
//   mobile app icon (apps/mobile/assets/icon.png), so a home screen bookmark matches the app.
// - share-image.png: 1200 by 630, the image link previews show (og:image, twitter:image).
import { copyFileSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { TAGLINE } from "@flump/copy/brand";
import { chromium } from "@playwright/test";
import { dark } from "../../../packages/tokens/src/native.generated";

const REPO = resolve(import.meta.dirname, "../../..");
const WEB_PUBLIC = resolve(REPO, "apps/web/public");
const MARKETING_PUBLIC = resolve(REPO, "apps/marketing/public");
const c = dark.colors;

const dataUrl = (file: string, type: string) =>
  `data:${type};base64,${readFileSync(file).toString("base64")}`;
const appIcon = dataUrl(resolve(REPO, "apps/mobile/assets/icon.png"), "image/png");
const logoGlass = dataUrl(resolve(REPO, "apps/mobile/assets/adaptive-icon.png"), "image/png");
// Light only: a .ico has no dark variant, and the mark's canvas-coloured gap reads on either.
const favicon = dataUrl(resolve(WEB_PUBLIC, "favicon.svg"), "image/svg+xml");
// The fonts the sites load, resolved from @repo/ui, which depends on them.
const fromUi = createRequire(resolve(REPO, "packages/ui/package.json"));
const font = (name: string) =>
  dataUrl(
    fromUi.resolve(`@fontsource-variable/${name}/files/${name}-latin-wght-normal.woff2`),
    "font/woff2",
  );

const BLURB = "A UK planner for your monthly picture, housing costs, debts and pension.";

const shareImage = `
<style>
  @font-face { font-family: Heading; src: url(${font("plus-jakarta-sans")}); font-weight: 200 800; }
  @font-face { font-family: Body; src: url(${font("inter")}); font-weight: 100 900; }
  html, body { margin: 0; }
  .card { width: 1200px; height: 630px; box-sizing: border-box; padding: 0 96px; display: flex;
    align-items: center; gap: 64px; background: ${c["surface.canvas"]}; color: ${c["text.primary"]}; }
  /* The adaptive icon keeps the drawing inside Android's safe zone, so it is drawn larger. */
  img { width: 500px; height: 500px; flex: none; margin: 0 -110px 0 -150px; }
  h1 { font: 800 112px/1 Heading; letter-spacing: -0.03em; margin: 0 0 20px; }
  .tagline { font: 600 48px/1.15 Heading; letter-spacing: -0.01em; margin: 0 0 28px; color: ${c["logo.teal"]}; }
  .blurb { font: 400 30px/1.4 Body; margin: 0; color: ${c["text.secondary"]}; max-width: 640px; }
</style>
<div class="card">
  <img alt="" src="${logoGlass}">
  <div><h1>Flump</h1><p class="tagline">${TAGLINE}</p><p class="blurb">${BLURB}</p></div>
</div>`;

const square = (src: string, side: number) =>
  `<style>html,body{margin:0;background:transparent}</style><img alt="" src="${src}" width="${side}" height="${side}" style="display:block">`;

/** A .ico holding PNG images (allowed since Windows Vista and read by every current browser). */
function ico(pngs: Array<{ side: number; data: Buffer }>): Buffer {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(pngs.length, 4);
  const entries: Array<Buffer> = [];
  let offset = 6 + 16 * pngs.length;
  for (const { side, data } of pngs) {
    const entry = Buffer.alloc(16);
    entry.writeUInt8(side >= 256 ? 0 : side, 0);
    entry.writeUInt8(side >= 256 ? 0 : side, 1);
    entry.writeUInt16LE(1, 4);
    entry.writeUInt16LE(32, 6);
    entry.writeUInt32LE(data.length, 8);
    entry.writeUInt32LE(offset, 12);
    offset += data.length;
    entries.push(entry);
  }
  return Buffer.concat([header, ...entries, ...pngs.map((p) => p.data)]);
}

// CHROMIUM_PATH: a Chromium other than the one Playwright installed (a cloud session has one).
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
const page = await browser.newPage();

async function render(html: string, width: number, height: number, transparent: boolean) {
  await page.setViewportSize({ width, height });
  await page.setContent(html);
  await page.evaluate(() => document.fonts.ready);
  await page.waitForFunction(() =>
    Array.from(document.images).every((image) => image.complete && image.naturalWidth > 0),
  );
  return page.screenshot({ omitBackground: transparent, clip: { x: 0, y: 0, width, height } });
}

const outputs: Array<[string, Buffer]> = [
  ["share-image.png", await render(shareImage, 1200, 630, false)],
  ["apple-touch-icon.png", await render(square(appIcon, 180), 180, 180, false)],
  ["icon-192.png", await render(square(appIcon, 192), 192, 192, false)],
  ["icon-512.png", await render(square(appIcon, 512), 512, 512, false)],
  [
    "favicon.ico",
    ico([
      { side: 16, data: await render(square(favicon, 16), 16, 16, true) },
      { side: 32, data: await render(square(favicon, 32), 32, 32, true) },
    ]),
  ],
];
await browser.close();

for (const [file, data] of outputs) {
  writeFileSync(resolve(WEB_PUBLIC, file), data);
  copyFileSync(resolve(WEB_PUBLIC, file), resolve(MARKETING_PUBLIC, file));
  console.log(`wrote apps/web/public/${file} and apps/marketing/public/${file}`);
}
