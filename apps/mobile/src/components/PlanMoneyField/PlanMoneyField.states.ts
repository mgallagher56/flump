import { PLAN_FORM, PLAN_FORM_PROBLEM } from "@flump/copy/planAChange";
import type { PlanMoneyFieldProps } from "./PlanMoneyField";

const noop = () => undefined;
const form = { errorOf: () => null, onTyped: noop, testID: "plan-money" };
const props = { label: PLAN_FORM.amount, field: "amount", form, onChange: noop } as const;

export const planMoneyFieldStates = {
  empty: { ...props, value: null, hint: PLAN_FORM.lowerPayHint },
  optional: { ...props, value: null, optional: true },
  filled: { ...props, value: 1250 },
  wrong: { ...props, value: null, form: { ...form, errorOf: () => PLAN_FORM_PROBLEM.amount } },
} satisfies Record<string, PlanMoneyFieldProps>;
