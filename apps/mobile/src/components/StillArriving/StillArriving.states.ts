import type { StillArrivingProps } from "./StillArriving";

const noop = () => {};

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const stillArrivingStates = {
  waiting: { checking: false, onCheck: noop },
  checking: { checking: true, onCheck: noop },
} satisfies Record<string, StillArrivingProps>;
