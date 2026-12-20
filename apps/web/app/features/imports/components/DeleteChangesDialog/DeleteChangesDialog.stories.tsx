import { CHANGE_ROWS, MANY_DELETES_PREVIEW } from "@flump/finance-engine/imports-fixtures";
import type { Meta, StoryObj } from "@storybook/react";
import { expect, fn, userEvent, within } from "storybook/test";
import { DeleteChangesDialog } from "./DeleteChangesDialog";

const meta: Meta<typeof DeleteChangesDialog> = {
  title: "3. Patterns/Imports/DeleteChangesDialog",
  component: DeleteChangesDialog,
  args: {
    open: true,
    onOpenChange: fn(),
    onConfirm: fn(),
    deletes: CHANGE_ROWS.filter((c) => c.action === "delete" && c.status === "ready"),
  },
};

export default meta;
type Story = StoryObj<typeof DeleteChangesDialog>;

export const TwoDeletes: Story = {
  play: async ({ args, canvasElement }) => {
    const body = within(canvasElement.ownerDocument.body);
    await expect(body.getByText("Delete 2 work log entries?")).toBeDefined();
    await userEvent.click(body.getByRole("button", { name: "Delete and save" }));
    await expect(args.onConfirm).toHaveBeenCalledTimes(1);
  },
};

const firstDelete = CHANGE_ROWS.filter((c) => c.action === "delete" && c.status === "ready")[0];

export const AccountDelete: Story = {
  args: {
    deletes: firstDelete ? [{ ...firstDelete, kind: "account", title: "Rainy day saver" }] : [],
  },
  play: async ({ canvasElement }) => {
    const body = within(canvasElement.ownerDocument.body);
    await expect(body.getByText("Delete 1 account?")).toBeDefined();
    await expect(body.getByText(/balance history and savings goals/)).toBeDefined();
  },
};

export const ManyDeletes: Story = {
  args: { deletes: MANY_DELETES_PREVIEW.changes },
  play: async ({ canvasElement }) => {
    const body = within(canvasElement.ownerDocument.body);
    await expect(body.getByText("and 2 more")).toBeDefined();
  },
};
