import type { BusinessNameFormProps } from "./BusinessNameForm";

const noop = () => undefined;
const base = { name: null, onSave: noop, onCancel: noop } satisfies BusinessNameFormProps;

export const businessNameFormStates = {
  add: base,
  edit: { ...base, name: "Acme Ltd" },
  owner: { ...base, of: "owner" },
  refused: { ...base, error: "We could not save that. Check your connection and try again." },
} satisfies Record<string, BusinessNameFormProps>;
