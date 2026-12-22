import type { Meta, StoryObj } from "@storybook/react";
import { expect, fn, userEvent, within } from "storybook/test";
import { ReceiptField } from "./ReceiptField";

const meta: Meta<typeof ReceiptField> = {
  title: "3. Patterns/Dialogs/ReceiptField",
  component: ReceiptField,
  args: {
    idPrefix: "story-receipt",
    label: "Receipt",
    filename: null,
    mimeType: null,
    preparing: false,
    busy: false,
    onFile: fn(),
    onRemove: fn(),
  },
};

export default meta;
type Story = StoryObj<typeof ReceiptField>;

export const Default: Story = {};

export const Chosen: Story = {
  args: { filename: "hosting december.pdf", mimeType: "application/pdf" },
  play: async ({ args, canvasElement }) => {
    await userEvent.click(within(canvasElement).getByRole("button", { name: "Remove receipt" }));
    await expect(args.onRemove).toHaveBeenCalledTimes(1);
  },
};

export const Refused: Story = { args: { error: "Use a PNG, JPEG, WebP or PDF file." } };
