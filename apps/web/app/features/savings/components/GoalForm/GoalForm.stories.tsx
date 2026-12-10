import type { Meta, StoryObj } from "@storybook/react";
import { expect, fn, userEvent, within } from "storybook/test";
import { GoalForm } from "./GoalForm";

const meta: Meta<typeof GoalForm> = {
  title: "3. Patterns/Savings/GoalForm",
  component: GoalForm,
  parameters: { layout: "padded" },
  args: {
    initial: { accountId: "", label: null, targetAmount: null, targetDate: null },
    accounts: [
      { id: "a1", name: "Easy saver" },
      { id: "a2", name: "Holiday pot" },
    ],
    mode: "create",
    pending: false,
    onSave: fn(),
    onCancel: fn(),
  },
};

export default meta;
type Story = StoryObj<typeof GoalForm>;

export const NewGoal: Story = {
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("button", { name: "Save goal" }));
    await expect(canvas.getByText("Enter what you are saving for or an amount.")).toBeVisible();
    await expect(args.onSave).not.toHaveBeenCalled();
  },
};

export const NewGoalDark: Story = { ...NewGoal, globals: { theme: "dark" } };

export const ChangeGoal: Story = {
  args: {
    mode: "change",
    accounts: undefined,
    initial: { accountId: "a2", label: "Holiday", targetAmount: 3000, targetDate: "2027-06-01" },
  },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    await expect(canvas.queryByLabelText("Saving in")).toBeNull();
    await userEvent.click(canvas.getByRole("button", { name: "Save changes" }));
    await expect(args.onSave).toHaveBeenCalledOnce();
  },
};

export const ChangeGoalDark: Story = { ...ChangeGoal, globals: { theme: "dark" } };
