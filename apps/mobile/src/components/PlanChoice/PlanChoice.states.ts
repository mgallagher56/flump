import { STAMP_DUTY } from "@flump/copy/mortgageEstimates";
import { PLAN_FORM_PROBLEM } from "@flump/copy/planAChangeForms";
import type { PlanChoiceProps } from "./PlanChoice";

const props = {
  label: STAMP_DUTY.firstTimeBuyer,
  hint: STAMP_DUTY.firstTimeBuyerHint,
  options: [
    { value: "yes", label: STAMP_DUTY.yes },
    { value: "no", label: STAMP_DUTY.no },
  ],
  value: null,
  onChange: () => undefined,
  testID: "plan-choice",
};

export const planChoiceStates = {
  notPicked: props,
  picked: { ...props, value: "no" },
  wrong: { ...props, error: PLAN_FORM_PROBLEM.firstTime },
} satisfies Record<string, PlanChoiceProps<string>>;
