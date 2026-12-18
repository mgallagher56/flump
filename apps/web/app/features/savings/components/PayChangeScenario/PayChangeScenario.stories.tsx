import type { Meta, StoryObj } from "@storybook/react";
import { expect, fn, userEvent, within } from "storybook/test";
import { PayChangeScenario } from "./PayChangeScenario";

const meta: Meta<typeof PayChangeScenario> = {
  title: "5. Calculators/Savings/PayChangeScenario",
  tags: ["visual"],
  component: PayChangeScenario,
  args: { monthlyChange: 230, monthlyAmount: 300, onRemove: fn() },
};

export default meta;
type Story = StoryObj<typeof PayChangeScenario>;

// The Storybook decorator renders light and dark side by side, so queries use the first match.
export const Rise: Story = {
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    await expect(
      canvas.getAllByText(/Estimated extra take-home pay from the pay rise you tried/)[0],
    ).toBeDefined();
    const button = canvas.getAllByRole("button", { name: "Remove pay change" })[0];
    if (!button) {
      throw new Error("Button missing");
    }
    await userEvent.click(button);
    await expect(args.onRemove).toHaveBeenCalledTimes(1);
  },
};

export const Fall: Story = {
  args: { monthlyChange: -284 },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(
      canvas.getAllByText(/Estimated fall in take-home pay from the lower pay you tried/)[0],
    ).toBeDefined();
    await expect(canvas.queryAllByText(/This is more than your monthly amount/)).toHaveLength(0);
  },
};

/** Less pay than the monthly amount: the forecast pays in £0 a month, and the row says so. */
export const FallTakesItAll: Story = {
  args: { monthlyChange: -284, monthlyAmount: 200 },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(
      canvas.getAllByText(
        "This is more than your monthly amount, so the estimate pays in £0 a month.",
      )[0],
    ).toBeDefined();
  },
};
