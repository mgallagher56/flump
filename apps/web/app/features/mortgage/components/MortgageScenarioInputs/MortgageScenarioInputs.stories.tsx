import type { Meta, StoryObj } from "@storybook/react";
import { useState } from "react";
import { expect, fn, within } from "storybook/test";
import { MortgageScenarioInputs } from "./MortgageScenarioInputs";

const meta: Meta<typeof MortgageScenarioInputs> = {
  title: "3. Patterns/Mortgage/MortgageScenarioInputs",
  component: MortgageScenarioInputs,
  parameters: { layout: "padded" },
  args: {
    values: { loanAmount: 180_000, interestRate: 4.5, remainingTerm: 20 },
    isEdited: () => false,
    onChange: fn(),
  },
};

export default meta;
type Story = StoryObj<typeof MortgageScenarioInputs>;

export const Saved: Story = {};

export const Edited: Story = {
  args: { isEdited: (key) => key === "interestRate" },
  play: async ({ canvasElement }) => {
    await expect(
      within(canvasElement).getAllByText("Changed from your saved figure").length,
    ).toBeGreaterThan(0);
  },
};

export const Interactive: Story = {
  render: (args) => {
    // oxlint-disable-next-line react-hooks/rules-of-hooks -- Storybook renders a story's render function as a component
    const [values, setValues] = useState(args.values);
    return (
      <MortgageScenarioInputs
        {...args}
        isEdited={(key) => values[key] !== args.values[key]}
        values={values}
        onChange={(key, value) => setValues((prev) => ({ ...prev, [key]: value }))}
      />
    );
  },
};

export const Dark: Story = { globals: { theme: "dark" } };
