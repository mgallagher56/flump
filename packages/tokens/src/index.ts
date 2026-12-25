import { elevationShadows } from "./elevation.js";
import { densityRadii, densitySizes, densitySpacing, pageSpacing } from "./layout.js";

export * from "./breakpoints.js";
export * from "./colorScheme.js";
export * from "./device.js";
export * from "./elevation.js";
export * from "./gradients.js";
export * from "./layout.js";
export * from "./motion.js";
export * from "./typography.js";

export const colors = {
  // Pure white paper: printed documents only (`material.document.paper`). The apps' light
  // surfaces never use it (they are the off-white mint.950).
  paper: { white: { value: "#ffffff" } },
  // Core Brand
  indigo: {
    50: { value: "#eef2ff" },
    100: { value: "#e0e7ff" },
    200: { value: "#c7d2fe" },
    300: { value: "#a5b4fc" },
    400: { value: "#818cf8" },
    500: { value: "#6366f1" }, // Accessible in Dark Mode
    600: { value: "#4f46e5" }, // Primary WorkOS/Stripe Indigo
    700: { value: "#4338ca" }, // Hover state
    800: { value: "#3730a3" },
    900: { value: "#312e81" },
  },
  // Surfaces & Neutrals
  slate: {
    25: { value: "#fcfcfd" },
    50: { value: "#f8fafc" },
    100: { value: "#f1f5f9" },
    200: { value: "#e2e8f0" }, // Light border
    300: { value: "#cbd5e1" },
    400: { value: "#94a3b8" }, // Accessible Muted Text (Dark)
    500: { value: "#64748b" }, // Secondary / Muted text
    600: { value: "#475569" }, // High contrast secondary
    700: { value: "#334155" },
    800: { value: "#1e293b" },
    850: { value: "#151e2e" },
    900: { value: "#0f172a" },
    950: { value: "#020617" },
  },
  // Midnight and Mint (owner, 24 Nov 2026; replaces E15 Direction C). Light neutrals are a pale
  // mint family with deep-green ink; the semantic surface/text/border tokens map onto these. Slate
  // stays for compatibility; indigo is no longer used by any
  // semantic token (information is a muted blue since 22 Dec 2026).
  mint: {
    50: { value: "#eef6f3" }, // canvas (owner, 24 Nov 2026: a subtler ground than the first #e4f4ef)
    100: { value: "#dfeee9" }, // sunken
    150: { value: "#e7f2ee" }, // subtle
    200: { value: "#d5e5e0" }, // border.subtle
    250: { value: "#c8dcd5" }, // border: the card hairline, the lightest value that keeps 1.3:1 on card and canvas
    300: { value: "#678a82" }, // border.strong: a control boundary, 3:1 on every light surface
    400: { value: "#6fd0ba" }, // the mint fill: surface.hero, dark primary. Never text on a light ground
    500: { value: "#5e837a" }, // border.input, chart.baseline (3:1 on every light surface)
    600: { value: "#476060" }, // text.muted
    700: { value: "#2f4a4a" }, // text.secondary
    800: { value: "#14171c" }, // surface.contrast and the light primary fill (charcoal)
    900: { value: "#0f2a2a" }, // text.primary, text on the mint hero
    950: { value: "#f8fcfa" }, // the off-white: cards, bands and text on charcoal (never pure white)
  },
  // Teal: links, outline buttons and the focus ring in light; 700 is its hover.
  teal: {
    600: { value: "#0b6b5d" },
    700: { value: "#084f45" },
  },
  // Dark mode "Midnight": cool charcoal (stepped surfaces: sunken < canvas < card < subtle < overlay)
  dark: {
    canvas: { value: "#14171c" },
    subtle: { value: "#262b33" },
    surface: { value: "#1d2128" },
    surfaceSunken: { value: "#0f1216" },
    surfaceOverlay: { value: "#2a3039" },
    border: { value: "#303740" }, // Midnight #2c323b, one step up so a card edge reads at 1.3:1
    borderSubtle: { value: "#242931" },
    borderStrong: { value: "#7a8390" }, // a control boundary, 3:1 on every dark surface
    borderInput: { value: "#737c88" },
    contrast: { value: "#0f1216" },
    textPrimary: { value: "#f1eee8" },
    textSecondary: { value: "#cdd1d7" },
    textMuted: { value: "#a9afb9" },
    primary: { value: "#6fd0ba" },
    primaryHover: { value: "#9be3d2" },
    onPrimary: { value: "#0e1a17" },
    pink: { value: "#e3b5d1" },
  },
  // Shared Semantic Colors (WCAG compliant)
  success: {
    50: { value: "#ecfdf5" },
    100: { value: "#d1fae5" },
    200: { value: "#a7f3d0" },
    300: { value: "#6ee7b7" },
    400: { value: "#34d399" },
    500: { value: "#10b981" },
    600: { value: "#059669" },
    700: { value: "#047857" },
    800: { value: "#065f46" },
  },
  warning: {
    50: { value: "#fffbeb" },
    100: { value: "#fef3c7" },
    200: { value: "#fde68a" },
    300: { value: "#fcd34d" },
    400: { value: "#fbbf24" },
    500: { value: "#f59e0b" },
    600: { value: "#d97706" },
    700: { value: "#b45309" },
    800: { value: "#92400e" },
  },
  info: {
    50: { value: "#f0f9ff" },
    100: { value: "#e0f2fe" },
    200: { value: "#bae6fd" },
    300: { value: "#7dd3fc" },
    400: { value: "#38bdf8" },
    500: { value: "#0ea5e9" },
    600: { value: "#0284c7" },
    700: { value: "#0369a1" },
    800: { value: "#075985" },
  },
  destructive: {
    50: { value: "#fef2f2" },
    100: { value: "#fee2e2" },
    200: { value: "#fecaca" },
    300: { value: "#fca5a5" },
    400: { value: "#f87171" },
    500: { value: "#ef4444" },
    600: { value: "#dc2626" },
    700: { value: "#b91c1c" },
    800: { value: "#991b1b" },
  },
  purple: {
    100: { value: "#f3e8ff" },
    400: { value: "#c084fc" },
    500: { value: "#8b5cf6" },
    600: { value: "#7c3aed" },
  },
  cyan: {
    100: { value: "#cffafe" },
    400: { value: "#22d3ee" },
    500: { value: "#06b6d4" },
    600: { value: "#0891b2" },
  },
} as const;

