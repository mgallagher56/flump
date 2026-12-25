import type { PlusExampleChartProps } from "./PlusExampleChart";

export const plusExampleChartStates = {
  ownAndOwe: { type: "ownAndOwe" },
  inAndOut: { type: "inAndOut" },
} satisfies Record<string, PlusExampleChartProps>;
