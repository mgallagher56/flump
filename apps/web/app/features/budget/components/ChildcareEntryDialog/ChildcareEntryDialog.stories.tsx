import type { Meta, StoryObj } from "@storybook/react";
import { expect, fn, screen, userEvent, waitFor } from "storybook/test";
import { ChildcareEntryDialog } from "./ChildcareEntryDialog";

const meta: Meta<typeof ChildcareEntryDialog> = {
  title: "3. Patterns/Budget/ChildcareEntryDialog",
  component: ChildcareEntryDialog,
  parameters: { layout: "padded" },
  args: {
    monthly: 401,
    entries: [],
    onAdd: fn(async () => undefined),
    onUpdate: fn(async () => undefined),
    onSaved: fn(),
    onClose: fn(),
  },
};

export default meta;
type Story = StoryObj<typeof ChildcareEntryDialog>;

/** Opened from the childcare calculator, filled in with its estimate; saving is the person's step. */
export const Default: Story = {
  play: async ({ args }) => {
    await expect(await screen.findByLabelText(/Amount/)).toHaveValue("401");
    await expect(args.onAdd).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(args.onSaved).toHaveBeenCalledWith("children"));
  },
};
