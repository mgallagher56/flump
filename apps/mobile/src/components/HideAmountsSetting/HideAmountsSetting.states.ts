import type { HideAmountsSettingProps } from "./HideAmountsSetting";

const onChange = () => undefined;

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const hideAmountsSettingStates = {
  off: { value: false, onChange },
  on: { value: true, onChange },
} satisfies Record<string, HideAmountsSettingProps>;
