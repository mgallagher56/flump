import type { Meta, StoryObj } from "@storybook/react";
import { useState } from "react";
import { expect, userEvent, within } from "storybook/test";
import { DepositTimeline } from "./DepositTimeline";
import type { DepositTimelineValues } from "./DepositTimeline";

const Stateful = ({
  initial,
  annualRate = null,
}: {
  initial: DepositTimelineValues;
  annualRate?: number | null;
}) => {
  const [values, setValues] = useState(initial);
  return (
    <DepositTimeline
      annualRate={annualRate}
      values={values}
      onChange={(key, value) => setValues((prev) => ({ ...prev, [key]: value }))}
    />
  );
};

const meta: Meta<typeof Stateful> = {
  title: "3. Patterns/Savings/DepositTimeline",
  component: Stateful,
  parameters: { layout: "padded" },
  args: { initial: { targetDeposit: null, monthlySaving: 400, startingAmount: 5000 } },
};

export default meta;
type Story = StoryObj<typeof Stateful>;

// The Storybook decorator renders light and dark side by side, so queries use the first match.
export const Default: Story = {
  args: { initial: { targetDeposit: 6000, monthlySaving: 400, startingAmount: 5000 } },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getAllByText("Time to your target").length).toBeGreaterThan(0);
    await expect(
      canvas.getAllByRole("button", { name: "About Time to your target" }).length,
    ).toBeGreaterThan(0);
    const before = canvas.getAllByText("3 months").length;
    await expect(before).toBeGreaterThan(0);
    const slider = canvas.getAllByRole("slider", { name: "Target amount" })[0];
    if (!slider) {
      throw new Error("Target amount slider missing");
    }
    slider.focus();
    await userEvent.keyboard("{End}");
    await expect(canvas.queryAllByText("3 months").length).toBeLessThan(before);
  },
};

/** The accounts' rate weighted by balance, 4%: interest is added each month. */
export const WithTarget: Story = {
  args: {
    initial: { targetDeposit: 25_000, monthlySaving: 600, startingAmount: 8000 },
    annualRate: 4,
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getAllByText(/Includes interest at 4% a year\./).length).toBeGreaterThan(0);
  },
};

export const AlreadyReached: Story = {
  args: { initial: { targetDeposit: 4000, monthlySaving: 200, startingAmount: 5000 } },
};

export const NoMonthlySaving: Story = {
  args: { initial: { targetDeposit: 25_000, monthlySaving: null, startingAmount: 5000 } },
};

export const Dark: Story = { ...WithTarget, globals: { theme: "dark" } };
