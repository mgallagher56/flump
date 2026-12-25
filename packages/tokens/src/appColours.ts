/**
 * The colours a person on Flump Plus can pick for the app in place of mint (owner, 25 Dec 2026).
 * Each one recolours the brand parts only: links, outline buttons, the page and its cards, the
 * headline card and dark mode's main buttons. The chart, status, accent, orb and logo tokens are
 * never in this list, so orange still means debt and each kind of account keeps its own colour.
 *
 * Written once here, for the web app's stylesheet (scripts/build-app-colours.ts) and the phone.
 * Mint is not listed: it is the palette in index.ts. appColours.test.ts runs the whole contrast
 * matrix on every colour in both themes.
 */

interface LightColour {
  /** Links, outline buttons and the focus ring. */
  primary: string;
  /** A link's hover. */
  emphasis: string;
  /** A selected fill, and its hover before the 82% alpha. */
  soft: string;
  softHover: string;
  /** The edge of a selected fill. */
  edge: string;
  canvas: string;
  card: string;
  sunken: string;
  subtle: string;
  /** The headline card and its ink. */
  hero: string;
  onHero: string;
  border: string;
  borderSubtle: string;
  borderStrong: string;
  borderInput: string;
}

interface DarkColour {
  primary: string;
  emphasis: string;
  soft: string;
  softHover: string;
  edge: string;
  /** The ink on the main button's fill. */
  onPrimary: string;
  /** The headline card and its edge, as deep as mint's own two, so the same light ink reads on it. */
  hero: string;
  heroEdge: string;
}

interface ColourValues {
  /** The two ends of the round sample in Settings. */
  swatch: readonly [string, string];
  light: LightColour;
  dark: DarkColour;
}

/** Mint's own sample, beside the others in Settings. */
export const MINT_SWATCH = ["#8fdcc8", "#66c7b1"] as const;

export const appColourNames = ["sky", "violet", "rose", "honey", "stone"] as const;
export type AppColourName = (typeof appColourNames)[number];

export const appColours = {
  sky: {
    swatch: ["#a3d3ec", "#7dbbdc"],
    light: {
      primary: "#1f6187",
      emphasis: "#174865",
      soft: "#d2e5f4",
      softHover: "#c1d8e9",
      edge: "#5e89a5",
      canvas: "#eef4f9",
      card: "#f9fbfd",
      sunken: "#e1ecf5",
      subtle: "#e6eff6",
      hero: "#8ec6e3",
      onHero: "#0a2533",
      border: "#c9d8e4",
      borderSubtle: "#d7e3ec",
      borderStrong: "#6c8598",
      borderInput: "#647e92",
    },
    dark: {
      primary: "#86c3e2",
      emphasis: "#abdaf2",
      soft: "#25323a",
      softHover: "#2e3f48",
      edge: "#608192",
      onPrimary: "#0b2636",
      hero: "#0e4359",
      heroEdge: "#2d789a",
    },
  },
  violet: {
    swatch: ["#cdbdec", "#b09bdb"],
    light: {
      primary: "#654f92",
      emphasis: "#49396a",
      soft: "#e6ddf7",
      softHover: "#d8ceed",
      edge: "#887aab",
      canvas: "#f3f1f9",
      card: "#fbfafd",
      sunken: "#ece7f7",
      subtle: "#ece8f5",
      hero: "#bdaae3",
      onHero: "#241742",
      border: "#d8d1e6",
      borderSubtle: "#e3deee",
      borderStrong: "#867b9c",
      borderInput: "#7f7396",
    },
    dark: {
      primary: "#b9a4e8",
      emphasis: "#d8c8fe",
      soft: "#322d3d",
      softHover: "#3e374c",
      edge: "#7f749a",
      onPrimary: "#221640",
      hero: "#453564",
      heroEdge: "#7c64ab",
    },
  },
  rose: {
    swatch: ["#f1bfcc", "#e19db0"],
    light: {
      primary: "#93395c",
      emphasis: "#662f43",
      soft: "#f5dae2",
      softHover: "#eccad4",
      edge: "#a87082",
      canvas: "#f9f1f3",
      card: "#fdfafb",
      sunken: "#f6e5ea",
      subtle: "#f5e7eb",
      hero: "#e8acbd",
      onHero: "#3d1223",
      border: "#e6d0d6",
      borderSubtle: "#eddce0",
      borderStrong: "#997781",
      borderInput: "#936f79",
    },
    dark: {
      primary: "#eda3b7",
      emphasis: "#fbc0cf",
      soft: "#3c2b2f",
      softHover: "#4b353b",
      edge: "#976e79",
      onPrimary: "#3a1020",
      hero: "#612d3e",
      heroEdge: "#a65870",
    },
  },
  honey: {
    swatch: ["#f2d899", "#e3bf6d"],
    light: {
      primary: "#7a5510",
      emphasis: "#5a3e0a",
      soft: "#ece1c8",
      softHover: "#e1d3b6",
      edge: "#9a7e55",
      canvas: "#f8f4ea",
      card: "#fdfbf6",
      sunken: "#f0eada",
      subtle: "#f2ebda",
      hero: "#e5c271",
      onHero: "#33250a",
      border: "#e2d7bd",
      borderSubtle: "#e7e0d0",
      borderStrong: "#8e805e",
      borderInput: "#887954",
    },
    dark: {
      primary: "#e8c574",
      emphasis: "#eacf93",
      soft: "#372f1e",
      softHover: "#463c26",
      edge: "#8c794e",
      onPrimary: "#2d2006",
      hero: "#4b3c18",
      heroEdge: "#846e39",
    },
  },
  stone: {
    swatch: ["#ccd3da", "#adb7c1"],
    light: {
      primary: "#46525f",
      emphasis: "#3b454f",
      soft: "#dee3e8",
      softHover: "#ced4da",
      edge: "#7b848e",
      canvas: "#f2f3f4",
      card: "#fbfbfc",
      sunken: "#e7eaed",
      subtle: "#e9ebee",
      hero: "#bbc4cc",
      onHero: "#1b242d",
      border: "#d3d7db",
      borderSubtle: "#dee1e4",
      borderStrong: "#7c8289",
      borderInput: "#747b82",
    },
    dark: {
      primary: "#c0c9d2",
      emphasis: "#ccd3da",
      soft: "#2e3032",
      softHover: "#3b3d40",
      edge: "#777c81",
      onPrimary: "#1b2128",
      hero: "#363f48",
      heroEdge: "#68727b",
    },
  },
} as const satisfies Record<AppColourName, ColourValues>;

