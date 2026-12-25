import { BUSINESS_DATE_STARTERS } from "@flump/copy/businessMoney";
import { TAX_RETURN, VAT_DONE } from "../../data/businessTestData";
import type { BusinessDateFormProps } from "./BusinessDateForm";

const noop = () => undefined;
const base = {
  date: null,
  onSave: noop,
  onDelete: noop,
  onCancel: noop,
} satisfies BusinessDateFormProps;

export const businessDateFormStates = {
  add: base,
  common: { ...base, starter: BUSINESS_DATE_STARTERS[0] },
  edit: { ...base, date: TAX_RETURN },
  doneOnce: { ...base, date: VAT_DONE },
  refused: { ...base, error: "We could not save that. Check your connection and try again." },
} satisfies Record<string, BusinessDateFormProps>;