export const fontSizes = {
  xs: { value: "0.75rem" }, // 12px minimum floor
  sm: { value: "0.875rem" }, // 14px
  md: { value: "1rem" }, // 16px
  lg: { value: "1.125rem" }, // 18px
  xl: { value: "1.25rem" }, // 20px
  "2xl": { value: "1.5rem" }, // 24px
  "3xl": { value: "1.875rem" }, // 30px
  "4xl": { value: "2.25rem" }, // 36px
  "5xl": { value: "3rem" }, // 48px
  "6xl": { value: "3.75rem" }, // 60px
} as const;

export const spacing = {
  // 4px scale
  0: { value: "0px" },
  1: { value: "4px" },
  2: { value: "8px" },
  3: { value: "12px" },
  4: { value: "16px" },
  5: { value: "20px" },
  6: { value: "24px" },
  8: { value: "32px" },
  10: { value: "40px" },
  12: { value: "48px" },
  16: { value: "64px" },
  20: { value: "80px" },
  24: { value: "96px" },
  32: { value: "128px" },
  ...pageSpacing,
} as const;

export const radii = {
  none: { value: "0px" },
  xs: { value: "4px" },
  sm: { value: "6px" }, // Inputs
  md: { value: "8px" }, // Standard buttons & cards
  lg: { value: "12px" }, // Containers
  xl: { value: "16px" }, // Bento cards
  "2xl": { value: "24px" }, // Section trays
  full: { value: "9999px" }, // Pill badges
} as const;

/**
 * Border widths: `hairline` for a rule or a card edge, `strong` for the heavier rule under a
 * table's headings (the printed invoice's header row).
 */
export const borderWidths = {
  hairline: { value: "1px" },
  strong: { value: "1.5px" },
} as const;

