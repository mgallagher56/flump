import type { Meta, StoryObj } from "@storybook/react";
import { expect, within } from "storybook/test";
import { sampleBudgetEntries } from "../../sampleBudgetEntries";
import { DatedBudgetLines } from "./DatedBudgetLines";

const [, line] = sampleBudgetEntries();
const nursery = { id: "n", name: "Nursery", isIncome: false, notSet: false };

const meta: Meta<typeof DatedBudgetLines> = {
  title: "3. Patterns/Budget/DatedBudgetLines",
  component: DatedBudgetLines,
  parameters: { layout: "padded" },
  args: {
    month: "2026-12",
    changes: [
      {
        month: "2027-04",
        changes: [
          { ...nursery, kind: "starts", monthlyBefore: 0, monthlyAfter: 850 },
          {
            ...nursery,
            id: "r",
            name: "Rent",
            kind: "changes",
            monthlyBefore: 900,
            monthlyAfter: 950,
          },
        ],
        leftOver: -40,
      },
      {
        month: "2027-09",
        changes: [
          {
            ...nursery,
            id: "c",
            name: "Car loan",
            kind: "ends",
            monthlyBefore: 210,
            monthlyAfter: 0,
          },
        ],
        leftOver: 170,
      },
    ],
    upcoming: [{ ...line, id: "u", name: "Nursery", amount: 850, startMonth: "2027-04" }],
    ended: [{ ...line, id: "e", name: "Old flat", amount: 700, endMonth: "2026-10" }],
  },
};
export default meta;

type Story = StoryObj<typeof DatedBudgetLines>;

export const Default: Story = {
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getAllByText("April 2027")[0]).toBeVisible();
  },
};
