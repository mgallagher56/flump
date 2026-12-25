import type { Meta, StoryObj } from "@storybook/react";
import { expect, userEvent, waitFor, within } from "storybook/test";
import { planBasisFrom, planOutcome } from "../../planBasis";
import {
  BUDGET_ROWS,
  CAR_CHANGE,
  NO_SAVINGS_ROWS,
  PAY,
  PAY_STOP,
  PLAN_ROWS,
  RENT_CHANGE,
} from "../../plans.fixtures";
import { PlanResult } from "./PlanResult";

const meta: Meta<typeof PlanResult> = {
  title: "3. Patterns/Plan a change/PlanResult",
  component: PlanResult,
  args: { outcome: planOutcome(planBasisFrom(PLAN_ROWS), [CAR_CHANGE, RENT_CHANGE]) },
};

export default meta;
type Story = StoryObj<typeof PlanResult>;

export const Default: Story = {};

export const Dark: Story = { globals: { theme: "dark" } };

export const IncomeStopped: Story = {
  args: { outcome: planOutcome(planBasisFrom(PLAN_ROWS), [PAY_STOP]) },
};

export const NoSavingsAccount: Story = {
  args: { outcome: planOutcome(planBasisFrom(NO_SAVINGS_ROWS), [CAR_CHANGE]) },
};

export const UnknownFigures: Story = {
  args: {
    outcome: planOutcome(
      planBasisFrom({
        ...PLAN_ROWS,
        budgetEntries: BUDGET_ROWS.map((row) =>
          row.id === PAY ? { ...row, amount: 0, linkKind: "take_home" as const } : row,
        ),
      }),
      [CAR_CHANGE],
    ),
  },
};

export const MonthByMonth: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("button", { name: /Month by month/ }));
    const table = canvas.getByRole("table", { name: "Left over in the next 12 months" });
    await waitFor(() => expect(table).toBeVisible());
  },
};
