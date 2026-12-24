import type { PlanStarter } from "@flump/finance-engine/plans";
import { emptyPlanDraft } from "@flump/finance-engine/plans";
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
const LINES: PlanLineChoices = {
  income: [PAY, LODGER],
  spending: [COUNCIL_TAX],
  all: [PAY, LODGER, COUNCIL_TAX],
};

const props = {
  onChange: noop,
  lines: LINES,
  categories: ["income", "bills", "expenses"],
  thisMonth: "2026-11",
  onSubmit: noop,
  onCancel: noop,
};

const starting = (starter: PlanStarter) => ({ ...props, draft: emptyPlanDraft(starter) });

export const planChangeFormStates = {
  bigCost: starting("bigCost"),
  lowerPay: starting("lowerPay"),
  incomeStopped: starting("incomeStopped"),
  costUp: starting("costUp"),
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
    draft: emptyPlanDraft("incomeStopped"),
  },
  noRoom: { ...props, draft: emptyPlanDraft("addLine"), noRoom: true },
} satisfies Record<string, PlanChangeFormProps>;
