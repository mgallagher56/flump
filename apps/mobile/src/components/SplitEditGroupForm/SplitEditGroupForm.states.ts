import { LISBON } from "../../data/splitCostsTestData";
import type { SplitEditGroupFormProps } from "./SplitEditGroupForm";

const noop = () => undefined;
const base = {
  name: LISBON.name,
  currency: LISBON.currency,
  canChangeCurrency: true,
  onSave: noop,
  onCancel: noop,
};

export const splitEditGroupFormStates = {
  noCostsYet: base,
  withCosts: { ...base, canChangeCurrency: false },
} satisfies Record<string, SplitEditGroupFormProps>;
