import type { ChartScaleProps } from "./ChartScale";

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const chartScaleStates = {
  thousands: {
    gutter: 48,
    height: 120,
    inset: 6,
    ticks: [
      { fraction: 0, label: "£186k" },
      { fraction: 0.2857, label: "£187k" },
      { fraction: 0.5714, label: "£188k" },
      { fraction: 0.8571, label: "£189k" },
    ],
  },
  zero: { gutter: 48, height: 120, inset: 6, ticks: [{ fraction: 0, label: "£0" }] },
} satisfies Record<string, ChartScaleProps>;
