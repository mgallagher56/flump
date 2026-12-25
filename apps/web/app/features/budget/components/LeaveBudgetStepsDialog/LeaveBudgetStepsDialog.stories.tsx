import type { Meta, StoryObj } from "@storybook/react";
import { expect, fn, userEvent, within } from "storybook/test";
import { LEAVE_STEPS_COPY, LeaveBudgetStepsDialog } from "./LeaveBudgetStepsDialog";

const meta: Meta<typeof LeaveBudgetStepsDialog> = {
  title: "3. Patterns/Budget/LeaveBudgetStepsDialog",
  component: LeaveBudgetStepsDialog,
  args: {
    open: true,
    saving: false,
    failed: false,
    onStay: fn(),
    onDiscard: fn(),
    onSave: fn(),
  },
};
export default meta;
type Story = StoryObj<typeof LeaveBudgetStepsDialog>;

export const Asked: Story = {
  play: async ({ args }) => {
    const dialog = within(document.body).getByRole("dialog");
    await userEvent.click(within(dialog).getByRole("button", { name: LEAVE_STEPS_COPY.save }));
    await expect(args.onSave).toHaveBeenCalledTimes(1);
  },
};

export const AskedDark: Story = { globals: { theme: "dark" } };

export const Saving: Story = { args: { saving: true } };

export const SaveFailed: Story = { args: { failed: true } };

/** Only ticks in the list of common costs are unsaved. */
export const TicksOnly: Story = { args: { ticksOnly: true } };
