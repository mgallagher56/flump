import { wheelColour } from "@flump/tokens/own-colour";
import type { ColourSliderProps } from "./ColourSlider";

const noop = () => {};

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const colourSliderStates = {
  strength: {
    label: "Strength",
    value: 70,
    max: 100,
    step: 5,
    valueText: "70%",
    colours: [wheelColour({ hue: 0, strength: 0 }), wheelColour({ hue: 325, strength: 1 })],
    onChange: noop,
  },
} satisfies Record<string, ColourSliderProps>;