const alpha = (hex: string, a: number): string => {
  const channel = (at: number) => Number.parseInt(hex.slice(at, at + 2), 16);
  return `rgba(${channel(1)}, ${channel(3)}, ${channel(5)}, ${a})`;
};

/** The semantic colours a pick replaces in each theme, by path (`surface.canvas`). */
export function appColourTokens(name: AppColourName): {
  light: Readonly<Record<string, string>>;
  dark: Readonly<Record<string, string>>;
} {
  const { light, dark }: ColourValues = appColours[name];
  return {
    light: {
      primary: light.primary,
      "primary.emphasis": light.emphasis,
      "primary.subtle": light.soft,
      "primary.subtleHover": alpha(light.softHover, 0.82),
      "primary.border": light.edge,
      surface: light.card,
      "surface.canvas": light.canvas,
      "surface.card": light.card,
      "surface.sunken": light.sunken,
      "surface.subtle": light.subtle,
      "surface.hero": light.hero,
      "surface.mintCard": light.hero,
      "surface.slip": light.card,
      "surface.hover": alpha(light.primary, 0.07),
      "surface.wash.soft": alpha(light.primary, 0.1),
      "surface.wash": alpha(light.primary, 0.14),
      "surface.wash.strong": alpha(light.primary, 0.16),
      "surface.cardTranslucent": alpha(light.card, 0.6),
      "text.onHero": light.onHero,
      "text.heroFigure": light.onHero,
      border: light.border,
      "border.section": light.border,
      "border.subtle": light.borderSubtle,
      "border.strong": light.borderStrong,
      "border.input": light.borderInput,
      "border.focusRing": light.primary,
      "border.hero": light.hero,
      "material.glass.fill": light.card,
      "material.glass.border": light.border,
      "material.paper.fill": light.card,
      "material.paper.edge": light.border,
      "material.stamp.paper": light.card,
      "material.pointerLight": alpha(light.primary, 0.08),
    },
    dark: {
      primary: dark.primary,
      "primary.solid": dark.primary,
      "primary.hover": dark.emphasis,
      "primary.emphasis": dark.emphasis,
      "primary.subtle": dark.soft,
      "primary.subtleHover": alpha(dark.softHover, 0.82),
      "primary.border": dark.edge,
      "primary.foreground": dark.onPrimary,
      "surface.wash.soft": alpha(dark.primary, 0.1),
      "surface.wash": alpha(dark.primary, 0.14),
      "surface.wash.strong": alpha(dark.primary, 0.16),
      "surface.hero": dark.hero,
      "border.hero": dark.heroEdge,
      "border.focusRing": dark.primary,
      // Mint has 0.07. There, honey and stone take muted text under 4.5:1.
      "material.pointerLight": alpha(dark.primary, 0.06),
    },
  };
}
