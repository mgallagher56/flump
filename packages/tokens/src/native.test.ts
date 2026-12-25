import { readFileSync } from "node:fs";
import { describe, expect, it } from "vite-plus/test";
import {
  colorKeys,
  compareKeys,
  flatten,
  renderNativeAppColours,
  renderNativeTokens,
  resolve,
  toBezier,
  toNativeColour,
  toNativeGradient,
  toNumber,
  toSize,
} from "../scripts/native-theme.js";
import { appColourNames, appColours, appColourTokens } from "./appColours.js";
import { BOTH, KNOWN_FAILURES, PASSING_PAIRS, pairContrast, pairLabel } from "./contrast.js";
import type { Theme } from "./contrast.js";
import { colors, semanticTokens, textStyles } from "./index.js";
import { nativeAppColours } from "./native-app-colours.generated.js";
import * as native from "./native.generated.js";
import { nativeColour, nativeOwnColour } from "./nativeOwnColour.js";
import { ownColourValues } from "./ownColour.js";

const committed = readFileSync(new URL("./native.generated.ts", import.meta.url), "utf8");
const themes = { light: native.light, dark: native.dark };

describe("native.generated.ts", () => {
  it("is in step with the authored tokens (regenerating gives the committed file byte for byte)", () => {
    // Fails when a token changes without `bun run --cwd packages/tokens generate:tokens`.
    expect(renderNativeTokens()).toBe(committed);
  });

  it("has no color-mix: React Native cannot parse it, so the generator writes plain rgba", () => {
    expect(committed).not.toContain("color-mix");
    // By hand: #0b6b5d is rgb(11, 107, 93); 18% of it mixed with transparent is that colour at 0.18.
    expect(toNativeColour("color-mix(in oklab, #0b6b5d 18%, transparent)")).toBe(
      "rgba(11, 107, 93, 0.18)",
    );
    expect(() => toNativeColour("color-mix(in oklab, #0b6b5d 18%, #ffffff)")).toThrow(/color-mix/);
  });

  it("has no imports and says it is generated", () => {
    expect(committed).not.toMatch(/^\s*import\s/m);
    expect(committed).not.toMatch(/\brequire\(/);
    expect(committed.split("\n")[1]).toContain("generated, do not edit");
  });

  it("light and dark have identical key sets", () => {
    expect(Object.keys(native.dark.colors)).toEqual(Object.keys(native.light.colors));
    expect(Object.keys(native.dark.shadows)).toEqual(Object.keys(native.light.shadows));
    expect(Object.keys(native.dark.gradients)).toEqual(Object.keys(native.light.gradients));
  });

  it("has every semantic colour path, with Panda's DEFAULT folding", () => {
    expect(Object.keys(native.light.colors)).toEqual(colorKeys);
    expect(colorKeys).toEqual([...flatten(semanticTokens.colors).keys()].sort(compareKeys));
    for (const key of [
      "accent",
      "accent.subtle",
      "border",
      "primary",
      "surface",
      "surface.canvas",
      "chart.band",
    ]) {
      expect(native.light.colors).toHaveProperty([key]);
    }
    expect(colorKeys.some((k) => k.includes("DEFAULT"))).toBe(false);
  });

  it("resolves every reference to a concrete hex or rgba value", () => {
    for (const theme of Object.values(themes)) {
      for (const [key, value] of Object.entries(theme.colors)) {
        expect(value, key).toMatch(/^(#[0-9a-f]{6}|rgba\(\d+, \d+, \d+, [\d.]+\))$/i);
      }
      for (const value of Object.values(theme.shadows)) {
        expect(value).not.toContain("{");
      }
      for (const [key, gradient] of Object.entries(theme.gradients)) {
        for (const stop of gradient.stops) {
          expect(stop.color, key).toMatch(/^(#[0-9a-f]{6}|rgba\(\d+, \d+, \d+, [\d.]+\))$/i);
        }
      }
    }
  });

  it("emits the stamp shadows and the material gradients mobile draws (M1)", () => {
    expect(native.light.shadows.stamp).toBe(
      "inset 0 1px 0 0 rgba(255, 255, 255, 0.8), inset 0 -2px 3px 0 rgba(15, 42, 42, 0.16), 0 1px 2px 0 rgba(15, 42, 42, 0.18)",
    );
    expect(native.dark.shadows.stampSmall).toBe(
      "inset 0 1px 0 0 rgba(255, 255, 255, 0.1), inset 0 -1px 2px 0 rgba(0, 0, 0, 0.4), 0 1px 1px 0 rgba(0, 0, 0, 0.4)",
    );
    // stampSeal is web only: its ring is currentColor, which no token can hold.
    expect(Object.keys(native.light.gradients)).toEqual([
      "buttonPrimary",
      "stampDisc",
      "tabCurrent",
    ]);
    // By hand: text.onContrast #f8fcfa is 248, 252, 250; 32% is alpha 0.32; transparent takes its
    // neighbour's colour at 0, as CSS's premultiplied fade does.
    expect(native.light.gradients.tabCurrent).toEqual({
      type: "linear",
      angle: 180,
      stops: [
        { offset: 0, color: "rgba(248, 252, 250, 0.32)" },
        { offset: 1, color: "rgba(248, 252, 250, 0)" },
      ],
    });
    // circle at 40% 30% reaches its farthest corner (1, 1) at hypot(0.6, 0.7) = 0.922.
    expect(native.dark.gradients.stampDisc).toEqual({
      type: "radial",
      cx: 0.4,
      cy: 0.3,
      r: 0.922,
      stops: [
        { offset: 0, color: "#3a414b" },
        { offset: 0.72, color: "#2a3038" },
      ],
    });
  });

  it("keeps the authored values, alpha included", () => {
    expect(native.light.colors["surface.canvas"]).toBe(colors.mint[50].value);
    expect(native.dark.colors["surface.canvas"]).toBe(colors.dark.canvas.value);
    expect(native.light.colors["chart.band"]).toBe("rgba(11, 107, 93, 0.14)");
    expect(native.dark.colors["surface.scrim"]).toBe("rgba(5, 7, 9, 0.6)");
    expect(native.light.colors.border).toBe(colors.mint[250].value);
  });

  it("resolves semantic colours inside shadows per theme (the focus halo follows the theme)", () => {
    expect(native.light.shadows.focus).toBe("0 0 0 2px #f8fcfa, 0 0 0 4px #0b6b5d");
    expect(native.dark.shadows.focus).toBe("0 0 0 2px #1d2128, 0 0 0 4px #6fd0ba");
    expect(native.light.shadows.card).toContain("rgba(15, 42, 42, 0.08)");
    expect(Object.keys(native.light.shadows)).toEqual([
      "buttonOutline",
      "buttonPrimary",
      "card",
      "depth",
      "focus",
      "glass",
      "heroGlow",
      "inputInset",
      "navPill",
      "overlay",
      "paper",
      "radioChecked",
      "raised",
      "stamp",
      "stampSmall",
      "tabCurrent",
      "tabTrack",
      "topBar",
      "xs",
    ]);
    // W1 medium depth: the hero glow takes each theme's primary (teal #0b6b5d light, mint #6fd0ba
    // dark) at 45%, written as rgba for native.
    expect(native.light.shadows.heroGlow).toContain("rgba(11, 107, 93, 0.45)");
    expect(native.dark.shadows.heroGlow).toContain("rgba(111, 208, 186, 0.45)");
    // F2 materials: the glass light and the paper edge resolve per theme.
    expect(native.light.shadows.glass).toBe(
      "inset 0 1px 0 rgba(248, 252, 250, 0.14), 0 1px 2px rgba(15, 42, 42, 0.08), 0 4px 14px rgba(15, 42, 42, 0.07)",
    );
    expect(native.light.shadows.paper).toContain("inset 0 0 0 1px #c8dcd5");
    expect(native.dark.shadows.paper).toContain("inset 0 0 0 1px #303740");
  });

  it("emits lengths as unitless numbers, comfortable density only", () => {
    expect(native.spacing["4"]).toBe(16);
    expect(native.spacing["page.gutter.lg"]).toBe(40);
    expect(native.spacing["density.gap"]).toBe(16);
    expect(native.radii.xl).toBe(16);
    expect(native.radii.full).toBe(9999);
    expect(native.radii.card).toBe(16);
    expect(native.radii.panel).toBe(20);
    expect(native.radii.showcase).toBe(28);
    expect(native.sizes.touch).toBe(44);
    expect(native.sizes["density.control.md"]).toBe(40);
    expect(Object.keys(native.sizes).some((k) => k.includes("compact"))).toBe(false);
    expect(native.fontSizes.xs).toBe(12);
    expect(native.fontSizes["6xl"]).toBe(60);
  });

  it("emits a complete object per text style", () => {
    expect(Object.keys(native.textStyles)).toEqual(
      [...flatten(textStyles).keys()].sort(compareKeys),
    );
    expect(native.textStyles["heading.lg"]).toEqual({
      fontFamily: "heading",
      fontSize: 22,
      fontWeight: "600",
      lineHeight: 28.6,
      letterSpacing: -0.22,
    });
    expect(native.textStyles["numeric.hero"]).toMatchObject({
      fontSize: { min: 36, max: 48 },
      lineHeight: { min: 43.2, max: 57.6 },
      fontVariant: ["tabular-nums"],
    });
    for (const [key, style] of Object.entries(native.textStyles)) {
      expect("fontVariant" in style, key).toBe(key.startsWith("numeric."));
    }
  });

  it("emits motion, stacking and breakpoints as numbers", () => {
    expect(native.durations).toEqual({
      base: 200,
      draw: 600,
      drift: 16_000,
      fast: 120,
      instant: 0,
      loop: 800,
      pendingDelay: 200,
      pendingMinimum: 400,
      reveal: 150,
      scene: 900,
      slow: 320,
      step: 280,
    });
    expect(native.easings.standard).toEqual([0.2, 0.6, 0.2, 1]);
    expect(native.easings.settle).toEqual([0.16, 1, 0.3, 1]);
    expect(native.easings.drift).toEqual([0.37, 0, 0.63, 1]);
    expect(native.zIndex.modal).toBe(50);
    expect(native.zIndex.hide).toBe(-1);
    expect(native.breakpoints).toMatchObject({ md: 768, lg: 1024, nav: 768 });
  });
});

describe("generator helpers reject what they cannot translate", () => {
  it("lengths", () => {
    expect(toNumber("1.5rem")).toBe(24);
    expect(() => toNumber("2vw")).toThrow(/px or rem/);
    expect(toSize("clamp(2rem, 1.5rem + 2vw, 3rem)")).toEqual({ min: 32, max: 48 });
  });

  it("easings", () => {
    expect(() => toBezier("ease-in")).toThrow(/bezier/);
    expect(() => toBezier("cubic-bezier(0, 1)")).toThrow(/bezier/);
  });

  it("gradients", () => {
    expect(() =>
      toNativeGradient(
        "linear-gradient(180deg, #ffffff, transparent), linear-gradient(0deg, #ffffff, #000000)",
      ),
    ).toThrow(/one gradient layer/);
    expect(() =>
      toNativeGradient("radial-gradient(circle, transparent 0 60%, #ffffff 61% 63%)"),
    ).toThrow(/shape/);
    expect(() => toNativeGradient("linear-gradient(to bottom, #ffffff, #000000)")).toThrow(/angle/);
    expect(() => toNativeGradient("linear-gradient(180deg, currentColor, #000000)")).toThrow(
      /stop/,
    );
    expect(() => toNativeGradient("linear-gradient(180deg, #ffffff, #888888, #000000)")).toThrow(
      /position/,
    );
  });

  it("references", () => {
    expect(resolve({ base: "{colors.mint.50}", _dark: "{colors.dark.canvas}" }, "dark")).toBe(
      colors.dark.canvas.value,
    );
    expect(() => resolve("{colors.nope.1}", "light")).toThrow(/Unresolved/);
    expect(() => resolve({ base: 1 }, "light")).toThrow(/Cannot resolve/);
    expect(() => resolve("{colors.mint.50}", "light", ["colors.mint.50"])).toThrow(/Circular/);
  });

  it("natural key order", () => {
    expect(["10", "2", "page", "1"].sort(compareKeys)).toEqual(["1", "2", "10", "page"]);
    expect(["a.b", "a"].sort(compareKeys)).toEqual(["a", "a.b"]);
  });
});

// T1.17: the same contrast matrix as tokens.a11y.test.ts, run on the generated native values.
const nativeColor = (path: string, theme: Theme): string => {
  const key = path.replace(/\.DEFAULT$/, "");
  const value = themes[theme].colors[key as native.ColorKey];
  if (value === undefined) {
    throw new Error(`No native colour for ${path}`);
  }
  return value;
};

describe("the app colours on the phone", () => {
  const file = new URL("./native-app-colours.generated.ts", import.meta.url);

  it("are the committed file", () => {
    expect(readFileSync(file, "utf8")).toBe(renderNativeAppColours());
  });

  it.each(appColourNames)("%s changes the colours the website changes, and no others", (name) => {
    for (const theme of ["light", "dark"] as const) {
      const mint: Readonly<Record<string, string>> = native[theme].colors;
      expect(nativeAppColours[name][theme].colors).toEqual(
        Object.fromEntries(
          Object.entries(appColourTokens(name)[theme]).filter(
            ([path, value]) => mint[path] !== value,
          ),
        ),
      );
    }
  });

  it.each(appColourNames)("%s comes out the same worked out on the phone", (name) => {
    expect(nativeColour(appColours[name])).toEqual(nativeAppColours[name]);
  });

  it("include a person's own colour, in its shadows and gradients too", () => {
    const { light, dark } = nativeOwnColour("#d5a0d8");
    const own = ownColourValues("#d5a0d8");
    expect(light.colors["surface.hero"]).toBe(own.light.hero);
    expect(light.shadows.focus).toBe(`0 0 0 2px ${own.light.card}, 0 0 0 4px ${own.light.primary}`);
    expect(dark.colors["primary.solid"]).toBe(own.dark.primary);
  });

  it("carry a colour into the shadows drawn with it", () => {
    expect(nativeAppColours.sky.light.shadows.focus).toContain(appColours.sky.light.primary);
  });
});

describe("contrast matrix on the generated native theme", () => {
  it.each(PASSING_PAIRS)("$fg on $bg >= $min ($role, $themes)", (pair) => {
    for (const theme of pair.themes) {
      expect(pairContrast(pair, theme, nativeColor), pairLabel(pair, theme)).toBeGreaterThanOrEqual(
        pair.min,
      );
    }
  });

  it.each(KNOWN_FAILURES.length ? KNOWN_FAILURES : [null])("known failure %#", (row) => {
    if (!row) {
      return;
    }
    const worst = Math.min(...row.pair.themes.map((t) => pairContrast(row.pair, t, nativeColor)));
    expect(worst, row.finding).toBeLessThan(row.pair.min);
  });

  it("resolves the same pairs on both outputs for both themes", () => {
    expect(PASSING_PAIRS.length).toBeGreaterThan(100);
    expect(() => nativeColor("surface.nope", "light")).toThrow(/No native colour/);
    for (const theme of BOTH) {
      expect(nativeColor("surface.DEFAULT", theme)).toBeTruthy();
    }
  });
});

// W3 (app redesign): the onboarding and terms washes, the art panel's translucent card and the
// step entry duration, which replace `color-mix(in oklab, token(...) N%, transparent)` and
// `calc(token(durations.slow) * 0.875)` in OnboardingFlow and TermsAcceptanceScreen.
//
// Working. Mixing a colour with `transparent` in oklab interpolates with premultiplied alpha, and
// transparent contributes nothing but alpha 0, so `color-mix(in oklab, X p%, transparent)` is X at
// alpha p: the same colour, just translucent (the generator's own rule, tested above).
//   primary:      light teal.600 #0b6b5d = rgb(11, 107, 93); dark dark.primary #6fd0ba = rgb(111, 208, 186)
//   surface.card: light mint.950 #f8fcfa = rgb(248, 252, 250); dark dark.surface #1d2128 = rgb(29, 33, 40)
//   wash.soft    = primary 10% (OnboardingFlow page)      -> rgba(11, 107, 93, 0.1) / rgba(111, 208, 186, 0.1)
//   wash.DEFAULT = primary 14% (TermsAcceptanceScreen)    -> rgba(11, 107, 93, 0.14) / rgba(111, 208, 186, 0.14)
//   wash.strong  = primary 16% (OnboardingFlow art panel) -> rgba(11, 107, 93, 0.16) / rgba(111, 208, 186, 0.16)
//   cardTranslucent = surface.card 60% (art panel)        -> rgba(248, 252, 250, 0.6) / rgba(29, 33, 40, 0.6)
//   durations.step = slow 320ms x 0.875 = 280ms
describe("W3 onboarding wash, translucent card and step duration", () => {
  const expected = {
    "surface.wash.soft": {
      light: "rgba(11, 107, 93, 0.1)",
      dark: "rgba(111, 208, 186, 0.1)",
      mix: ["#0b6b5d", "#6fd0ba", 10],
    },
    "surface.wash": {
      light: "rgba(11, 107, 93, 0.14)",
      dark: "rgba(111, 208, 186, 0.14)",
      mix: ["#0b6b5d", "#6fd0ba", 14],
    },
    "surface.wash.strong": {
      light: "rgba(11, 107, 93, 0.16)",
      dark: "rgba(111, 208, 186, 0.16)",
      mix: ["#0b6b5d", "#6fd0ba", 16],
    },
    "surface.cardTranslucent": {
      light: "rgba(248, 252, 250, 0.6)",
      dark: "rgba(29, 33, 40, 0.6)",
      mix: ["#f8fcfa", "#1d2128", 60],
    },
  } satisfies Record<string, { light: string; dark: string; mix: [string, string, number] }>;

  it("keeps the exact colour each color-mix gave, in both themes", () => {
    for (const [key, { light, dark, mix }] of Object.entries(expected)) {
      const [lightHex, darkHex, percent] = mix;
      expect(toNativeColour(`color-mix(in oklab, ${lightHex} ${percent}%, transparent)`), key).toBe(
        light,
      );
      expect(toNativeColour(`color-mix(in oklab, ${darkHex} ${percent}%, transparent)`), key).toBe(
        dark,
      );
    }
    // The mixes start from the semantic colours the styles named.
    expect(nativeColor("primary", "light")).toBe("#0b6b5d");
    expect(nativeColor("primary", "dark")).toBe("#6fd0ba");
    expect(nativeColor("surface.card", "light")).toBe("#f8fcfa");
    expect(nativeColor("surface.card", "dark")).toBe("#1d2128");
  });

  it("authors the tokens with those values", () => {
    const authored = flatten(semanticTokens.colors);
    for (const [key, { light, dark }] of Object.entries(expected)) {
      const value = authored.get(key);
      expect(value, key).toBeDefined();
      expect(resolve(value, "light"), key).toBe(light);
      expect(resolve(value, "dark"), key).toBe(dark);
    }
  });

  it("writes them to the native theme as plain rgba, never color-mix", () => {
    for (const [key, { light, dark }] of Object.entries(expected)) {
      expect(nativeColor(key, "light"), key).toBe(light);
      expect(nativeColor(key, "dark"), key).toBe(dark);
      expect(nativeColor(key, "light")).not.toContain("color-mix");
      expect(nativeColor(key, "dark")).not.toContain("color-mix");
    }
  });

  it("has a 280ms step duration: durations.slow x 0.875", () => {
    expect(native.durations.slow * 0.875).toBe(280);
    expect(native.durations.step).toBe(280);
  });
});
