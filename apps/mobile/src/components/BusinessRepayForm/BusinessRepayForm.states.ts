import { TODAY } from "../../data/businessTestData";
import type { BusinessRepayFormProps } from "./BusinessRepayForm";

const noop = () => undefined;
const base = {
  owed: "£108.20 for 2 payments",
  today: TODAY,
  onSave: noop,
  onCancel: noop,
} satisfies BusinessRepayFormProps;

export const businessRepayFormStates = {
  default: base,
  refused: {
    ...base,
    error:
      "What you are owed had already changed, so this did not mark anything. The page now shows the latest, so check it first.",
  },
} satisfies Record<string, BusinessRepayFormProps>;
