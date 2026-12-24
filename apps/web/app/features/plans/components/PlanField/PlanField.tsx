import { PLAN_FORM_PROBLEM } from "@flump/copy/planAChange";
import type { PlanDraftField } from "@flump/finance-engine/plans";
import { controlProps, CurrencyInput, FormField } from "@repo/ui";
import type { FC, ReactNode } from "react";
import { planFieldId } from "../../planDrafts";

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
