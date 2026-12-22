import type { Meta, StoryObj } from "@storybook/react";
import { expect, fireEvent, fn, within } from "storybook/test";
import { OverpayVsSaveCompare } from "./OverpayVsSaveCompare";

const meta: Meta<typeof OverpayVsSaveCompare> = {
  title: "3. Patterns/Mortgage/OverpayVsSaveCompare",
  component: OverpayVsSaveCompare,
  parameters: {
    layout: "padded",
  },
  args: {
    loanAmount: 250_000,
    interestRate: 5,
    remainingTerm: 25,
    overpayment: 300,
    mortgageType: "repayment",
    onOverpaymentChange: fn(),
  },
};

export default meta;
type Story = StoryObj<typeof OverpayVsSaveCompare>;

export const Populated: Story = {
  tags: ["visual"],
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    // The Storybook decorator renders a light and a dark copy, so take the first of each.
    const [slider] = canvas.getAllByLabelText("Savings interest rate");
    fireEvent.change(slider, { target: { value: "6" } });
    await expect(canvas.getAllByLabelText("Savings interest rate")[0]).toHaveValue("6");
    // Saving is now the larger total, and nothing says so.
    await expect(canvasElement.textContent).not.toMatch(/gives more|higher in this estimate/);
    await fireEvent.change(slider, { target: { value: "4.8" } });
  },
};

/** The years slider waits behind "Show the years compared"; opening it shows the slider. */
export const YearsCompared: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.queryAllByLabelText("Years to compare")).toHaveLength(0);
    const [toggle] = canvas.getAllByRole("button", { name: "Show the years compared" });
    fireEvent.click(toggle);
    const [years] = canvas.getAllByLabelText("Years to compare");
    fireEvent.change(years, { target: { value: "5" } });
    await expect(canvasElement.textContent).toMatch(/Worth after 5 years \(estimate\)/);
  },
};

export const InterestOnly: Story = {
  args: { mortgageType: "interest-only", interestRate: 3, overpayment: 400 },
};

export const NotSet: Story = {
  args: { loanAmount: 0, interestRate: 0, remainingTerm: 0, overpayment: 300 },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(
      canvas.getAllByText(/Add your mortgage balance, interest rate and years left/)[0],
    ).toBeInTheDocument();
  },
};

export const NoOverpaymentBudget: Story = {
  args: { overpayment: 0 },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    await expect(canvasElement.textContent).not.toMatch(/Overpay.{0,4} tab/);
    const [amount] = canvas.getAllByLabelText("Amount each month input");
    fireEvent.change(amount, { target: { value: "200" } });
    await expect(args.onOverpaymentChange).toHaveBeenCalledWith(200);
  },
};

export const Dark: Story = { globals: { theme: "dark" } };
