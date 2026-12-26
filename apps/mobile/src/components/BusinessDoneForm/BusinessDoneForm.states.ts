import { TAX_RETURN, TODAY, VAT_DONE } from "../../data/businessTestData";
import type { BusinessDoneFormProps } from "./BusinessDoneForm";

const noop = () => undefined;
const base = {
  date: TAX_RETURN,
  today: TODAY,
  onSave: noop,
  onCancel: noop,
} satisfies BusinessDoneFormProps;

export const businessDoneFormStates = {
  repeats: base,
  once: { ...base, date: { ...VAT_DONE, doneOn: null } },
  refused: { ...base, error: "We could not save that. Check your connection and try again." },
} satisfies Record<string, BusinessDoneFormProps>;
