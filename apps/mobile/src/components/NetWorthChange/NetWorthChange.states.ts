import type { NetWorthChangeProps } from "./NetWorthChange";

export const netWorthChangeStates = {
  up: { now: 3800, after: 9530 },
  below: { now: 1250, after: -4900 },
  updating: { now: 3800, after: 9530, updating: true },
} satisfies Record<string, NetWorthChangeProps>;
