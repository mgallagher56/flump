import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { execFileSync, spawnSync } from "node:child_process";
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { phonePictureFingerprints, stalePhonePictures } from "./lib/phone-pictures";
import { repoRoot } from "./lib/scan";

const WATCHED = [
  "apps/mobile/src/components",
  "apps/mobile/src/screens",
  "apps/mobile/assets/grain",
  "apps/mobile/assets/orbs",
  "packages/ui/src/assets/orbs",
  "packages/tokens/src",
  "packages/finance-engine/src/sample-households",
];

const root = mkdtempSync(join(tmpdir(), "phone-pictures-"));
beforeAll(() => {
  for (const path of WATCHED) {
    cpSync(join(repoRoot, path), join(root, path), { recursive: true });
  }
  execFileSync("git", ["init", "-q"], { cwd: root });
  execFileSync("git", ["add", "-A"], { cwd: root });
});
afterAll(() => rmSync(root, { recursive: true, force: true }));

function staleAfter(file: string): Array<string> {
  const path = join(root, file);
  const before = readFileSync(path);
  const taken = phonePictureFingerprints(root);
  writeFileSync(path, "changed");
  const stale = stalePhonePictures(taken, phonePictureFingerprints(root));
  writeFileSync(path, before);
  return stale;
}

const takePictures = (folder: string) =>
  spawnSync("bun", [join(repoRoot, "apps/marketing/scripts/phone-pictures.ts"), folder], {
    encoding: "utf8",
  });

describe("the command that stores the pictures", () => {
  const shots = mkdtempSync(join(tmpdir(), "phone-shots-"));
  const shotSized = (width: number, height: number) => {
    const png = Buffer.alloc(24);
    png.writeUInt32BE(width, 16);
    png.writeUInt32BE(height, 20);
    writeFileSync(join(shots, "site-home-light.png"), png);
  };
  afterAll(() => rmSync(shots, { recursive: true, force: true }));

  test("stops when a screenshot is missing", () => {
    shotSized(1080, 2400);
    const { status, stderr } = takePictures(shots);
    expect(status).toBe(1);
    expect(stderr).toContain("has no site-home-dark.png");
  });

  test("stops when a screenshot is from another size of phone", () => {
    shotSized(1080, 2340);
    const { status, stderr } = takePictures(shots);
    expect(status).toBe(1);
    expect(stderr).toContain("site-home-light.png is 1080 x 2340");
  });
});

describe("the website's phone pictures", () => {
  test.each([
    ["apps/mobile/src/screens/Home/HomeBoard.tsx", ["home"]],
    ["apps/mobile/src/components/HomeLineGraph/HomeLineGraph.tsx", ["home"]],
    ["apps/mobile/src/components/KpiStrip/KpiStrip.styles.ts", ["budget"]],
    ["apps/mobile/src/screens/CheckIn/CheckIn.tsx", ["check-in"]],
    ["apps/mobile/src/components/TabBar/TabBar.tsx", ["home", "budget"]],
    ["apps/mobile/src/components/IconTile/IconTile.styles.ts", ["home", "budget"]],
    ["packages/ui/src/assets/orbs/rose-light.webp", ["home", "budget", "check-in"]],
    ["apps/mobile/assets/grain/grain-standard-light.webp", ["home", "budget", "check-in"]],
    ["apps/mobile/assets/orbs/sky-dark.webp", ["home", "budget", "check-in"]],
    ["apps/mobile/src/screens/Home/Home.test.tsx", []],
    ["apps/mobile/src/components/BudgetEntryForm/BudgetEntryForm.tsx", []],
  ])("a change to %s makes %p stale", (file, stale) => {
    expect(staleAfter(file)).toEqual(stale);
  });

  test("a watched file that is gone stops the check, so the warning cannot go quiet", () => {
    const orbs = join(root, "apps/mobile/src/components/OrbCluster");
    rmSync(orbs, { recursive: true });
    expect(() => phonePictureFingerprints(root)).toThrow("components/OrbCluster is gone");
    cpSync(join(repoRoot, "apps/mobile/src/components/OrbCluster"), orbs, { recursive: true });
  });

  test("a picture with no record is stale", () => {
    const now = { home: "a", budget: "b", "check-in": "c" };
    expect(stalePhonePictures({ home: "a", budget: "old" }, now)).toEqual(["budget", "check-in"]);
  });
});
