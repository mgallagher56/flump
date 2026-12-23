import type { Meta, StoryObj } from "@storybook/react";
import { useState } from "react";
import { expect, fireEvent, fn, within } from "storybook/test";
import { MortgageBesidePension } from "./MortgageBesidePension";

const employed = {
  annualSalary: 45_000,
  employmentType: "employed" as const,
  taxRegion: "ENGLAND" as const,
  pensionPercent: 5,
  pensionEmployerPercent: 3,
  isSalarySacrifice: true,
};

const meta: Meta<typeof MortgageBesidePension> = {
  title: "3. Patterns/Mortgage/MortgageBesidePension",
  component: MortgageBesidePension,
  // Holds the inputs, as the Mortgage page does.
  render: function Held(args) {
    const [inputs, setInputs] = useState(args.inputs);
    return (
      <MortgageBesidePension
        {...args}
        inputs={inputs}
        onInputChange={(key, value) => setInputs((was) => ({ ...was, [key]: value }))}
      />
    );
  },
  parameters: { layout: "padded" },
  args: {
    loanAmount: 200_000,
    interestRate: 4.5,
    remainingTerm: 25,
    mortgageType: "repayment",
    overpayment: 200,
    onOverpaymentChange: fn(),
    inputs: { payIn: null, growthPct: null, withdrawalTaxPct: null, years: null },
    onInputChange: fn(),
    saved: { profile: employed, accounts: [], details: [] },
    // A fixed day, so the tax year and the April 2029 change do not move with the clock.
    today: new Date("2026-12-22T12:00:00Z"),
  },
};

export default meta;
type Story = StoryObj<typeof MortgageBesidePension>;

export const ThroughWork: Story = {
  tags: ["visual"],
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    // The Storybook decorator can render a light and a dark copy, so take the first of each.
    const [payIn] = canvas.getAllByLabelText("How you would pay into the pension");
    await expect(payIn).toHaveValue("work");
    const [more] = canvas.getAllByRole("button", { name: "Show the tax rate and years compared" });
    await fireEvent.click(more);
    const [tax] = canvas.getAllByLabelText("Tax when you take it out");
    await fireEvent.change(tax, { target: { value: "40" } });
    await expect(canvas.getAllByText("Tax when taken out, at 40%")[0]).toBeInTheDocument();
    await fireEvent.change(tax, { target: { value: "20" } });
    await fireEvent.click(more);
  },
};

/** No pay saved: only a pension of the person's own can be worked out, so there is no choice. */
export const OwnPension: Story = {
  args: { saved: { profile: null, accounts: [], details: [] } },
};

export const InterestOnly: Story = { args: { mortgageType: "interest-only" } };

export const EndsWithTheMortgage: Story = { args: { loanAmount: 40_000, overpayment: 1000 } };

export const NoAmount: Story = { args: { overpayment: 0 } };

export const Dark: Story = { globals: { theme: "dark" } };
