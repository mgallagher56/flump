import { PLAN_FORM_PROBLEM } from "@flump/copy/planAChangeForms";
import type { PlanDraftField } from "@flump/finance-engine/plans";
import { RadioCardGroup } from "@repo/ui";
import { optionValue } from "~/utils/optionValue";
import { planFieldId } from "../../planDrafts";

export interface PlanChoiceProps<V extends string> {
  field: PlanDraftField;
  legend: string;
  hint?: string;
  options: ReadonlyArray<{ value: V; label: string }>;
  value: V | null;
  wrong: ReadonlyArray<PlanDraftField>;
  onPick: (value: V) => void;
}

export const PlanChoice = <V extends string>({
  field,
  legend,
  hint,
  options,
  value,
  wrong,
  onPick,
}: PlanChoiceProps<V>) => (
  <RadioCardGroup
    {...(hint ? { hint } : {})}
    {...(wrong.includes(field) ? { error: PLAN_FORM_PROBLEM[field] } : {})}
    id={planFieldId(field)}
    legend={legend}
    options={options}
    value={value ?? ""}
    onValueChange={(next) => {
      const picked = optionValue(options, next);
      if (picked) {
        onPick(picked);
      }
    }}
  />
);
