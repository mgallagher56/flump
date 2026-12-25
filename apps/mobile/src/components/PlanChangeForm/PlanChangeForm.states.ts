import type { PlanStarter } from "@flump/finance-engine/plans";
import { emptyPlanDraft, emptyTryDraft, planPay } from "@flump/finance-engine/plans";
import type { PlanLineChoice, PlanLineChoices } from "../../features/budget/plans/planDrafts";
import type { PlanChangeFormProps } from "./PlanChangeForm";

const noop = () => undefined;

const PAY: PlanLineChoice = {
  key: "take_home",
  ref: { link: "take_home" },
  name: "Take-home pay",
  frequency: "monthly",
  joint: false,
  oneOff: false,
};
const LODGER: PlanLineChoice = {
  key: "77777777-7777-4777-8777-777777777721",
  ref: { entryId: "77777777-7777-4777-8777-777777777721" },
  name: "Lodger",
  frequency: "weekly",
  joint: false,
  oneOff: false,
};
const COUNCIL_TAX: PlanLineChoice = {
  key: "77777777-7777-4777-8777-777777777722",
  ref: { entryId: "77777777-7777-4777-8777-777777777722" },
  name: "Council tax",
  frequency: "annual",
  joint: true,
  oneOff: false,
};
const GYM: PlanLineChoice = {
  key: "77777777-7777-4777-8777-777777777723",
  ref: { entryId: "77777777-7777-4777-8777-777777777723" },
  name: "Gym",
  frequency: "monthly",
  joint: false,
  oneOff: false,
};
const LINES: PlanLineChoices = {
  income: [PAY, LODGER],
  spending: [COUNCIL_TAX],
  home: [COUNCIL_TAX],
  all: [PAY, LODGER, COUNCIL_TAX],
  tries: { newAmount: [GYM] },
};

const PAY_PAGE = planPay(
  {
    employmentType: "employed",
    annualSalary: 36_000,
    taxRegion: "ENGLAND",
    studentLoanPlans: [],
    pensionPercent: 0,
    isSalarySacrifice: false,
  },
  new Date("2026-11-20T12:00:00Z"),
);

const props = {
  onChange: noop,
  lines: LINES,
  categories: ["income", "bills", "expenses"],
  thisMonth: "2026-11",
  pay: PAY_PAGE,
  hasNotice: false,
  onOpenRetirement: noop,
  onOpenChildcare: noop,
  onSubmit: noop,
  onCancel: noop,
};

const starting = (starter: PlanStarter) => ({ ...props, draft: emptyPlanDraft(starter, PAY_PAGE) });

export const planChangeFormStates = {
  bigCost: starting("bigCost"),
  lowerPay: starting("lowerPay"),
  newPay: starting("newPay"),
  selfEmployed: starting("selfEmployed"),
  incomeStopped: starting("incomeStopped"),
  costUp: starting("costUp"),
  moveHome: starting("moveHome"),
  haveChild: starting("haveChild"),
  addLine: starting("addLine"),
  changeLine: starting("changeLine"),
  stopLine: starting("stopLine"),
  bigCostMonthly: {
    ...props,
    draft: {
      starter: "bigCost",
      name: "Boiler",
      month: "2027-03",
      way: "monthly",
      amount: 500,
      monthly: 100,
      payments: 12,
    },
  },
  noIncome: {
    ...props,
    lines: { ...LINES, income: [] },
    draft: emptyPlanDraft("incomeStopped", PAY_PAGE),
  },
  tryNewAmount: { ...props, draft: emptyTryDraft("newAmount") },
  tryExtraMoney: { ...props, draft: emptyTryDraft("extraMoney") },
  tryNoLine: { ...props, draft: emptyTryDraft("moveOneOff") },
  noRoom: { ...props, draft: emptyPlanDraft("addLine", PAY_PAGE), noRoom: true },
} satisfies Record<string, PlanChangeFormProps>;
