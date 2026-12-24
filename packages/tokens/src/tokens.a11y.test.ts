import { describe, expect, it } from "vite-plus/test";
import {
  BOTH,
  CHART_SERIES,
  contrast,
  GRAIN_PAIRS,
  KNOWN_FAILURES,
  luminanceOf,
  MINT_CARD_PAIRS,
  PASSING_PAIRS,
  POINTER_LIGHT_PAIRS,
  ROW_HOVER_PAIRS,
  PRIMARY_FOREGROUND_OK,
  SLIP_FOCUS_PAIR,
  SLIP_PAIRS,
  pairLabel,
  parseColor,
  STATUSES,
  SUBTLE_HOVER_PAIRS,
  pairContrast as sharedPairContrast,
  TEXTS,
  HERO_INFO_TINT_PAIRS,
  TREND_MARK_PAIRS,
  toRgb,
  WASH_PAIRS,
} from "./contrast.js";
import type { Pair, Rgb, Theme } from "./contrast.js";
import { colors, fontSizes, fonts, semanticTokens } from "./index.js";

/** Three numbers: a linear RGB colour, a CIE L*a*b* colour or a matrix row. */
type Triple = [number, number, number];

/** The value, or a clear failure when an expected entry is missing. */
function defined<T>(value: T | undefined): T {
  if (value === undefined) {
    throw new Error("expected a value");
  }
  return value;
}

/** One sRGB channel (0 to 1) to linear light, with the WCAG 2 threshold. */
const wcagLinear = (v: number) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);

// Standard WCAG relative luminance calculation
function getLuminance(hex: string): number {
  const cleanHex = hex.replace("#", "");
  const r = Number.parseInt(cleanHex.slice(0, 2), 16) / 255;
  const g = Number.parseInt(cleanHex.slice(2, 4), 16) / 255;
  const b = Number.parseInt(cleanHex.slice(4, 6), 16) / 255;

  return wcagLinear(r) * 0.2126 + wcagLinear(g) * 0.7152 + wcagLinear(b) * 0.0722;
}

function getContrastRatio(hex1: string, hex2: string): number {
  const lum1 = getLuminance(hex1);
  const lum2 = getLuminance(hex2);
  const brightest = Math.max(lum1, lum2);
  const darkest = Math.min(lum1, lum2);
  return (brightest + 0.05) / (darkest + 0.05);
}

