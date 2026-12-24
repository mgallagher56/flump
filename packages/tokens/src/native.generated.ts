/**
 * Flump native theme: generated, do not edit.
 *
 * Source: packages/tokens/src (the same tokens the Panda preset reads).
 * Regenerate: bun run --cwd packages/tokens generate:tokens
 * Rules: docs/ux/CROSS-PLATFORM.md section 2. Comfortable density only.
 */

export type ColorKey =
  | "accent"
  | "accent.border"
  | "accent.onHero"
  | "accent.subtle"
  | "border"
  | "border.focusRing"
  | "border.hero"
  | "border.input"
  | "border.section"
  | "border.strong"
  | "border.subtle"
  | "chart.accent"
  | "chart.accentCyan"
  | "chart.accentPurple"
  | "chart.accounts"
  | "chart.band"
  | "chart.baseline"
  | "chart.debt"
  | "chart.grid"
  | "chart.other"
  | "chart.primary"
  | "chart.projection"
  | "chart.series1"
  | "chart.series2"
  | "chart.series3"
  | "chart.series4"
  | "chart.series5"
  | "chart.series6"
  | "chart.series7"
  | "chart.series8"
  | "chart.warning"
  | "chart.wealth"
  | "logo.backing"
  | "logo.glint"
  | "logo.rose"
  | "logo.shadow"
  | "logo.sky"
  | "logo.teal"
  | "logo.violet"
  | "material.document.ink"
  | "material.document.inkMuted"
  | "material.document.paper"
  | "material.document.rule"
  | "material.document.ruleStrong"
  | "material.glass.border"
  | "material.glass.fill"
  | "material.glass.light"
  | "material.glass.sheen"
  | "material.grain.figure"
  | "material.grain.standard"
  | "material.paper.edge"
  | "material.paper.fill"
  | "material.paper.rule"
  | "material.pointerLight"
  | "material.stamp.edge"
  | "material.stamp.glint"
  | "material.stamp.highlight"
  | "material.stamp.paper"
  | "material.stamp.press"
  | "material.stamp.shade"
  | "orb.area.accounts"
  | "orb.area.debt"
  | "orb.area.savings"
  | "orb.skyTeal.bubble"
  | "orb.skyTeal.bubbleShade"
  | "orb.skyTeal.core"
  | "orb.skyTeal.rim"
  | "orb.skyTeal.shade"
  | "orb.violetRose.bubble"
  | "orb.violetRose.bubbleShade"
  | "orb.violetRose.core"
  | "orb.violetRose.rim"
  | "orb.violetRose.shade"
  | "primary"
  | "primary.border"
  | "primary.emphasis"
  | "primary.foreground"
  | "primary.hover"
  | "primary.mark"
  | "primary.markLit"
  | "primary.solid"
  | "primary.subtle"
  | "primary.subtleHover"
  | "status.danger.bg"
  | "status.danger.border"
  | "status.danger.solid"
  | "status.danger.text"
  | "status.info.bg"
  | "status.info.border"
  | "status.info.solid"
  | "status.info.text"
  | "status.neutral.bg"
  | "status.neutral.border"
  | "status.neutral.solid"
  | "status.neutral.text"
  | "status.positive.bg"
  | "status.positive.border"
  | "status.positive.solid"
  | "status.positive.text"
  | "status.warning.bg"
  | "status.warning.border"
  | "status.warning.solid"
  | "status.warning.text"
  | "surface"
  | "surface.canvas"
  | "surface.card"
  | "surface.cardTranslucent"
  | "surface.contrast"
  | "surface.hero"
  | "surface.hover"
  | "surface.mintCard"
  | "surface.overlay"
  | "surface.scrim"
  | "surface.slip"
  | "surface.subtle"
  | "surface.sunken"
  | "surface.tint.apricot"
  | "surface.tint.petrol"
  | "surface.tint.rose"
  | "surface.tint.sage"
  | "surface.tint.sky"
  | "surface.tint.teal"
  | "surface.tint.violet"
  | "surface.wash"
  | "surface.wash.soft"
  | "surface.wash.strong"
  | "text.heroFigure"
  | "text.muted"
  | "text.onCard.secondary"
  | "text.onContrast"
  | "text.onHero"
  | "text.primary"
  | "text.secondary";

