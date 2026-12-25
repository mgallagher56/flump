/**
 * The semantic colour contrast matrix and the WCAG maths behind it, shared by the authored-token
 * test (tokens.a11y.test.ts) and the generated native theme test (native.contrast.test.ts), so one
 * list of pairs guards both outputs. Not part of the package's public exports.
 *
 * A pair names two semantic paths (`border` is `border.DEFAULT`), the themes it applies to, the
 * minimum ratio and its role: "text" (SC 1.4.3, 4.5:1), "ui" boundaries and "graphic" marks
 * (SC 1.4.11, 3:1). Rows that fail today go in KNOWN_FAILURES with a finding id.
 */

export type Theme = "light" | "dark";
export type Rgb = [number, number, number];
type Role = "text" | "ui" | "graphic";

export interface Pair {
  fg: string;
  bg: string;
  themes: Array<Theme>;
  min: 5 | 4.5 | 3 | 1.5 | 1.3;
  role: Role;
  /**
   * Surface (or bottom-up stack of translucent layers) that an rgba bg (or fg) is composited
   * over. Defaults to surface.card. A layer may be a colour path at an alpha (`{ path, alpha }`):
   * a gradient's corner, where `color-mix(in oklab, X n%, transparent)` is X at alpha n.
   */
  under?: string | ReadonlyArray<string | AlphaLayer>;
  /** A translucent layer drawn over bg before measuring: a colour path at an alpha (a lit face). */
  veil?: AlphaLayer;
  /** The fg drawn at this opacity (an SVG `opacity`), composited over the measured bg. */
  alpha?: number;
}

/** A colour path drawn at an alpha. */
export interface AlphaLayer {
  path: string;
  alpha: number;
}

const RGBA = /^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)\s*(?:,\s*([\d.]+)\s*)?\)$/;

export function parseColor(value: string): { rgb: Rgb; alpha: number } {
  const hex = /^#([0-9a-f]{6})$/i.exec(value)?.[1];
  if (hex) {
    return {
      rgb: [0, 2, 4].map((i) => Number.parseInt(hex.slice(i, i + 2), 16)) as Rgb,
      alpha: 1,
    };
  }
  const m = RGBA.exec(value);
  if (m) {
    return {
      rgb: [Number(m[1]), Number(m[2]), Number(m[3])],
      alpha: m[4] === undefined ? 1 : Number(m[4]),
    };
  }
  throw new Error(`Unsupported colour format: ${value}`);
}

/** Convert a colour to opaque RGB, compositing any alpha over `over` (a hex or rgba colour). */
export function toRgb(value: string, over?: string): Rgb {
  const { rgb, alpha } = parseColor(value);
  if (alpha === 1) {
    return rgb;
  }
  if (!over) {
    throw new Error(`rgba colour needs a surface to composite over: ${value}`);
  }
  const base = toRgb(over);
  return rgb.map((c, i) => c * alpha + base[i as 0 | 1 | 2] * (1 - alpha)) as Rgb;
}

export function luminanceOf(rgb: Rgb): number {
  const [r, g, b] = rgb.map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }) as Rgb;
  return r * 0.2126 + g * 0.7152 + b * 0.0722;
}