describe("Tokens & Typography A11y Suite", () => {
  it("enforces a strict 12px (0.75rem) minimum floor on fontSizes", () => {
    const minSize = Number.parseFloat(fontSizes.xs.value);
    expect(minSize).toBeGreaterThanOrEqual(0.75); // 12px / 16px
  });

  it("provides 3-tier font stack definitions", () => {
    expect(fonts.display.value).toContain("Plus Jakarta Sans");
    expect(fonts.sans.value).toContain("Inter");
    expect(fonts.mono.value).toContain("ui-monospace");
    expect(fonts.mono.value).not.toMatch(/jetbrains/i);
  });

  it("enforces the canonical semantic token namespaces and eliminates redundancies", () => {
    const namespaces = Object.keys(semanticTokens.colors);
    // F2 (owner, 27 Nov 2026; STYLE-GUIDE 2.7) added the marketing orb sets and card materials, and
    // the logo "K2" (owner, 27 Nov 2026) its own tokens.
    expect(namespaces.sort()).toEqual(
      [
        "accent",
        "border",
        "chart",
        "logo",
        "material",
        "orb",
        "primary",
        "status",
        "surface",
        "text",
      ].sort(),
    );

    const legacyNamespaces = [
      "financial",
      "background",
      "canvas",
      "card",
      "popover",
      "muted",
      // "accent" left this list in E17: it is now the seventh namespace (owner decision), with its
      // own rules and tests below. It is not the old shadcn hover fill.
      "secondary",
      "destructive",
      "success",
      "warning",
      "info",
      "ring",
    ];

    for (const legacy of legacyNamespaces) {
      expect(semanticTokens.colors).not.toHaveProperty(legacy);
    }
  });

  it("removes duplicate dark.bg and trims purple and cyan to active steps", () => {
    expect((colors.dark as any).bg).toBeUndefined();
    expect(
      Object.keys(colors.purple)
        .map(Number)
        .sort((a, b) => a - b),
    ).toEqual([100, 400, 500, 600]);
    expect(
      Object.keys(colors.cyan)
        .map(Number)
        .sort((a, b) => a - b),
    ).toEqual([100, 400, 500, 600]);
  });

  it("verifies Light Mode primary text contrast exceeds WCAG AAA (7.0:1) on canvas and card", () => {
    for (const bg of ["surface.canvas", "surface.card"]) {
      const r = contrast(
        resolveColor("text.primary", "light"),
        resolveColor(bg, "light"),
        "#ffffff",
      );
      expect(r).toBeGreaterThanOrEqual(7.0);
    }
  });

  it("verifies Light Mode secondary & muted text contrast exceeds WCAG AA (4.5:1)", () => {
    for (const fg of ["text.secondary", "text.muted"]) {
      const r = contrast(
        resolveColor(fg, "light"),
        resolveColor("surface.canvas", "light"),
        "#ffffff",
      );
      expect(r).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("verifies Dark Mode text contrast meets WCAG AA (4.5:1)", () => {
    const canvas = resolveColor("surface.canvas", "dark");
    expect(contrast(resolveColor("text.primary", "dark"), canvas, canvas)).toBeGreaterThanOrEqual(
      7.0,
    );
    expect(contrast(resolveColor("text.muted", "dark"), canvas, canvas)).toBeGreaterThanOrEqual(
      4.5,
    );
  });
});

// ---------------------------------------------------------------------------
// Semantic token contrast matrix (E8 T01)
//
// Resolves semantic tokens to concrete colours per theme, composites rgba over
// the surface the token actually sits on, and checks WCAG contrast. Pairs that
// fail today are registered with `it.fails` and a finding id: the task that
// fixes the token flips them by moving the row into PASSING_PAIRS.
// ---------------------------------------------------------------------------

const REF = /^\{(.+)\}$/;

function lookup(root: unknown, path: Array<string>): unknown {
  let node: any = root;
  for (const key of path) {
    if (node === null || typeof node !== "object" || !(key in node)) {
      return undefined;
    }
    node = node[key];
  }
  return node;
}

function resolveRaw(value: unknown, theme: Theme, trail: Array<string>): string {
  if (typeof value === "string") {
    const ref = REF.exec(value);
    if (!ref) {
      return value;
    }
    const refPath = defined(ref[1]);
    const path = refPath.split(".");
    if (trail.includes(refPath)) {
      throw new Error(`Circular token reference: ${refPath}`);
    }
    // {colors.x.y} refs point at primitives; fall back to semantic tokens.
    const target =
      lookup({ colors }, path) ?? lookup({ colors: semanticTokens.colors }, path) ?? undefined;
    if (target === undefined) {
      throw new Error(`Unresolved token reference: ${value}`);
    }
    return resolveRaw(target, theme, [...trail, refPath]);
  }
  if (value && typeof value === "object" && "value" in (value as object)) {
    return resolveRaw((value as { value: unknown }).value, theme, trail);
  }
  if (value && typeof value === "object" && "base" in (value as object)) {
    const cond = value as { base: unknown; _dark?: unknown };
    return resolveRaw(
      theme === "dark" && cond._dark !== undefined ? cond._dark : cond.base,
      theme,
      trail,
    );
  }
  throw new Error(`Cannot resolve token value: ${JSON.stringify(value)}`);
}

/** Resolve a semantic path such as "surface.card" or "border" (-> border.DEFAULT) to a colour string. */
function resolveColor(path: string, theme: Theme): string {
  let node: any = lookup(semanticTokens.colors, path.split("."));
  if (node === undefined) {
    throw new Error(`Unresolved semantic token: ${path}`);
  }
  if (node && typeof node === "object" && !("value" in node)) {
    if (!("DEFAULT" in node)) {
      throw new Error(`Token group has no DEFAULT: ${path}`);
    }
    node = node.DEFAULT;
  }
  return resolveRaw(node, theme, []);
}

/** The shared matrix (./contrast.ts) resolved against the authored tokens. */
function pairContrast(pair: Pair, theme: Theme): number {
  return sharedPairContrast(pair, theme, resolveColor);
}

function assertPair(pair: Pair) {
  for (const theme of pair.themes) {
    const ratio = pairContrast(pair, theme);
    expect(ratio, pairLabel(pair, theme)).toBeGreaterThanOrEqual(pair.min);
  }
}

describe("Semantic token contrast matrix", () => {
  it("every semanticTokens.colors leaf defines base and _dark", () => {
    const missing: Array<string> = [];
    const walk = (node: any, path: Array<string>) => {
      if (node && typeof node === "object" && "value" in node) {
        const key = path.join(".");
        const v = node.value;
        const ok = typeof v === "object" && v !== null && "base" in v && "_dark" in v;
        if (!ok) {
          missing.push(key);
        }
        return;
      }
      for (const [k, child] of Object.entries(node)) {
        walk(child, [...path, k]);
      }
    };
    walk(semanticTokens.colors, []);
    expect(missing).toEqual([]);
  });

  it("resolveColor follows references and DEFAULT keys", () => {
    expect(resolveColor("surface.card", "dark").toLowerCase()).toBe("#1d2128");
    expect(resolveColor("surface.card", "light")).toBe("#f8fcfa");
    expect(resolveColor("primary", "light")).toBe(colors.teal[600].value);
    expect(resolveColor("border", "light")).toBe(colors.mint[250].value);
    expect(resolveColor("border.input", "light")).toBe(colors.mint[500].value);
    expect(resolveColor("border.input", "dark")).toBe(colors.dark.borderInput.value);
  });

  it("resolveColor throws on unresolved tokens and references", () => {
    expect(() => resolveColor("surface.nope", "light")).toThrow(/Unresolved/);
    expect(() => resolveColor("status", "light")).toThrow(/DEFAULT/);
    expect(() => resolveRaw("{colors.nope.500}", "light", [])).toThrow(/Unresolved/);
  });

  it("composites rgba over the surface it sits on", () => {
    const surface = resolveColor("surface.card", "dark");
    // rgba composites over the surface it sits on: white at 16% over the dark card.
    const ratio = contrast("rgba(255, 255, 255, 0.16)", surface, surface);
    expect(ratio).toBeCloseTo(1.64, 1);
    // Compositing over a different surface gives a different answer (not over white or black only).
    const onCanvas = contrast(
      "rgba(255, 255, 255, 0.16)",
      resolveColor("surface.canvas", "dark"),
      resolveColor("surface.canvas", "dark"),
    );
    expect(onCanvas).not.toBeCloseTo(ratio, 3);
    expect(toRgb("rgba(255, 255, 255, 0.5)", "#000000").map(Math.round)).toEqual([128, 128, 128]);
  });

  it("contrast matches known WCAG ratios", () => {
    expect(contrast("#000000", "#ffffff", "#ffffff")).toBeCloseTo(21, 5);
    expect(contrast("#ffffff", "#ffffff", "#ffffff")).toBeCloseTo(1, 5);
  });

  it("agrees with the legacy hex contrast helper", () => {
    const a = colors.slate[900].value;
    expect(contrast(a, "#ffffff", "#ffffff")).toBeCloseTo(getContrastRatio(a, "#ffffff"), 6);
  });

  it.each(PASSING_PAIRS)("$fg on $bg >= $min ($role, $themes)", (pair) => {
    assertPair(pair);
  });

  it("primary split reports computed ratios (accent vs solid)", () => {
    const r = (fg: string, bg: string, theme: Theme) =>
      pairContrast({ fg, bg, themes: [theme], min: 4.5, role: "text" }, theme);
    // Midnight and Mint: light buttons are charcoal with off-white labels, dark buttons are mint
    // with dark ink. By hand: #f8fcfa on #14171c is 17.4:1; #0e1a17 on #6fd0ba is 9.0:1.
    expect(r("primary.foreground", "primary.solid", "light")).toBeGreaterThanOrEqual(17);
    expect(r("primary.foreground", "primary.solid", "dark")).toBeGreaterThanOrEqual(8.5);
    expect(r("primary.foreground", "primary.hover", "dark")).toBeGreaterThanOrEqual(8.5);
    expect(r("primary", "surface.card", "dark")).toBeGreaterThanOrEqual(5.8);
    // The dark fill is the mint itself; the light fill is charcoal, not the teal text colour.
    expect(resolveColor("primary.solid", "dark")).toBe(resolveColor("primary", "dark"));
    expect(resolveColor("primary.solid", "light")).toBe(colors.mint[800].value);
    expect(resolveColor("primary", "dark")).toBe(colors.dark.primary.value);
  });

  it("border.input reaches 3:1 on every surface in both themes", () => {
    for (const theme of BOTH) {
      for (const bg of ["card", "canvas", "sunken", "overlay", "subtle"]) {
        const r = pairContrast(
          { fg: "border.input", bg: `surface.${bg}`, themes: [theme], min: 3, role: "ui" },
          theme,
        );
        expect(r).toBeGreaterThanOrEqual(3);
      }
    }
  });

  it("the harness fails on a deliberately violating pair (surface.card on surface.card is 1:1)", () => {
    const bad: Pair = {
      fg: "surface.card",
      bg: "surface.card",
      themes: BOTH,
      min: 3,
      role: "ui",
    };
    expect(() => assertPair(bad)).toThrow();
    expect(pairContrast(bad, "light")).toBeCloseTo(1, 5);
    // and a near-identical but distinct pair still fails the text threshold
    expect(() =>
      assertPair({
        fg: "surface.canvas",
        bg: "surface.sunken",
        themes: BOTH,
        min: 4.5,
        role: "text",
      }),
    ).toThrow();
  });

  it("a pair with an empty layer stack under its bg throws, naming the pair, instead of guessing a surface", () => {
    const empty: Pair = {
      fg: "text.primary",
      bg: "material.pointerLight",
      under: [],
      themes: BOTH,
      min: 4.5,
      role: "text",
    };
    expect(() => pairContrast(empty, "light")).toThrow(
      "text.primary on material.pointerLight >= 4.5 (text, light): the layer stack under the bg is empty",
    );
  });

  it("primary.foreground must NOT be used on forbidden status fills (measured < 4.5:1)", () => {
    const forbidden: Array<[string, Theme]> = [];
    for (const s of STATUSES) {
      for (const theme of BOTH) {
        if (!defined(PRIMARY_FOREGROUND_OK[s]).includes(theme)) {
          forbidden.push([s, theme]);
        }
      }
    }
    // The off-white label fails on the light warning fill, and the dark ink fails on the dark
    // danger fill (the danger button uses text.onContrast instead).
    expect(forbidden.map(([s, t]) => `${s}.${t}`).sort()).toEqual(
      ["danger.dark", "warning.light"].sort(),
    );
    for (const [s, theme] of forbidden) {
      const ratio = pairContrast(
        {
          fg: "primary.foreground",
          bg: `status.${s}.solid`,
          themes: [theme],
          min: 4.5,
          role: "text",
        },
        theme,
      );
      expect(ratio, `${s}.solid ${theme}`).toBeLessThan(4.5);
    }
  });

  describe.skipIf(KNOWN_FAILURES.length === 0)(
    "known failures (flip by moving the row to PASSING_PAIRS)",
    () => {
      for (const { finding, pair } of KNOWN_FAILURES) {
        it.fails(`[${finding}] ${pair.fg} on ${pair.bg} >= ${pair.min} (${pair.themes.join(", ")})`, () => {
          assertPair(pair);
        });
      }
    },
  );
});

/** A light-theme graphic pair on the plain hero with its fg drawn at `alpha`. */
const heroMarkAt = (path: string, alpha: number): Pair => ({
  fg: path,
  alpha,
  bg: "surface.hero",
  themes: ["light"],
  min: 3,
  role: "graphic",
});

describe("Home trend marks on the hero (app redesign W2)", () => {
  it("draws the fg at its opacity and alpha layers at theirs", () => {
    // Fully transparent ink is the ground itself; fully opaque ink is the plain pair.
    expect(pairContrast(heroMarkAt("text.onHero", 0), "light")).toBeCloseTo(1, 5);
    expect(pairContrast(heroMarkAt("text.onHero", 1), "light")).toBe(
      pairContrast({ ...heroMarkAt("text.onHero", 1), alpha: undefined }, "light"),
    );
  });

  it("keeps the hero info button's glyph at 3:1 on its tint at rest and on hover (owner answer 5)", () => {
    const ratios = HERO_INFO_TINT_PAIRS.flatMap((pair) =>
      pair.themes.map((theme) => [theme, Number(pairContrast(pair, theme).toFixed(2))]),
    );
    // Working in contrast.ts (HERO_INFO_TINT_PAIRS): rest 9.69 light and 5.61 dark, hover (40%)
    // 10.40 light and 3.81 dark.
    expect(ratios).toEqual([
      ["light", 9.69],
      ["dark", 5.61],
      ["light", 10.4],
      ["dark", 3.81],
    ]);
  });

  it("covers the plain hero, the grained hero and its worst corner in both themes", () => {
    const ratios = TREND_MARK_PAIRS.flatMap((pair) =>
      pair.themes.map((theme) => [theme, Number(pairContrast(pair, theme).toFixed(2))]),
    );
    // Working in contrast.ts (TREND_MARK_PAIRS).
    expect(ratios).toEqual([
      ["light", 3.26],
      ["dark", 5.88],
      ["light", 3.15],
      ["dark", 5.42],
      ["light", 3.0],
      ["dark", 4.35],
    ]);
  });
});

// ---------------------------------------------------------------------------
// E15 T1: new keys (scrim, series6..8, projection, band, baseline), dark surface steps, CVD
// ---------------------------------------------------------------------------

describe("E15 dark surface elevation steps", () => {
  it("canvas < card < overlay (sunken is a deliberate recess, ~1.03:1 under canvas) each differ by at least 1.05:1 so stacked surfaces stay legible", () => {
    const l = (s: string) => luminanceOf(toRgb(resolveColor(s, "dark")));
    const steps = [
      ["surface.canvas", "surface.card"],
      ["surface.card", "surface.overlay"],
    ] as const;
    for (const [lower, upper] of steps) {
      const ratio = (l(upper) + 0.05) / (l(lower) + 0.05);
      expect(ratio, `${upper} over ${lower}`).toBeGreaterThanOrEqual(1.05);
    }
  });
});

describe("E15 surface.scrim", () => {
  it("is translucent, defines both themes, and dims the card behind it", () => {
    for (const theme of BOTH) {
      const scrim = resolveColor("surface.scrim", theme);
      const { alpha } = parseColor(scrim);
      expect(alpha).toBeGreaterThan(0.3);
      expect(alpha).toBeLessThan(0.8);
      const card = resolveColor("surface.card", theme);
      // The composited backdrop must differ from the bare card (light ~2.5:1; dark can only dim an
      // already-dark card by ~1.1:1, so dark modals also rely on surface.overlay + elevation).
      expect(contrast(scrim, card, card), theme).toBeGreaterThanOrEqual(1.1);
    }
  });
});

describe("E15 chart.band (fill behind lines)", () => {
  it("is visible against the card (>= 1.1:1 once composited) without hiding the lines drawn over it", () => {
    for (const theme of BOTH) {
      const card = resolveColor("surface.card", theme);
      const band = resolveColor("chart.band", theme);
      expect(parseColor(band).alpha).toBeLessThan(0.3);
      expect(contrast(band, card, card), `band vs card ${theme}`).toBeGreaterThanOrEqual(1.1);
      // chart.primary line drawn across the band still reaches 3:1 against the composited band.
      expect(
        contrast(resolveColor("chart.primary", theme), band, card),
        `primary line on band ${theme}`,
      ).toBeGreaterThanOrEqual(3);
    }
  });
});

// Machado, Oliveira & Fernandes (2009) full-severity dichromacy matrices, applied in linear RGB.
const CVD: Record<string, [Triple, Triple, Triple]> = {
  protanopia: [
    [0.152286, 1.052583, -0.204868],
    [0.114503, 0.786281, 0.099216],
    [-0.003882, -0.048116, 1.051998],
  ],
  deuteranopia: [
    [0.367322, 0.860646, -0.227968],
    [0.280085, 0.672501, 0.047413],
    [-0.01182, 0.04294, 0.968881],
  ],
  tritanopia: [
    [1.255528, -0.076749, -0.178779],
    [-0.078411, 0.930809, 0.147602],
    [0.004733, 0.691367, 0.3039],
  ],
};

const toLinear = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);

function simulate(rgb: Rgb, kind: string): Triple {
  const lin = simulateIdentity(rgb);
  const matrix = defined(CVD[kind]);
  const apply = (row: Triple) =>
    Math.min(1, Math.max(0, row[0] * lin[0] + row[1] * lin[1] + row[2] * lin[2]));
  return [apply(matrix[0]), apply(matrix[1]), apply(matrix[2])];
}

/** Linear sRGB (D65) to CIE L*a*b*. */
function toLab([r, g, b]: Triple): Triple {
  const x = (0.4124564 * r + 0.3575761 * g + 0.1804375 * b) / 0.95047;
  const y = 0.2126729 * r + 0.7151522 * g + 0.072175 * b;
  const z = (0.0193339 * r + 0.119192 * g + 0.9503041 * b) / 1.08883;
  const f = (t: number) => (t > 216 / 24_389 ? Math.cbrt(t) : ((24_389 / 27) * t + 16) / 116);
  return [116 * f(y) - 16, 500 * (f(x) - f(y)), 200 * (f(y) - f(z))];
}

function deltaE76(a: Rgb, b: Rgb, kind: string): number {
  const p = toLab(simulate(a, kind));
  const q = toLab(simulate(b, kind));
  return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
}

/**
 * Minimum CIE76 deltaE between ADJACENT series under protan/deutan/tritan simulation.
 * A just-noticeable difference is ~2.3; 15 is roughly six JNDs, enough to tell two thin lines
 * apart at a glance. Measured minimum is recorded in docs/design/e15/tokens.md. Series that are
 * not adjacent may be close under CVD; charts must still add direct labels, markers or dashes.
 */
const MIN_CVD_DELTA_E = 15;

describe("E15 chart series CVD distinguishability", () => {
  for (const theme of BOTH) {
    it(`adjacent series differ by deltaE76 >= ${MIN_CVD_DELTA_E} under every CVD simulation (${theme})`, () => {
      for (let i = 1; i < CHART_SERIES.length; i++) {
        const a = toRgb(resolveColor(`chart.series${i}`, theme));
        const b = toRgb(resolveColor(`chart.series${i + 1}`, theme));
        for (const kind of Object.keys(CVD)) {
          expect(
            deltaE76(a, b, kind),
            `series${i} vs series${i + 1} (${kind}, ${theme})`,
          ).toBeGreaterThanOrEqual(MIN_CVD_DELTA_E);
        }
      }
    });
  }

  // Any two slices can meet, as a category with no amount leaves the ring. Expenses (5) beside
  // housing (1) or debt (3) falls short in light: docs/audit/plans/decisions/2026-12-24-budget-ring.md.
  it.each([
    ["chart.series1", "chart.series3"],
    ["chart.series1", "chart.series4"],
    ["chart.series1", "chart.other"],
    ["chart.series3", "chart.series4"],
    ["chart.series3", "chart.other"],
    ["chart.series4", "chart.series5"],
    ["chart.series4", "chart.other"],
    ["chart.series5", "chart.other"],
  ])("ring slices %s and %s stay apart in both themes, colour blindness included", (a, b) => {
    for (const theme of BOTH) {
      const [ra, rb] = [toRgb(resolveColor(a, theme)), toRgb(resolveColor(b, theme))];
      for (const kind of Object.keys(CVD)) {
        expect(deltaE76(ra, rb, kind), `${kind} ${theme}`).toBeGreaterThanOrEqual(MIN_CVD_DELTA_E);
      }
    }
  });

  it("also separates normal vision (sanity: simulation of identical colours is 0)", () => {
    const a = toRgb(resolveColor("chart.series1", "light"));
    expect(deltaE76(a, a, "deuteranopia")).toBe(0);
    expect(
      deltaE76(a, toRgb(resolveColor("chart.series2", "light")), "deuteranopia"),
    ).toBeGreaterThan(0);
  });

  it("keeps chart.wealth, chart.debt and chart.warning aligned with their series", () => {
    for (const theme of BOTH) {
      expect(resolveColor("chart.wealth", theme)).toBe(resolveColor("chart.series2", theme));
      expect(resolveColor("chart.debt", theme)).toBe(resolveColor("chart.series3", theme));
      expect(resolveColor("chart.warning", theme)).toBe(resolveColor("chart.series7", theme));
    }
  });

  it("uses apricot, not red, for liabilities (chart.debt hue 25-50 degrees)", () => {
    for (const theme of BOTH) {
      const [r, g, b] = toRgb(resolveColor("chart.debt", theme));
      const max = Math.max(r, g, b);
      const min = Math.min(r, g, b);
      const hue = (60 * (g - b)) / (max - min);
      expect(hue).toBeGreaterThan(25);
      expect(hue).toBeLessThan(50);
    }
  });
});

describe("E15 new colour keys exist with light and dark values", () => {
  it.each([
    "surface.scrim",
    "surface.hero",
    "chart.series6",
    "chart.series7",
    "chart.series8",
    "chart.other",
    "chart.projection",
    "chart.band",
    "chart.baseline",
  ])("%s", (key) => {
    const light = resolveColor(key, "light");
    const dark = resolveColor(key, "dark");
    expect(light).toBeTruthy();
    expect(dark).toBeTruthy();
    expect(light).not.toBe(dark);
  });
});

// ---------------------------------------------------------------------------
// Round 5, updated for Midnight and Mint: surface separation, hue separation, chart distinctness
// ---------------------------------------------------------------------------

/** Perceptual distance of two resolved colours under normal vision (CIE76, no CVD simulation). */
function deltaE(a: string, b: string, theme: Theme, under = "surface.card"): number {
  const u = resolveColor(under, theme);
  const pa = toLab(simulateIdentity(toRgb(resolveColor(a, theme), u)));
  const pb = toLab(simulateIdentity(toRgb(resolveColor(b, theme), u)));
  return Math.hypot(pa[0] - pb[0], pa[1] - pb[1], pa[2] - pb[2]);
}

function simulateIdentity([r, g, b]: Rgb): Triple {
  return [toLinear(r / 255), toLinear(g / 255), toLinear(b / 255)];
}

/** About one just-noticeable difference (2.3); every pair of page surfaces must clear it. */
const MIN_SURFACE_DELTA_E = 2;
const PAGE_SURFACES = ["canvas", "card", "sunken", "subtle", "overlay"];

describe("Round 5 page surface separation", () => {
  for (const theme of BOTH) {
    it(`canvas, card, sunken, subtle and overlay are pairwise distinguishable (${theme}, deltaE76 >= ${MIN_SURFACE_DELTA_E})`, () => {
      for (let i = 0; i < PAGE_SURFACES.length; i++) {
        for (let j = i + 1; j < PAGE_SURFACES.length; j++) {
          const a = `surface.${PAGE_SURFACES[i]}`;
          const b = `surface.${PAGE_SURFACES[j]}`;
          expect(deltaE(a, b, theme), `${a} vs ${b} (${theme})`).toBeGreaterThanOrEqual(
            MIN_SURFACE_DELTA_E,
          );
        }
      }
    });
  }

  // Midnight and Mint (owner, 24 Nov 2026): no cream or sand is left. Light surfaces lean mint
  // (green channel above red), dark surfaces are a cool charcoal (blue channel above red).
  it("light surfaces are mint (green > red), dark are cool charcoal (blue > red)", () => {
    for (const s of PAGE_SURFACES) {
      const [lr, lg] = toRgb(resolveColor(`surface.${s}`, "light"));
      expect(lg, `surface.${s} light`).toBeGreaterThan(lr);
      const [dr, , db] = toRgb(resolveColor(`surface.${s}`, "dark"));
      expect(db, `surface.${s} dark`).toBeGreaterThan(dr);
    }
  });

  it("the light hero is a solid mint block, distinct on every page surface (deltaE76 >= 20)", () => {
    expect(resolveColor("surface.hero", "light")).toBe(colors.mint[400].value);
    for (const s of PAGE_SURFACES) {
      expect(deltaE("surface.hero", `surface.${s}`, "light"), `${s} light`).toBeGreaterThanOrEqual(
        20,
      );
    }
  });

  // In dark the hero is a card (as in the Midnight mock-up): its edge and its mint figure mark it.
  it("the dark hero is a card whose figure is the mint (deltaE76 >= 20 from every page surface)", () => {
    expect(resolveColor("surface.hero", "dark")).toBe(resolveColor("surface.card", "dark"));
    expect(resolveColor("text.heroFigure", "dark")).toBe(colors.dark.primary.value);
    for (const s of PAGE_SURFACES) {
      expect(deltaE("text.heroFigure", `surface.${s}`, "dark"), `${s} dark`).toBeGreaterThanOrEqual(
        20,
      );
    }
  });
});

describe("Round 5 review follow-ups: projection and positive under CVD", () => {
  it("chart.projection is at least 15 deltaE from every chart series and accent (normal vision, both themes)", () => {
    for (const theme of BOTH) {
      for (const other of [
        ...CHART_SERIES,
        "chart.primary",
        "chart.accentPurple",
        "chart.accentCyan",
      ]) {
        expect(
          deltaE("chart.projection", other, theme),
          `projection vs ${other} ${theme}`,
        ).toBeGreaterThanOrEqual(15);
      }
    }
  });

  it("status.positive.solid is at least 15 deltaE from primary and chart.wealth under normal, protan, deutan and tritan simulation", () => {
    for (const theme of BOTH) {
      const pos = toRgb(resolveColor("status.positive.solid", theme));
      for (const other of ["primary", "chart.primary", "chart.wealth"]) {
        const o = toRgb(resolveColor(other, theme));
        expect(deltaE("status.positive.solid", other, theme)).toBeGreaterThanOrEqual(15);
        for (const kind of Object.keys(CVD)) {
          expect(
            deltaE76(pos, o, kind),
            `positive.solid vs ${other} (${kind}, ${theme})`,
          ).toBeGreaterThanOrEqual(MIN_CVD_DELTA_E);
        }
      }
    }
  });
});

describe("Round 5 hue and series separation", () => {
  const MIN_HUE_DELTA_E = 15;

  it("chart.wealth is distinguishable from chart.primary (deltaE76 >= 15, both themes)", () => {
    for (const theme of BOTH) {
      expect(deltaE("chart.wealth", "chart.primary", theme), theme).toBeGreaterThanOrEqual(
        MIN_HUE_DELTA_E,
      );
    }
  });

  it("chart.wealth stays distinguishable from chart.primary under every CVD simulation (>= 15)", () => {
    for (const theme of BOTH) {
      const a = toRgb(resolveColor("chart.wealth", theme));
      const b = toRgb(resolveColor("chart.primary", theme));
      for (const kind of Object.keys(CVD)) {
        expect(deltaE76(a, b, kind), `${kind} ${theme}`).toBeGreaterThanOrEqual(MIN_CVD_DELTA_E);
      }
    }
  });

  it("status.positive is clearly distinct from primary and from the teal chart series", () => {
    for (const theme of BOTH) {
      for (const [pos, other] of [
        ["status.positive.solid", "primary"],
        ["status.positive.solid", "chart.primary"],
        ["status.positive.solid", "chart.wealth"],
        ["status.positive.text", "primary"],
        ["status.positive.bg", "primary.subtle"],
      ] as const) {
        expect(deltaE(pos, other, theme), `${pos} vs ${other} ${theme}`).toBeGreaterThanOrEqual(
          pos.endsWith("bg") ? 10 : MIN_HUE_DELTA_E,
        );
      }
    }
  });

  it("status.positive is yellower than primary (hue angle in 70-125 degrees vs teal near 170)", () => {
    const hue = ([r, g, b]: Rgb) => {
      const max = Math.max(r, g, b);
      const min = Math.min(r, g, b);
      const d = max - min;
      const h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
      return (h * 60 + 360) % 360;
    };
    for (const theme of BOTH) {
      const pos = hue(toRgb(resolveColor("status.positive.solid", theme)));
      const pri = hue(toRgb(resolveColor("primary", theme)));
      expect(pos, `positive ${theme}`).toBeGreaterThan(70);
      expect(pos, `positive ${theme}`).toBeLessThan(125);
      expect(pri - pos, `primary vs positive ${theme}`).toBeGreaterThan(40);
    }
  });

  it("status.info is a muted blue, not indigo (hue 205-225 degrees; owner, 22 Dec 2026)", () => {
    for (const theme of BOTH) {
      const [r, g, b] = toRgb(resolveColor("status.info.solid", theme));
      const max = Math.max(r, g, b);
      const min = Math.min(r, g, b);
      const h = (60 * ((r - g) / (max - min) + 4) + 360) % 360;
      expect(max).toBe(b);
      expect(h).toBeGreaterThan(205);
      expect(h).toBeLessThan(225);
    }
  });

  it("chart.debt (apricot) is distinct from chart.primary and chart.wealth (deltaE76 >= 30)", () => {
    for (const theme of BOTH) {
      for (const other of ["chart.primary", "chart.wealth"]) {
        expect(deltaE("chart.debt", other, theme), `${other} ${theme}`).toBeGreaterThanOrEqual(30);
      }
    }
  });

  it("every area's ink is distinguishable from every other's (STYLE-GUIDE 2.4)", () => {
    const inks = [...CHART_SERIES.slice(0, 6), "chart.accounts"];
    for (const theme of BOTH) {
      for (const [i, ink] of inks.entries()) {
        for (const other of inks.slice(i + 1)) {
          expect(deltaE(ink, other, theme), `${ink} vs ${other} ${theme}`).toBeGreaterThanOrEqual(
            MIN_HUE_DELTA_E,
          );
        }
      }
    }
  });

  it("all eight series are pairwise distinguishable under normal vision (deltaE76 >= 15)", () => {
    for (const theme of BOTH) {
      for (let i = 0; i < CHART_SERIES.length; i++) {
        for (let j = i + 1; j < CHART_SERIES.length; j++) {
          const d = deltaE(defined(CHART_SERIES[i]), defined(CHART_SERIES[j]), theme);
          // series3 (debt) and series7 (warning) are both warm but stay clearly apart on the card.
          expect(d, `${CHART_SERIES[i]} vs ${CHART_SERIES[j]} ${theme}`).toBeGreaterThanOrEqual(
            MIN_HUE_DELTA_E,
          );
        }
      }
    }
  });

  it("chart.band is a teal alpha fill (green channel > red channel, low alpha)", () => {
    for (const theme of BOTH) {
      const { rgb, alpha } = parseColor(resolveColor("chart.band", theme));
      expect(alpha).toBeLessThan(0.3);
      expect(rgb[1]).toBeGreaterThan(rgb[0]);
      expect(Math.abs(rgb[1] - rgb[2])).toBeLessThan(40);
    }
  });

  // Mint fails as text or a light label on a light ground, so it is a fill there, never text, and
  // the label on a mint fill is the dark ink.
  it("mint is never text on a light ground, and its button label is the dark ink", () => {
    const mint = colors.mint[400].value;
    expect(contrast(mint, resolveColor("surface.card", "light"), mint)).toBeLessThan(3);
    expect(contrast(mint, resolveColor("surface.canvas", "light"), mint)).toBeLessThan(3);
    expect(contrast(colors.mint[950].value, mint, mint)).toBeLessThan(3);
    for (const theme of BOTH) {
      expect(
        pairContrast(
          { fg: "primary.foreground", bg: "primary.solid", themes: BOTH, min: 4.5, role: "text" },
          theme,
        ),
      ).toBeGreaterThanOrEqual(4.5);
    }
    expect(resolveColor("primary", "light")).not.toBe(mint);
  });
});

// ---------------------------------------------------------------------------
// E16 PR 1: domain tints (P9, D16 option a) and light card separation (plan 4.1)
// ---------------------------------------------------------------------------

const TINTS = ["teal", "apricot", "sage", "sky", "rose", "violet", "petrol"].map(
  (t) => `surface.tint.${t}`,
);

describe("E16 surface tints", () => {
  it.each(TINTS)(
    "%s carries text.primary, text.secondary and text.muted at 4.5:1 in both themes",
    (tint) => {
      for (const fg of TEXTS) {
        assertPair({ fg, bg: tint, themes: BOTH, min: 4.5, role: "text" });
      }
    },
  );

  // The SectionBand `teal` tone (owner choice "A", 2026-11-20, kept as a tone after Midnight and
  // Mint) carries links and focus rings. By hand: primary #0b6b5d on #c6e6dc is 4.81:1 (light)
  // and #6fd0ba on #1d3934 is 6.76:1 (dark).
  it("the links and controls on a teal marketing band keep their contrast", () => {
    assertPair({ fg: "primary", bg: "surface.tint.teal", themes: BOTH, min: 4.5, role: "text" });
    assertPair({
      fg: "border.focusRing",
      bg: "surface.tint.teal",
      themes: BOTH,
      min: 3,
      role: "ui",
    });
  });

  it("each tint is at least 2 deltaE76 from every page surface and every other tint", () => {
    for (const theme of BOTH) {
      for (const tint of TINTS) {
        const others = [
          ...PAGE_SURFACES.map((s) => `surface.${s}`),
          ...TINTS.filter((t) => t !== tint),
        ];
        for (const other of others) {
          expect(
            deltaE(tint, other, theme),
            `${tint} vs ${other} (${theme})`,
          ).toBeGreaterThanOrEqual(MIN_SURFACE_DELTA_E);
        }
      }
    }
  });

  it("in dark, each tint stands off surface.card enough for an icon tile to read (P77)", () => {
    // Before P77 the dark tints sat at 1.05 to 1.15:1 on the card. text.muted at 4.5:1 caps a
    // lighter tint at about 1.29:1, so 1.2:1 plus 10 deltaE76 is the visible floor, and the icon
    // (text.primary) keeps well over 3:1 on the tile.
    for (const tint of TINTS) {
      const ratio = getContrastRatio(
        resolveColor(tint, "dark"),
        resolveColor("surface.card", "dark"),
      );
      expect(ratio, `${tint} vs surface.card (dark)`).toBeGreaterThanOrEqual(1.2);
      expect(deltaE(tint, "surface.card", "dark")).toBeGreaterThanOrEqual(10);
      assertPair({ fg: "text.primary", bg: tint, themes: ["dark"], min: 3, role: "ui" });
    }
  });

  it("each tint's chart series reads at 3:1 as an icon on that tint (home section tiles)", () => {
    const PAIRS: Array<[string, string]> = [
      ["chart.series1", "surface.tint.teal"],
      ["chart.series2", "surface.tint.sage"],
      ["chart.series3", "surface.tint.apricot"],
      ["chart.series4", "surface.tint.violet"],
      ["chart.series5", "surface.tint.rose"],
      ["chart.series6", "surface.tint.sky"],
      ["chart.accounts", "surface.tint.petrol"],
    ];
    for (const [fg, bg] of PAIRS) {
      assertPair({ fg, bg, themes: BOTH, min: 3, role: "ui" });
    }
  });

  it("the home section tints never pass for a status background (C8)", () => {
    const STATUS_BGS = ["positive", "warning", "danger", "info", "neutral"].map(
      (s) => `status.${s}.bg`,
    );
    for (const theme of BOTH) {
      for (const tint of ["sky", "rose", "violet"].map((t) => `surface.tint.${t}`)) {
        for (const bg of STATUS_BGS) {
          expect(deltaE(tint, bg, theme), `${tint} vs ${bg} (${theme})`).toBeGreaterThanOrEqual(5);
        }
      }
    }
  });

  it("tints differ between themes", () => {
    for (const tint of TINTS) {
      expect(resolveColor(tint, "light")).not.toBe(resolveColor(tint, "dark"));
    }
  });
});

describe("E16 light card separation", () => {
  it("the card edge (border.DEFAULT) reads against the canvas and the card at 1.3:1 or more", () => {
    for (const theme of BOTH) {
      const edge = resolveColor("border", theme);
      for (const s of ["surface.canvas", "surface.card"]) {
        const bg = resolveColor(s, theme);
        expect(contrast(edge, bg, bg), `${s} (${theme})`).toBeGreaterThanOrEqual(1.3);
      }
    }
  });
});

// ---------------------------------------------------------------------------
// E17: the accent namespace ("Damson"). See docs/design/e17-options/README.md.
// ---------------------------------------------------------------------------

/** Surfaces the accent may be drawn on as an icon, a shape, a line or text. */
const ACCENT_GROUNDS = ["surface.card", "surface.canvas", "accent.subtle"];
/** Every colour that says something about money or state: the accent must read as none of them. */
const MEANING_COLOURS = [
  ...STATUSES.flatMap((s) => [`status.${s}.solid`, `status.${s}.text`]).filter(
    (t) => !t.startsWith("status.neutral"),
  ),
  "chart.debt",
  "chart.warning",
  "chart.wealth",
];
const MIN_ACCENT_MEANING_DELTA_E = 25;
const MIN_ACCENT_TINT_DELTA_E = 5;

describe("E17 accent namespace", () => {
  it("has exactly the four roles", () => {
    expect(Object.keys(semanticTokens.colors.accent).sort()).toEqual(
      ["DEFAULT", "border", "onHero", "subtle"].sort(),
    );
  });

  it.each(ACCENT_GROUNDS)("accent carries text at 4.5:1 on %s in both themes", (bg) => {
    assertPair({ fg: "accent", bg, themes: BOTH, min: 4.5, role: "text" });
  });

  it("accent.subtle carries text.primary, text.secondary and text.muted at 4.5:1 in both themes", () => {
    for (const fg of TEXTS) {
      assertPair({ fg, bg: "accent.subtle", themes: BOTH, min: 4.5, role: "text" });
    }
  });

  it("the controls that may sit on an accent.subtle card keep their contrast", () => {
    assertPair({ fg: "primary", bg: "accent.subtle", themes: BOTH, min: 4.5, role: "text" });
    assertPair({ fg: "border.input", bg: "accent.subtle", themes: BOTH, min: 3, role: "ui" });
    assertPair({ fg: "border.focusRing", bg: "accent.subtle", themes: BOTH, min: 3, role: "ui" });
  });

  it("accent.onHero is a 3:1 shape on surface.hero in both themes", () => {
    assertPair({ fg: "accent.onHero", bg: "surface.hero", themes: BOTH, min: 3, role: "graphic" });
  });

  it("chart.accent is the accent, and a 3:1 line on a card", () => {
    for (const theme of BOTH) {
      expect(resolveColor("chart.accent", theme)).toBe(resolveColor("accent", theme));
    }
    assertPair({ fg: "chart.accent", bg: "surface.card", themes: BOTH, min: 3, role: "graphic" });
  });

  // Under colour-vision simulation the plum sits close to the teal (measured minimum about 6.5,
  // deuteranopia, light), well under the 15 the adjacent series keep. So colour alone never tells
  // chart.accent from chart.primary: the dash and the direct label in rule C7 are mandatory. The
  // floor below only stops the two from collapsing into one colour.
  it("chart.accent stays apart from chart.primary under every CVD simulation, though never by colour alone", () => {
    for (const theme of BOTH) {
      const a = toRgb(resolveColor("chart.accent", theme));
      const b = toRgb(resolveColor("chart.primary", theme));
      for (const kind of Object.keys(CVD)) {
        const d = deltaE76(a, b, kind);
        expect(d, `chart.accent vs chart.primary (${kind}, ${theme})`).toBeGreaterThanOrEqual(5);
      }
    }
  });

  it(`accent is at least ${MIN_ACCENT_MEANING_DELTA_E} deltaE76 from every status colour and from debt, warning and wealth in charts`, () => {
    for (const theme of BOTH) {
      for (const other of MEANING_COLOURS) {
        expect(
          deltaE("accent", other, theme),
          `accent vs ${other} (${theme})`,
        ).toBeGreaterThanOrEqual(MIN_ACCENT_MEANING_DELTA_E);
      }
    }
  });

  it(`accent.subtle is at least ${MIN_ACCENT_TINT_DELTA_E} deltaE76 from every status background, page surface and domain tint`, () => {
    for (const theme of BOTH) {
      const others = [
        ...STATUSES.map((s) => `status.${s}.bg`),
        ...PAGE_SURFACES.map((s) => `surface.${s}`),
        ...TINTS,
        "primary.subtle",
      ];
      for (const other of others) {
        expect(
          deltaE("accent.subtle", other, theme),
          `accent.subtle vs ${other} (${theme})`,
        ).toBeGreaterThanOrEqual(MIN_ACCENT_TINT_DELTA_E);
      }
    }
  });

  it("the accent.subtle edge reads against its fill, like a card edge", () => {
    for (const theme of BOTH) {
      const bg = resolveColor("accent.subtle", theme);
      expect(contrast(resolveColor("accent.border", theme), bg, bg), theme).toBeGreaterThanOrEqual(
        1.3,
      );
    }
  });
});

/** Hue in degrees and HSL saturation (0 to 1) of an opaque colour. */
function hueAndSaturation(value: string): { hue: number; saturation: number } {
  const [r255, g255, b255] = toRgb(value);
  const r = r255 / 255;
  const g = g255 / 255;
  const b = b255 / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const delta = max - min;
  const lightness = (max + min) / 2;
  if (delta === 0) {
    return { hue: 0, saturation: 0 };
  }
  const saturation = delta / (1 - Math.abs(2 * lightness - 1));
  const sector =
    max === r ? ((g - b) / delta) % 6 : max === g ? (b - r) / delta + 2 : (r - g) / delta + 4;
  return { hue: (sector * 60 + 360) % 360, saturation };
}

// Owner report, 25 Nov 2026: the light logo drew in the charcoal button fill (primary.solid and
// primary.hover), so it read as a black ball. The mark has its own tokens in the brand teal and
// mint family, which reach 3:1 as a graphic on every surface the logo sits on.
describe("Logo mark tokens", () => {
  const MARK = ["primary.mark", "primary.markLit"];
  const LOGO_SURFACES = ["surface.canvas", "surface.card", "surface.overlay"];

  it.each(MARK)("%s is a brand teal or mint in both themes, never a neutral", (token) => {
    for (const theme of BOTH) {
      // Teal #0b6b5d sits at hue 171; mint #6fd0ba at 166. Charcoal #2c323b is hue 216 and
      // saturation 0.15, so a neutral fails both bounds.
      const { hue, saturation } = hueAndSaturation(resolveColor(token, theme));
      expect(hue, `${token} hue (${theme})`).toBeGreaterThanOrEqual(155);
      expect(hue, `${token} hue (${theme})`).toBeLessThanOrEqual(185);
      expect(saturation, `${token} saturation (${theme})`).toBeGreaterThanOrEqual(0.4);
    }
  });

  it.each(MARK.flatMap((fg) => LOGO_SURFACES.map((bg) => [fg, bg])))(
    "%s reaches 3:1 as a graphic on %s",
    (fg, bg) => {
      assertPair({ fg, bg, themes: BOTH, min: 3, role: "graphic" });
    },
  );
});

// The logo "K2" (owner, 27 Nov 2026): three glass bubbles in the chart series tones, held as the
// logo's own tokens. Logos are exempt from WCAG 1.4.11; the coordinator ruled the approved drawing
// ships as it is, so no contrast floor is set here for the glass. The favicon keeps 3:1.
describe("Logo K2 tokens", () => {
  const TONES = [
    ["logo.teal", "chart.series1"],
    ["logo.sky", "chart.series6"],
    ["logo.violet", "chart.series4"],
    ["logo.rose", "chart.series5"],
  ] as const;

  it.each(TONES)("%s has the values of %s in both themes", (logo, series) => {
    for (const theme of BOTH) {
      expect(resolveColor(logo, theme), `${logo} (${theme})`).toBe(resolveColor(series, theme));
    }
  });

  it("the glass backing is the off-white in light and the Midnight canvas in dark", () => {
    expect(resolveColor("logo.backing", "light")).toBe(resolveColor("surface.card", "light"));
    expect(resolveColor("logo.backing", "dark")).toBe(resolveColor("surface.canvas", "dark"));
  });

  it("the glint is the off-white in both themes, never pure white", () => {
    for (const theme of BOTH) {
      expect(resolveColor("logo.glint", theme).toLowerCase()).toBe("#f8fcfa");
    }
  });
});

// ---------------------------------------------------------------------------
// G4 (app redesign W1, MC3): text on a grained card at the tile's worst pixel, and the stamp
// glyph on its paper. `material.grain.*` is the colour of the tile's strongest speckle, so each
// row composites it over the surface (`under`) and measures the text on the result.
// ---------------------------------------------------------------------------

describe("G4 grain and stamp contrast matrix", () => {
  const rows = (fg: string, bg: string, under?: string) =>
    GRAIN_PAIRS.filter((p) => p.fg === fg && p.bg === bg && p.under === under);

  it("covers every text role on every grained surface, both strengths, both themes", () => {
    for (const under of ["surface.card", "surface.overlay"]) {
      for (const grain of ["material.grain.standard", "material.grain.figure"]) {
        // Link and outline-button ink is `primary`.
        for (const fg of ["text.primary", "text.muted", "primary"]) {
          const found = rows(fg, grain, under);
          expect(
            found.map((p) => [p.min, p.themes]),
            `${fg} on ${grain} over ${under}`,
          ).toEqual([[4.5, BOTH]]);
        }
        // Small secondary text in Midnight: 5:1, above the AA floor.
        expect(rows("text.onCard.secondary", grain, under).map((p) => [p.min, p.themes])).toEqual([
          [4.5, BOTH],
          [5, ["dark"]],
        ]);
      }
    }
    for (const grain of ["material.grain.standard", "material.grain.figure"]) {
      for (const fg of ["text.onHero", "text.heroFigure"]) {
        expect(rows(fg, grain, "surface.hero").map((p) => p.min)).toEqual([4.5]);
      }
    }
  });

  it("checks the stamp glyph in every area ink at 3:1 on the paper and its highlight", () => {
    const inks = [...CHART_SERIES.slice(0, 6), "accent"];
    for (const fg of inks) {
      for (const bg of ["material.stamp.paper", "material.stamp.highlight"]) {
        const found = GRAIN_PAIRS.filter((p) => p.fg === fg && p.bg === bg);
        expect(
          found.map((p) => [p.min, p.role, p.themes]),
          `${fg} on ${bg}`,
        ).toEqual([[3, "graphic", BOTH]]);
      }
    }
  });

  it("is part of the shared matrix, so the native theme runs it too", () => {
    for (const pair of GRAIN_PAIRS) {
      expect(PASSING_PAIRS).toContain(pair);
    }
  });

  it("composites the speckle: grain lowers the ratio in both themes", () => {
    for (const theme of BOTH) {
      const plain = pairContrast(
        { fg: "text.muted", bg: "surface.overlay", themes: [theme], min: 4.5, role: "text" },
        theme,
      );
      const grained = pairContrast(
        {
          fg: "text.muted",
          bg: "material.grain.standard",
          under: "surface.overlay",
          themes: [theme],
          min: 4.5,
          role: "text",
        },
        theme,
      );
      expect(grained, theme).toBeLessThan(plain);
    }
  });

  it("checks the neutral stamp's primary fallback and the small disc's muted glyph at 3:1", () => {
    // A neutral tile with no page area draws its glyph in `primary` (stamp-inks.css); the InfoTip
    // glyph is text.muted on the small stamp's disc (gradients.stampDisc: highlight to paper).
    for (const fg of ["primary", "text.muted"]) {
      for (const bg of ["material.stamp.paper", "material.stamp.highlight"]) {
        expect(
          PASSING_PAIRS.filter((p) => p.fg === fg && p.bg === bg).map((p) => [
            p.min,
            p.role,
            p.themes,
          ]),
          `${fg} on ${bg}`,
        ).toEqual([[3, "graphic", BOTH]]);
      }
    }
  });

  it("checks primary.foreground on the light primary button's lit face (12% off-white veil)", () => {
    const rows = PASSING_PAIRS.filter(
      (p) => p.fg === "primary.foreground" && p.bg === "primary" && p.veil,
    );
    expect(rows.map((p) => [p.veil, p.min, p.role, p.themes])).toEqual([
      [{ path: "text.onContrast", alpha: 0.12 }, 4.5, "text", ["light"]],
    ]);
    // The veil lowers the ratio: off-white text on a face lightened towards off-white.
    const row = defined(rows[0]);
    const plain = pairContrast({ ...row, veil: undefined }, "light");
    expect(pairContrast(row, "light")).toBeLessThan(plain);
  });

  it("composites a veil over the bg: white at 50% over black is mid grey", () => {
    // By hand: 0.5 x 255 = 127.5 per channel; luminance ((127.5/255 + 0.055)/1.055)^2.4 = 0.2140,
    // so white on it is (1.05) / (0.2140 + 0.05) = 3.98.
    const ratio = sharedPairContrast(
      {
        fg: "w",
        bg: "k",
        veil: { path: "w", alpha: 0.5 },
        themes: ["light"],
        min: 3,
        role: "text",
      },
      "light",
      (path) => (path === "w" ? "#ffffff" : "#000000"),
    );
    expect(ratio).toBeCloseTo(3.98, 2);
  });

  it("the 5:1 threshold fails text that clears only 4.5:1", () => {
    // By hand: #767676 on white is 4.54:1, above 4.5 and below 5.
    const ratio = contrast("#767676", "#ffffff", "#ffffff");
    expect(ratio).toBeGreaterThan(4.5);
    expect(ratio).toBeLessThan(5);
  });
});

// W4 (app redesign; coordinator sign-off, 3 Dec 2026): the check-in's net worth card is solid mint
// in light and the raised overlay step in Midnight. Its label and change line are text.secondary,
// its figure text.primary; each clears 4.5:1 on the fill in both themes.
describe("W4 mint card surface and its contrast rows", () => {
  it("is mint.400 in light and the Midnight overlay step in dark", () => {
    expect(resolveColor("surface.mintCard", "light")).toBe(colors.mint[400].value);
    expect(resolveColor("surface.mintCard", "dark")).toBe(colors.dark.surfaceOverlay.value);
  });

  it("covers every text the net worth card draws, at 4.5:1 in both themes", () => {
    expect(MINT_CARD_PAIRS.map((p) => [p.fg, p.bg, p.min, p.role, p.themes])).toEqual([
      ["text.primary", "surface.mintCard", 4.5, "text", BOTH],
      ["text.secondary", "surface.mintCard", 4.5, "text", BOTH],
    ]);
  });

  it("measures each row at its exact ratio", () => {
    const expected = new Map(
      Object.entries({
        "text.primary": { light: 8.24, dark: 11.48 },
        "text.secondary": { light: 5.19, dark: 8.67 },
      }),
    );
    for (const pair of MINT_CARD_PAIRS) {
      for (const theme of BOTH) {
        expect(sharedPairContrast(pair, theme, resolveColor), pairLabel(pair, theme)).toBeCloseTo(
          expected.get(pair.fg)?.[theme] ?? Number.NaN,
          2,
        );
      }
    }
  });

  it("is part of the shared matrix, so the native theme runs it too", () => {
    for (const pair of MINT_CARD_PAIRS) {
      expect(PASSING_PAIRS).toContain(pair);
    }
  });
});

// W4 follow-ups: the Budget account-link slip keeps its look in both themes, the off-white
// mint.950 in light and the raised overlay step in Midnight, from one semantic token. It draws the
// row name in text.primary, its line in text.secondary, the Link and Keep labels in primary and the
// disabled Keep label in text.muted; each clears 4.5:1 on the fill in both themes.
describe("W4 follow-ups slip surface and its contrast rows", () => {
  it("is mint.950 in light and the Midnight overlay step in dark", () => {
    expect(resolveColor("surface.slip", "light")).toBe(colors.mint[950].value);
    expect(resolveColor("surface.slip", "dark")).toBe(colors.dark.surfaceOverlay.value);
  });

  it("covers every text the slip draws, at 4.5:1 in both themes", () => {
    expect(SLIP_PAIRS.map((p) => [p.fg, p.bg, p.min, p.role, p.themes])).toEqual([
      ["text.primary", "surface.slip", 4.5, "text", BOTH],
      ["text.secondary", "surface.slip", 4.5, "text", BOTH],
      ["text.muted", "surface.slip", 4.5, "text", BOTH],
      ["primary", "surface.slip", 4.5, "text", BOTH],
    ]);
  });

  it("measures each row at its exact ratio", () => {
    const expected = new Map(
      Object.entries({
        "text.primary": { light: 14.655, dark: 11.476 },
        "text.secondary": { light: 9.228, dark: 8.667 },
        "text.muted": { light: 6.526, dark: 6.024 },
        primary: { light: 6.197, dark: 7.218 },
      }),
    );
    for (const pair of SLIP_PAIRS) {
      for (const theme of BOTH) {
        expect(sharedPairContrast(pair, theme, resolveColor), pairLabel(pair, theme)).toBeCloseTo(
          expected.get(pair.fg)?.[theme] ?? Number.NaN,
          2,
        );
      }
    }
  });

  it("is part of the shared matrix, so the native theme runs it too", () => {
    for (const pair of SLIP_PAIRS) {
      expect(PASSING_PAIRS).toContain(pair);
    }
  });

  it("keeps the focus ring at 3:1 on the slip, at its exact ratio", () => {
    expect(PASSING_PAIRS).toContain(SLIP_FOCUS_PAIR);
    const ring = PASSING_PAIRS.find((p) => p.fg === "border.focusRing" && p.bg === "surface.slip");
    expect(ring && [ring.fg, ring.bg, ring.min, ring.role, ring.themes]).toEqual([
      "border.focusRing",
      "surface.slip",
      3,
      "ui",
      BOTH,
    ]);
    const expected = { light: 6.197, dark: 7.218 };
    for (const theme of BOTH) {
      expect(ring && sharedPairContrast(ring, theme, resolveColor)).toBeCloseTo(expected[theme], 2);
    }
  });
});

// W4 (app redesign; coordinator sign-off, 3 Dec 2026): the check-in Update and No change hover
// fill. The prototype's color-mix(in oklab, primary.subtle 70%, primary 12%) leaves primary at
// 4.40:1 in light, so the mix is 74/8: still 82% opaque, with a smaller share of primary.
// Working: the OKLab mix of primary.subtle and primary at share 8/82 (Ottosson's matrices) comes
// to rgba(189.42, 220.13, 212.15) light and rgba(38.18, 66.39, 61.83) Midnight. The token is
// authored in the nearest whole channels, so the web and native carry the same value.
/** An sRGB colour as #rrggbb, each channel rounded. */
const hexOf = (rgb: Rgb) =>
  `#${rgb.map((c) => Math.round(c).toString(16).padStart(2, "0")).join("")}`;

describe("W4 check-in hover fill and its contrast rows", () => {
  it("is the 74/8 OKLab mix in whole channels at 82% alpha in both themes", () => {
    expect(resolveColor("primary.subtleHover", "light")).toBe("rgba(189, 220, 212, 0.82)");
    expect(resolveColor("primary.subtleHover", "dark")).toBe("rgba(38, 66, 62, 0.82)");
  });

  it("paints the signed fills on the card and the overlay", () => {
    const expected: Record<Theme, Record<string, string>> = {
      light: { "surface.card": "#c8e2db", "surface.overlay": "#c7e1da" },
      dark: { "surface.card": "#243c3a", "surface.overlay": "#273f3d" },
    };
    for (const theme of BOTH) {
      for (const [surface, hex] of Object.entries(expected[theme])) {
        const fill = toRgb(
          resolveColor("primary.subtleHover", theme),
          resolveColor(surface, theme),
        );
        expect(hexOf(fill), `${surface} ${theme}`).toBe(hex);
      }
    }
  });

  it("covers primary on the fill over the card and the overlay, at 4.5:1 in both themes", () => {
    expect(SUBTLE_HOVER_PAIRS.map((p) => [p.fg, p.bg, p.under, p.min, p.role, p.themes])).toEqual([
      ["primary", "primary.subtleHover", "surface.card", 4.5, "text", BOTH],
      ["primary", "primary.subtleHover", "surface.overlay", 4.5, "text", BOTH],
    ]);
  });

  it("measures each row at its signed ratio, each at or above 4.5:1", () => {
    const expected = new Map(
      Object.entries({
        "surface.card": { light: 4.677, dark: 6.39 },
        "surface.overlay": { light: 4.643, dark: 6.138 },
      }),
    );
    for (const pair of SUBTLE_HOVER_PAIRS) {
      for (const theme of BOTH) {
        const ratio = sharedPairContrast(pair, theme, resolveColor);
        // W4's rows each lie on one surface; a layer stack has no signed ratio here, so NaN fails.
        const under = pair.under ?? "surface.card";
        const signed =
          (typeof under === "string" ? expected.get(under)?.[theme] : undefined) ?? Number.NaN;
        expect(Math.abs(ratio - signed), pairLabel(pair, theme)).toBeLessThanOrEqual(0.002);
        expect(ratio, pairLabel(pair, theme)).toBeGreaterThanOrEqual(4.5);
      }
    }
  });

  it("is part of the shared matrix, so the native theme runs it too", () => {
    for (const pair of SUBTLE_HOVER_PAIRS) {
      expect(PASSING_PAIRS).toContain(pair);
    }
  });
});

// ---------------------------------------------------------------------------
// G14 (app redesign W2): text on Home's pointer-lit cards at the light's peak over the grain's
// worst pixel, both themes.
// ---------------------------------------------------------------------------

describe("G14 pointer light contrast matrix", () => {
  it("covers every text role on the pointer-lit card surfaces and grains at the light's peak", () => {
    const grounds: Array<[string, string]> = [
      ["surface.card", "material.grain.figure"],
      ["surface.overlay", "material.grain.figure"],
      ["surface.card", "material.grain.standard"],
    ];
    for (const [surface, grain] of grounds) {
      for (const fg of ["text.primary", "text.muted", "primary"]) {
        const found = POINTER_LIGHT_PAIRS.filter(
          (p) =>
            p.fg === fg &&
            p.bg === "material.pointerLight" &&
            Array.isArray(p.under) &&
            p.under[0] === surface &&
            p.under[1] === grain,
        );
        expect(
          found.map((p) => [p.min, p.themes]),
          `${fg} on pointerLight over ${surface} + ${grain}`,
        ).toEqual([[4.5, BOTH]]);
      }
      const secondary = POINTER_LIGHT_PAIRS.filter(
        (p) =>
          p.fg === "text.onCard.secondary" &&
          p.bg === "material.pointerLight" &&
          Array.isArray(p.under) &&
          p.under[0] === surface &&
          p.under[1] === grain,
      );
      expect(secondary.map((p) => [p.min, p.themes])).toEqual([
        [4.5, BOTH],
        [5, ["dark"]],
      ]);
    }
  });

  it("is part of the shared matrix, so the native theme runs it too", () => {
    for (const pair of POINTER_LIGHT_PAIRS) {
      expect(PASSING_PAIRS).toContain(pair);
    }
  });

  it("resolves material.pointerLight to the prototype's peak alpha in both themes", () => {
    expect(resolveColor("material.pointerLight", "light")).toBe("rgba(11, 107, 93, 0.08)");
    expect(resolveColor("material.pointerLight", "dark")).toBe("rgba(111, 208, 186, 0.07)");
  });
});

// ---------------------------------------------------------------------------
// The row hover and pressed layer (surface.hover): every text ink on a row clears its floor with
// the layer over each card ground the rows sit on, both themes.
// ---------------------------------------------------------------------------

describe("row hover layer contrast matrix", () => {
  it("covers every text role over a plain card and the grained card grounds", () => {
    const grounds = [
      ["surface.card"],
      ["surface.card", "material.grain.standard"],
      ["surface.overlay", "material.grain.standard"],
    ];
    for (const under of grounds) {
      const rows = ROW_HOVER_PAIRS.filter(
        (p) => p.bg === "surface.hover" && JSON.stringify(p.under) === JSON.stringify(under),
      );
      expect(
        rows.map((p) => [p.fg, p.min, p.themes]),
        `surface.hover over ${under.join(" + ")}`,
      ).toEqual([
        ["text.primary", 4.5, BOTH],
        ["text.onCard.secondary", 4.5, BOTH],
        ["text.muted", 4.5, BOTH],
        ["primary", 4.5, BOTH],
        ["text.onCard.secondary", 5, ["dark"]],
      ]);
    }
  });

  it("is part of the shared matrix, so the native theme runs it too", () => {
    for (const pair of ROW_HOVER_PAIRS) {
      expect(PASSING_PAIRS).toContain(pair);
    }
  });

  it("is translucent, so the card's grain and sheen show through it", () => {
    expect(resolveColor("surface.hover", "light")).toBe("rgba(11, 107, 93, 0.07)");
    expect(resolveColor("surface.hover", "dark")).toBe("rgba(5, 7, 9, 0.24)");
  });
});

// ---------------------------------------------------------------------------
// W3 (app redesign): text on the onboarding and terms washes and the art panel's translucent
// card, at each wash's peak and over the standard grain's worst pixel, both themes.
// ---------------------------------------------------------------------------

const grounds = (fg: string) =>
  WASH_PAIRS.filter((p) => p.fg === fg).map((p) => [p.bg, p.under, p.min, p.themes]);

describe("W3 wash and translucent card contrast matrix", () => {
  it("covers every text on the onboarding page, art panel and terms welcome panel", () => {
    const artPanel = [
      "surface.canvas",
      "surface.wash.soft",
      "surface.cardTranslucent",
      "surface.wash.strong",
    ];
    const termsPanel = ["surface.canvas", "surface.wash"];
    for (const fg of ["text.primary", "text.secondary"]) {
      expect(grounds(fg), fg).toEqual([
        ["surface.wash.soft", "surface.canvas", 4.5, BOTH],
        ["material.grain.standard", artPanel, 4.5, BOTH],
        ["material.grain.standard", termsPanel, 4.5, BOTH],
      ]);
    }
    // "Save and exit": the outline button's own face, grain over the page with the card layer at
    // its weakest (alpha 0).
    expect(grounds("primary")).toEqual([
      ["material.grain.standard", ["surface.canvas", "surface.wash.soft"], 4.5, BOTH],
    ]);
    // Its hover face: surface.subtle under the grain, with primary.emphasis ink.
    expect(grounds("primary.emphasis")).toEqual([
      ["material.grain.standard", ["surface.subtle"], 4.5, BOTH],
    ]);
    expect(WASH_PAIRS).toHaveLength(8);
  });

  it("measures the Save and exit hover face where its card layer is weakest", () => {
    // Hover fills the outline button with surface.subtle under the same card gradient and grain.
    // Worked in contrast.ts: light 7.40:1 and dark 7.65:1 at card alpha 0; the card only raises it.
    const hover = WASH_PAIRS.find((p) => p.fg === "primary.emphasis");
    if (hover === undefined) {
      throw new Error("WASH_PAIRS has no Save and exit hover row");
    }
    const fullCard: Pair = {
      ...hover,
      under: ["surface.subtle", { path: "surface.card", alpha: 0.7 }],
    };
    const expected = { light: 7.4, dark: 7.65 };
    for (const theme of BOTH) {
      const ratio = sharedPairContrast(hover, theme, resolveColor);
      expect(ratio).toBeCloseTo(expected[theme], 2);
      expect(sharedPairContrast(fullCard, theme, resolveColor)).toBeGreaterThan(ratio);
    }
  });

  it("measures Save and exit where the outline face's card layer is weakest", () => {
    // gradients.buttonOutline is surface.card at alpha 0.7 fading to 0. The card layer only raises
    // the ratio in both themes, so the row at alpha 0 is the worst point: full card is higher.
    const exit = WASH_PAIRS.find((p) => p.fg === "primary");
    if (exit === undefined) {
      throw new Error("WASH_PAIRS has no Save and exit row");
    }
    const fullCard: Pair = {
      ...exit,
      under: ["surface.canvas", "surface.wash.soft", "surface.card"],
    };
    const expected = { light: 4.53, dark: 6.39 };
    for (const theme of BOTH) {
      const ratio = sharedPairContrast(exit, theme, resolveColor);
      expect(ratio).toBeCloseTo(expected[theme], 2);
      expect(sharedPairContrast(fullCard, theme, resolveColor)).toBeGreaterThan(ratio);
    }
  });

  it("is part of the shared matrix, so the native theme runs it too", () => {
    for (const pair of WASH_PAIRS) {
      expect(PASSING_PAIRS).toContain(pair);
    }
  });

  it("stacks translucent layers bottom up before measuring", () => {
    // The art panel's ground is darker in light and lighter in dark than the bare canvas: each
    // teal or mint layer moves it towards the ink, which is why the peak is the worst case.
    const art = WASH_PAIRS[3];
    if (art === undefined) {
      throw new Error("WASH_PAIRS has no art panel row");
    }
    const bare: Pair = { ...art, bg: "surface.canvas", under: "surface.canvas" };
    for (const theme of BOTH) {
      expect(sharedPairContrast(art, theme, resolveColor)).toBeLessThan(
        sharedPairContrast(bare, theme, resolveColor),
      );
    }
  });
});
