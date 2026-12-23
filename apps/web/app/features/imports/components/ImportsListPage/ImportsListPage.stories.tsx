import { BATCH_LIST } from "@flump/finance-engine/imports-fixtures";
import type { Meta, StoryObj } from "@storybook/react";
import { expect, within } from "storybook/test";
import { ImportsListPage } from "./ImportsListPage";

const meta: Meta<typeof ImportsListPage> = {
  title: "6. Pages/Imports/ImportsListPage",
  tags: ["visual"],
  component: ImportsListPage,
  parameters: { layout: "fullscreen" },
  args: { batches: BATCH_LIST },
};

export default meta;
type Story = StoryObj<typeof ImportsListPage>;

export const WithImports: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getAllByText("Ready to review")[0]).toBeDefined();
    // The accounts and months each one is about, under its date.
    await expect(canvas.getAllByText("Stocks ISA, October 2026")[0]).toBeVisible();
  },
};

export const Empty: Story = {
  args: { batches: [] },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText("No imports yet")).toBeDefined();
  },
};
