import { monthlyPayParts } from "@flump/finance-engine";
import type { Meta, StoryObj } from "@storybook/react";
import { expect, userEvent, within } from "storybook/test";
import { TakeHomeBreakdown } from "./TakeHomeBreakdown";

const meta: Meta<typeof TakeHomeBreakdown> = {
  title: "3. Patterns/Take-home/TakeHomeBreakdown",
  component: TakeHomeBreakdown,
  parameters: { layout: "padded" },
  // The engine's monthly parts for £45,000 with a 5% pension, as `selectTakeHome` gives them.
  args: {
    parts: monthlyPayParts({
      salary: 45_000,
      incomeTax: 6486,
      nationalInsurance: 2594,
      pension: 2250,
      studentLoan: 0,
    }),
  },
};

export default meta;
type Story = StoryObj<typeof TakeHomeBreakdown>;

// The Storybook decorator renders light and dark side by side, so queries use the first match.
export const Default: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const [toggle] = canvas.getAllByRole("button", { name: "Show details" });
    if (toggle) {
      await userEvent.click(toggle);
    }
    await expect(canvas.getAllByRole("rowheader", { name: "Take-home pay" })[0]).toBeDefined();
  },
};

export const WithStudentLoan: Story = {
  args: {
    parts: monthlyPayParts({
      salary: 45_000,
      incomeTax: 6486,
      nationalInsurance: 2594,
      pension: 2250,
      studentLoan: 1400,
    }),
  },
};
