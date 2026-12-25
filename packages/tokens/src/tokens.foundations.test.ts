import { describe, expect, it } from "vite-plus/test";
import {
  densityRadii,
  densitySizes,
  densitySpacing,
  durations,
  easings,
  elevationShadows,
  fontFamilies,
  fontSizes,
  fonts,
  fontWeights,
  MEDIUM_DEPTH_KEYS,
  motionKeyframes,
  pageSpacing,
  radii,
  semanticTokens,
  shadows,
  sizes,
  textStyles,
  zIndex,
} from "./index.js";

/** The value, or a clear failure when an expected entry is missing. */
function defined<T>(value: T | undefined): T {
  if (value === undefined) {
    throw new Error("expected a value");
  }
  return value;
}

type Leaf = { path: string; value: Record<string, string> };

/** Flatten a textStyles tree into `display`, `heading.xl`, ... leaves. */
function textStyleLeaves(node: Record<string, any>, trail: Array<string> = []): Array<Leaf> {
  return Object.entries(node).flatMap(([key, child]) =>
    "value" in child
      ? [{ path: [...trail, key].join("."), value: child.value as Record<string, string> }]
      : textStyleLeaves(child, [...trail, key]),
  );
}

const leaves = textStyleLeaves(textStyles);
const remOf = (v: string) => Number.parseFloat(v);

describe("E15 textStyles", () => {
  it("defines the full vocabulary", () => {
    expect(leaves.map((l) => l.path).sort()).toEqual(
      [
        "display",
        "pageTitle",
        "heading.xl",
        "heading.lg",
        "heading.md",
        "heading.sm",
        "body.lg",
        "body.md",
        "body.sm",
        "label.md",
        "label.sm",
        "numeric.hero",
        "numeric.unset",
        "numeric.kpi",
        "numeric.result",
        "numeric.lg",
        "numeric.md",
        "numeric.sm",
      ].sort(),
    );
  });

  it("every numeric style carries tabular-nums", () => {
    const numeric = leaves.filter((l) => l.path.startsWith("numeric."));
    expect(numeric).toHaveLength(7);
    for (const l of numeric) {
      expect(l.value.fontVariantNumeric, l.path).toBe("tabular-nums");
    }
  });

  it("keeps a 12px floor and 1.2 to 1.6 line heights, the page title's approved 1.15 aside", () => {
    for (const l of leaves) {
      const size = defined(l.value.fontSize);
      if (!size.startsWith("clamp(")) {
        expect(remOf(size), l.path).toBeGreaterThanOrEqual(0.75);
      }
      const lh = Number(l.value.lineHeight);
      // The page title (W1 spec 4, approved with the look on 2 Dec 2026): 1.15 at 32 to 48px.
      expect(lh, l.path).toBeGreaterThanOrEqual(l.path === "pageTitle" ? 1.15 : 1.2);
      expect(lh, l.path).toBeLessThanOrEqual(1.6);
    }
  });

  it("uses fluid clamp() only on display, pageTitle, heading.xl and numeric.hero, and clamp minimums stay >= 12px", () => {
    const fluid = leaves
      .filter((l) => defined(l.value.fontSize).startsWith("clamp("))
      .map((l) => l.path);
    expect(fluid.sort()).toEqual(["display", "heading.xl", "numeric.hero", "pageTitle"]);
    for (const l of leaves.filter((x) => fluid.includes(x.path))) {
      expect(remOf(defined(l.value.fontSize).replace("clamp(", ""))).toBeGreaterThanOrEqual(0.75);
    }
  });

  it("headings and display use the heading face, numeric uses the body face", () => {
    for (const l of leaves) {
      const expected =
        l.path === "display" || l.path === "pageTitle" || l.path.startsWith("heading.")
          ? fontFamilies.heading
          : fontFamilies.body;
      expect(l.value.fontFamily, l.path).toBe(expected);
    }
  });
});

