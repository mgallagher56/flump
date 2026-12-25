import type { Meta, StoryObj } from "@storybook/react";
import { expect, fn, within } from "storybook/test";
import { ApproveAppDialog } from "./ApproveAppDialog";

const meta: Meta<typeof ApproveAppDialog> = {
  title: "3. Patterns/AI connections/ApproveAppDialog",
  component: ApproveAppDialog,
  args: {
    app: { id: "conn_waiting", clientName: "Claude" },
    onApprove: fn(async () => undefined),
    onClose: fn(),
    sharedNames: ["Accounts and net worth", "Budget"],
  },
};

export default meta;
type Story = StoryObj<typeof ApproveAppDialog>;

/** Focus starts on Cancel, so Enter alone never approves. */
export const Default: Story = {
  play: async ({ canvasElement }) => {
    const dialog = within(await within(canvasElement.ownerDocument.body).findByRole("alertdialog"));
    await expect(dialog.getByText("Approve Claude?")).toBeInTheDocument();
    await expect(dialog.getByRole("button", { name: "Cancel" })).toHaveFocus();
  },
};

export const Dark: Story = { ...Default, globals: { theme: "dark" } };
