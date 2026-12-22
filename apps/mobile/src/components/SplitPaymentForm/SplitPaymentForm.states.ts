import { LISBON, PRIYA, SAM, TODAY } from "../../data/splitCostsTestData";
import type { SplitPaymentFormProps } from "./SplitPaymentForm";

const noop = () => undefined;

export const splitPaymentFormStates = {
  toSettle: {
    initial: { from: PRIYA, to: SAM, amount: 5 },
    people: LISBON.people,
    currency: LISBON.currency,
    todayIso: TODAY,
    onSave: noop,
    onCancel: noop,
  },
  blank: {
    initial: { from: SAM, to: PRIYA, amount: null },
    people: LISBON.people,
    currency: "EUR",
    todayIso: TODAY,
    onSave: noop,
    onCancel: noop,
  },
} satisfies Record<string, SplitPaymentFormProps>;