describe("E16 type scale (PR 1, plan 4.2)", () => {
  it("every textStyle and fontWeights token stays at or below 700", () => {
    for (const l of leaves) {
      expect(Number(l.value.fontWeight), l.path).toBeLessThanOrEqual(700);
    }
    for (const [key, t] of Object.entries(fontWeights)) {
      expect(Number(t.value), key).toBeLessThanOrEqual(700);
    }
  });

  it("no textStyle sets uppercase or caps tracking (sentence case, P7.3)", () => {
    for (const l of leaves) {
      expect(l.value, l.path).not.toHaveProperty("textTransform");
      if (l.path.startsWith("label.")) {
        expect(l.value, l.path).not.toHaveProperty("letterSpacing");
      }
    }
  });

  it("numeric.hero is the bold fluid headline figure; numeric.unset is body size and regular", () => {
    const style = (p: string) => leaves.find((l) => l.path === p)?.value ?? {};
    expect(style("numeric.hero").fontWeight).toBe("700");
    expect(style("numeric.hero").fontSize).toMatch(/^clamp\(2\.25rem, .+, 3rem\)$/);
    expect(style("numeric.unset").fontSize).toBe(style("body.md").fontSize);
    expect(style("numeric.unset").fontWeight).toBe("400");
  });

  it("fontSizes 4xl to 6xl are 36, 48 and 60px", () => {
    expect(fontSizes["4xl"].value).toBe("2.25rem");
    expect(fontSizes["5xl"].value).toBe("3rem");
    expect(fontSizes["6xl"].value).toBe("3.75rem");
  });
});

describe("E15 font roles come from one place", () => {
  it("fonts.body/heading/numeric and the legacy keys derive from fontFamilies", () => {
    expect(fonts.body.value).toBe(fontFamilies.body);
    expect(fonts.heading.value).toBe(fontFamilies.heading);
    expect(fonts.numeric.value).toBe(fonts.body.value);
    expect(fonts.sans.value).toBe(fontFamilies.body);
    expect(fonts.display.value).toBe(fontFamilies.heading);
    expect(fonts.mono.value).toBe(fontFamilies.mono);
  });
});

/** The W1 medium depth set has its own rules (below), from the approved prototype. */
const isMediumDepth = (key: string) => (MEDIUM_DEPTH_KEYS as ReadonlyArray<string>).includes(key);