export type ShadowKey =
  | "buttonOutline"
  | "buttonPrimary"
  | "card"
  | "depth"
  | "focus"
  | "glass"
  | "heroGlow"
  | "inputInset"
  | "navPill"
  | "overlay"
  | "paper"
  | "radioChecked"
  | "raised"
  | "stamp"
  | "stampSmall"
  | "tabCurrent"
  | "tabTrack"
  | "topBar"
  | "xs";

export type GradientKey = "buttonPrimary" | "stampDisc" | "tabCurrent";

/** A colour stop: where it sits along the gradient (0 to 1) and its colour, hex or rgba. */
export interface NativeGradientStop {
  readonly offset: number;
  readonly color: string;
}

/**
 * A material gradient as a native gradient draws it. Linear: the CSS angle in degrees (180 runs top
 * to bottom). Radial: a circle's centre and radius in fractions of the (square) box.
 */
export type NativeGradient =
  | {
      readonly type: "linear";
      readonly angle: number;
      readonly stops: ReadonlyArray<NativeGradientStop>;
    }
  | {
      readonly type: "radial";
      readonly cx: number;
      readonly cy: number;
      readonly r: number;
      readonly stops: ReadonlyArray<NativeGradientStop>;
    };

export interface NativeTheme {
  readonly colors: Readonly<Record<ColorKey, string>>;
  readonly shadows: Readonly<Record<ShadowKey, string>>;
  readonly gradients: Readonly<Record<GradientKey, NativeGradient>>;
}

