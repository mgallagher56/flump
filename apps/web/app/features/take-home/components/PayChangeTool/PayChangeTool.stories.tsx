import type { Meta, StoryObj } from "@storybook/react";
import { expect, fn, userEvent, within } from "storybook/test";
import { PayChangeTool } from "./PayChangeTool";

const meta: Meta<typeof PayChangeTool> = {
  title: "5. Calculators/Take-home/PayChangeTool",
  tags: ["visual"],
  component: PayChangeTool,
  parameters: { layout: "padded" },
  args: {
    change: 5000,
    min: -31_500,
    // The engine's £5,000 rise on £32,000 (pay-page.test.ts).
    payChange: {
      held: 5000,
      monthly: 283,
      payBeforeTax: 416,
      parts: { incomeTax: 79, nationalInsurance: 33, pension: 21, studentLoan: 0, takeHome: 283 },
    },
    onChangeChange: fn(),
    onTryInSavings: fn(),
  },
};

export default meta;
type Story = StoryObj<typeof PayChangeTool>;

// The Storybook decorator renders light and dark side by side, so queries use the first match.
export const Rise: Story = {
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getAllByText("+£283")[0]).toBeDefined();
    const button = canvas.getAllByRole("button", { name: "Try this in your savings forecast" })[0];
    if (!button) {
      throw new Error("Button missing");
    }
    await userEvent.click(button);
    await expect(args.onTryInSavings).toHaveBeenCalledWith(283);
  },
};

export const Fall: Story = {
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getAllByText("-£284")[0]).toBeDefined();
    const button = canvas.getAllByRole("button", { name: "Try this in your savings forecast" })[0];
    if (!button) {
      throw new Error("Button missing");
    }
    await userEvent.click(button);
    await expect(args.onTryInSavings).toHaveBeenCalledWith(-284);
  },
  args: {
    change: -5000,
    payChange: {
      held: -5000,
      monthly: -284,
      payBeforeTax: -417,
      parts: {
        incomeTax: -79,
        nationalInsurance: -34,
        pension: -20,
        studentLoan: 0,
        takeHome: -284,
      },
    },
  },
};

export const NoChange: Story = {
  args: { change: 0, payChange: null },
};
