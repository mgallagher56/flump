import type { FillBarProps } from "./FillBar";

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const fillBarStates = {
  empty: { percent: 0, spoken: { label: "Holiday", value: "£0 of £1,000 saved" } },
  part: { percent: 40, spoken: { label: "Holiday", value: "£400 of £1,000 saved" } },
  steps: { percent: 60, size: "sm" },
} satisfies Record<string, FillBarProps>;
