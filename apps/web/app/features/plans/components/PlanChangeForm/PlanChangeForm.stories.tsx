import { emptyPlanDraft, planDraftOnSaved, withChildLeaveType } from "@flump/finance-engine/plans";
import type { PlanStarterDraft } from "@flump/finance-engine/plans";
import type { Meta, StoryObj } from "@storybook/react";
import { useState } from "react";
import type { ComponentProps } from "react";
import { expect, fn, userEvent, within } from "storybook/test";
import { planBasisFrom } from "../../planBasis";

import { PAY, PLAN_ROWS, RENT, RENT_CHANGE } from "../../plans.fixtures";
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