export const light: NativeTheme = {
  colors: {
    accent: "#1d5f73",
    "accent.border": "#a9c6be",
    "accent.onHero": "#0b6b5d",
    "accent.subtle": "#d2eef0",
    border: "#c8dcd5",
    "border.focusRing": "#0b6b5d",
    "border.hero": "#6fd0ba",
    "border.input": "#5e837a",
    "border.section": "#0f2a2a",
    "border.strong": "#678a82",
    "border.subtle": "#d5e5e0",
    "chart.accent": "#1d5f73",
    "chart.accentCyan": "#2f7fa0",
    "chart.accentPurple": "#7e67a8",
    "chart.accounts": "#1a596c",
    "chart.band": "rgba(11, 107, 93, 0.14)",
    "chart.baseline": "#5e837a",
    "chart.debt": "#c26a18",
    "chart.grid": "rgba(15, 42, 42, 0.08)",
    "chart.other": "#758f9d",
    "chart.primary": "#0b6b5d",
    "chart.projection": "#6b3f2a",
    "chart.series1": "#0b6b5d",
    "chart.series2": "#64885c",
    "chart.series3": "#c26a18",
    "chart.series4": "#7e67a8",
    "chart.series5": "#b03f6a",
    "chart.series6": "#2f7fa0",
    "chart.series7": "#94750f",
    "chart.series8": "#5f7470",
    "chart.warning": "#94750f",
    "chart.wealth": "#64885c",
    "logo.backing": "#f8fcfa",
    "logo.glint": "#f8fcfa",
    "logo.rose": "#b03f6a",
    "logo.shadow": "#0f2a2a",
    "logo.sky": "#2f7fa0",
    "logo.teal": "#0b6b5d",
    "logo.violet": "#7e67a8",
    "material.document.ink": "#0f172a",
    "material.document.inkMuted": "#475569",
    "material.document.paper": "#ffffff",
    "material.document.rule": "#e2e8f0",
    "material.document.ruleStrong": "#0f172a",
    "material.glass.border": "#c8dcd5",
    "material.glass.fill": "#f8fcfa",
    "material.glass.light": "rgba(248, 252, 250, 0.14)",
    "material.glass.sheen": "rgba(248, 252, 250, 0.07)",
    "material.grain.figure": "rgba(0, 0, 0, 0.039)",
    "material.grain.standard": "rgba(0, 0, 0, 0.051)",
    "material.paper.edge": "#c8dcd5",
    "material.paper.fill": "#f8fcfa",
    "material.paper.rule": "rgba(15, 42, 42, 0.025)",
    "material.pointerLight": "rgba(11, 107, 93, 0.08)",
    "material.stamp.edge": "rgba(255, 255, 255, 0.8)",
    "material.stamp.glint": "rgba(255, 255, 255, 0.85)",
    "material.stamp.highlight": "#f9fcfb",
    "material.stamp.paper": "#f8fcfa",
    "material.stamp.press": "rgba(15, 42, 42, 0.16)",
    "material.stamp.shade": "rgba(15, 42, 42, 0.18)",
    "orb.area.accounts": "#1a596c",
    "orb.area.debt": "#c26a18",
    "orb.area.savings": "#64885c",
    "orb.skyTeal.bubble": "#d8e8f2",
    "orb.skyTeal.bubbleShade": "#c6e6dc",
    "orb.skyTeal.core": "#2f7fa0",
    "orb.skyTeal.rim": "rgba(47, 127, 160, 0.22)",
    "orb.skyTeal.shade": "#0b6b5d",
    "orb.violetRose.bubble": "#e3e0f4",
    "orb.violetRose.bubbleShade": "#f3e3ea",
    "orb.violetRose.core": "#7e67a8",
    "orb.violetRose.rim": "rgba(126, 103, 168, 0.22)",
    "orb.violetRose.shade": "#b03f6a",
    primary: "#0b6b5d",
    "primary.border": "#5a8f83",
    "primary.emphasis": "#084f45",
    "primary.foreground": "#f8fcfa",
    "primary.hover": "#2c323b",
    "primary.mark": "#084f45",
    "primary.markLit": "#0b6b5d",
    "primary.solid": "#14171c",
    "primary.subtle": "#cfe9e2",
    "primary.subtleHover": "rgba(189, 220, 212, 0.82)",
    "status.danger.bg": "#fbe5e0",
    "status.danger.border": "#e8b0a4",
    "status.danger.solid": "#b64030",
    "status.danger.text": "#a13a2b",
    "status.info.bg": "#e2ebfe",
    "status.info.border": "#b7c5df",
    "status.info.solid": "#4567a6",
    "status.info.text": "#2a4a86",
    "status.neutral.bg": "#dbe9e5",
    "status.neutral.border": "#a9c6be",
    "status.neutral.solid": "#5a716d",
    "status.neutral.text": "#2f4a4a",
    "status.positive.bg": "#eaf3da",
    "status.positive.border": "#bcd68f",
    "status.positive.solid": "#3a5c08",
    "status.positive.text": "#3e6b12",
    "status.warning.bg": "#fcebd2",
    "status.warning.border": "#ebc38a",
    "status.warning.solid": "#b06a10",
    "status.warning.text": "#8a4a08",
    surface: "#f8fcfa",
    "surface.canvas": "#eef6f3",
    "surface.card": "#f8fcfa",
    "surface.cardTranslucent": "rgba(248, 252, 250, 0.6)",
    "surface.contrast": "#14171c",
    "surface.hero": "#6fd0ba",
    "surface.hover": "rgba(11, 107, 93, 0.07)",
    "surface.mintCard": "#6fd0ba",
    "surface.overlay": "#f6f7f7",
    "surface.scrim": "rgba(15, 42, 42, 0.4)",
    "surface.slip": "#f8fcfa",
    "surface.subtle": "#e7f2ee",
    "surface.sunken": "#dfeee9",
    "surface.tint.apricot": "#fae5cc",
    "surface.tint.petrol": "#c2e3ea",
    "surface.tint.rose": "#f3e3ea",
    "surface.tint.sage": "#e1edd6",
    "surface.tint.sky": "#d8e8f2",
    "surface.tint.teal": "#c6e6dc",
    "surface.tint.violet": "#e3e0f4",
    "surface.wash": "rgba(11, 107, 93, 0.14)",
    "surface.wash.soft": "rgba(11, 107, 93, 0.1)",
    "surface.wash.strong": "rgba(11, 107, 93, 0.16)",
    "text.heroFigure": "#0f2a2a",
    "text.muted": "#476060",
    "text.onCard.secondary": "#2f4a4a",
    "text.onContrast": "#f8fcfa",
    "text.onHero": "#0f2a2a",
    "text.primary": "#0f2a2a",
    "text.secondary": "#2f4a4a",
  },
  shadows: {
    buttonOutline: "inset 0 1px 0 0 rgba(255, 255, 255, 0.8), 0 1px 2px 0 rgba(15, 42, 42, 0.08)",
    buttonPrimary:
      "inset 0 1px 0 0 rgba(255, 255, 255, 0.2), 0 1px 2px 0 rgba(15, 42, 42, 0.18), 0 6px 14px -6px rgba(15, 42, 42, 0.35)",
    card: "0 1px 2px rgba(15, 42, 42, 0.08), 0 4px 14px rgba(15, 42, 42, 0.07)",
    depth:
      "inset 0 1px 0 0 rgba(255, 255, 255, 0.8), 0 1px 2px 0 rgba(15, 42, 42, 0.06), 0 6px 16px -8px rgba(15, 42, 42, 0.14)",
    focus: "0 0 0 2px #f8fcfa, 0 0 0 4px #0b6b5d",
    glass:
      "inset 0 1px 0 rgba(248, 252, 250, 0.14), 0 1px 2px rgba(15, 42, 42, 0.08), 0 4px 14px rgba(15, 42, 42, 0.07)",
    heroGlow:
      "inset 0 1px 0 0 rgba(255, 255, 255, 0.64), inset 0 0 0 1px rgba(11, 107, 93, 0.18), 0 2px 4px 0 rgba(15, 42, 42, 0.08), 0 18px 36px -18px rgba(11, 107, 93, 0.45)",
    inputInset:
      "inset 0 1px 2px 0 rgba(15, 42, 42, 0.08), inset 0 -1px 0 0 rgba(255, 255, 255, 0.48)",
    navPill:
      "inset 0 1px 0 0 rgba(255, 255, 255, 0.8), inset 0 0 0 1px rgba(11, 107, 93, 0.18), 0 2px 6px -2px rgba(15, 42, 42, 0.18)",
    overlay: "0 12px 32px -4px rgba(15, 42, 42, 0.16), 0 4px 8px -2px rgba(15, 42, 42, 0.08)",
    paper: "inset 0 0 0 1px #c8dcd5, 0 22px 35px -19px rgba(15, 42, 42, 0.45)",
    radioChecked:
      "inset 0 0 0 1px #14171c, inset 0 1px 0 0 rgba(255, 255, 255, 0.8), 0 4px 12px -6px rgba(15, 42, 42, 0.25)",
    raised: "0 2px 8px -2px rgba(15, 42, 42, 0.12), 0 1px 2px rgba(15, 42, 42, 0.06)",
    stamp:
      "inset 0 1px 0 0 rgba(255, 255, 255, 0.8), inset 0 -2px 3px 0 rgba(15, 42, 42, 0.16), 0 1px 2px 0 rgba(15, 42, 42, 0.18)",
    stampSmall:
      "inset 0 1px 0 0 rgba(255, 255, 255, 0.85), inset 0 -1px 2px 0 rgba(15, 42, 42, 0.18), 0 1px 1px 0 rgba(15, 42, 42, 0.18)",
    tabCurrent: "inset 0 1px 0 0 rgba(255, 255, 255, 0.8), 0 1px 3px 0 rgba(15, 42, 42, 0.14)",
    tabTrack: "inset 0 1px 3px 0 rgba(15, 42, 42, 0.08)",
    topBar: "inset 0 -1px 0 0 rgba(255, 255, 255, 0.4), 0 10px 24px -20px rgba(15, 42, 42, 0.5)",
    xs: "0 1px 2px rgba(15, 42, 42, 0.07)",
  },
  gradients: {
    buttonPrimary: {
      type: "linear",
      angle: 180,
      stops: [
        { offset: 0, color: "rgba(248, 252, 250, 0.12)" },
        { offset: 0.6, color: "rgba(248, 252, 250, 0)" },
      ],
    },
    stampDisc: {
      type: "radial",
      cx: 0.4,
      cy: 0.3,
      r: 0.922,
      stops: [
        { offset: 0, color: "#f9fcfb" },
        { offset: 0.72, color: "#f8fcfa" },
      ],
    },
    tabCurrent: {
      type: "linear",
      angle: 180,
      stops: [
        { offset: 0, color: "rgba(248, 252, 250, 0.32)" },
        { offset: 1, color: "rgba(248, 252, 250, 0)" },
      ],
    },
  },
};