export const shadows = {
  // E16 PR 1: strengthened so a light card lifts off the mint canvas (paired with a 1px
  // border.DEFAULT edge on Card, KpiCard, Table and CollapsibleDrawer).
  cardLight: {
    value: "0 1px 2px rgba(15, 42, 42, 0.08), 0 4px 14px rgba(15, 42, 42, 0.07)",
  },
  cardHoverLight: {
    value: "0 2px 8px -2px rgba(15, 42, 42, 0.1)",
  },
  floatingLight: {
    value: "0 10px 25px -4px rgba(15, 42, 42, 0.14), 0 4px 10px -2px rgba(15, 42, 42, 0.07)",
  },
} as const;

// Universal Mapping (Consumed by Panda CSS)
export const semanticTokens = {
  colors: {
    // 1. Brand & Interactive Primary (Midnight and Mint). primary is the text and line colour: teal
    // in light (mint fails as text on a light ground), mint in dark. primary.solid/hover are the
    // button fills behind primary.foreground: charcoal with off-white text in light, mint with dark
    // ink in dark.
    primary: {
      DEFAULT: { value: { base: "{colors.teal.600}", _dark: "{colors.dark.primary}" } },
      solid: { value: { base: "{colors.mint.800}", _dark: "{colors.dark.primary}" } },
      hover: { value: { base: "#2c323b", _dark: "{colors.dark.primaryHover}" } },
      // Link hover: darker teal in light, lighter mint in dark.
      emphasis: { value: { base: "{colors.teal.700}", _dark: "{colors.dark.primaryHover}" } },
      subtle: { value: { base: "#cfe9e2", _dark: "#1f3532" } },
      // The check-in Update and No change hover fill only (W4; coordinator sign-off, 3 Dec 2026):
      // color-mix(in oklab, primary.subtle 74%, primary 8%) in both themes, written out as the
      // OKLab mix of the two at 82% alpha in whole channels, so the contrast matrix and native
      // read the same value. The
      // prototype's 70/12 leaves primary at 4.40:1 in light. Primary clears 4.5:1 on it over the
      // card and the overlay (SUBTLE_HOVER_PAIRS in contrast.ts).
      subtleHover: {
        value: {
          base: "rgba(189, 220, 212, 0.82)",
          _dark: "rgba(38, 66, 62, 0.82)",
        },
      },
      // A selected or hovered edge on a primary.subtle fill, and muted chart bars: 3:1 on the card.
      border: { value: { base: "#5a8f83", _dark: "#53877d" } },
      foreground: { value: { base: "{colors.mint.950}", _dark: "{colors.dark.onPrimary}" } },
      // The logo mark: the blob's body, lit from above by markLit. Teal in light (mint fails 3:1 on
      // a light ground), mint in dark. Never the charcoal button fill (owner, 25 Nov 2026).
      mark: { value: { base: "{colors.teal.700}", _dark: "{colors.dark.primary}" } },
      markLit: { value: { base: "{colors.teal.600}", _dark: "{colors.dark.primaryHover}" } },
    },

    // 1b. Accent. Decoration and wayfinding only: icon tiles, one small shape per scene, one chart
    // series (chart.accent) and one shape on surface.hero. Since Midnight and Mint (owner, 24 Nov
    // 2026) the light accent is a deep blue-teal, so damson leads nowhere in light; dark keeps the soft pink
    // for small accents only. Never on a figure, KPI card, table cell, button, link, focus ring,
    // notice or status message, and never to say anything about a person's money is good or bad.
    accent: {
      // Icons, shapes and lines; also text on card, canvas and accent.subtle (>= 4.5:1).
      DEFAULT: { value: { base: "#1d5f73", _dark: "{colors.dark.pink}" } },
      // The tinted surface. text.primary, secondary and muted clear 4.5:1 on it.
      subtle: { value: { base: "#d2eef0", _dark: "#2f2733" } },
      // The edge of an accent.subtle surface. Decorative, like border.DEFAULT.
      border: { value: { base: "#a9c6be", _dark: "#5a4655" } },
      // The one shape allowed on surface.hero (>= 3:1 there in both themes). Never text.
      onHero: { value: { base: "{colors.teal.600}", _dark: "{colors.dark.pink}" } },
    },

    // 2. Layered Surfaces (Canonical surface namespace). Light never uses pure white: cards, bands
    // and the overlay are the off-white mint.950.
    surface: {
      DEFAULT: { value: { base: "{colors.mint.950}", _dark: "{colors.dark.surface}" } },
      canvas: { value: { base: "{colors.mint.50}", _dark: "{colors.dark.canvas}" } },
      card: { value: { base: "{colors.mint.950}", _dark: "{colors.dark.surface}" } },
      sunken: { value: { base: "{colors.mint.100}", _dark: "{colors.dark.surfaceSunken}" } },
      subtle: { value: { base: "{colors.mint.150}", _dark: "{colors.dark.subtle}" } },
      overlay: { value: { base: "#f6f7f7", _dark: "{colors.dark.surfaceOverlay}" } },
      // Charcoal: the footer, the closing band and small numbered markers. Text on it uses
      // text.onContrast.
      contrast: { value: { base: "{colors.mint.800}", _dark: "{colors.dark.contrast}" } },
      // The headline block, one per page. Light: solid mint with dark ink (text.onHero). Dark: a
      // deep teal card with an edge (border.hero) and off-white ink (owner, 25 Dec 2026).
      hero: { value: { base: "{colors.mint.400}", _dark: "#0c463d" } },
      // The check-in's net worth card (W4; coordinator sign-off, 3 Dec 2026): solid mint in light,
      // the raised overlay step in Midnight. text.primary and text.secondary clear 4.5:1 on it in
      // both themes (MINT_CARD_PAIRS in contrast.ts).
      mintCard: { value: { base: "{colors.mint.400}", _dark: "{colors.dark.surfaceOverlay}" } },
      // The Budget account-link slip (W4 follow-ups): the off-white mint.950 in light, the raised
      // overlay step in Midnight, so the slip keeps its look with no per-component dark override.
      // text.primary, text.secondary, text.muted and primary clear 4.5:1 on it in both themes
      // (SLIP_PAIRS in contrast.ts).
      slip: { value: { base: "{colors.mint.950}", _dark: "{colors.dark.surfaceOverlay}" } },
      // The hover and pressed layer of a row on a card (DataList's interactive rows, the phone's
      // list rows), laid over the card's fill, grain and sheen so they show through. Light: a faint
      // teal wash. Midnight: a faint shade, a soft well in the card; a lighter layer would drop
      // text.muted under 4.5:1 on the grained overlay card. surface.subtle is a step on the
      // surface ladder, not a state: opaque, it hid the grain and sat flat on the grained card.
      // Text on it is checked over each card ground and the grain (ROW_HOVER_PAIRS in contrast.ts).
      hover: { value: { base: "rgba(11, 107, 93, 0.07)", _dark: "rgba(5, 7, 9, 0.24)" } },
      // Modal/drawer backdrop. A translucent backdrop, never a text surface: contrast is not
      // asserted, only that it visibly dims the page (see tokens.a11y.test.ts).
      scrim: { value: { base: "rgba(15, 42, 42, 0.4)", _dark: "rgba(5, 7, 9, 0.6)" } },
      // Domain tints for icon tiles and at most ONE tinted section per page. Never around a
      // KpiStrip, a ScenarioZone or a chart, and KPI cards are never tinted. Teal: net worth,
      // mortgage. Apricot: debt. Sage: savings (sky, rose and violet: see the area map in IconTile).
      // text.primary, secondary and muted clear 4.5:1 on each, and each is >= 2 deltaE76 from every
      // other surface (tests). Dark: about 1.25:1 against surface.card, so an icon tile reads on a
      // card.
      tint: {
        teal: { value: { base: "#c6e6dc", _dark: "#1d3934" } },
        apricot: { value: { base: "#fae5cc", _dark: "#42311c" } },
        sage: { value: { base: "#e1edd6", _dark: "#2b3822" } },
        sky: { value: { base: "#d8e8f2", _dark: "#1d3846" } },
        rose: { value: { base: "#f3e3ea", _dark: "#4d2939" } },
        violet: { value: { base: "#e3e0f4", _dark: "#353050" } },
        petrol: { value: { base: "#c2e3ea", _dark: "#1a3f44" } },
      },
      // The primary wash (W3): the peak of the soft radial glow behind the onboarding and terms
      // screens, primary at an alpha. soft behind the onboarding page, DEFAULT on the terms welcome
      // panel, strong on the onboarding art panel. Never a fill behind a figure; text on it is
      // checked at the peak in tokens.a11y.test.ts.
      wash: {
        soft: { value: { base: "rgba(11, 107, 93, 0.1)", _dark: "rgba(111, 208, 186, 0.1)" } },
        DEFAULT: { value: { base: "rgba(11, 107, 93, 0.14)", _dark: "rgba(111, 208, 186, 0.14)" } },
        strong: { value: { base: "rgba(11, 107, 93, 0.16)", _dark: "rgba(111, 208, 186, 0.16)" } },
      },
      // surface.card at 60% (W3): the onboarding art panel, which lets the page's wash show through.
      cardTranslucent: {
        value: { base: "rgba(248, 252, 250, 0.6)", _dark: "rgba(29, 33, 40, 0.6)" },
      },
    },

    // 3. Typography Hierarchy
    text: {
      primary: { value: { base: "{colors.mint.900}", _dark: "{colors.dark.textPrimary}" } },
      secondary: { value: { base: "{colors.mint.700}", _dark: "{colors.dark.textSecondary}" } },
      muted: { value: { base: "{colors.mint.600}", _dark: "{colors.dark.textMuted}" } },
      // Text on surface.contrast (charcoal in light, the darkest step in dark).
      onContrast: { value: { base: "{colors.mint.950}", _dark: "{colors.mint.950}" } },
      // Text on surface.hero: dark ink on the light mint block, light text on the dark hero card.
      onHero: { value: { base: "{colors.mint.900}", _dark: "{colors.dark.textPrimary}" } },
      // The headline figure on surface.hero: dark ink in light, off-white in dark, where mint on the
      // teal card is only 5:1.
      heroFigure: { value: { base: "{colors.mint.900}", _dark: "{colors.dark.textPrimary}" } },
      // Secondary text on a grained card (G3; STYLE-GUIDE 2.4, 2.5). Light: text.secondary. Midnight:
      // text.secondary moved 45% towards text.primary in oklab, stored resolved, so the smallest
      // secondary text on a card clears 5:1 over the grain's worst pixel (tokens.a11y.test.ts).
      onCard: {
        secondary: { value: { base: "{colors.mint.700}", _dark: "#dddedf" } },
      },
    },

    // 4. Hairline & Interactive Borders
    border: {
      DEFAULT: { value: { base: "{colors.mint.250}", _dark: "{colors.dark.border}" } },
      subtle: { value: { base: "{colors.mint.200}", _dark: "{colors.dark.borderSubtle}" } },
      strong: { value: { base: "{colors.mint.300}", _dark: "{colors.dark.borderStrong}" } },
      input: { value: { base: "{colors.mint.500}", _dark: "{colors.dark.borderInput}" } },
      focusRing: { value: { base: "{colors.teal.600}", _dark: "{colors.dark.primary}" } },
      // The edge of surface.hero: the fill itself in light, a visible edge on the dark hero
      // card (3.6:1 on the canvas).
      hero: { value: { base: "{colors.mint.400}", _dark: "#2b7d70" } },
      // The quiet line under a section title: the title separates the section, so the line is
      // decoration and stays as soft as a card's edge, 1.8:1 on the dark canvas (owner, 25 Dec 2026).
      section: { value: { base: "{colors.mint.250}", _dark: "#3a424e" } },
    },

    // 5. Unified Financial & System Status. Positive is a yellower leaf green (hue ~90) so it never
    // reads as the teal primary (hue ~170); info is a muted blue (owner, 22 Dec 2026). Every pair is covered by the contrast
    // matrix in tokens.a11y.test.ts.
    status: {
      positive: {
        text: { value: { base: "#3e6b12", _dark: "#a8d86a" } },
        bg: { value: { base: "#eaf3da", _dark: "#1f3622" } },
        border: { value: { base: "#bcd68f", _dark: "#3a6340" } },
        solid: { value: { base: "#3a5c08", _dark: "#c5de4c" } },
      },
      warning: {
        text: { value: { base: "#8a4a08", _dark: "#f2b873" } },
        bg: { value: { base: "#fcebd2", _dark: "#382b18" } },
        border: { value: { base: "#ebc38a", _dark: "#6b4b1e" } },
        solid: { value: { base: "#b06a10", _dark: "#e0a04a" } },
      },
      danger: {
        text: { value: { base: "#a13a2b", _dark: "#f4a593" } },
        bg: { value: { base: "#fbe5e0", _dark: "#3b2320" } },
        border: { value: { base: "#e8b0a4", _dark: "#74403a" } },
        solid: { value: { base: "#b64030", _dark: "#be5337" } },
      },
      info: {
        text: { value: { base: "#2a4a86", _dark: "#a9c4ea" } },
        bg: { value: { base: "#e2ebfe", _dark: "#1c2b44" } },
        border: { value: { base: "#b7c5df", _dark: "#3d5478" } },
        solid: { value: { base: "#4567a6", _dark: "#82a6da" } },
      },
      neutral: {
        text: { value: { base: "{colors.mint.700}", _dark: "{colors.dark.textSecondary}" } },
        bg: { value: { base: "#dbe9e5", _dark: "#262b33" } },
        border: { value: { base: "#a9c6be", _dark: "#46505c" } },
        solid: { value: { base: "#5a716d", _dark: "#a9afb9" } },
      },
    },

    // 6. Semantic Data Visualization & Chart Series. Liabilities use apricot (chart.debt), never
    // red: red is reserved for errors. series1..8 are ordered so adjacent pairs stay
    // distinguishable under colour-vision deficiency (see the CVD test); still pair every series
    // with a direct label, marker or dash so colour is never the only cue.
    chart: {
      primary: { value: { base: "{colors.teal.600}", _dark: "{colors.dark.primary}" } },
      wealth: { value: { base: "#64885c", _dark: "#9ad0a0" } },
      debt: { value: { base: "#c26a18", _dark: "#eda45f" } },
      warning: { value: { base: "#94750f", _dark: "#e3b452" } },
      accentPurple: { value: { base: "#7e67a8", _dark: "#a98fe0" } },
      accentCyan: { value: { base: "#2f7fa0", _dark: "#6db5d6" } },
      // The accent as a chart series (same values as accent.DEFAULT). At most one series per chart,
      // always with a direct label and a dash. Never for debt, a loss or a gain.
      accent: { value: { base: "#1d5f73", _dark: "{colors.dark.pink}" } },
      series1: { value: { base: "{colors.teal.600}", _dark: "{colors.dark.primary}" } },
      series2: { value: { base: "#64885c", _dark: "#9ad0a0" } },
      series3: { value: { base: "#c26a18", _dark: "#eda45f" } },
      series4: { value: { base: "#7e67a8", _dark: "#a98fe0" } },
      series5: { value: { base: "#b03f6a", _dark: "#e58aa2" } },
      series6: { value: { base: "#2f7fa0", _dark: "#6db5d6" } },
      series7: { value: { base: "#94750f", _dark: "#e3b452" } },
      series8: { value: { base: "#5f7470", _dark: "#a9afb9" } },
      other: { value: { base: "#758f9d", _dark: "#7c8cae" } },
      // The Accounts area's own ink (STYLE-GUIDE 2.4), beside the series the other areas use: one
      // blue-teal family in both themes. It was the accent, which is pink in dark, so Accounts looked
      // like Budget there (owner, 22 Dec 2026). Tiles, headers and card edges only, never a series.
      accounts: { value: { base: "#1a596c", _dark: "#84d7e4" } },
      // Forecast / projected values: draw dashed so it is not told apart by colour alone.
      projection: { value: { base: "#6b3f2a", _dark: "#ffd2a8" } },
      // Confidence band: a low-alpha teal FILL behind lines, never a line itself. Verified only as
      // alpha-composited difference from the card (>= 1.1:1) and that chart.primary stays >= 3:1 on it.
      band: { value: { base: "rgba(11, 107, 93, 0.14)", _dark: "rgba(111, 208, 186, 0.15)" } },
      // Reference lines (targets, zero line, prior year).
      baseline: { value: { base: "{colors.mint.500}", _dark: "{colors.dark.borderInput}" } },
      grid: { value: { base: "rgba(15, 42, 42, 0.08)", _dark: "rgba(241, 238, 232, 0.08)" } },
    },

    // 7. Marketing orb colour sets (owner, 27 Nov 2026; STYLE-GUIDE 2.7). The orb, its bead track
    // and the bubble fields only, never a tint, gradient or background of anything else (MC1,
    // enforced for violetRose by scripts/check-orb-colours.ts). Their own values, read from
    // prototype 11: they never alias surface.tint.*, so a tint change cannot move the orb and an
    // orb change cannot move a tile. core and shade are the orb's two tones (the beads alternate
    // them); bubble and bubbleShade a bubble's lit and far fill; rim its translucent edge.
    orb: {
      skyTeal: {
        core: { value: { base: "#2f7fa0", _dark: "#6db5d6" } },
        shade: { value: { base: "#0b6b5d", _dark: "#6fd0ba" } },
        bubble: { value: { base: "#d8e8f2", _dark: "#1d3846" } },
        bubbleShade: { value: { base: "#c6e6dc", _dark: "#1d3934" } },
        rim: { value: { base: "rgba(47, 127, 160, 0.22)", _dark: "rgba(109, 181, 214, 0.22)" } },
      },
      violetRose: {
        core: { value: { base: "#7e67a8", _dark: "#a98fe0" } },
        shade: { value: { base: "#b03f6a", _dark: "#e58aa2" } },
        bubble: { value: { base: "#e3e0f4", _dark: "#353050" } },
        bubbleShade: { value: { base: "#f3e3ea", _dark: "#4d2939" } },
        rim: { value: { base: "rgba(126, 103, 168, 0.22)", _dark: "rgba(169, 143, 224, 0.22)" } },
      },
      // The areas the two sets have no tone for, so the site can name every area in the app's own
      // colour (STYLE-GUIDE 2.4; owner, 22 Dec 2026). The values of the area map: series2, series3
      // and chart.accounts.
      area: {
        savings: { value: { base: "#64885c", _dark: "#9ad0a0" } },
        debt: { value: { base: "#c26a18", _dark: "#eda45f" } },
        accounts: { value: { base: "#1a596c", _dark: "#84d7e4" } },
      },
    },

    // 7b. The logo, "K2" (owner, 27 Nov 2026): three glass bubbles in violet, sky and teal,
    // each one colour throughout (owner, 23 Dec 2026), over one floor shadow. The logo only
    // (STYLE-GUIDE 2.7 MC1: an orb-like element; scripts/check-orb-colours.ts). The three tones
    // are the chart series values (teal series1, sky series6, violet series4) held as the
    // logo's own, like orb.*, so a chart change cannot move the logo. glint is the off-white sheen and glint in both themes;
    // backing is the pale or dark glass behind each bubble's tint; shadow is the floor shadow
    // (deep ink in light, a near-black contact shadow in dark, with a faint teal pool over it).
    logo: {
      teal: { value: { base: "#0b6b5d", _dark: "#6fd0ba" } },
      sky: { value: { base: "#2f7fa0", _dark: "#6db5d6" } },
      violet: { value: { base: "#7e67a8", _dark: "#a98fe0" } },
      glint: { value: { base: "{colors.mint.950}", _dark: "{colors.mint.950}" } },
      backing: { value: { base: "{colors.mint.950}", _dark: "{colors.dark.canvas}" } },
      shadow: { value: { base: "{colors.mint.900}", _dark: "#05070a" } },
    },

    // 8. Card materials (STYLE-GUIDE 2.7). Neutral only: no violet or rose. The glass card is a
    // card with a soft border, a faint inner top light and a faint diagonal sheen; the paper
    // document is paper on the card colour with faint ruled lines and a soft edge. Text sits on
    // both, so text.primary, secondary and muted clear 4.5:1 on each (tokens.a11y.test.ts, MC3).
    // Elevation: shadows.glass and shadows.paper (elevation.ts).
    material: {
      glass: {
        fill: { value: { base: "{colors.mint.950}", _dark: "{colors.dark.surface}" } },
        border: { value: { base: "{colors.mint.250}", _dark: "{colors.dark.border}" } },
        // The inner top light and the sheen's bright end: the off-white mint.950, translucent.
        light: { value: { base: "rgba(248, 252, 250, 0.14)", _dark: "rgba(248, 252, 250, 0.14)" } },
        sheen: { value: { base: "rgba(248, 252, 250, 0.07)", _dark: "rgba(248, 252, 250, 0.07)" } },
      },
      paper: {
        fill: { value: { base: "{colors.mint.950}", _dark: "{colors.dark.surface}" } },
        edge: { value: { base: "{colors.mint.250}", _dark: "{colors.dark.border}" } },
        // Faint ruled lines: the text colour at 2.5%.
        rule: { value: { base: "rgba(15, 42, 42, 0.025)", _dark: "rgba(241, 238, 232, 0.025)" } },
      },
      // A printed document (the invoice print sheet, the phone's invoice PDF): the same near-black
      // ink on white paper in both themes, because a printed page is always paper whatever the
      // app's theme (STYLE-GUIDE 2.7). Printed documents only, never app UI. Each is a palette
      // reference, so it follows the palette: ink and inkMuted clear 4.5:1 on paper (contrast.ts);
      // rule is a hairline, ruleStrong the heavier table rule.
      document: {
        paper: { value: { base: "{colors.paper.white}", _dark: "{colors.paper.white}" } },
        ink: { value: { base: "{colors.slate.900}", _dark: "{colors.slate.900}" } },
        inkMuted: { value: { base: "{colors.slate.600}", _dark: "{colors.slate.600}" } },
        rule: { value: { base: "{colors.slate.200}", _dark: "{colors.slate.200}" } },
        ruleStrong: { value: { base: "{colors.slate.900}", _dark: "{colors.slate.900}" } },
      },
      // The stamp (G5; STYLE-GUIDE 7): the pressed paper seal behind every icon tile glyph and the
      // small disc behind inline glyphs, as the approved prototype draws them. Paper is the seal's
      // base, highlight its lit point (40% across, 30% down), edge the lit top rim, press the
      // pressed-in shade at its foot, shade the drop shadow under it, glint the light under the
      // glyph. Decorative: the glyph in its area ink clears 3:1 on paper (tokens.a11y.test.ts);
      // the ring in the area colour needs no contrast.
      stamp: {
        paper: { value: { base: "{colors.mint.950}", _dark: "#2a3038" } },
        highlight: { value: { base: "#f9fcfb", _dark: "#3a414b" } },
        edge: { value: { base: "rgba(255, 255, 255, 0.8)", _dark: "rgba(255, 255, 255, 0.12)" } },
        press: { value: { base: "rgba(15, 42, 42, 0.16)", _dark: "rgba(0, 0, 0, 0.4)" } },
        shade: { value: { base: "rgba(15, 42, 42, 0.18)", _dark: "rgba(0, 0, 0, 0.4)" } },
        glint: { value: { base: "rgba(255, 255, 255, 0.85)", _dark: "rgba(255, 255, 255, 0.1)" } },
      },
      // The grain layer (G1, G2; STYLE-GUIDE 2.7): a still speckle on foreground surfaces, never the
      // canvas. Drawn by the pre-rendered tiles in packages/ui/src/assets/grain
      // (scripts/generate-grain-tiles.ts, from the approved prototype's noise). Each value is the
      // tile's strongest speckle: what the worst pixel lays over the card, for the contrast tests.
      // `figure` is the fainter tile, on any surface that carries a figure.
      grain: {
        standard: {
          value: { base: "rgba(0, 0, 0, 0.051)", _dark: "rgba(248, 252, 250, 0.078)" },
        },
        figure: {
          value: { base: "rgba(0, 0, 0, 0.039)", _dark: "rgba(248, 252, 250, 0.047)" },
        },
      },
      // Pointer light (G14, app redesign W2; UX-GUIDELINES AT3, STYLE-GUIDE 2.7): peak alpha
      // over the card and grain on Home's section cards and monthly check-in card only.
      pointerLight: {
        value: { base: "rgba(11, 107, 93, 0.08)", _dark: "rgba(111, 208, 186, 0.07)" },
      },
    },
  },
  shadows: elevationShadows,
  radii: densityRadii.radii,
  spacing: densitySpacing,
  sizes: densitySizes,
};
