import type { Meta, StoryObj } from "@storybook/react";
import { expect, userEvent, within } from "storybook/test";
import { BreathingRoomTarget } from "./BreathingRoomTarget";

/** £8,200 to draw on over £1,615 of essentials a month. */
const basis = {
  liquidCash: 8200,
  monthlyFromSavings: 1615,
  keptIncome: 0,
  coveredByIncome: false,
};

const meta: Meta<typeof BreathingRoomTarget> = {
  title: "3. Patterns/Budget/BreathingRoomTarget",
  component: BreathingRoomTarget,
  parameters: { layout: "padded" },
  args: { basis, months: 6, onSave: () => Promise.resolve() },
};

export default meta;
type Story = StoryObj<typeof BreathingRoomTarget>;

export const Set: Story = { tags: ["visual"], globals: { theme: "light" } };

export const SetDark: Story = { ...Set, globals: { theme: "dark" } };

export const Covered: Story = { args: { months: 3 } };

export const IncomeKept: Story = {
  args: { months: 18, basis: { ...basis, monthlyFromSavings: 615, keptIncome: 1000 } },
};

export const CoveredByIncome: Story = {
  args: { basis: { ...basis, monthlyFromSavings: 0, keptIncome: 2000, coveredByIncome: true } },
};

export const NoFigureYet: Story = { args: { basis: null } };

export const None: Story = { args: { months: null } };

/** The form: an empty field, then the message for a number it does not take. */
export const FormError: Story = {
  args: { months: null },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("button", { name: "Set a target" }));
    const field = canvas.getByRole("textbox", { name: "Months of essentials" });
    await expect(field).toHaveValue("");
    await expect(field).toHaveFocus();
    await userEvent.click(canvas.getByRole("button", { name: "Save target" }));
    await expect(canvas.getByText("Enter a whole number from 1 to 120.")).toBeVisible();
  },
};
