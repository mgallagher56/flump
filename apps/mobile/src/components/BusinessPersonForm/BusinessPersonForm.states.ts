import { JOINING } from "../../data/businessTestData";
import type { BusinessPersonFormProps } from "./BusinessPersonForm";

const noop = () => undefined;
const base = {
  person: null,
  onSave: noop,
  onDelete: noop,
  onCancel: noop,
} satisfies BusinessPersonFormProps;

export const businessPersonFormStates = {
  add: base,
  edit: { ...base, person: JOINING },
  refused: { ...base, error: "We could not save that. Check your connection and try again." },
} satisfies Record<string, BusinessPersonFormProps>;
