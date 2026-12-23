import type { Meta, StoryObj } from "@storybook/react";
import { expect, within } from "storybook/test";
import { PlusPrompt } from "./PlusPrompt";

const meta: Meta<typeof PlusPrompt> = {
  title: "3. Patterns/Plus/PlusPrompt",
  component: PlusPrompt,
  parameters: { layout: "padded" },
  args: { kind: "invoices" },
};

export default meta;
type Story = StoryObj<typeof PlusPrompt>;

export const InvoiceLimit: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole("status")).toHaveTextContent(
      "You have issued 3 invoices this month, the most on the free plan. Flump Plus has no limit.",
    );
    await expect(canvas.getByRole("link", { name: "See Flump Plus" })).toHaveAttribute(
      "href",
      "/app/plus",
    );
  },
};

export const InvoiceLimitDark: Story = { ...InvoiceLimit, globals: { theme: "dark" } };

export const ReceiptLimit: Story = { args: { kind: "receipts" } };

export const ConnectAi: Story = { args: { kind: "connectAi" } };
