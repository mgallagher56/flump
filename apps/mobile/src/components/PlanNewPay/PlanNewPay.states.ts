import { PLAN_FORM_PROBLEM } from "@flump/copy/planAChangeForms";
import { planPay, withNewPay } from "@flump/finance-engine/plans";
import type { NewPayDraft } from "@flump/finance-engine/plans";
import type { PlanNewPayProps } from "./PlanNewPay";

const noop = () => undefined;
const TODAY = new Date("2026-11-20T12:00:00Z");
const ENGLAND = planPay(
  {
    employmentType: "employed",
    annualSalary: 36_000,
    taxRegion: "ENGLAND",
    studentLoanPlans: [],
    pensionPercent: 0,
    isSalarySacrifice: false,
  },
  TODAY,
);
const ABROAD = planPay({ country: "IE", employmentType: "employed", annualSalary: 36_000 }, TODAY);

const START: NewPayDraft = {
  starter: "newPay",
  line: null,
  joint: false,
  worksOut: true,
  by: null,
  hoursNow: null,
  hoursNew: null,
  salary: null,
  amount: null,
  from: null,
  to: null,
};
const form = { errorOf: () => null, onTyped: noop, testID: "new-pay" };
const props = {
  draft: START,
  pay: ENGLAND,
  form,
  hasNotice: false,
  onDraft: noop,
  onOpenRetirement: noop,
};
const FEWER_HOURS = withNewPay(ENGLAND, { ...START, by: "hours", hoursNow: 37.5, hoursNew: 30 });

const UNANSWERED = planPay(
  { employmentType: "employed", annualSalary: 36_000, pensionPercent: 0, isSalarySacrifice: false },
  TODAY,
);

export const planNewPayStates = {
  start: props,
  fewerHours: { ...props, draft: FEWER_HOURS },
  underAResult: { ...props, draft: FEWER_HOURS, hasNotice: true, onOpenRetirement: undefined },
  newSalary: { ...props, draft: withNewPay(ENGLAND, { ...START, by: "salary", salary: 28_800 }) },
  unanswered: { ...props, pay: UNANSWERED, draft: FEWER_HOURS },
  typed: {
    ...props,
    pay: ABROAD,
    draft: { ...START, worksOut: false },
    onOpenRetirement: undefined,
  },
  wrong: {
    ...props,
    draft: { ...START, by: "hours" },
    form: { ...form, errorOf: (field) => PLAN_FORM_PROBLEM[field] },
  },
} satisfies Record<string, PlanNewPayProps>;
