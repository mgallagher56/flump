import type { DueMonthsFieldProps } from "./DueMonthsField";

const onChange = () => undefined;

export const dueMonthsFieldStates = {
  none: { value: [], onChange },
  picked: { value: [3, 9], onChange },
  saving: { value: [3, 9], onChange, disabled: true },
} satisfies Record<string, DueMonthsFieldProps>;
