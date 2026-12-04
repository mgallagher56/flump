import { describe, expect, test } from "bun:test";
import { cpSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ICONS_DIR, parseIcon, readIcons, staleIconModules } from "./generate-icons";

/** A copy of packages/icons' sources and generated modules to break. */
function copyIcons(): string {
  const dir = mkdtempSync(join(tmpdir(), "icons-"));
  cpSync(join(ICONS_DIR, "svg"), join(dir, "svg"), { recursive: true });
  cpSync(join(ICONS_DIR, "src"), join(dir, "src"), { recursive: true });
  return dir;
}

describe("generate-icons --check", () => {
  test("regenerating from the checked-in SVGs changes nothing", () => {
    expect(staleIconModules()).toEqual([]);
  });

  test("an SVG edited without regenerating makes both modules stale", () => {
    const dir = copyIcons();
    const file = join(dir, "svg/house.svg");
    writeFileSync(
      file,
      readFileSync(file, "utf8").replace("M10 20.5V15h4v5.5", "M10 20.5V14h4v6.5"),
    );
    expect(staleIconModules(dir)).toEqual(["src/web.generated.ts", "src/native.generated.ts"]);
  });

  test("a hand edit to a generated module is caught", () => {
    const dir = copyIcons();
    const file = join(dir, "src/native.generated.ts");
    writeFileSync(file, readFileSync(file, "utf8").replace("w: 2.75", "w: 3"));
    expect(staleIconModules(dir)).toEqual(["src/native.generated.ts"]);
  });

  test("reads all 83 glyphs, with lucide's alias names", () => {
    const icons = readIcons();
    expect(icons).toHaveLength(83);
    expect(icons.find((i) => i.kebab === "house")?.aliases).toEqual(["Home"]);
  });
});

const svg = (inner: string, root = 'data-lucide="House"') =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" ${root}>${inner}</svg>`;

describe("parseIcon refuses what it does not know, so nothing is dropped", () => {
  test("a valid source", () => {
    expect(
      parseIcon("house.svg", svg('<path data-role="detail" data-w="1.6" d="M1 1h2"/>')),
    ).toEqual({
      kebab: "house",
      lucide: "House",
      aliases: [],
      parts: [{ role: "detail", d: "M1 1h2", w: 1.6 }],
    });
  });

  test.each([
    ["an unknown role", svg('<path data-role="shadow" d="M1 1h2"/>')],
    ["a fill on a part", svg('<path data-role="body" fill="#000" d="M1 1h2"/>')],
    ["a weight on a body", svg('<path data-role="body" data-w="2" d="M1 1h2"/>')],
    ["an element other than a path", svg('<circle cx="1"/>')],
    ["a gradient", svg('<linearGradient id="g"/><path data-role="body" d="M1 1h2"/>')],
    ["no lucide name", svg('<path data-role="body" d="M1 1h2"/>', "")],
    ["no parts", svg("")],
  ])("%s", (_, source) => {
    expect(() => parseIcon("house.svg", source)).toThrow();
  });
});