export const dark: NativeTheme = {
  colors: {
    accent: "#e3b5d1",
    "accent.border": "#5a4655",
    "accent.onHero": "#e3b5d1",
    "accent.subtle": "#2f2733",
    border: "#303740",
    "border.focusRing": "#6fd0ba",
    "border.hero": "#3a424e",
    "border.input": "#737c88",
    "border.section": "#737c88",
    "border.strong": "#7a8390",
    "border.subtle": "#242931",
    "chart.accent": "#e3b5d1",
    "chart.accentCyan": "#6db5d6",
    "chart.accentPurple": "#a98fe0",
    "chart.accounts": "#84d7e4",
    "chart.band": "rgba(111, 208, 186, 0.15)",
    "chart.baseline": "#737c88",
    "chart.debt": "#eda45f",
    "chart.grid": "rgba(241, 238, 232, 0.08)",
    "chart.other": "#7c8cae",
    "chart.primary": "#6fd0ba",
    "chart.projection": "#ffd2a8",
    "chart.series1": "#6fd0ba",
    "chart.series2": "#9ad0a0",
    "chart.series3": "#eda45f",
    "chart.series4": "#a98fe0",
    "chart.series5": "#e58aa2",
    "chart.series6": "#6db5d6",
    "chart.series7": "#e3b452",
    "chart.series8": "#a9afb9",
    "chart.warning": "#e3b452",
    "chart.wealth": "#9ad0a0",
    "logo.backing": "#14171c",
    "logo.glint": "#f8fcfa",
    "logo.rose": "#e58aa2",
    "logo.shadow": "#05070a",
    "logo.sky": "#6db5d6",
    "logo.teal": "#6fd0ba",
    "logo.violet": "#a98fe0",
    "material.document.ink": "#0f172a",
    "material.document.inkMuted": "#475569",
    "material.document.paper": "#ffffff",
    "material.document.rule": "#e2e8f0",
    "material.document.ruleStrong": "#0f172a",
    "material.glass.border": "#303740",
    "material.glass.fill": "#1d2128",
    "material.glass.light": "rgba(248, 252, 250, 0.14)",
    "material.glass.sheen": "rgba(248, 252, 250, 0.07)",
    "material.grain.figure": "rgba(248, 252, 250, 0.047)",
    "material.grain.standard": "rgba(248, 252, 250, 0.078)",
    "material.paper.edge": "#303740",
    "material.paper.fill": "#1d2128",
    "material.paper.rule": "rgba(241, 238, 232, 0.025)",
    "material.pointerLight": "rgba(111, 208, 186, 0.07)",
    "material.stamp.edge": "rgba(255, 255, 255, 0.12)",
    "material.stamp.glint": "rgba(255, 255, 255, 0.1)",
    "material.stamp.highlight": "#3a414b",
    "material.stamp.paper": "#2a3038",
    "material.stamp.press": "rgba(0, 0, 0, 0.4)",
    "material.stamp.shade": "rgba(0, 0, 0, 0.4)",
    "orb.area.accounts": "#84d7e4",
    "orb.area.debt": "#eda45f",
    "orb.area.savings": "#9ad0a0",
    "orb.skyTeal.bubble": "#1d3846",
    "orb.skyTeal.bubbleShade": "#1d3934",
    "orb.skyTeal.core": "#6db5d6",
    "orb.skyTeal.rim": "rgba(109, 181, 214, 0.22)",
    "orb.skyTeal.shade": "#6fd0ba",
    "orb.violetRose.bubble": "#353050",
    "orb.violetRose.bubbleShade": "#4d2939",
    "orb.violetRose.core": "#a98fe0",
    "orb.violetRose.rim": "rgba(169, 143, 224, 0.22)",
    "orb.violetRose.shade": "#e58aa2",
    primary: "#6fd0ba",
    "primary.border": "#53877d",
    "primary.emphasis": "#9be3d2",
    "primary.foreground": "#0e1a17",
    "primary.hover": "#9be3d2",
    "primary.mark": "#6fd0ba",
    "primary.markLit": "#9be3d2",
    "primary.solid": "#6fd0ba",
    "primary.subtle": "#1f3532",
    "primary.subtleHover": "rgba(38, 66, 62, 0.82)",
    "status.danger.bg": "#3b2320",
    "status.danger.border": "#74403a",
    "status.danger.solid": "#be5337",
    "status.danger.text": "#f4a593",
    "status.info.bg": "#1c2b44",
    "status.info.border": "#3d5478",
    "status.info.solid": "#82a6da",
    "status.info.text": "#a9c4ea",
    "status.neutral.bg": "#262b33",
    "status.neutral.border": "#46505c",
    "status.neutral.solid": "#a9afb9",
    "status.neutral.text": "#cdd1d7",
    "status.positive.bg": "#1f3622",
    "status.positive.border": "#3a6340",
    "status.positive.solid": "#c5de4c",
    "status.positive.text": "#a8d86a",
    "status.warning.bg": "#382b18",
    "status.warning.border": "#6b4b1e",
    "status.warning.solid": "#e0a04a",
    "status.warning.text": "#f2b873",
    surface: "#1d2128",
    "surface.canvas": "#14171c",
    "surface.card": "#1d2128",
    "surface.cardTranslucent": "rgba(29, 33, 40, 0.6)",
    "surface.contrast": "#0f1216",
    "surface.hero": "#1d2128",
    "surface.hover": "rgba(5, 7, 9, 0.24)",
    "surface.mintCard": "#2a3039",
    "surface.overlay": "#2a3039",
    "surface.scrim": "rgba(5, 7, 9, 0.6)",
    "surface.slip": "#2a3039",
    "surface.subtle": "#262b33",
    "surface.sunken": "#0f1216",
    "surface.tint.apricot": "#42311c",
    "surface.tint.petrol": "#1a3f44",
    "surface.tint.rose": "#4d2939",
    "surface.tint.sage": "#2b3822",
    "surface.tint.sky": "#1d3846",
    "surface.tint.teal": "#1d3934",
    "surface.tint.violet": "#353050",
    "surface.wash": "rgba(111, 208, 186, 0.14)",
    "surface.wash.soft": "rgba(111, 208, 186, 0.1)",
    "surface.wash.strong": "rgba(111, 208, 186, 0.16)",
    "text.heroFigure": "#6fd0ba",
    "text.muted": "#a9afb9",
    "text.onCard.secondary": "#dddedf",
    "text.onContrast": "#f8fcfa",
    "text.onHero": "#f1eee8",
    "text.primary": "#f1eee8",
    "text.secondary": "#cdd1d7",
  },
  shadows: {
    buttonOutline: "inset 0 1px 0 0 rgba(255, 255, 255, 0.1), 0 1px 2px 0 rgba(0, 0, 0, 0.08)",
    buttonPrimary:
      "inset 0 1px 0 0 rgba(255, 255, 255, 0.2), 0 1px 2px 0 rgba(0, 0, 0, 0.18), 0 6px 14px -6px rgba(0, 0, 0, 0.35)",
    card: "inset 0 1px 0 rgba(255, 255, 255, 0.06), 0 0 0 1px rgba(255, 255, 255, 0.05), 0 1px 2px rgba(0, 0, 0, 0.2)",
    depth:
      "inset 0 1px 0 0 rgba(255, 255, 255, 0.1), 0 1px 2px 0 rgba(0, 0, 0, 0.3), 0 8px 20px -10px rgba(0, 0, 0, 0.55)",
    focus: "0 0 0 2px #1d2128, 0 0 0 4px #6fd0ba",
    glass:
      "inset 0 1px 0 rgba(255, 255, 255, 0.14), 0 0 0 1px rgba(255, 255, 255, 0.05), 0 1px 2px rgba(0, 0, 0, 0.2)",
    heroGlow:
      "inset 0 1px 0 0 rgba(255, 255, 255, 0.08), inset 0 0 0 1px rgba(111, 208, 186, 0.18), 0 2px 4px 0 rgba(0, 0, 0, 0.08), 0 18px 36px -18px rgba(111, 208, 186, 0.45)",
    inputInset: "inset 0 1px 2px 0 rgba(0, 0, 0, 0.08), inset 0 -1px 0 0 rgba(255, 255, 255, 0.06)",
    navPill:
      "inset 0 1px 0 0 rgba(255, 255, 255, 0.1), inset 0 0 0 1px rgba(111, 208, 186, 0.18), 0 2px 6px -2px rgba(0, 0, 0, 0.18)",
    overlay:
      "inset 0 1px 0 rgba(255, 255, 255, 0.1), 0 0 0 1px rgba(255, 255, 255, 0.05), 0 8px 24px rgba(0, 0, 0, 0.3)",
    paper:
      "inset 0 1px 0 rgba(255, 255, 255, 0.06), inset 0 0 0 1px #303740, 0 0 0 1px rgba(255, 255, 255, 0.05), 0 22px 35px -19px rgba(0, 0, 0, 0.3)",
    radioChecked:
      "inset 0 0 0 1px #6fd0ba, inset 0 1px 0 0 rgba(255, 255, 255, 0.1), 0 4px 12px -6px rgba(0, 0, 0, 0.25)",
    raised:
      "inset 0 1px 0 rgba(255, 255, 255, 0.09), 0 0 0 1px rgba(255, 255, 255, 0.05), 0 4px 12px rgba(0, 0, 0, 0.24)",
    stamp:
      "inset 0 1px 0 0 rgba(255, 255, 255, 0.12), inset 0 -2px 3px 0 rgba(0, 0, 0, 0.4), 0 1px 2px 0 rgba(0, 0, 0, 0.4)",
    stampSmall:
      "inset 0 1px 0 0 rgba(255, 255, 255, 0.1), inset 0 -1px 2px 0 rgba(0, 0, 0, 0.4), 0 1px 1px 0 rgba(0, 0, 0, 0.4)",
    tabCurrent: "inset 0 1px 0 0 rgba(255, 255, 255, 0.1), 0 1px 3px 0 rgba(0, 0, 0, 0.14)",
    tabTrack: "inset 0 1px 3px 0 rgba(0, 0, 0, 0.08)",
    topBar: "inset 0 -1px 0 0 rgba(255, 255, 255, 0.05), 0 10px 24px -20px rgba(0, 0, 0, 0.5)",
    xs: "inset 0 1px 0 rgba(255, 255, 255, 0.06), 0 0 0 1px rgba(255, 255, 255, 0.05)",
  },
  gradients: {
    buttonPrimary: {
      type: "linear",
      angle: 180,
      stops: [
        { offset: 0, color: "rgba(248, 252, 250, 0.12)" },
        { offset: 0.6, color: "rgba(248, 252, 250, 0)" },
      ],
    },
    stampDisc: {
      type: "radial",
      cx: 0.4,
      cy: 0.3,
      r: 0.922,
      stops: [
        { offset: 0, color: "#3a414b" },
        { offset: 0.72, color: "#2a3038" },
      ],
    },
    tabCurrent: {
      type: "linear",
      angle: 180,
      stops: [
        { offset: 0, color: "rgba(248, 252, 250, 0.04)" },
        { offset: 1, color: "rgba(248, 252, 250, 0)" },
      ],
    },
  },
};

