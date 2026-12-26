import { wheelColour } from "@flump/tokens/own-colour";
import type { AppColourSettingProps } from "./AppColourSetting";

const orchid = wheelColour({ hue: 325, strength: 0.7 });
const noop = () => {};

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const appColourSettingStates = {
  plus: { colour: "violet", hasPlus: true, onChange: noop, onOpenPlus: noop },
  own: { colour: orchid, hasPlus: true, onChange: noop, onOpenPlus: noop },
  free: { colour: null, hasPlus: false, onChange: noop, onOpenPlus: noop },
} satisfies Record<string, AppColourSettingProps>;