describe("E15 elevation", () => {
  it("every elevation shadow, and every semantic shadow, defines base and _dark", () => {
    for (const [key, token] of Object.entries(elevationShadows)) {
      const v = token.value as Record<string, string>;
      expect(v.base, `${key}.base`).toBeTruthy();
      expect(v._dark, `${key}._dark`).toBeTruthy();
    }
    for (const [key, token] of Object.entries(semanticTokens.shadows)) {
      expect((token.value as Record<string, string>)._dark, key).toBeTruthy();
    }
    for (const key of ["xs", "card", "raised", "overlay", "focus"]) {
      expect(elevationShadows).toHaveProperty(key);
    }
  });

  it("E16: the light card shadow has a contact shadow plus a soft lift layer", () => {
    expect(shadows.cardLight.value).toBe(
      "0 1px 2px rgba(15, 42, 42, 0.08), 0 4px 14px rgba(15, 42, 42, 0.07)",
    );
    expect((elevationShadows.card.value as Record<string, string>).base).toBe(
      "{shadows.cardLight}",
    );
  });

  it("keeps the legacy card, cardHover and floating keys", () => {
    for (const key of ["card", "cardHover", "floating"]) {
      expect(semanticTokens.shadows).toHaveProperty(key);
    }
  });

  it("light elevation values use only the deep-green ink 15, 42, 42 (no slate, blue or warm sand)", () => {
    const lights = [
      ...Object.entries(elevationShadows)
        .filter(([key]) => key !== "focus" && !isMediumDepth(key))
        .map(([key, t]) => [key, defined((t.value as Record<string, string>).base)] as const),
      ...Object.entries(shadows).map(([key, t]) => [key, t.value] as const),
    ].filter(([, v]) => v.includes("rgba("));
    expect(lights.length).toBeGreaterThanOrEqual(6);
    for (const [key, value] of lights) {
      for (const m of value.matchAll(/rgba\((\d+), (\d+), (\d+),/g)) {
        expect(m.slice(1, 4).map(Number), key).toEqual([15, 42, 42]);
      }
    }
  });

  it("every dark elevation key (except focus and the medium depth set) has the 1px hairline ring", () => {
    for (const [key, token] of Object.entries(elevationShadows)) {
      if (key === "focus" || isMediumDepth(key)) {
        continue;
      }
      expect((token.value as Record<string, string>)._dark, key).toContain(
        "0 0 0 1px rgba(255, 255, 255",
      );
    }
  });

  it("dark elevation is a hairline highlight, not a heavy black shadow", () => {
    for (const [key, token] of Object.entries(elevationShadows)) {
      if (key === "focus" || isMediumDepth(key)) {
        continue;
      }
      const dark = defined((token.value as Record<string, string>)._dark);
      expect(dark, key).toContain("inset 0 1px 0 rgba(255, 255, 255");
      for (const m of dark.matchAll(/rgba\(0, 0, 0, ([\d.]+)\)/g)) {
        expect(Number(m[1]), `${key} black alpha`).toBeLessThanOrEqual(0.3);
      }
    }
  });
});

describe("W1 medium depth (app redesign 2.1 to 2.11)", () => {
  const light = (key: string) =>
    defined(
      (elevationShadows[key as keyof typeof elevationShadows].value as Record<string, string>).base,
    );
  const dark = (key: string) =>
    defined(
      (elevationShadows[key as keyof typeof elevationShadows].value as Record<string, string>)
        ._dark,
    );

  it("names exactly the prototype's medium depth shadows, each with both themes", () => {
    expect([...MEDIUM_DEPTH_KEYS].sort()).toEqual(
      [
        "buttonOutline",
        "buttonPrimary",
        "depth",
        "heroGlow",
        "inputInset",
        "navPill",
        "radioChecked",
        "tabCurrent",
        "tabTrack",
        "topBar",
      ].sort(),
    );
    for (const key of MEDIUM_DEPTH_KEYS) {
      expect(elevationShadows).toHaveProperty(key);
      expect(light(key), key).not.toBe(dark(key));
    }
  });

  it("the card depth is a lit edge, a contact shadow and a clear lift (owner, 25 Dec 2026)", () => {
    // Prototype --p-shadow: edge 0.8 light / 0.1 dark; ink rgb(15 42 42) light, black dark.
    expect(light("depth")).toBe(
      "inset 0 1px 0 0 rgba(255, 255, 255, 0.8), 0 2px 4px 0 rgba(15, 42, 42, 0.07), 0 20px 36px -14px rgba(15, 42, 42, 0.26)",
    );
    expect(dark("depth")).toBe(
      "inset 0 1px 0 0 rgba(255, 255, 255, 0.1), 0 1px 2px 0 rgba(0, 0, 0, 0.3), 0 8px 20px -10px rgba(0, 0, 0, 0.55)",
    );
  });

  it("the hero glows in the primary colour, with its edge at 0.8 of the card edge", () => {
    // 0.8 x 0.8 = 0.64 light, 0.8 x 0.1 = 0.08 dark.
    expect(light("heroGlow")).toBe(
      "inset 0 1px 0 0 rgba(255, 255, 255, 0.64), inset 0 0 0 1px color-mix(in oklab, {colors.primary} 18%, transparent), 0 2px 4px 0 rgba(15, 42, 42, 0.08), 0 18px 36px -18px color-mix(in oklab, {colors.primary} 45%, transparent)",
    );
    expect(dark("heroGlow")).toContain("inset 0 1px 0 0 rgba(255, 255, 255, 0.08)");
    expect(dark("heroGlow")).toContain("0 2px 4px 0 rgba(0, 0, 0, 0.08)");
  });

  it("scales the lit edge per control as the prototype does", () => {
    // Top bar 0.5 x edge (0.4 / 0.05), input 0.6 x edge underneath (0.48 / 0.06).
    expect(light("topBar")).toBe(
      "inset 0 -1px 0 0 rgba(255, 255, 255, 0.4), 0 10px 24px -20px rgba(15, 42, 42, 0.5)",
    );
    expect(dark("topBar")).toBe(
      "inset 0 -1px 0 0 rgba(255, 255, 255, 0.05), 0 10px 24px -20px rgba(0, 0, 0, 0.5)",
    );
    expect(light("inputInset")).toBe(
      "inset 0 1px 2px 0 rgba(15, 42, 42, 0.08), inset 0 -1px 0 0 rgba(255, 255, 255, 0.48)",
    );
    expect(dark("inputInset")).toBe(
      "inset 0 1px 2px 0 rgba(0, 0, 0, 0.08), inset 0 -1px 0 0 rgba(255, 255, 255, 0.06)",
    );
    expect(light("buttonPrimary")).toBe(
      "inset 0 1px 0 0 rgba(255, 255, 255, 0.2), 0 1px 2px 0 rgba(15, 42, 42, 0.18), 0 6px 14px -6px rgba(15, 42, 42, 0.35)",
    );
    expect(light("tabTrack")).toBe("inset 0 1px 3px 0 rgba(15, 42, 42, 0.08)");
  });

  it("uses only the shadow ink (deep green light, black dark) and white highlights", () => {
    for (const key of MEDIUM_DEPTH_KEYS) {
      for (const [theme, value] of [
        ["light", light(key)],
        ["dark", dark(key)],
      ] as const) {
        const inks = [...value.matchAll(/rgba\((\d+), (\d+), (\d+), [\d.]+\)/g)].map((m) =>
          m.slice(1, 4).join(","),
        );
        const allowed = theme === "light" ? ["15,42,42", "255,255,255"] : ["0,0,0", "255,255,255"];
        for (const ink of inks) {
          expect(allowed, `${key} ${theme} ${ink}`).toContain(ink);
        }
        // A white layer is always a lit edge drawn inside the element, never a glow around it.
        for (const m of value.matchAll(/(?:^|, )(inset )?[^,(]*rgba\(255, 255, 255/g)) {
          expect(m[1], `${key} ${theme} white layer is inset`).toBe("inset ");
        }
      }
    }
  });
});

describe("E15 radii (round 5, tied to density)", () => {
  const sem = densityRadii.radii;
  const px = (v: string) => Number.parseFloat(v);
  const pair = (k: keyof typeof sem) => sem[k].value as { base: string; _compact: string };

  it("every semantic radius has a compact value no larger than its comfortable base", () => {
    for (const k of Object.keys(sem) as Array<keyof typeof sem>) {
      expect(px(pair(k)._compact), k).toBeLessThanOrEqual(px(pair(k).base));
    }
  });

  it("comfortable cards and trays are 16 and 24px, compact 8 and 12px; aliases match", () => {
    expect([pair("xl").base, pair("2xl").base]).toEqual(["16px", "24px"]);
    expect([pair("xl")._compact, pair("2xl")._compact]).toEqual(["8px", "12px"]);
    expect(pair("card")).toEqual(pair("xl"));
    expect(pair("tray")).toEqual(pair("2xl"));
    expect(pair("control")).toEqual(pair("md"));
  });

  it("adds the marketing soft cards' two steps: panel 20px and showcase 28px, halved when compact", () => {
    expect([pair("panel").base, pair("showcase").base]).toEqual(["20px", "28px"]);
    expect([pair("panel")._compact, pair("showcase")._compact]).toEqual(["10px", "14px"]);
    // Between the card and tray steps, and above the tray step: the scale keeps its order.
    expect(px(pair("panel").base)).toBeGreaterThan(px(pair("card").base));
    expect(px(pair("panel").base)).toBeLessThan(px(pair("tray").base));
    expect(px(pair("showcase").base)).toBeGreaterThan(px(pair("tray").base));
  });

  it("ordering sm <= md <= lg <= xl <= 2xl holds (non-strictly) within each density", () => {
    const steps = ["sm", "md", "lg", "xl", "2xl"] as const;
    for (const mode of ["base", "_compact"] as const) {
      for (let i = 1; i < steps.length; i++) {
        expect(px(pair(defined(steps[i]))[mode]), `${mode} ${steps[i]}`).toBeGreaterThanOrEqual(
          px(pair(defined(steps[i - 1]))[mode]),
        );
      }
    }
  });

  it("is additive: primitive radii keep every key and the preset wires the semantic set", () => {
    for (const k of ["none", "xs", "sm", "md", "lg", "xl", "2xl", "full"]) {
      expect(radii).toHaveProperty(k);
    }
    expect(semanticTokens.radii).toBe(densityRadii.radii);
  });
});

describe("E15 motion", () => {
  it("durations and easings are plain strings (reduced-motion handling is the consumer's)", () => {
    for (const d of Object.values(durations)) {
      expect(typeof d.value).toBe("string");
    }
    expect(Object.fromEntries(Object.entries(durations).map(([k, v]) => [k, v.value]))).toEqual({
      instant: "0ms",
      fast: "120ms",
      base: "200ms",
      slow: "320ms",
      loop: "800ms",
      reveal: "150ms",
      pendingDelay: "200ms",
      pendingMinimum: "400ms",
      draw: "600ms",
      scene: "900ms",
      drift: "16000ms",
      step: "280ms",
    });
    for (const e of Object.values(easings)) {
      expect(e.value).toMatch(/^cubic-bezier\(/);
    }
    expect(Object.keys(easings).sort()).toEqual(["drift", "enter", "exit", "settle", "standard"]);
  });

  it("the page title is the approved prototype's: 32 to 48px, 1.15, -0.02em, 700 (W1 spec 4)", () => {
    expect(textStyles.pageTitle.value).toMatchObject({
      fontSize: "clamp(2rem, 1.45rem + 1.8vw, 3rem)",
      lineHeight: "1.15",
      letterSpacing: "-0.02em",
      fontWeight: "700",
    });
  });

  it("drift moves an orb across and changes its size, and driftCross moves it up or down (G6, spec 5.2)", () => {
    expect(motionKeyframes.drift).toEqual({
      "0%, 100%": { transform: "translate3d(0, 0, 0) scale(1)" },
      "50%": { transform: "translate3d(var(--orb-dx), 0, 0) scale(1.04)" },
    });
    // Its own property, so the two can run a quarter cycle apart on one orb.
    expect(motionKeyframes.driftCross).toEqual({
      "0%, 100%": { translate: "0 0" },
      "50%": { translate: "0 var(--orb-dy)" },
    });
  });

  it("defines the motion keyframes", () => {
    expect(Object.keys(motionKeyframes).sort()).toEqual([
      "discloseClose",
      "discloseOpen",
      "drawAcross",
      "drawEnd",
      "drawUp",
      "drift",
      "driftCross",
      "fadeIn",
      "fadeOut",
      "pulse",
      "scaleIn",
      "scaleOut",
      "sceneGrow",
      "sceneRise",
      "settleUp",
      "sheetDown",
      "sheetInLeft",
      "sheetInRight",
      "sheetOutLeft",
      "sheetOutRight",
      "sheetUp",
      "shimmer",
      "slideInLeft",
      "slideInRight",
      "slideOutDown",
      "slideUp",
      "tick",
      "wash",
    ]);
  });
});

describe("E15 layout", () => {
  it("zIndex defines every preset-panda key plus header, in one strictly increasing order", () => {
    const order = [
      "hide",
      "base",
      "docked",
      "sticky",
      "header",
      "banner",
      "dropdown",
      "overlay",
      "modal",
      "popover",
      "toast",
      "tooltip",
      "skipLink",
    ] as const;
    // every key preset-panda defines must be overridden so none leaks through with a stale value
    for (const key of order) {
      expect(zIndex, key).toHaveProperty(key);
    }
    expect(Object.keys(zIndex).sort()).toEqual([...order].sort());
    const values = order.map((k) => Number(zIndex[k].value));
    expect(values).toEqual([-1, 0, 5, 10, 20, 25, 30, 40, 50, 55, 60, 65, 70]);
    for (let i = 1; i < values.length; i++) {
      expect(values[i]).toBeGreaterThan(defined(values[i - 1]));
    }
  });

  it("E16 P13 page template: 1200px content, 16/24/40 gutters, 20/32 top, 36 section gap (E17 5A)", () => {
    expect(sizes.page.max.value).toBe("1200px");
    const p = pageSpacing.page;
    expect([p.gutter.sm, p.gutter.md, p.gutter.lg].map((t) => t.value)).toEqual([
      "16px",
      "24px",
      "40px",
    ]);
    expect([p.top.sm.value, p.top.lg.value, p.section.value]).toEqual(["20px", "32px", "36px"]);
  });

  it("sizes provide control heights, compact heights and a 44px touch target", () => {
    expect(sizes.touch.value).toBe("44px");
    for (const k of ["sm", "md", "lg"] as const) {
      expect(remOf(sizes.control.compact[k].value)).toBeLessThan(remOf(sizes.control[k].value));
    }
  });

  it("density tokens have a comfortable base and a _compact override that is smaller", () => {
    for (const t of Object.values(densitySpacing.density)) {
      const v = t.value as Record<string, string>;
      expect(remOf(defined(v._compact))).toBeLessThan(remOf(defined(v.base)));
    }
    for (const t of Object.values(densitySizes.density.control)) {
      expect(t.value._compact).toContain("compact");
    }
  });
});
