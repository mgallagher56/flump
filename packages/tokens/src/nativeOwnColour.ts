/**
 * What a person's own colour changes on the phone. The named colours are worked out when the tokens
 * are built (`native-app-colours.generated.ts`); this puts the picked values where Sky's are, so
 * shadows and gradients follow without the generator. `native.test.ts` turns Sky into each other
 * named colour this way and compares.
 */
import { appColours } from "./appColours.js";
import { nativeAppColours } from "./native-app-colours.generated.js";
import type { NativeAppColour } from "./native-app-colours.generated.js";
import { ownColourValues } from "./ownColour.js";
import type { OwnColourValues } from "./ownColour.js";

/** "#1f6187" as "31, 97, 135", the way the generated file writes a see-through colour. */
const channels = (hex: string): string =>
  [1, 3, 5].map((at) => Number.parseInt(hex.slice(at, at + 2), 16)).join(", ");

const COLOUR = /#[0-9a-f]{6}|(?<=rgba\()\d+, \d+, \d+/g;

const each = <T, R>(part: Readonly<Record<string, T>>, change: (value: T) => R) =>
  Object.fromEntries(Object.entries(part).map(([key, value]) => [key, change(value)]));

function inPlaceOfSky(theme: "light" | "dark", values: OwnColourValues): NativeAppColour {
  const next = new Map<string, string>();
  const picked = new Map<string, string>(Object.entries(values[theme]));
  for (const [name, sky] of Object.entries(appColours.sky[theme])) {
    const own = picked.get(name) ?? sky;
    next.set(sky, own);
    next.set(channels(sky), channels(own));
  }
  const recolour = (value: string) =>
    value.replaceAll(COLOUR, (colour) => next.get(colour) ?? colour);
  const { colors, shadows, gradients } = nativeAppColours.sky[theme];
  return {
    colors: each(colors, recolour),
    shadows: each(shadows, recolour),
    gradients: each(gradients, (gradient) => ({
      ...gradient,
      stops: gradient.stops.map(({ offset, color }) => ({ offset, color: recolour(color) })),
    })),
  };
}

/** Any colour's values as what they change in the phone's `light` and `dark`. */
export const nativeColour = (
  values: OwnColourValues,
): { light: NativeAppColour; dark: NativeAppColour } => ({
  light: inPlaceOfSky("light", values),
  dark: inPlaceOfSky("dark", values),
});

/** The same for a colour a person picked, "#rrggbb". */
export const nativeOwnColour = (hex: string) => nativeColour(ownColourValues(hex));
