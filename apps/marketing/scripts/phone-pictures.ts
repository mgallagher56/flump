import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { basename, join, resolve } from "node:path";
import {
  PHONE_PICTURES_RECORD,
  phonePictureFingerprints,
} from "../../../scripts/lib/phone-pictures";
import { repoRoot } from "../../../scripts/lib/scan";

const COMPONENTS = resolve(import.meta.dir, "../src/components");
const PICTURES = {
  "site-home": "AppPhone/home",
  "site-budget": "AppPhoneTour/budget",
  "site-check-in": "AppPhoneTour/check-in",
};
const SHOWN_WIDTH = 720;
const SHOWN_HEIGHT = 1600;
const QUALITY = 82;
const PNG_WIDTH_BYTE = 16;
const PNG_HEIGHT_BYTE = 20;

function storePictures(folder: string) {
  const files = readdirSync(folder, { recursive: true, encoding: "utf8" });

  const checkedPictures = Object.entries(PICTURES).flatMap(([shot, picture]) =>
    ["light", "dark"].map((theme) => {
      const name = `${shot}-${theme}.png`;
      const file = files.find((path) => basename(path) === name);
      if (!file) {
        throw new Error(`${folder} has no ${name}`);
      }
      const from = join(folder, file);
      const png = readFileSync(from);
      const [width, height] = [png.readUInt32BE(PNG_WIDTH_BYTE), png.readUInt32BE(PNG_HEIGHT_BYTE)];
      if (width * SHOWN_HEIGHT !== height * SHOWN_WIDTH || width < SHOWN_WIDTH) {
        throw new Error(`${name} is ${width} x ${height}: take it on a Pixel 8 (1080 x 2400)`);
      }
      return { from, to: join(COMPONENTS, `${picture}-${theme}.webp`) };
    }),
  );

  for (const { from, to } of checkedPictures) {
    const size = ["-resize", String(SHOWN_WIDTH), String(SHOWN_HEIGHT)];
    const made = Bun.spawnSync([
      "cwebp",
      "-quiet",
      "-q",
      String(QUALITY),
      "-m",
      "6",
      ...size,
      from,
      "-o",
      to,
    ]);
    if (!made.success) {
      throw new Error(`cwebp could not make ${to}: ${made.stderr.toString()}`);
    }
    process.stdout.write(`${to} ${Math.round(Bun.file(to).size / 1024)} KB\n`);
  }
}

const [source] = process.argv.slice(2);
if (!source) {
  throw new Error("usage: phone-pictures.ts <folder of screenshots> | --look-unchanged");
}
if (source !== "--look-unchanged") {
  storePictures(source);
}
writeFileSync(
  join(repoRoot, PHONE_PICTURES_RECORD),
  `${JSON.stringify(phonePictureFingerprints(repoRoot), null, 2)}\n`,
);
