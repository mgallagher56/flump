import { wheelColour } from "@flump/tokens/own-colour";
import type { ColourWheelProps } from "./ColourWheel";

const orchid = wheelColour({ hue: 325, strength: 0.7 });
const noop = () => {};

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const colourWheelStates = {
  orchid: {
    size: 176,
    point: { hue: 325, strength: 0.7 },
    colour: orchid,
    onChange: noop,
  },
  noStrength: {
    size: 176,
    point: { hue: 0, strength: 0 },
    colour: wheelColour({ hue: 0, strength: 0 }),
    onChange: noop,
  },
} satisfies Record<string, ColourWheelProps>;
