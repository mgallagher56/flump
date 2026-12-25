import { createHash } from "node:crypto";
import { describe, expect, it } from "vite-plus/test";
import { appColours, colourTokens } from "./appColours.js";
import { ownColourSheet } from "./colourSheet.js";
import { COLOUR_SHEET_VERSION } from "./colourSheetVersion.js";
import { luminanceOf, pairContrast, pairLabel, PASSING_PAIRS, toRgb } from "./contrast.js";
import type { Theme } from "./contrast.js";
import { dark, light } from "./native.generated.js";
import { ownColourValues, wheelColour, wheelPoint } from "./ownColour.js";

const mint: Record<Theme, Readonly<Record<string, string>>> = {
  light: light.colors,
  dark: dark.colors,
};

/** The pairs of the contrast matrix that fall short in a picked colour. */
function shortPairs(hex: string): Array<string> {
  const picked = colourTokens(ownColourValues(hex));
  const colour = (path: string, theme: Theme): string => {
    const key = path.replace(/\.DEFAULT$/, "");
    const value = picked[theme][key] ?? mint[theme][key];
    if (value === undefined) {
      throw new Error(`no colour at ${path}`);
    }
    return value;
  };
  return PASSING_PAIRS.flatMap((pair) =>
    pair.themes
      .filter((theme) => pairContrast(pair, theme, colour) < pair.min)
      .map((theme) => `${hex}: ${pairLabel(pair, theme)}`),
  );
}

const lightness = (hex: string) => luminanceOf(toRgb(hex));

describe("a person's own colour", () => {
  // The faint ones too: next to grey, rounding to 8 bits moves a shade the most.
  it.each([0, 0.01, 0.03, 0.06, 0.1, 0.25, 0.5, 0.75, 1])(
    "passes every contrast pair that mint does all the way round the wheel, at strength %s",
    (strength) => {
      const round = Array.from({ length: 120 }, (_, at) => wheelColour({ hue: at * 3, strength }));
      expect(round.flatMap(shortPairs)).toEqual([]);
    },
  );

  it.each(["#000000", "#ffffff", "#ff0000", "#00ff00", "#0000ff", "#ffff00", "#ff00ff"])(
    "passes them for %s, which the wheel does not offer",
    (hex) => {
      expect(shortPairs(hex)).toEqual([]);
    },
  );

  it("keeps the hue that was picked in what the app shows", () => {
    for (const hue of [30, 90, 150, 210, 270, 330]) {
      const { light: shown, dark: atNight } = ownColourValues(wheelColour({ hue, strength: 0.7 }));
      for (const value of [shown.primary, shown.hero, atNight.primary, atNight.hero]) {
        const off = Math.abs(wheelPoint(value).hue - hue);
        expect(Math.min(off, 360 - off)).toBeLessThan(6);
      }
    }
  });

  it("keeps the strength that was picked", () => {
    const strengths = [0, 0.25, 0.5, 0.75].map((strength) => {
      const { light: shown, dark: atNight } = ownColourValues(wheelColour({ hue: 325, strength }));
      return [shown.primary, shown.hero, atNight.primary, atNight.hero].map(
        (value) => wheelPoint(value).strength,
      );
    });
    for (const [at, stronger] of strengths.slice(1).entries()) {
      for (const [value, strength] of stronger.entries()) {
        expect(strength).toBeGreaterThan((strengths[at]?.[value] ?? 1) + 0.05);
      }
    }
  });

  it("is as light as the named colours, so it looks like one of them", () => {
    const own = ownColourValues(appColours.violet.swatch[1]);
    expect(
      Math.abs(lightness(own.light.hero) - lightness(appColours.violet.light.hero)),
    ).toBeLessThan(0.06);
    expect(
      Math.abs(lightness(own.dark.hero) - lightness(appColours.violet.dark.hero)),
    ).toBeLessThan(0.01);
  });

  it("is grey from the middle of the wheel", () => {
    const grey = toRgb(wheelColour({ hue: 200, strength: 0 }));
    expect(Math.max(...grey) - Math.min(...grey)).toBeLessThanOrEqual(1);
  });
});

describe("the wheel", () => {
  it("finds a colour again where it was picked", () => {
    const point = wheelPoint(wheelColour({ hue: 262, strength: 0.6 }));
    expect(point.hue).toBeCloseTo(262, 0);
    expect(point.strength).toBeCloseTo(0.6, 1);
  });

  it("holds a colour stronger than its own at the rim", () => {
    expect(wheelPoint("#ff0000").strength).toBe(1);
  });
});

describe("the stylesheet of a person's own colour", () => {
  it("applies only while the page shows that colour, and never in a contrast theme", () => {
    const sheet = ownColourSheet("#d5a0d8");
    const { light: shown, dark: atNight } = ownColourValues("#d5a0d8");
    expect(sheet.startsWith("@media not (forced-colors: active) {")).toBe(true);
    expect(sheet).toContain(':root[data-colour="#d5a0d8"][data-theme="light"] {');
    expect(sheet).toContain(`--colors-surface-hero: ${shown.hero};`);
    expect(sheet).toContain(`--colors-surface-hero: ${atNight.hero};`);
  });

  it("has a version that changes with what is written, so no browser keeps an old one", () => {
    const sheets = ["#d5a0d8", "#7dbbdc", "#ff0000", "#808080"].map(ownColourSheet).join("");
    expect(COLOUR_SHEET_VERSION).toBe(
      createHash("sha256").update(sheets).digest("hex").slice(0, 8),
    );
  });
});
