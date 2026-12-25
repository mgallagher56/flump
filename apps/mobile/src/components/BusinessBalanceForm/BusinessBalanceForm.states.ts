import { ACME, TODAY } from "../../data/businessTestData";
import type { BusinessBalanceFormProps } from "./BusinessBalanceForm";

const noop = () => undefined;
const base = {
  balance: null,
  currency: "GBP",
  today: TODAY,
  onSave: noop,
  onCancel: noop,
} satisfies BusinessBalanceFormProps;

export const businessBalanceFormStates = {
  add: base,
  update: { ...base, balance: ACME.business.balance },
  refused: { ...base, error: "We could not save that. Check your connection and try again." },
} satisfies Record<string, BusinessBalanceFormProps>;
