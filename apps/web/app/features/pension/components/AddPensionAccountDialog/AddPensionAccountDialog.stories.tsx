import type { Meta, StoryObj } from "@storybook/react";
import { expect, fn, userEvent, within } from "storybook/test";
import { AddPensionAccountDialog } from "./AddPensionAccountDialog";

const meta: Meta<typeof AddPensionAccountDialog> = {
  title: "3. Patterns/Pension/AddPensionAccountDialog",
  component: AddPensionAccountDialog,
  args: { isOpen: true, onClose: fn() },
};

export default meta;
type Story = StoryObj<typeof AddPensionAccountDialog>;

export const Add: Story = {
  play: async () => {
    const dialog = within(await within(document.body).findByRole("dialog"));
    // The button stays on, and says what is missing when pressed.
    const name = dialog.getByLabelText(/Pot or provider name/);
    await userEvent.click(dialog.getByRole("button", { name: "Add pot" }));
    await expect(name).toHaveAttribute("aria-invalid", "true");
    await userEvent.type(name, "Nest");
    await expect(name).not.toHaveAttribute("aria-invalid", "true");
  },
};

export const PastPot: Story = {
  play: async () => {
    const dialog = within(await within(document.body).findByRole("dialog"));
    await userEvent.click(dialog.getByRole("radio", { name: /Past pot/ }));
    await expect(dialog.getByLabelText(/Extra paid in each month/)).toHaveProperty(
      "disabled",
      true,
    );
  },
};
