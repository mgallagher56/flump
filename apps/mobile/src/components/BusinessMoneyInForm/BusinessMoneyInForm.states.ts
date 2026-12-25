import { SALES, TODAY } from "../../data/businessTestData";
import type { BusinessMoneyInFormProps } from "./BusinessMoneyInForm";

const noop = () => undefined;
const base = {
  moneyIn: null,
  currency: "GBP",
  today: TODAY,
  onSave: noop,
  onDelete: noop,
  onCancel: noop,
} satisfies BusinessMoneyInFormProps;

export const businessMoneyInFormStates = {
  add: base,
  edit: { ...base, moneyIn: SALES },
  refused: { ...base, error: "We could not save that. Check your connection and try again." },
} satisfies Record<string, BusinessMoneyInFormProps>;
