import { PLAN_FORM } from "@flump/copy/planAChange";
import type { PlanDraftField, ProfitMonth } from "@flump/finance-engine/plans";
import { useEffect } from "react";
import { budgetAmountProblem } from "../../features/budget/entryRequests";
import { CurrencyInput } from "../CurrencyInput/CurrencyInput";
import { FormField } from "../FormField/FormField";

export type PlanMoneyName = Extract<
  PlanDraftField,
  | "amount"
  | "monthly"
  | "value"
  | "salary"
  | "rent"
  | "deposit"
  | "price"
  | "tax"
  | "payment"
  | "costs"
  | "sale"
  | "councilTax"
  | "energy"
  | "secondSalary"
  | "mineAllowance"
  | "secondAllowance"
  | "mineAmount"
  | "secondAmount"
  | "support"
  | "childcare"
  | "childCosts"
  | ProfitMonth
  | "profit"
  | "profitAfter"
  | "jobFirst"
  | "taxTaken"
  | "jobLater"
>;

export interface PlanFieldForm {
  errorOf: (field: PlanDraftField) => string | null;
  onTyped: (field: PlanMoneyName, problem: string | null) => void;
  testID: string;
}

export interface PlanMoneyFieldProps {
  label: string;
  hint?: string;
  optional?: boolean;
  field: PlanMoneyName;
  value: number | null;
  form: PlanFieldForm;
  onChange: (value: number | null) => void;
}

export function PlanMoneyField({
  label,
  hint,
  optional = false,
  field,
  value,
  form: { errorOf, onTyped, testID },
  onChange,
}: PlanMoneyFieldProps) {
  const name = optional ? PLAN_FORM.optional(label) : label;
  useEffect(() => () => onTyped(field, null), [field, onTyped]);
  return (
    <FormField label={name} hint={hint} error={errorOf(field)}>
      <CurrencyInput
        value={value}
        onValueChange={(next, text) => {
          onTyped(field, budgetAmountProblem(next, text));
          onChange(next);
        }}
        accessibilityLabel={name}
        testID={`${testID}-${field}`}
      />
    </FormField>
  );
}
