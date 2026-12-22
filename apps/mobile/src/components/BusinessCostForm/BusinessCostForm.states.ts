import { ACME } from "../../data/businessTestData";
import type { BusinessCostFormProps } from "./BusinessCostForm";

const noop = () => undefined;

const base = {
  cost: null,
  currency: "GBP",
  onSave: noop,
  onDelete: noop,
  onCancel: noop,
} satisfies BusinessCostFormProps;

const [hosting = null, , , , appStore = null] = ACME.costs;

export const businessCostFormStates = {
  add: base,
  edit: { ...base, cost: hosting },
  editAbroad: { ...base, cost: appStore },
  refused: { ...base, error: "We could not save that. Check your connection and try again." },
} satisfies Record<string, BusinessCostFormProps>;
