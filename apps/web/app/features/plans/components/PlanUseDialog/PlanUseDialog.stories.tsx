import type { Meta, StoryObj } from "@storybook/react";
import { expect, fn, screen, userEvent, waitFor } from "storybook/test";
import { BUDGET_ROWS, CAR, CAR_CHANGE, PLAN_ID, RENT_CHANGE, RENT_UP } from "../../plans.fixtures";
import { PlanUseDialog } from "./PlanUseDialog";

const meta: Meta<typeof PlanUseDialog> = {
  title: "3. Patterns/Plan a change/PlanUseDialog",
  component: PlanUseDialog,
  args: {
    request: { planId: PLAN_ID, changeId: CAR, change: CAR_CHANGE, failed: false },
    entries: BUDGET_ROWS,
    canSetBills: false,
    canSetDates: true,
    onAdd: fn(async () => undefined),
    onUpdate: fn(async () => undefined),
    onSaved: fn(),
    onClose: fn(),
  },
};

export default meta;
type Story = StoryObj<typeof PlanUseDialog>;

export const NewLine: Story = {
  play: async ({ args }) => {
    await expect(await screen.findByRole("textbox", { name: /Amount/ })).toHaveValue("4,000");
    await expect(args.onAdd).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(args.onSaved).toHaveBeenCalled());
  },
};

export const SavedLine: Story = {
  args: { request: { planId: PLAN_ID, changeId: RENT_UP, change: RENT_CHANGE, failed: false } },
};

export const AlreadyLeft: Story = {
  args: { request: { planId: PLAN_ID, changeId: CAR, change: null, failed: false } },
};
