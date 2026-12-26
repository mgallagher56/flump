import { wheelColour } from "@flump/tokens/own-colour";
import type { OwnColourPickerProps } from "./OwnColourPicker";

const orchid = wheelColour({ hue: 325, strength: 0.7 });
const noop = () => {};

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const ownColourPickerStates = {
  fromSky: { colour: "sky", start: "sky", onSave: noop },
  saved: { colour: orchid, start: orchid, onSave: noop },
  saving: { colour: "sky", start: orchid, saving: true, onSave: noop },
} satisfies Record<string, OwnColourPickerProps>;
