import { emptyPlanDraft } from "@flump/finance-engine/plans";
import type { PlanStarterDraft } from "@flump/finance-engine/plans";
import type { Meta, StoryObj } from "@storybook/react";
import { useState } from "react";
import type { ComponentProps } from "react";
import { expect, fn, userEvent, within } from "storybook/test";
import { planBasisFrom } from "../../planBasis";

import { PAY, PLAN_ROWS, RENT, RENT_CHANGE } from "../../plans.fixtures";
import { PlanChangeForm } from "./PlanChangeForm";

const Typed = (props: ComponentProps<typeof PlanChangeForm>) => {
  const [draft, setDraft] = useState<PlanStarterDraft>(props.draft);
  return <PlanChangeForm {...props} draft={draft} onDraft={setDraft} />;
};

const meta: Meta<typeof PlanChangeForm> = {
  title: "3. Patterns/Plan a change/PlanChangeForm",
  component: PlanChangeForm,
  render: (args) => <Typed {...args} />,
  args: {
    draft: emptyPlanDraft("bigCost"),
    editing: null,
    facts: planBasisFrom(PLAN_ROWS).facts,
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

export const LowerPay: Story = { args: { draft: emptyPlanDraft("lowerPay") } };

export const IncomeStopped: Story = { args: { draft: emptyPlanDraft("incomeStopped") } };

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

export const AddLine: Story = { args: { draft: emptyPlanDraft("addLine") } };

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

export const StopLine: Story = { args: { draft: emptyPlanDraft("stopLine") } };

export const Unfinished: Story = {
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("button", { name: "Add to plan" }));
    await expect(canvas.getByText("Enter a name.")).toBeVisible();
    await expect(args.onSubmit).not.toHaveBeenCalled();
  },
};

export const UnfinishedDark: Story = { ...Unfinished, globals: { theme: "dark" } };
