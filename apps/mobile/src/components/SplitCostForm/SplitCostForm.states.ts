import { LISBON, TODAY } from "../../data/splitCostsTestData";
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
  byShares: {
    ...base,
    cost: flat && {
      ...flat,
      method: "shares",
      parts: flat.parts.map((part) => ({ ...part, shares: 1 })),
    },
  },
  exactAmounts: { ...base, cost: flat && { ...flat, method: "exact" } },
  refused: { ...base, error: "We could not save that. Check your connection and try again." },
} satisfies Record<string, SplitCostFormProps>;
