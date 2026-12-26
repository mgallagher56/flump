/**
 * Puts new screenshots into the site's phone (AppPhone and AppPhoneTour):
 *   bun run --cwd apps/marketing phone-pictures <the folder E2E_OUT named>
 * Run it in the checkout the app was built from: it records what the screens' files were, so
 * check-phone-pictures can say when they change. How to take them: apps/mobile/e2e/README.md, "Take the website's phone pictures".
 */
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
/** The size `PhoneShot` draws, 9:20 as the Pixel 8's screen is. */
const WIDTH = 720;
const HEIGHT = 1600;
const QUALITY = 82;

const [folder] = process.argv.slice(2);
if (!folder) {
  throw new Error("usage: phone-pictures.ts <folder of screenshots>");
}
const files = readdirSync(folder, { recursive: true, encoding: "utf8" });

const jobs = Object.entries(PICTURES).flatMap(([shot, picture]) =>
  ["light", "dark"].map((theme) => {
    const name = `${shot}-${theme}.png`;
    const file = files.find((path) => basename(path) === name);
    if (!file) {
      throw new Error(`${folder} has no ${name}`);
    }
    const from = join(folder, file);
    // A PNG's width and height are the two 32-bit numbers from byte 16.
    const png = readFileSync(from);
    const [width, height] = [png.readUInt32BE(16), png.readUInt32BE(20)];
    if (width * HEIGHT !== height * WIDTH || width < WIDTH) {
      throw new Error(`${name} is ${width} x ${height}: take it on a Pixel 8 (1080 x 2400)`);
    }
    return { from, to: join(COMPONENTS, `${picture}-${theme}.webp`) };
  }),
);

// Every picture is found and measured before the first one is replaced, so the set stays together.
for (const { from, to } of jobs) {
  const size = ["-resize", String(WIDTH), String(HEIGHT)];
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

writeFileSync(
  join(repoRoot, PHONE_PICTURES_RECORD),
  `${JSON.stringify(phonePictureFingerprints(repoRoot), null, 2)}\n`,
);
