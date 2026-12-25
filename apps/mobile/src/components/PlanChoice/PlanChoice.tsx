import { FormField } from "../FormField/FormField";
import { OptionList } from "../OptionList/OptionList";

export interface PlanChoiceProps<T extends string> {
  label: string;
  hint?: string;
  options: ReadonlyArray<{ value: T; label: string }>;
  value: T | null;
  error?: string | null;
  variant?: "segmented";
  onChange: (value: T) => void;
  testID: string;
}

export function PlanChoice<T extends string>({ label, error = null, ...list }: PlanChoiceProps<T>) {
  return (
    <FormField label={label} error={error}>
      <OptionList {...list} label={label} labelHidden />
    </FormField>
  );
}
