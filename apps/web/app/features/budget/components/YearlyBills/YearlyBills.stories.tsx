import type { Meta, StoryObj } from "@storybook/react";
import { expect, fn, userEvent, within } from "storybook/test";
import { YearlyBills } from "./YearlyBills";
import { yearlyBillRows } from "./yearlyBills.fixtures";

const meta: Meta<typeof YearlyBills> = {
  title: "3. Patterns/Budget/YearlyBills",
  component: YearlyBills,
  parameters: { layout: "padded" },
  args: { month: "2027-01", rows: yearlyBillRows(), onAddMonths: fn() },
};
export default meta;

type Story = StoryObj<typeof YearlyBills>;

export const Bills: Story = {
  play: async ({ args, canvasElement }) => {
    await userEvent.click(
      within(canvasElement).getAllByRole("button", { name: "Add months, Breakdown cover" })[0],
    );
    await expect(args.onAddMonths).toHaveBeenCalledWith("breakdown");
  },
};

export const Covered: Story = { args: { rows: yearlyBillRows().slice(2, 3) } };

export const OnlyWithoutMonths: Story = { args: { rows: yearlyBillRows().slice(3) } };
