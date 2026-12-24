import {
  BATCH_LIST,
  CHANGE_STAGED_BATCH,
  DISCARDED_BATCH,
} from "@flump/finance-engine/imports-fixtures";
import type { Meta, StoryObj } from "@storybook/react";
import { expect, fn, within } from "storybook/test";
import { ImportsListPage } from "./ImportsListPage";

const meta: Meta<typeof ImportsListPage> = {
  title: "6. Pages/Imports/ImportsListPage",
  tags: ["visual"],
  component: ImportsListPage,
  parameters: { layout: "fullscreen" },
  args: {
    batches: [
      {
        ...CHANGE_STAGED_BATCH,
        changeKinds: [
          { kind: "invoice", count: 10 },
          { kind: "work_log", count: 4 },
        ],
      },
      ...BATCH_LIST,
      { ...DISCARDED_BATCH, batchId: "b0000000-0000-4000-8000-000000000005" },
    ],
    onDiscard: fn(async () => DISCARDED_BATCH),
  },
};

export default meta;
type Story = StoryObj<typeof ImportsListPage>;

export const WithImports: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getAllByText("Ready to review")[0]).toBeDefined();
    // What each one is about.
    await expect(canvas.getAllByText(/Stocks ISA, October 2026/)[0]).toBeVisible();
  },
};

export const Empty: Story = {
  args: { batches: [] },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText("No imports yet")).toBeDefined();
  },
};
