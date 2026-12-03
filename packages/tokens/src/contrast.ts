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
  min: 5 | 4.5 | 3 | 1.5;
  role: Role;
  /**
   * Surface (or bottom-up stack of translucent layers) that an rgba bg (or fg) is composited
   * over. Defaults to surface.card.
   */
  under?: string | readonly string[];
  /** A translucent layer drawn over bg before measuring: a colour path at an alpha (a lit face). */
  veil?: { path: string; alpha: number };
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

/** Contrast of a pair, given a resolver from a semantic path to a colour for a theme. */
export function pairContrast(
  pair: Pair,
  theme: Theme,
  resolveColor: (path: string, theme: Theme) => string,
): number {
  const layers = Array.isArray(pair.under) ? pair.under : [pair.under ?? "surface.card"];
  let under = resolveColor(layers[0], theme);
  for (let i = 1; i < layers.length; i++) {
    const rgb = toRgb(resolveColor(layers[i], theme), under);
    under = `rgb(${rgb.join(",")})`;
  }
  let bg = resolveColor(pair.bg, theme);
  if (pair.veil) {
    const base = toRgb(bg, under);
    const veil = toRgb(resolveColor(pair.veil.path, theme));
    const { alpha } = pair.veil;
    bg = `rgb(${base.map((c, i) => veil[i as 0 | 1 | 2] * alpha + c * (1 - alpha)).join(",")})`;
  }
  return contrast(resolveColor(pair.fg, theme), bg, under);
}

export function pairLabel(pair: Pair, theme: Theme): string {
  const veil = pair.veil ? ` under ${pair.veil.path} at ${pair.veil.alpha}` : "";
  return `${pair.fg} on ${pair.bg}${veil} >= ${pair.min} (${pair.role}, ${theme})`;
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

const GRAINS = ["material.grain.standard", "material.grain.figure"];

/**
 * G4 (app redesign W1; STYLE-GUIDE MC3). Each `material.grain.*` value is the colour of the tile's
 * strongest speckle, so compositing it over a surface gives the grained card's worst pixel. Text
 * on cards and KPI cards (surface.card, and surface.overlay where Midnight lifts them) clears
 * 4.5:1 there at both strengths in both themes; `primary` is the link and outline-button ink.
 * Small secondary text in Midnight clears 5:1. The hero's own inks clear 4.5:1 on the grained
 * hero. The stamp glyph in each area ink (chart.series1 to 6, accent) clears 3:1 on the stamp's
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
  ...[...CHART_SERIES.slice(0, 6), "accent", "primary", "text.muted"].flatMap((fg) =>
    ["material.stamp.paper", "material.stamp.highlight"].map((bg): Pair => ({
      fg,
      bg,
      themes: BOTH,
      min: 3,
      role: "graphic",
    })),
  ),
];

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
    ...["text.primary", "text.onCard.secondary", "text.muted", "primary"].map(
      (fg): Pair => ({
        fg,
        bg: "material.pointerLight",
        under: [surface, grain],
        themes: BOTH,
        min: 4.5,
        role: "text",
      }),
    ),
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

export const PASSING_PAIRS: Array<Pair> = [
  ...GRAIN_PAIRS,
  ...MINT_CARD_PAIRS,
  ...SUBTLE_HOVER_PAIRS,
  ...POINTER_LIGHT_PAIRS,
  ...TEXTS.flatMap((fg) =>
    SURFACES.map((bg): Pair => ({ fg, bg, themes: BOTH, min: 4.5, role: "text" })),
  ),
  { fg: "text.onContrast", bg: "surface.contrast", themes: BOTH, min: 4.5, role: "text" },
  // Round 5: the deep-teal hero block carries text.onContrast, and stays a visible block on every
  // page surface (graphic, 1.4.11 does not apply to a fill, but 3:1 keeps it unmistakable).
  // Midnight and Mint: the hero is solid mint with dark ink in light and a card with a mint figure
  // in dark. text.onHero and text.heroFigure carry it; the hero focus outline is text.onHero.
  { fg: "text.onHero", bg: "surface.hero", themes: BOTH, min: 4.5, role: "text" },
  { fg: "text.heroFigure", bg: "surface.hero", themes: BOTH, min: 4.5, role: "text" },
  { fg: "text.onHero", bg: "surface.hero", themes: BOTH, min: 3, role: "ui" },
  { fg: "border.focusRing", bg: "surface.hero", themes: BOTH, min: 3, role: "ui" },
  // The hero stays a visible block on every page surface: the mint fill in light, its edge
  // (border.hero) in dark, where the block is a card as in the Midnight mock-up.
  ...["surface.canvas", "surface.card"].flatMap((bg): Array<Pair> => [
    { fg: "surface.hero", bg, themes: ["light"], min: 1.5, role: "graphic" },
    { fg: "border.hero", bg, themes: ["dark"], min: 1.5, role: "graphic" },
  ]),
  // The dark accent (primary DEFAULT, mint) is a text colour on the dark hero card too.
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
  // Section titles sit on border.section: a 3:1 rule on the canvas and the card.
  ...["surface.canvas", "surface.card"].map((bg): Pair => ({
    fg: "border.section",
    bg,
    themes: BOTH,
    min: 3,
    role: "ui",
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
];

/** Known failures. Each row names the audit finding; fix the token then move the row to PASSING_PAIRS. */
export const KNOWN_FAILURES: Array<{ finding: string; pair: Pair }> = [
  // E15 T1 closed the E8 light sunken/subtle gap (chart.warning/series5 now pass on every surface),
  // so there are no known failures. Add a row here before shipping any token that cannot yet pass.
];
