import {
  emptyNextYearDraft,
  emptyPlanDraft,
  planDraftOnSaved,
  withChildLeaveType,
} from "@flump/finance-engine/plans";
import type { PlanStarterDraft } from "@flump/finance-engine/plans";
import type { Meta, StoryObj } from "@storybook/react";
import { useState } from "react";
import type { ComponentProps } from "react";
import { expect, fn, userEvent, within } from "storybook/test";
import type { BudgetEntry } from "~/types/budget";
import { planBasisFrom } from "../../planBasis";

import { BUDGET_ROWS, GYM, PAY, PLAN_ROWS, RENT, RENT_CHANGE } from "../../plans.fixtures";
import { PlanChangeForm } from "./PlanChangeForm";

const { facts, pay } = planBasisFrom({
  ...PLAN_ROWS,
  userProfile: {
    annualSalary: 36_000,
    employmentType: "employed",
    isSalarySacrifice: false,
    taxRegion: "ENGLAND",
    studentLoanPlans: [],
    pensionPercent: 0,
  },
});

const Typed = (props: ComponentProps<typeof PlanChangeForm>) => {
  const [draft, setDraft] = useState<PlanStarterDraft>(props.draft);
  return (
    <PlanChangeForm
      {...props}
      draft={planDraftOnSaved(draft, props.pay, props.facts.lines)}
      onDraft={setDraft}
    />
  );
};

const meta: Meta<typeof PlanChangeForm> = {
  title: "3. Patterns/Plan a change/PlanChangeForm",
  component: PlanChangeForm,
  render: (args) => <Typed {...args} />,
  args: {
    draft: emptyPlanDraft("bigCost", pay),
    editing: null,
    facts,
    pay,
    hasNotice: false,
    categories: ["housing", "bills", "expenses", "children"],
    hasRoom: true,
    nextYear: null,
    onDraft: fn(),
    onSubmit: fn(),
    onCancel: fn(),
  },
};

export default meta;
type Story = StoryObj<typeof PlanChangeForm>;

export const BigCost: Story = {};

export const BigCostMonthly: Story = {
  args: {
    draft: {
      starter: "bigCost",
      name: "Car",
      month: "2027-04",
      way: "monthly",
      amount: 1000,
      monthly: 150,
      payments: 12,
    },
  },
};

export const LowerPay: Story = { args: { draft: emptyPlanDraft("lowerPay", pay) } };

export const NewPay: Story = {
  tags: ["visual"],
  args: {
    draft: {
      starter: "newPay",
      line: { ref: { entryId: PAY }, name: "Pay" },
      joint: false,
      worksOut: true,
      by: "hours",
      hoursNow: 37.5,
      hoursNew: 30,
      salary: null,
      amount: 2021,
      from: "2027-03",
      to: null,
    },
  },
};

export const MoveHome: Story = {
  tags: ["visual"],
  args: {
    draft: {
      starter: "moveHome",
      month: "2027-04",
      lines: [{ ref: { entryId: RENT }, name: "Rent" }],
      way: "buy",
      rent: null,
      deposit: 30_000,
      price: 300_000,
      ukTax: true,
      place: "ENGLAND_NI",
      firstTime: false,
      tax: null,
      payBy: "rate",
      payment: null,
      rate: 4.5,
      years: 25,
      costs: 3000,
      sale: null,
      councilTax: 180,
      energy: null,
    },
  },
};

const work = emptyPlanDraft("selfEmployed", pay);

export const SelfEmployed: Story = {
  tags: ["visual"],
  args: {
    draft:
      work.starter === "selfEmployed"
        ? {
            ...work,
            month: "2027-02",
            lines: [{ ref: { entryId: PAY }, name: "Pay" }],
            by: "same",
            profit: 3000,
            jobFirst: 30_000,
            jobLater: 0,
          }
        : work,
  },
};

export const SelfEmployedMonths: Story = {
  args: {
    draft: work.starter === "selfEmployed" ? { ...work, month: "2027-02", by: "months" } : work,
  },
};

const added = (over: Partial<BudgetEntry>) =>
  BUDGET_ROWS.filter(({ id }) => id === GYM).map((row) => ({ ...row, ...over }));
const { facts: yearFacts } = planBasisFrom({
  ...PLAN_ROWS,
  budgetEntries: [
    ...BUDGET_ROWS,
    ...added({
      id: "00000000-0000-4000-8000-000000000041",
      name: "Car insurance",
      category: "bills",
      amount: 600,
      frequency: "annual",
      dueMonths: [3],
    }),
    ...added({
      id: "00000000-0000-4000-8000-000000000042",
      name: "Nursery",
      category: "children",
      amount: 300,
      endMonth: "2028-08",
    }),
  ],
});
const nextYear = emptyNextYearDraft(yearFacts, null);

export const NextYear: Story = {
  tags: ["visual"],
  args: {
    facts: yearFacts,
    draft: {
      ...nextYear,
      changed: { [PAY]: { amount: 2500, from: "2028-04" } },
      rises: { expenses: { percent: 5, from: "2028-04", picked: [GYM] } },
    },
    hasNotice: true,
    nextYear: {
      yours: { income: 28_800, goingOut: 25_800, saved: 2400, leftOver: 600, shortMonths: 1 },
      withPlan: {
        income: 29_700,
        goingOut: 25_822.5,
        saved: 2400,
        leftOver: 1477.5,
        shortMonths: 1,
      },
    },
  },
};

export const NextYearStart: Story = { args: { facts: yearFacts, draft: nextYear } };

const child = emptyPlanDraft("haveChild", pay);

export const HaveChild: Story = {
  tags: ["visual"],
  args: {
    draft:
      child.starter === "haveChild"
        ? {
            ...child,
            whose: "mine",
            mine: {
              ...child.mine,
              line: { ref: { entryId: PAY }, name: "Pay" },
              from: "2027-05",
              leave: { ...withChildLeaveType("maternity"), weeksOff: 39 },
            },
            benefit: "yes",
            children: 1,
            counted: 0,
            benefitFrom: "2027-05",
            childcare: 800,
            childcareFrom: "2028-02",
            costs: 1200,
            costsMonth: "2027-04",
          }
        : child,
  },
};

export const IncomeStopped: Story = { args: { draft: emptyPlanDraft("incomeStopped", pay) } };

export const CostUp: Story = {
  args: {
    draft: {
      starter: "costUp",
      line: { ref: { entryId: RENT }, name: "Rent" },
      by: "percent",
      value: null,
      frequency: "monthly",
      from: "2027-06",
      to: null,
    },
  },
};

export const AddLine: Story = { args: { draft: emptyPlanDraft("addLine", pay) } };

export const ChangeLine: Story = {
  args: {
    editing: RENT_CHANGE,
    draft: {
      starter: "changeLine",
      line: { ref: { entryId: PAY }, name: "Pay" },
      amount: 2600,
      frequency: "monthly",
      from: "2027-06",
      to: null,
    },
  },
};

export const StopLine: Story = { args: { draft: emptyPlanDraft("stopLine", pay) } };

export const Unfinished: Story = {
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("button", { name: "Add to plan" }));
    await expect(canvas.getByText("Enter a name.")).toBeVisible();
    await expect(args.onSubmit).not.toHaveBeenCalled();
  },
};

export const UnfinishedDark: Story = { ...Unfinished, globals: { theme: "dark" } };
