import { PLAN_FORM_PROBLEM } from "@flump/copy/planAChangeForms";
import {
  emptyHaveChildDraft,
  planPay,
  withChildLeaveType,
  withHaveChild,
} from "@flump/finance-engine/plans";
import type { HaveChildDraft } from "@flump/finance-engine/plans";
import type { PlanFieldForm } from "../PlanMoneyField/PlanMoneyField";
import type { PlanHaveChildProps } from "./PlanHaveChild";

const noop = () => undefined;
const TODAY = new Date("2027-01-15T12:00:00Z");
const PROFILE: Parameters<typeof planPay>[0] = {
  employmentType: "employed",
  annualSalary: 31_200,
  taxRegion: "ENGLAND",
  studentLoanPlans: [],
  pensionPercent: 0,
  isSalarySacrifice: false,
};
const ENGLAND = planPay(PROFILE, TODAY);
const NO_REGION = planPay({ ...PROFILE, taxRegion: null }, TODAY);
const ABROAD = planPay({ country: "IE", employmentType: "employed" }, TODAY);
const MY_PAY = { ref: { entryId: "77777777-7777-4777-8777-777777777731" }, name: "Pay" };
const SECOND_PAY = {
  ref: { entryId: "77777777-7777-4777-8777-777777777732" },
  name: "Sam's pay",
};

const START = emptyHaveChildDraft(ENGLAND);
const form: PlanFieldForm = { errorOf: () => null, onTyped: noop, testID: "child" };
const props = {
  draft: START,
  offered: [MY_PAY, SECOND_PAY],
  pay: ENGLAND,
  thisMonth: "2027-01",
  form,
  hasNotice: false,
  onDraft: noop,
  onOpenChildcare: noop,
};
const sole = () => false;
const BOTH: HaveChildDraft = withHaveChild(
  ENGLAND,
  {
    ...START,
    whose: "both",
    mine: {
      ...START.mine,
      line: MY_PAY,
      from: "2027-05",
      leave: { ...withChildLeaveType("maternity"), weeksOff: 39 },
    },
    second: {
      ...START.second,
      line: SECOND_PAY,
      salary: 40_000,
      from: "2027-05",
      leave: { ...withChildLeaveType("paternity"), weeksOff: 2, employerPaysMore: true },
    },
    benefit: "yes",
    children: 1,
    counted: 0,
    benefitFrom: "2027-03",
    childcare: 800,
    childcareFrom: "2028-02",
    costs: 1200,
    costsMonth: "2027-04",
  },
  sole,
);
const FOREIGN = emptyHaveChildDraft(ABROAD);

export const planHaveChildStates = {
  start: props,
  both: { ...props, draft: BOTH },
  noRegion: { ...props, pay: NO_REGION, draft: BOTH },
  underAResult: { ...props, draft: BOTH, hasNotice: true },
  joint: {
    ...props,
    draft: withHaveChild(ENGLAND, { ...BOTH, whose: "mine" }, () => true),
  },
  abroad: {
    ...props,
    pay: ABROAD,
    draft: { ...FOREIGN, whose: "both", support: 140 },
  },
  wrong: {
    ...props,
    draft: { ...START, whose: "both", benefit: "yes" },
    form: { ...form, errorOf: (field) => PLAN_FORM_PROBLEM[field] },
  },
} satisfies Record<string, PlanHaveChildProps>;
