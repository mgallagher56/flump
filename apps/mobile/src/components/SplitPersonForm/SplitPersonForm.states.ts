import { LISBON } from "../../data/splitCostsTestData";
import type { SplitPersonFormProps } from "./SplitPersonForm";

const noop = () => undefined;
const base = { person: null, onSave: noop, onRemove: noop, onCancel: noop };
const [sam = null, priya = null] = LISBON.people;

export const splitPersonFormStates = {
  add: base,
  edit: { ...base, person: priya, canRemove: true },
  you: { ...base, person: sam, isYou: true },
} satisfies Record<string, SplitPersonFormProps>;
