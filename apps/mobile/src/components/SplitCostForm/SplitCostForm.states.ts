import { LISBON, PRIYA, SAM, TODAY, TOM } from "../../data/splitCostsTestData";
import type { SplitCostFormProps } from "./SplitCostForm";

const noop = () => undefined;

const base = {
  cost: null,
  newId: "00000000-0000-4000-8000-000000000050",
  group: LISBON,
  todayIso: TODAY,
  onSave: noop,
  onDelete: noop,
  onCancel: noop,
} satisfies SplitCostFormProps;

const [dinner = null, flat = null] = LISBON.costs;

export const splitCostFormStates = {
  add: base,
  editAbroad: { ...base, cost: dinner },
  percentages: {
    ...base,
    cost: flat && {
      ...flat,
      method: "shares",
      parts: [
        { personId: SAM, amount: 45, shares: 50 },
        { personId: PRIYA, amount: 27, shares: 30 },
        { personId: TOM, amount: 18, shares: 20 },
      ],
    },
  },
  earlierShares: {
    ...base,
    cost: flat && {
      ...flat,
      method: "shares",
      parts: [
        { personId: SAM, amount: 60, shares: 2 },
        { personId: PRIYA, amount: 30, shares: 1 },
      ],
    },
  },
  exactAmounts: { ...base, cost: flat && { ...flat, method: "exact" } },
  refused: { ...base, error: "We could not save that. Check your connection and try again." },
} satisfies Record<string, SplitCostFormProps>;