export const spacing = {
  "0": 0,
  "1": 4,
  "2": 8,
  "3": 12,
  "4": 16,
  "5": 20,
  "6": 24,
  "8": 32,
  "10": 40,
  "12": 48,
  "16": 64,
  "20": 80,
  "24": 96,
  "32": 128,
  "density.cardPad": 20,
  "density.controlPadX": 14,
  "density.controlPadY": 10,
  "density.gap": 16,
  "density.rowPadY": 12,
  "page.gutter.lg": 40,
  "page.gutter.md": 24,
  "page.gutter.sm": 16,
  "page.section": 36,
  "page.top.lg": 32,
  "page.top.sm": 20,
} as const;

export const radii = {
  "2xl": 24,
  card: 16,
  control: 8,
  full: 9999,
  lg: 12,
  md: 8,
  none: 0,
  panel: 20,
  showcase: 28,
  sm: 6,
  tray: 24,
  xl: 16,
  xs: 4,
} as const;

export const sizes = {
  "control.lg": 48,
  "control.md": 40,
  "control.sm": 32,
  "density.control.lg": 48,
  "density.control.md": 40,
  "density.control.sm": 32,
  "page.max": 1200,
  touch: 44,
} as const;

export const fontSizes = {
  "2xl": 24,
  "3xl": 30,
  "4xl": 36,
  "5xl": 48,
  "6xl": 60,
  lg: 18,
  md: 16,
  sm: 14,
  xl: 20,
  xs: 12,
} as const;

