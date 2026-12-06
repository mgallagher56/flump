import type { ProgressRingProps } from "./ProgressRing";

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const progressRingStates = {
  none: { value: 0, max: 5, label: "Setup progress", valueText: "0 of 5" },
  some: { value: 2, max: 5, label: "Setup progress", valueText: "2 of 5" },
  all: { value: 6, max: 6, label: "Setup progress", valueText: "6 of 6" },
} satisfies Record<string, ProgressRingProps>;
