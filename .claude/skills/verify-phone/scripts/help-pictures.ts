/**
 * Turns the screenshots of the help-pictures journey into the website's help pictures:
 *   bun .claude/skills/verify-phone/scripts/help-pictures.ts <light folder> <dark folder> [out]
 * It finds each NAME-mark.png in NAME.png, rings that place and keeps the part of the screen around
 * it. EXTRA_POINTS widens the ring where the marked part is smaller than the box a reader sees. Look
 * at every picture before committing, as each one stays in the repo's history for good.
 */
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { chromium } from "@playwright/test";
import type { Page } from "@playwright/test";

const WIDTH = 780;
const HEIGHT = 900;
const SCREEN_POINTS = 402;
const STATUS_BAR_POINTS = 62;
const QUALITY = 0.55;
const RING = { light: "#b06a10", dark: "#e0a04a" } as const;
const MARK = "-mark.png";
const AMOUNT_BOX = { left: 29, right: 16, bottom: 0 };
const NO_EXTRA = { left: 0, right: 0, bottom: 0 };
const EXTRA_POINTS: Readonly<Record<string, typeof NO_EXTRA>> = {
  "add-a-bill-phone-3": AMOUNT_BOX,
  "see-your-take-home-pay-phone-2": AMOUNT_BOX,
  "set-up-flump-phone-2": { left: 23, right: 43, bottom: 0 },
  "change-your-breathing-room-phone-3": { left: 3, right: 138, bottom: 26 },
};

const [
  light,
  dark,
  out = join(import.meta.dirname, "../../../../apps/marketing/public/help-pictures"),
] = process.argv.slice(2);
if (!light || !dark) {
  throw new Error("usage: help-pictures.ts <light folder> <dark folder> [out folder]");
}

const dataUrl = (file: string) => `data:image/png;base64,${readFileSync(file).toString("base64")}`;

const draw = (page: Page, name: string, shot: string, mark: string, colour: string) =>
  page.evaluate(
    async ({ sources, width, height, screenPoints, statusBar, quality, colour, extra }) => {
      const [screen, part] = await Promise.all(
        sources.map(async (source) => {
          const image = new Image();
          image.src = source;
          await image.decode();
          const canvas = document.createElement("canvas");
          canvas.width = image.width;
          canvas.height = image.height;
          const context = canvas.getContext("2d", { willReadFrequently: true });
          context?.drawImage(image, 0, 0);
          const pixels = context?.getImageData(0, 0, image.width, image.height).data;
          return { canvas, pixels: new Uint32Array(pixels?.buffer ?? new ArrayBuffer(0)) };
        }),
      );
      if (!screen || !part) {
        return null;
      }
      const wide = screen.canvas.width;
      const { width: markWide, height: markHigh } = part.canvas;
      const probes = Array.from({ length: 400 }, (_, i) => {
        const at = Math.floor(((i + 0.5) / 400) * part.pixels.length);
        return { x: at % markWide, y: Math.floor(at / markWide), colour: part.pixels[at] };
      });
      const isAt = (left: number, top: number) =>
        probes.every((p) => screen.pixels[(top + p.y) * wide + left + p.x] === p.colour);
      const find = () => {
        for (let top = 0; top <= screen.canvas.height - markHigh; top += 1) {
          for (let left = 0; left <= wide - markWide; left += 1) {
            if (isAt(left, top)) {
              return { left, top };
            }
          }
        }
        return null;
      };
      const place = find();
      if (!place) {
        return null;
      }
      const point = wide / screenPoints;
      const tall = (wide * height) / width;
      const middle = place.top + markHigh / 2 - tall / 2;
      const from = Math.min(Math.max(middle, statusBar * point), screen.canvas.height - tall);
      const scale = width / wide;
      const picture = document.createElement("canvas");
      picture.width = width;
      picture.height = height;
      const pen = picture.getContext("2d");
      if (!pen) {
        return null;
      }
      pen.imageSmoothingQuality = "high";
      pen.drawImage(screen.canvas, 0, from, wide, tall, 0, 0, width, height);
      const gap = 5 * point;
      const edge = 2 * point * scale;
      const left = Math.max((place.left - gap - extra.left * point) * scale, edge);
      const top = Math.max((place.top - from - gap) * scale, edge);
      const right = Math.min(
        (place.left + markWide + gap + extra.right * point) * scale,
        width - edge,
      );
      const bottom = Math.min(
        (place.top - from + markHigh + gap + extra.bottom * point) * scale,
        height - edge,
      );
      pen.strokeStyle = colour;
      for (const [line, alpha] of [
        [edge * 3, 0.25],
        [edge, 1],
      ] as const) {
        pen.lineWidth = line;
        pen.globalAlpha = alpha;
        pen.beginPath();
        pen.roundRect(left, top, right - left, bottom - top, 14 * point * scale);
        pen.stroke();
      }
      return picture.toDataURL("image/webp", quality).split(",")[1] ?? null;
    },
    {
      sources: [dataUrl(shot), dataUrl(mark)],
      width: WIDTH,
      height: HEIGHT,
      screenPoints: SCREEN_POINTS,
      statusBar: STATUS_BAR_POINTS,
      quality: QUALITY,
      colour,
      extra: EXTRA_POINTS[name] ?? NO_EXTRA,
    },
  );

const folder = resolve(out);
mkdirSync(folder, { recursive: true });
const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  for (const [theme, from] of [
    ["light", light],
    ["dark", dark],
  ] as const) {
    const marks = readdirSync(from).filter((file) => file.endsWith(MARK));
    if (marks.length === 0) {
      throw new Error(`${from} has no pictures`);
    }
    for (const mark of marks) {
      const name = mark.slice(0, -MARK.length);
      const webp = await draw(page, name, join(from, `${name}.png`), join(from, mark), RING[theme]);
      if (!webp) {
        throw new Error(
          `${name} ${theme}: the marked part is not in the screenshot. Take it again.`,
        );
      }
      writeFileSync(join(folder, `${name}-${theme}.webp`), Buffer.from(webp, "base64"));
    }
    console.log(`${theme}: ${marks.length} pictures in ${folder}`);
  }
} finally {
  await browser.close();
}
