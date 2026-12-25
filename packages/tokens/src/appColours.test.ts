import { readFileSync } from "node:fs";
import { describe, expect, it } from "vite-plus/test";
import { renderAppColours } from "../scripts/app-colours-css.js";
import { appColourNames, appColours, appColourTokens } from "./appColours.js";
import type { AppColourName } from "./appColours.js";
import { COLOUR_VARIABLES } from "./colourSheet.js";
import { pairContrast, pairLabel, PASSING_PAIRS } from "./contrast.js";
import type { Theme } from "./contrast.js";
import { dark, light } from "./native.generated.js";

const mint: Record<Theme, Readonly<Record<string, string>>> = {
  light: light.colors,
  dark: dark.colors,
};
const names = appColourNames;

const colourIn = (name: AppColourName) => {
  const picked = appColourTokens(name);
  return (path: string, theme: Theme): string => {
    const key = path.replace(/\.DEFAULT$/, "");
    const value = picked[theme][key] ?? mint[theme][key];
    if (value === undefined) {
      throw new Error(`no colour at ${path}`);
    }
    return value;
  };
};

describe("the colours people can pick", () => {
  it("are Sky, Cobalt, Violet, Orchid and Rose beside mint", () => {
    expect(Object.keys(appColours)).toEqual(names);
    expect(names).toEqual(["sky", "cobalt", "violet", "orchid", "rose"]);
  });

  it.each(names)("%s passes every contrast pair that mint does, in both themes", (name) => {
    const colour = colourIn(name);
    const short = PASSING_PAIRS.flatMap((pair) =>
      pair.themes
        .filter((theme) => pairContrast(pair, theme, colour) < pair.min)
        .map((theme) => pairLabel(pair, theme)),
    );
    expect(short).toEqual([]);
  });

  it.each(names)("%s replaces real tokens, and only the brand's own", (name) => {
    for (const theme of ["light", "dark"] as const) {
      const paths = Object.keys(appColourTokens(name)[theme]);
      expect(paths.filter((path) => !(path in mint[theme]))).toEqual([]);
      // A chart, a status or an account's own colour never moves.
      expect(
        paths.filter(
          (path) =>
            !/^(?:primary|surface|border|text\.(?:onHero|heroFigure)|material)\b/.test(path),
        ),
      ).toEqual([]);
      expect(paths.filter((path) => path.startsWith("surface.tint"))).toEqual([]);
    }
  });

  it("reach the web app as the committed stylesheet", () => {
    const file = new URL("../../ui/src/assets/app-colours/app-colours.css", import.meta.url);
    // Fails when a colour changes without `bun run --cwd packages/tokens generate:tokens`.
    expect(readFileSync(file, "utf8")).toBe(renderAppColours());
  });

  it("give way to a contrast theme's own colours", () => {
    const outside = renderAppColours()
      .split(/^@media not \(forced-colors: active\) \{$[\s\S]*?^\}$/m)
      .join("");
    expect(renderAppColours()).toContain('[data-colour="sky"]');
    expect(outside).not.toContain("data-colour=");
  });

  it("name each variable as Panda does", () => {
    const { light: byDay, dark: byNight } = appColourTokens("sky");
    expect(new Set(Object.keys(COLOUR_VARIABLES))).toEqual(
      new Set([...Object.keys(byDay), ...Object.keys(byNight)]),
    );
    for (const [path, name] of Object.entries(COLOUR_VARIABLES)) {
      const words = path.replaceAll(".", "-").replaceAll(/[A-Z]/g, (l) => `-${l.toLowerCase()}`);
      expect(name).toBe(`--colors-${words}`);
    }
  });
});
