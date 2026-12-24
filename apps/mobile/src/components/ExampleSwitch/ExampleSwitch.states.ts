import type { ExampleSwitchProps } from "./ExampleSwitch";

const base = {
  offered: ["renting", "mortgage"],
  chosen: "mortgage",
  onPick: () => undefined,
  bottom: 0,
} satisfies ExampleSwitchProps;

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const exampleSwitchStates = {
  closed: base,
  open: { ...base, initiallyOpen: true },
} satisfies Record<string, ExampleSwitchProps>;
