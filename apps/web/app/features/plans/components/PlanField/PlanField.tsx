import { DATES } from "@flump/copy/budget";
import { PLAN_FORM } from "@flump/copy/planAChange";
import { PLAN_FORM_PROBLEM } from "@flump/copy/planAChangeForms";
import type { PlanDraftField, PlanFrequency } from "@flump/finance-engine/plans";
import { controlProps, CurrencyInput, FormField, Select } from "@repo/ui";
import type { FC, ReactNode } from "react";
import { BUDGET_FREQUENCY_OPTIONS } from "~/features/budget/budgetLabels";
import { optionValue } from "~/utils/optionValue";
import { planFieldId, planMonthOptions } from "../../planDrafts";

export interface PlanFieldProps {
  field: PlanDraftField;
  label: string;
  hint?: string;
  optional?: boolean;
  wrong: ReadonlyArray<PlanDraftField>;
  children: (control: ReturnType<typeof controlProps>) => ReactNode;
}

export const PlanField: FC<PlanFieldProps> = ({
  field,
  label,
  hint,
  optional = false,
  wrong,
  children,
}) => (
  <FormField
    error={wrong.includes(field) ? PLAN_FORM_PROBLEM[field] : undefined}
    hint={hint}
    id={planFieldId(field)}
    label={label}
    optional={optional}
    required={!optional}
  >
    {(control) => children(controlProps(control))}
  </FormField>
);

export interface PlanMoneyFieldProps extends Omit<PlanFieldProps, "children"> {
  value: number | null;
  onValue: (value: number | null) => void;
}

export const PlanMoneyField: FC<PlanMoneyFieldProps> = ({ value, onValue, ...field }) => (
  <PlanField {...field}>
    {(control) => <CurrencyInput {...control} value={value} onValueChange={onValue} />}
  </PlanField>
);

export interface PlanMonthFieldProps extends Omit<PlanFieldProps, "children"> {
  value: string | null;
  thisMonth: string;
  empty?: string;
  onValue: (value: string | null) => void;
}

export const PlanMonthField: FC<PlanMonthFieldProps> = ({
  value,
  thisMonth,
  empty = DATES.chooseMonth,
  onValue,
  ...field
}) => (
  <PlanField {...field}>
    {(control) => (
      <Select
        {...control}
        options={planMonthOptions(thisMonth, value)}
        placeholder={empty}
        value={value ?? ""}
        onChange={(event) => onValue(event.target.value || null)}
      />
    )}
  </PlanField>
);

export interface PlanFrequencyFieldProps {
  value: PlanFrequency;
  onChange: (value: PlanFrequency) => void;
}

export const PlanFrequencyField: FC<PlanFrequencyFieldProps> = ({ value, onChange }) => (
  <FormField id="plan-change-frequency" label={PLAN_FORM.frequency}>
    {(field) => (
      <Select
        {...controlProps(field)}
        options={BUDGET_FREQUENCY_OPTIONS}
        value={value}
        onChange={(event) =>
          onChange(optionValue(BUDGET_FREQUENCY_OPTIONS, event.target.value) ?? value)
        }
      />
    )}
  </FormField>
);
