/**
 * A person's own colour (owner, 25 Dec 2026: "pick any colour"), turned into the same values as the
 * named colours in `appColours.ts`. Only its hue and strength are kept. How light each value is
 * comes from the list below, because contrast depends on that alone: so whatever somebody picks,
 * words stay as easy to read as on mint. `ownColour.test.ts` runs the contrast matrix all the way
 * round the wheel.
 */
import type { ColourValues } from "./appColours.js";

export type { ColourValues as OwnColourValues } from "./appColours.js";

type Linear = [red: number, green: number, blue: number];

/** The strongest colour the wheel offers, at its rim, as an OKLCH chroma. */
export const FULL_STRENGTH = 0.14;
/** How light the wheel itself is: the lightness of the named colours' samples. */
const WHEEL_LIGHTNESS = 0.77;
/** The strength of the named colours, which the chromas below were measured at. */
const NAMED_STRENGTH = 0.086;

/** Relative luminance (WCAG) and chroma: the middle of Sky, Violet and Rose. */
type Shade = readonly [luminance: number, chroma: number];

const LIGHT: Readonly<Record<keyof ColourValues["light"], Shade>> = {
  primary: [0.102, 0.107],
  emphasis: [0.054, 0.079],
  soft: [0.756, 0.032],
  softHover: [0.654, 0.039],
  edge: [0.219, 0.071],
  canvas: [0.894, 0.01],
  card: [0.961, 0.0036],
  sunken: [0.82, 0.02],
  subtle: [0.832, 0.016],
  hero: [0.5, 0.076],
  onHero: [0.0145, 0.063],
  border: [0.666, 0.026],
  borderSubtle: [0.749, 0.02],
  borderStrong: [0.216, 0.045],
  borderInput: [0.189, 0.048],
};

const DARK: Readonly<Record<keyof ColourValues["dark"], Shade>> = {
  primary: [0.475, 0.088],
  emphasis: [0.637, 0.068],
  soft: [0.029, 0.026],
  softHover: [0.044, 0.032],
  edge: [0.195, 0.053],
  onPrimary: [0.0135, 0.063],
  hero: [0.0474, 0.074],
  heroEdge: [0.163, 0.102],
};

/** The two ends of the round sample. */
const SWATCH: readonly [Shade, Shade] = [
  [0.6, 0.063],
  [0.44, NAMED_STRENGTH],
];

const toLinear = (channel: number): number =>
  channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
const toGamma = (channel: number): number =>
  channel <= 0.0031308 ? 12.92 * channel : 1.055 * channel ** (1 / 2.4) - 0.055;

/** OKLCH, the space where an even step looks even (Björn Ottosson, 2020), to linear sRGB. */
function linearOf(lightness: number, chroma: number, hue: number): Linear {
  const angle = (hue * Math.PI) / 180;
  const a = chroma * Math.cos(angle);
  const b = chroma * Math.sin(angle);
  const l = (lightness + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (lightness - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (lightness - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
}

const luminance = ([red, green, blue]: Linear): number =>
  0.2126 * red + 0.7152 * green + 0.0722 * blue;

const inGamut = (colour: Linear): boolean =>
  colour.every((channel) => channel >= -0.0005 && channel <= 1.0005);

const toHex = (colour: Linear): string =>
  `#${colour
    .map((channel) =>
      Math.round(toGamma(Math.min(1, Math.max(0, channel))) * 255)
        .toString(16)
        .padStart(2, "0"),
    )
    .join("")}`;

/** The highest value between 0 and `most` that still passes; `passes` holds up to one point. */
function highest(most: number, passes: (value: number) => boolean): number {
  if (passes(most)) {
    return most;
  }
  let low = 0;
  let high = most;
  for (let step = 0; step < 20; step++) {
    const middle = (low + high) / 2;
    if (passes(middle)) {
      low = middle;
    } else {
      high = middle;
    }
  }
  return low;
}

/** The colour of one hue at an exact luminance, as strong as asked or as a screen can show. */
function atLuminance([target, chroma]: Shade, hue: number, strength: number): string {
  const at = (strong: number): Linear =>
    linearOf(
      highest(1, (lightness) => luminance(linearOf(lightness, strong, hue)) <= target),
      strong,
      hue,
    );
  return toHex(at(highest(chroma * strength, (strong) => inGamut(at(strong)))));
}

/** A colour as the wheel holds it: the way round in degrees, and 0 at the middle to 1 at the rim. */
export interface WheelPoint {
  hue: number;
  strength: number;
}

/** The colour at a point of the wheel, as "#rrggbb". */
export function wheelColour({ hue, strength }: WheelPoint): string {
  const chroma = highest(FULL_STRENGTH * strength, (strong) =>
    inGamut(linearOf(WHEEL_LIGHTNESS, strong, hue)),
  );
  return toHex(linearOf(WHEEL_LIGHTNESS, chroma, hue));
}

/** Where a colour sits on the wheel. One stronger than the wheel offers sits at the rim. */
export function wheelPoint(hex: string): WheelPoint {
  const channel = (at: number): number =>
    toLinear(Number.parseInt(hex.slice(at, at + 2), 16) / 255);
  const [red, green, blue] = [channel(1), channel(3), channel(5)];
  const l = Math.cbrt(0.4122214708 * red + 0.5363325363 * green + 0.0514459929 * blue);
  const m = Math.cbrt(0.2119034982 * red + 0.6806995451 * green + 0.1073969566 * blue);
  const s = Math.cbrt(0.0883024619 * red + 0.2817188376 * green + 0.6299787005 * blue);
  const a = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const b = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return {
    hue: ((Math.atan2(b, a) * 180) / Math.PI + 360) % 360,
    strength: Math.min(1, Math.hypot(a, b) / FULL_STRENGTH),
  };
}

/** Every value of a picked colour, "#rrggbb", in light and dark. */
export function ownColourValues(hex: string): ColourValues {
  const { hue, strength } = wheelPoint(hex);
  const at = (shade: Shade): string =>
    atLuminance(shade, hue, (strength * FULL_STRENGTH) / NAMED_STRENGTH);
  return {
    swatch: [at(SWATCH[0]), at(SWATCH[1])],
    light: {
      primary: at(LIGHT.primary),
      emphasis: at(LIGHT.emphasis),
      soft: at(LIGHT.soft),
      softHover: at(LIGHT.softHover),
      edge: at(LIGHT.edge),
      canvas: at(LIGHT.canvas),
      card: at(LIGHT.card),
      sunken: at(LIGHT.sunken),
      subtle: at(LIGHT.subtle),
      hero: at(LIGHT.hero),
      onHero: at(LIGHT.onHero),
      border: at(LIGHT.border),
      borderSubtle: at(LIGHT.borderSubtle),
      borderStrong: at(LIGHT.borderStrong),
      borderInput: at(LIGHT.borderInput),
    },
    dark: {
      primary: at(DARK.primary),
      emphasis: at(DARK.emphasis),
      soft: at(DARK.soft),
      softHover: at(DARK.softHover),
      edge: at(DARK.edge),
      onPrimary: at(DARK.onPrimary),
      hero: at(DARK.hero),
      heroEdge: at(DARK.heroEdge),
    },
  };
}