export const textStyles = {
  "body.lg": {
    fontFamily: "body",
    fontSize: 18,
    fontWeight: "400",
    lineHeight: 28.8,
    letterSpacing: 0,
  },
  "body.md": {
    fontFamily: "body",
    fontSize: 16,
    fontWeight: "400",
    lineHeight: 24,
    letterSpacing: 0,
  },
  "body.sm": {
    fontFamily: "body",
    fontSize: 14,
    fontWeight: "400",
    lineHeight: 21,
    letterSpacing: 0,
  },
  display: {
    fontFamily: "heading",
    fontSize: {
      min: 32,
      max: 48,
    },
    fontWeight: "700",
    lineHeight: {
      min: 38.4,
      max: 57.6,
    },
    letterSpacing: {
      min: -0.64,
      max: -0.96,
    },
  },
  "heading.lg": {
    fontFamily: "heading",
    fontSize: 22,
    fontWeight: "600",
    lineHeight: 28.6,
    letterSpacing: -0.22,
  },
  "heading.md": {
    fontFamily: "heading",
    fontSize: 18,
    fontWeight: "600",
    lineHeight: 23.4,
    letterSpacing: -0.18,
  },
  "heading.sm": {
    fontFamily: "heading",
    fontSize: 16,
    fontWeight: "600",
    lineHeight: 22.4,
    letterSpacing: 0,
  },
  "heading.xl": {
    fontFamily: "heading",
    fontSize: {
      min: 24,
      max: 32,
    },
    fontWeight: "700",
    lineHeight: {
      min: 28.8,
      max: 38.4,
    },
    letterSpacing: {
      min: -0.48,
      max: -0.64,
    },
  },
  "label.md": {
    fontFamily: "body",
    fontSize: 14,
    fontWeight: "500",
    lineHeight: 19.6,
    letterSpacing: 0,
  },
  "label.sm": {
    fontFamily: "body",
    fontSize: 12,
    fontWeight: "500",
    lineHeight: 16.8,
    letterSpacing: 0,
  },
  "numeric.hero": {
    fontFamily: "body",
    fontSize: {
      min: 36,
      max: 48,
    },
    fontWeight: "700",
    lineHeight: {
      min: 43.2,
      max: 57.6,
    },
    letterSpacing: {
      min: -0.72,
      max: -0.96,
    },
    fontVariant: ["tabular-nums"],
  },
  "numeric.kpi": {
    fontFamily: "body",
    fontSize: 32,
    fontWeight: "600",
    lineHeight: 38.4,
    letterSpacing: -0.64,
    fontVariant: ["tabular-nums"],
  },
  "numeric.lg": {
    fontFamily: "body",
    fontSize: 20,
    fontWeight: "600",
    lineHeight: 26,
    letterSpacing: -0.2,
    fontVariant: ["tabular-nums"],
  },
  "numeric.md": {
    fontFamily: "body",
    fontSize: 16,
    fontWeight: "500",
    lineHeight: 22.4,
    letterSpacing: 0,
    fontVariant: ["tabular-nums"],
  },
  "numeric.result": {
    fontFamily: "body",
    fontSize: 36,
    fontWeight: "700",
    lineHeight: 43.2,
    letterSpacing: -0.72,
    fontVariant: ["tabular-nums"],
  },
  "numeric.sm": {
    fontFamily: "body",
    fontSize: 14,
    fontWeight: "500",
    lineHeight: 19.6,
    letterSpacing: 0,
    fontVariant: ["tabular-nums"],
  },
  "numeric.unset": {
    fontFamily: "body",
    fontSize: 16,
    fontWeight: "400",
    lineHeight: 24,
    letterSpacing: 0,
    fontVariant: ["tabular-nums"],
  },
  pageTitle: {
    fontFamily: "heading",
    fontSize: {
      min: 32,
      max: 48,
    },
    fontWeight: "700",
    lineHeight: {
      min: 36.8,
      max: 55.2,
    },
    letterSpacing: {
      min: -0.64,
      max: -0.96,
    },
  },
} as const;

export const durations = {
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
} as const;

export const easings = {
  drift: [0.37, 0, 0.63, 1],
  enter: [0, 0, 0.2, 1],
  exit: [0.4, 0, 1, 1],
  settle: [0.16, 1, 0.3, 1],
  standard: [0.2, 0.6, 0.2, 1],
} as const;

export const zIndex = {
  banner: 25,
  base: 0,
  docked: 5,
  dropdown: 30,
  header: 20,
  hide: -1,
  modal: 50,
  overlay: 40,
  popover: 55,
  skipLink: 70,
  sticky: 10,
  toast: 60,
  tooltip: 65,
} as const;

export const breakpoints = {
  "2xl": 1536,
  lg: 1024,
  md: 768,
  nav: 768,
  sm: 640,
  xl: 1280,
} as const;
