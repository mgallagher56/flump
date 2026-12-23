import type { YearPartsChooserProps } from "./YearPartsChooser";

const noop = () => {};

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const yearPartsChooserStates = {
  everyPart: { hidden: null, onChange: noop },
  oneHidden: { hidden: ["owe"], onChange: noop },
  offline: { hidden: null, onChange: noop, offline: true },
  failed: { hidden: null, onChange: noop, error: "We could not save that choice. Try again." },
} satisfies Record<string, YearPartsChooserProps>;