/** WCAG contrast of fg on bg. rgba bg composites over `under`; rgba fg composites over the resulting bg. */
export function contrast(fg: string, bg: string, under: string): number {
  const bgRgb = toRgb(bg, under);
  const fgRgb = toRgb(fg, `rgb(${bgRgb.join(",")})`);
  const l1 = luminanceOf(fgRgb);
  const l2 = luminanceOf(bgRgb);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

/** A colour at `alpha` times its own alpha, as rgba. */
function atAlpha(value: string, alpha: number): string {
  const { rgb, alpha: own } = parseColor(value);
  return `rgba(${rgb.join(",")},${own * alpha})`;
}

/** The layers under a pair's bg, bottom first: a string `under` is one layer, none is surface.card. */
function layerStack(pair: Pair): ReadonlyArray<string | AlphaLayer> {
  if (pair.under === undefined) {
    return ["surface.card"];
  }
  return typeof pair.under === "string" ? [pair.under] : pair.under;
}

/** Contrast of a pair, given a resolver from a semantic path to a colour for a theme. */
export function pairContrast(
  pair: Pair,
  theme: Theme,
  resolveColor: (path: string, theme: Theme) => string,
): number {
  const [bottom, ...overlays] = layerStack(pair);
  if (bottom === undefined) {
    throw new Error(`${pairLabel(pair, theme)}: the layer stack under the bg is empty`);
  }
  const layerColor = (layer: string | AlphaLayer): string =>
    typeof layer === "string"
      ? resolveColor(layer, theme)
      : atAlpha(resolveColor(layer.path, theme), layer.alpha);
  // Composite the stack bottom first: each overlay over what lies beneath it.
  let under = layerColor(bottom);
  for (const layer of overlays) {
    const rgb = toRgb(layerColor(layer), under);
    under = `rgb(${rgb.join(",")})`;
  }
  let bg = resolveColor(pair.bg, theme);
  if (pair.veil) {
    // The veil is a flat colour laid over the bg at its own alpha.
    const face = toRgb(bg, under);
    const veil = toRgb(resolveColor(pair.veil.path, theme));
    const { alpha } = pair.veil;
    const mix = (channel: 0 | 1 | 2): number => veil[channel] * alpha + face[channel] * (1 - alpha);
    bg = `rgb(${[mix(0), mix(1), mix(2)].join(",")})`;
  }
  const fg = resolveColor(pair.fg, theme);
  return contrast(pair.alpha === undefined ? fg : atAlpha(fg, pair.alpha), bg, under);
}

export function pairLabel(pair: Pair, theme: Theme): string {
  const veil = pair.veil ? ` under ${pair.veil.path} at ${pair.veil.alpha}` : "";
  const fg = pair.alpha === undefined ? pair.fg : `${pair.fg} at ${pair.alpha}`;
  const layers = typeof pair.under === "string" || pair.under === undefined ? [] : pair.under;
  const over = layers.length
    ? ` over ${layers.map((l) => (typeof l === "string" ? l : `${l.path} at ${l.alpha}`)).join(" + ")}`
    : "";
  return `${fg} on ${pair.bg}${over}${veil} >= ${pair.min} (${pair.role}, ${theme})`;
}

export const BOTH: Array<Theme> = ["light", "dark"];
const SURFACES = ["DEFAULT", "canvas", "card", "sunken", "subtle", "overlay"].map(
  (s) => `surface.${s}`,
);
export const TEXTS = ["primary", "secondary", "muted"].map((t) => `text.${t}`);
export const STATUSES = ["positive", "warning", "danger", "info", "neutral"];
export const CHART_SERIES = [1, 2, 3, 4, 5, 6, 7, 8].map((n) => `chart.series${n}`);
const CHART_LINES = [
  "chart.primary",
  "chart.wealth",
  "chart.debt",
  "chart.warning",
  "chart.accentPurple",
  "chart.accentCyan",
  "chart.accent",
  "chart.projection",
  "chart.baseline",
  "chart.other",
  ...CHART_SERIES,
];

/**
 * Which status fills may carry primary.foreground, per theme. Since Midnight and Mint the
 * foreground is the off-white #f8fcfa in light and the dark ink #0e1a17 in dark (it sits on the
 * mint fill). Ratios are computed in the tests. Everything not listed here is forbidden.
 */
export const PRIMARY_FOREGROUND_OK: Record<string, Array<Theme>> = {
  positive: ["light", "dark"],
  warning: ["dark"],
  danger: ["light"],
  info: ["light", "dark"],
  neutral: ["light", "dark"],
};

/**
 * W3 (app redesign): text on the onboarding and terms washes, measured at each wash's peak (the
 * radial glow's centre) and over the standard grain's worst pixel where the surface carries grain.
 * Layers are listed bottom up. The onboarding page (surface.canvas + surface.wash.soft) carries the
 * OnboardingHeader's title and lead. The art panel (surface.cardTranslucent over that page, then
 * surface.wash.strong and grain) carries the step count and step title. The terms welcome panel
 * (surface.canvas + surface.wash + grain) carries the welcome title and lead.
 *
 * The outline "Save and exit" button draws its own face over the page (app-look.css): the standard
 * grain on top of `gradients.buttonOutline`, `color-mix(in oklab, surface.card 70%, transparent)`
 * fading to transparent downwards, which is surface.card at alpha 0.7 to 0. Its `primary` ink is
 * measured on that stack at the card layer's weakest point, alpha 0 (the gradient's end), because
 * the card layer only raises the ratio in both themes. Working (sRGB blend, WCAG luminance) at the
 * wash's peak over the grain's worst pixel, card at 0 / 0.35 / 0.7:
 * - Light (#0b6b5d, L 0.1138): 4.53 / 4.87 / 5.22:1; at 0 the ground is (204.3,220.3,216.4),
 *   L 0.6918, and (0.6918+0.05)/(0.1138+0.05) = 4.53:1. This row is what caps the light grain's
 *   strength (scripts/generate-grain-tiles.ts, lightGrainCeiling).
 * - Dark (#6fd0ba, L 0.5204): 6.39 / 6.60 / 6.81:1; at 0 the ground is (46.2,57.9,59.9),
 *   L 0.0393, and (0.5204+0.05)/(0.0393+0.05) = 6.39:1. The dark card is darker than the washed
 *   canvas, so it too only raises the ratio.
 *
 * On hover the outline button fills with surface.subtle (opaque) under the same card gradient and
 * grain, and its ink turns primary.emphasis (Button.styles.ts). The card layer again only raises
 * the ratio, so the row measures it at alpha 0 (subtle, then grain). Working at card 0 / 0.35 / 0.7:
 * - Light (#084f45, L 0.0608): 7.40 / 7.67 / 7.95:1; at 0 the ground is subtle under the grain's
 *   black at 0.051, (219.2,229.7,225.9), L 0.770, and (0.770+0.05)/(0.0608+0.05) = 7.40:1.
 * - Dark (#9be3d2, L 0.6655): 7.65 / 8.03 / 8.42:1; at 0 the ground is subtle under the grain's
 *   light at 0.078, (54.4,59.3,66.5), L 0.0436, and (0.6655+0.05)/(0.0436+0.05) = 7.65:1.
 */
export const WASH_PAIRS: Array<Pair> = [
  ...["text.primary", "text.secondary"].map((fg): Pair => ({
    fg,
    bg: "surface.wash.soft",
    under: "surface.canvas",
    themes: BOTH,
    min: 4.5,
    role: "text",
  })),
  {
    fg: "primary",
    bg: "material.grain.standard",
    under: ["surface.canvas", "surface.wash.soft"],
    themes: BOTH,
    min: 4.5,
    role: "text",
  },
  ...["text.primary", "text.secondary"].flatMap((fg): Array<Pair> => [
    {
      fg,
      bg: "material.grain.standard",
      under: [
        "surface.canvas",
        "surface.wash.soft",
        "surface.cardTranslucent",
        "surface.wash.strong",
      ],
      themes: BOTH,
      min: 4.5,
      role: "text",
    },
    {
      fg,
      bg: "material.grain.standard",
      under: ["surface.canvas", "surface.wash"],
      themes: BOTH,
      min: 4.5,
      role: "text",
    },
  ]),
  // Save and exit on hover: the outline button's own subtle face (see above).
  {
    fg: "primary.emphasis",
    bg: "material.grain.standard",
    under: ["surface.subtle"],
    themes: BOTH,
    min: 4.5,
    role: "text",
  },
];

const GRAINS = ["material.grain.standard", "material.grain.figure"];

/**
 * G4 (app redesign W1; STYLE-GUIDE MC3). Each `material.grain.*` value is the colour of the tile's
 * strongest speckle, so compositing it over a surface gives the grained card's worst pixel. Text
 * on cards and KPI cards (surface.card, and surface.overlay where Midnight lifts them) clears
 * 4.5:1 there at both strengths in both themes; `primary` is the link and outline-button ink.
 * Small secondary text in Midnight clears 5:1. The hero's own inks clear 4.5:1 on the grained
 * hero. The stamp glyph in each area ink (chart.series1 to 6, chart.accounts) clears 3:1 on the stamp's
 * paper and on its lit highlight, and so does `primary`, the neutral stamp's ink on a page with
 * no area (stamp-inks.css). The InfoTip glyph, text.muted, clears 3:1 on the small stamp's disc
 * (the same highlight and paper). The stamp's ring is decoration in the area colour and carries
 * no meaning, so it has no contrast row (SC 1.4.11 does not apply to it).
 */
export const GRAIN_PAIRS: Array<Pair> = [
  ...["surface.card", "surface.overlay"].flatMap((under) =>
    GRAINS.flatMap((bg): Array<Pair> => [
      ...["text.primary", "text.onCard.secondary", "text.muted", "primary"].map((fg): Pair => ({
        fg,
        bg,
        under,
        themes: BOTH,
        min: 4.5,
        role: "text",
      })),
      { fg: "text.onCard.secondary", bg, under, themes: ["dark"], min: 5, role: "text" },
    ]),
  ),
  ...GRAINS.flatMap((bg) =>
    ["text.onHero", "text.heroFigure"].map((fg): Pair => ({
      fg,
      bg,
      under: "surface.hero",
      themes: BOTH,
      min: 4.5,
      role: "text",
    })),
  ),
  ...[
    ...CHART_SERIES.slice(0, 6),
    "chart.other",
    "accent",
    "chart.accounts",
    "primary",
    "text.muted",
  ].flatMap((fg) =>
    ["material.stamp.paper", "material.stamp.highlight"].map((bg): Pair => ({
      fg,
      bg,
      themes: BOTH,
      min: 3,
      role: "graphic",
    })),
  ),
];

/** Settings' icons on their seal washed with 16% of their own ink, in every tone Settings uses. */
export const SETTINGS_SEAL_PAIRS: Array<Pair> = [
  ...CHART_SERIES.slice(0, 6),
  "chart.accounts",
].flatMap((fg) =>
  ["material.stamp.paper", "material.stamp.highlight"].map((bg): Pair => ({
    fg,
    bg,
    veil: { path: fg, alpha: 0.16 },
    themes: BOTH,
    min: 3,
    role: "graphic",
  })),
);

/**
 * W4 (app redesign; coordinator sign-off, 3 Dec 2026): the check-in's net worth card on
 * surface.mintCard. It draws its label and the change against last month in text.secondary and the
 * figure in text.primary, so both clear 4.5:1 on the fill in both themes. Measured (WCAG): light
 * 8.24:1 and 5.19:1 on mint.400, Midnight 11.48:1 and 8.67:1 on the overlay step.
 */
export const MINT_CARD_PAIRS: Array<Pair> = ["text.primary", "text.secondary"].map((fg): Pair => ({
  fg,
  bg: "surface.mintCard",
  themes: BOTH,
  min: 4.5,
  role: "text",
}));

/**
 * W4 follow-ups: the Budget account-link slip on surface.slip. It draws the row name in
 * text.primary, its line in text.secondary, the Link and Keep labels in primary and the disabled
 * Keep label in text.muted, so each clears 4.5:1 on the fill in both themes. Measured (WCAG):
 * light 14.66, 9.23, 6.53 and 6.20:1 on mint.950, Midnight 11.48, 8.67, 6.02 and 7.22:1 on the
 * overlay step.
 */
export const SLIP_PAIRS: Array<Pair> = [
  "text.primary",
  "text.secondary",
  "text.muted",
  "primary",
].map((fg): Pair => ({ fg, bg: "surface.slip", themes: BOTH, min: 4.5, role: "text" }));

/**
 * W4 follow-ups (coordinator sign-off, 4 Dec 2026): the focus ring on the slip's Link and Keep
 * buttons clears 3:1 on the fill in both themes. Measured (WCAG): light 6.20:1 on mint.950,
 * Midnight 7.22:1 on the overlay step.
 */
export const SLIP_FOCUS_PAIR: Pair = {
  fg: "border.focusRing",
  bg: "surface.slip",
  themes: BOTH,
  min: 3,
  role: "ui",
};

/**
 * W4 (app redesign; coordinator sign-off, 3 Dec 2026): primary on the check-in Update and No change
 * hover fill (primary.subtleHover, 82% opaque), over the card and over the sheet's overlay.
 * Measured (WCAG): light 4.68:1 and 4.64:1, Midnight 6.39:1 and 6.14:1.
 */
export const SUBTLE_HOVER_PAIRS: Array<Pair> = ["surface.card", "surface.overlay"].map(
  (under): Pair => ({
    fg: "primary",
    bg: "primary.subtleHover",
    under,
    themes: BOTH,
    min: 4.5,
    role: "text",
  }),
);

/**
 * G14 (app redesign W2; UX-GUIDELINES AT3, STYLE-GUIDE 2.7): every text ink on Home's section
 * cards (surface.card in light, surface.overlay in dark, with figure grain) and monthly check-in
 * card (material.glass.fill = surface.card, with standard grain) clears its floor at the pointer
 * light's peak over the grain's worst pixel in both themes.
 */
const POINTER_LIGHT_GROUNDS: ReadonlyArray<[string, string]> = [
  ["surface.card", "material.grain.figure"],
  ["surface.overlay", "material.grain.figure"],
  ["surface.card", "material.grain.standard"],
];

export const POINTER_LIGHT_PAIRS: Array<Pair> = POINTER_LIGHT_GROUNDS.flatMap(
  ([surface, grain]): Array<Pair> => [
    ...["text.primary", "text.onCard.secondary", "text.muted", "primary"].map((fg): Pair => ({
      fg,
      bg: "material.pointerLight",
      under: [surface, grain],
      themes: BOTH,
      min: 4.5,
      role: "text",
    })),
    {
      fg: "text.onCard.secondary",
      bg: "material.pointerLight",
      under: [surface, grain],
      themes: ["dark"],
      min: 5,
      role: "text",
    },
  ],
);

/**
 * The row hover and pressed layer (surface.hover): a row on a card in the apps (DataList's
 * interactive rows on web, the phone's list rows). The layer sits over the card's fill and grain,
 * so every text ink on a row clears its floor there: on a plain card, and on a grained card over
 * the standard grain's worst pixel (surface.card, the glass fill, and surface.overlay where Midnight
 * lifts the grained card). Small secondary text in Midnight keeps 5:1, as on the grained card.
 */
const ROW_HOVER_GROUNDS: ReadonlyArray<Pair["under"]> = [
  ["surface.card"],
  ["surface.card", "material.grain.standard"],
  ["surface.overlay", "material.grain.standard"],
];

export const ROW_HOVER_PAIRS: Array<Pair> = ROW_HOVER_GROUNDS.flatMap((under): Array<Pair> => [
  ...["text.primary", "text.onCard.secondary", "text.muted", "primary"].map((fg): Pair => ({
    fg,
    bg: "surface.hover",
    under,
    themes: BOTH,
    min: 4.5,
    role: "text",
  })),
  {
    fg: "text.onCard.secondary",
    bg: "surface.hover",
    under,
    themes: ["dark"],
    min: 5,
    role: "text",
  },
]);

/**
 * Home's trend bars (app redesign W2; NetWorthTrendBars `MARK_OPACITY`): the zero line, the
 * missed-month dots and the earlier months' bars are `text.onHero` at 0.6 opacity on the hero, so
 * each is a graphic that clears 3:1 (SC 1.4.11) in both themes over (a) the plain hero, (b) the
 * hero under the figure grain's worst pixel and (c) the worst corner of `gradients.hero` under that
 * grain. Grain is the top layer (grain.css), so it sits above the corner light.
 *
 * The corner light is `color-mix(in oklab, X n%, transparent)`: X itself at alpha n, which the
 * browser composites over the hero in sRGB like any rgba layer, and a radial gradient is at full
 * strength at its centre, the corner. Worst corner, per theme (dark marks on a mint fill in light,
 * light marks on a teal card in Midnight; working at 0.6, sRGB blend then WCAG luminance):
 * - Light: the far corner, `primary` (#0b6b5d) at 10%, darkens the mint under the dark marks:
 *   hero + corner + grain is (97.1,190.2,169.8), L 0.4235; the mark (47.8,101.3,93.1), L 0.1078;
 *   (0.4235+0.05)/(0.1078+0.05) = 3.00:1. This row is what caps the light figure grain's strength
 *   (scripts/generate-grain-tiles.ts, lightGrainCeiling). The lit corner, `surface.card` at 30%,
 *   lightens it instead, so it is not the worst.
 * - Dark: the lit corner, `primary` (#6fd0ba) at 12% then the card sheen (`text.onContrast`
 *   #f8fcfa) at 2% at its start, lightens the teal card (#0c463d) under the light marks: 3.31:1.
 *   The far corner is the plain hero, row (b).
 * Plain hero: 3.26:1 light, 4.40:1 dark; with grain: 3.15:1 light, 4.04:1 dark.
 */
const TREND_MARK_OPACITY = 0.6;
// Each ground is a bottom-up stack whose top layer is the pair's bg. `under` is always an array
// so no row shares a key with an older pair in the W1 and main regression fixtures.
const TREND_MARK_GROUNDS: Array<{ themes: Array<Theme>; bg: string; under: Pair["under"] }> = [
  { themes: BOTH, bg: "surface.hero", under: ["surface.hero"] },
  { themes: BOTH, bg: "material.grain.figure", under: ["surface.hero"] },
  {
    themes: ["light"],
    bg: "material.grain.figure",
    under: ["surface.hero", { path: "primary", alpha: 0.1 }],
  },
  {
    themes: ["dark"],
    bg: "material.grain.figure",
    under: [
      "surface.hero",
      { path: "primary", alpha: 0.12 },
      { path: "text.onContrast", alpha: 0.02 },
    ],
  },
];

export const TREND_MARK_PAIRS: Array<Pair> = TREND_MARK_GROUNDS.map(
  ({ themes, bg, under }): Pair => ({
    fg: "text.onHero",
    alpha: TREND_MARK_OPACITY,
    bg,
    under,
    themes,
    min: 3,
    role: "graphic",
  }),
);

/**
 * The hero card's info button (owner answer 5, 21 Dec 2026): the glyph in `text.onHero` on a soft
 * see-through tint, `text.onContrast` (#f8fcfa in both themes) at 28% over the hero, 40% on hover.
 * Non-text, so 3:1 (SC 1.4.11). Working (sRGB blend, then WCAG luminance):
 * - Light, rest: hero #6fd0ba (111,208,186) with 28% of (248,252,250) is (149.4,220.3,203.9),
 *   L 0.6212; the glyph #0f2a2a, L 0.0193; (0.6212+0.05)/(0.0193+0.05) = 9.69:1.
 * - Dark, rest: hero #0c463d (12,70,61) with 28% of (248,252,250) is (78.1,121.0,113.9), L 0.1647;
 *   the glyph #f1eee8, L 0.8568; (0.8568+0.05)/(0.1647+0.05) = 4.22:1.
 * - Dark, hover at 40%: (106.4,142.8,136.6), L 0.2447; (0.8568+0.05)/(0.2447+0.05) = 3.08:1.
 *   Light, hover: 10.40:1.
 */
export const HERO_INFO_TINT_PAIRS: Array<Pair> = [0.28, 0.4].map((alpha): Pair => ({
  fg: "text.onHero",
  bg: "surface.hero",
  veil: { path: "text.onContrast", alpha },
  under: ["surface.hero"],
  themes: BOTH,
  min: 3,
  role: "graphic",
}));

export const PASSING_PAIRS: Array<Pair> = [
  ...GRAIN_PAIRS,
  ...SETTINGS_SEAL_PAIRS,
  ...MINT_CARD_PAIRS,
  ...SLIP_PAIRS,
  SLIP_FOCUS_PAIR,
  ...SUBTLE_HOVER_PAIRS,
  ...POINTER_LIGHT_PAIRS,
  ...ROW_HOVER_PAIRS,
  ...TEXTS.flatMap((fg) =>
    SURFACES.map((bg): Pair => ({ fg, bg, themes: BOTH, min: 4.5, role: "text" })),
  ),
  { fg: "text.onContrast", bg: "surface.contrast", themes: BOTH, min: 4.5, role: "text" },
  // Round 5: the deep-teal hero block carries text.onContrast, and stays a visible block on every
  // page surface (graphic, 1.4.11 does not apply to a fill, but 3:1 keeps it unmistakable).
  // Midnight and Mint: the hero is solid mint with dark ink in light and a deep teal card with
  // off-white ink in dark (owner, 25 Dec 2026). text.onHero and text.heroFigure carry it; the hero focus outline is text.onHero.
  { fg: "text.onHero", bg: "surface.hero", themes: BOTH, min: 4.5, role: "text" },
  { fg: "text.heroFigure", bg: "surface.hero", themes: BOTH, min: 4.5, role: "text" },
  { fg: "text.onHero", bg: "surface.hero", themes: BOTH, min: 3, role: "ui" },
  { fg: "border.focusRing", bg: "surface.hero", themes: BOTH, min: 3, role: "ui" },
  // The hero stays a visible block on every page surface: the mint fill in light, its edge
  // (border.hero) in dark.
  ...["surface.canvas", "surface.card"].flatMap((bg): Array<Pair> => [
    { fg: "surface.hero", bg, themes: ["light"], min: 1.5, role: "graphic" },
    { fg: "border.hero", bg, themes: ["dark"], min: 1.5, role: "graphic" },
  ]),
  // The dark accent (primary DEFAULT, mint) is a text colour on the dark hero card too (5.9:1).
  { fg: "primary", bg: "surface.hero", themes: ["dark"], min: 4.5, role: "text" },
  // Guard change (coordinator sign-off, 24 Nov 2026): the dark hero card edge also reads on the
  // sunken band, in case the hero ever sits there.
  { fg: "border.hero", bg: "surface.sunken", themes: ["dark"], min: 1.5, role: "graphic" },
  // Control boundaries (owner, 24 Nov 2026): border.strong edges outline and secondary buttons,
  // hover states, toggles, slider and ring tracks, so it reaches 3:1 on every surface. The faint
  // border.DEFAULT and border.subtle stay decorative hairlines only.
  ...SURFACES.map((bg): Pair => ({ fg: "border.strong", bg, themes: BOTH, min: 3, role: "ui" })),
  // primary.border: a selected edge and muted chart bars, 3:1 on the card and the canvas.
  ...["surface.card", "surface.canvas"].map((bg): Pair => ({
    fg: "primary.border",
    bg,
    themes: BOTH,
    min: 3,
    role: "graphic",
  })),
  // The line under a section title is decoration beside the title (owner, 25 Dec 2026; SC 1.4.11
  // does not apply): it keeps a card hairline's 1.3:1, so it is still seen.
  ...["surface.canvas", "surface.card"].map((bg): Pair => ({
    fg: "border.section",
    bg,
    themes: BOTH,
    min: 1.3,
    role: "graphic",
  })),
  // Link hover (primary.emphasis) stays a text colour on the page surfaces.
  ...["surface.canvas", "surface.card"].map((bg): Pair => ({
    fg: "primary.emphasis",
    bg,
    themes: BOTH,
    min: 4.5,
    role: "text",
  })),
  ...STATUSES.flatMap((s) => [
    { fg: `status.${s}.text`, bg: `status.${s}.bg`, themes: BOTH, min: 4.5, role: "text" } as Pair,
    { fg: `status.${s}.text`, bg: "surface.card", themes: BOTH, min: 4.5, role: "text" } as Pair,
  ]),
  ...["surface.card", "surface.canvas"].map((bg): Pair => ({
    fg: "border.focusRing",
    bg,
    themes: BOTH,
    min: 3,
    role: "ui",
  })),
  // J-06 (E8 T03): form-control boundaries need 3:1 against every surface they sit on.
  ...["surface.card", "surface.canvas", "surface.sunken", "surface.overlay", "surface.subtle"].map(
    (bg): Pair => ({ fg: "border.input", bg, themes: BOTH, min: 3, role: "ui" }),
  ),
  // J-01/H-07/chart-warning (E8 T05): status fills and chart warning series are graphics (SC 1.4.11, 3:1).
  ...STATUSES.map((s): Pair => ({
    fg: `status.${s}.solid`,
    bg: "surface.card",
    themes: BOTH,
    min: 3,
    role: "graphic",
  })),
  { fg: "text.onContrast", bg: "status.danger.solid", themes: BOTH, min: 4.5, role: "text" },
  // E15 T1: every chart series/accent and the reference lines reach 3:1 on the two chart surfaces
  // in both themes (SC 1.4.11). Light also clears sunken/subtle now that warning/series5 changed.
  ...CHART_LINES.flatMap((fg) =>
    ["surface.card", "surface.canvas"].map((bg): Pair => ({
      fg,
      bg,
      themes: BOTH,
      min: 3,
      role: "graphic",
    })),
  ),
  ...[...CHART_SERIES, "chart.baseline"].flatMap((fg) =>
    ["surface.sunken", "surface.subtle", "surface.overlay"].map((bg): Pair => ({
      fg,
      bg,
      themes: BOTH,
      min: 3,
      role: "graphic",
    })),
  ),
  // E15 T1: text on every status fill and status text on every page surface.
  ...STATUSES.flatMap((s) =>
    ["surface.canvas", "surface.sunken", "surface.subtle", "surface.overlay"].map((bg): Pair => ({
      fg: `status.${s}.text`,
      bg,
      themes: BOTH,
      min: 4.5,
      role: "text",
    })),
  ),
  ...STATUSES.flatMap((s) =>
    ["text.primary", "text.secondary"].map((fg): Pair => ({
      fg,
      bg: `status.${s}.bg`,
      themes: BOTH,
      min: 4.5,
      role: "text",
    })),
  ),
  { fg: "text.primary", bg: "primary.subtle", themes: BOTH, min: 4.5, role: "text" },
  { fg: "text.secondary", bg: "primary.subtle", themes: BOTH, min: 4.5, role: "text" },
  // J-01 (E8 T06, D1 option A): primary stays the accent (text/graphic); primary.solid and
  // primary.hover are fills behind primary.foreground (text-labelled fills only).
  ...["primary.solid", "primary.hover"].map((bg): Pair => ({
    fg: "primary.foreground",
    bg,
    themes: BOTH,
    min: 4.5,
    role: "text",
  })),
  ...[...SURFACES.filter((s) => s !== "surface.DEFAULT"), "primary.subtle"].map((bg): Pair => ({
    fg: "primary",
    bg,
    themes: BOTH,
    min: 4.5,
    role: "text",
    under: "surface.card",
  })),
  { fg: "primary", bg: "surface.card", themes: BOTH, min: 3, role: "graphic" },
  // Review follow-up: muted text on a status badge fill (bg is rgba, composited under surface.card).
  ...STATUSES.map((s): Pair => ({
    fg: "text.muted",
    bg: `status.${s}.bg`,
    themes: BOTH,
    min: 4.5,
    role: "text",
    under: "surface.card",
  })),
  // Status fills are graphics (3:1) on every page surface, not only the card.
  ...STATUSES.flatMap((s) =>
    ["surface.canvas", "surface.sunken", "surface.subtle"].map((bg): Pair => ({
      fg: `status.${s}.solid`,
      bg,
      themes: BOTH,
      min: 3,
      role: "graphic",
    })),
  ),
  // The focus ring is a UI component indicator (3:1) on the recessed and raised surfaces too.
  ...["surface.sunken", "surface.subtle", "surface.overlay"].map((bg): Pair => ({
    fg: "border.focusRing",
    bg,
    themes: BOTH,
    min: 3,
    role: "ui",
  })),
  // F2 (STYLE-GUIDE 2.7, MC3): text on the glass card (its fill, and under its sheen) and on the
  // paper document (its fill, and under its ruled lines), in both themes.
  ...TEXTS.flatMap((fg): Array<Pair> => [
    { fg, bg: "material.glass.fill", themes: BOTH, min: 4.5, role: "text" },
    {
      fg,
      bg: "material.glass.sheen",
      under: "material.glass.fill",
      themes: BOTH,
      min: 4.5,
      role: "text",
    },
    { fg, bg: "material.paper.fill", themes: BOTH, min: 4.5, role: "text" },
    {
      fg,
      bg: "material.paper.rule",
      under: "material.paper.fill",
      themes: BOTH,
      min: 4.5,
      role: "text",
    },
  ]),
  // The printed invoice: its ink and muted ink on its paper, the same in both themes.
  ...["material.document.ink", "material.document.inkMuted"].map((fg): Pair => ({
    fg,
    bg: "material.document.paper",
    themes: BOTH,
    min: 4.5,
    role: "text",
  })),
  // F3 document pictures (STYLE-GUIDE 8.3, `Illustration.documents.ts`): the step numbers in
  // primary on paper, in both themes. Every other ink and surface pair a picture uses is above.
  { fg: "primary", bg: "material.paper.fill", themes: BOTH, min: 4.5, role: "text" },
  // A bubble at a band's edge may sit beside or under the edge of a line of text: text keeps
  // 4.5:1 on either bubble fill of both orb sets.
  ...TEXTS.flatMap((fg) =>
    ["skyTeal", "violetRose"].flatMap((set) =>
      ["bubble", "bubbleShade"].map((fill): Pair => ({
        fg,
        bg: `orb.${set}.${fill}`,
        themes: BOTH,
        min: 4.5,
        role: "text",
      })),
    ),
  ),
  // The light primary button's lit face (gradients.buttonPrimary): off-white at 12% over the
  // primary fill at its top edge, under the label. Midnight's label is the dark ink, which the
  // lighter face only helps, so light is the case that can fail.
  {
    fg: "primary.foreground",
    bg: "primary",
    veil: { path: "text.onContrast", alpha: 0.12 },
    themes: ["light"],
    min: 4.5,
    role: "text",
  },
  // primary.foreground on a status fill: only the fills in PRIMARY_FOREGROUND_OK.
  ...Object.entries(PRIMARY_FOREGROUND_OK).flatMap(([s, themes]) =>
    themes.length
      ? [
          {
            fg: "primary.foreground",
            bg: `status.${s}.solid`,
            themes,
            min: 4.5,
            role: "text",
          } as Pair,
        ]
      : [],
  ),
  ...TREND_MARK_PAIRS,
  ...HERO_INFO_TINT_PAIRS,
  ...WASH_PAIRS,
];

/** Known failures. Each row names the audit finding; fix the token then move the row to PASSING_PAIRS. */
export const KNOWN_FAILURES: Array<{ finding: string; pair: Pair }> = [
  // E15 T1 closed the E8 light sunken/subtle gap (chart.warning/series5 now pass on every surface),
  // so there are no known failures. Add a row here before shipping any token that cannot yet pass.
];
