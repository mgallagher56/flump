import {
  COMMITTED_BATCH,
  EXISTING_ACCOUNTS,
  EXPIRED_BATCH,
  LONG_PREVIEW,
  PREVIEW,
  previewFor,
  REVERTED_BATCH,
  STAGED_BATCH,
  DISCARDED_BATCH,
} from "@flump/finance-engine/imports-fixtures";
import type { Meta, StoryObj } from "@storybook/react";
import { expect, fn, userEvent, within } from "storybook/test";
import type { ImportActions } from "../../useImportActions";
import { ImportReviewPage } from "./ImportReviewPage";

const meta: Meta<typeof ImportReviewPage> = {
  title: "6. Pages/Imports/ImportReviewPage",
  tags: ["visual"],
  component: ImportReviewPage,
  parameters: { layout: "fullscreen" },
  args: {
    batch: STAGED_BATCH,
    initialPreview: PREVIEW,
    existingAccounts: EXISTING_ACCOUNTS,
    now: new Date("2026-11-14T10:00:00Z"),
    actions: {
      preview: fn<ImportActions["preview"]>(async (map) => previewFor(PREVIEW, map)),
      commit: fn(async () => COMMITTED_BATCH),
      previewChanges: fn(async () => PREVIEW),
      commitChanges: fn(async () => COMMITTED_BATCH),
      revert: fn(async () => REVERTED_BATCH),
      discard: fn(async () => DISCARDED_BATCH),
    },
  },
};

export default meta;
type Story = StoryObj<typeof ImportReviewPage>;

export const Review: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const tick = canvas.getByTestId("import-tick-saver:2026-09") as HTMLInputElement;
    await expect(tick.checked).toBe(false);
    await userEvent.click(tick);
    await expect(canvas.getByTestId("import-plan").textContent).toContain("2 replaced");
  },
};

export const LongImport: Story = {
  args: { initialPreview: LONG_PREVIEW },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByTestId("import-show-isa"));
    await expect(canvas.getByTestId("import-month-isa:2025-12")).toBeVisible();
  },
};

/** The app is still sending: Save waits, with a button to look again. */
export const StillArriving: Story = {
  args: { initialPreview: { ...PREVIEW, stillArriving: true } },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByTestId("import-commit")).toBeDisabled();
  },
};

export const NothingToSave: Story = {
  args: { initialPreview: { ...PREVIEW, accounts: [], rows: [] } },
};

export const Discarded: Story = {
  args: { batch: DISCARDED_BATCH, initialPreview: null },
};

export const Saved: Story = {
  args: {
    batch: {
      ...COMMITTED_BATCH,
      holds: { accounts: ["Stocks ISA"], accountCount: 1, from: "2026-08", to: "2026-10" },
    },
    initialPreview: null,
    nextId: "b0000000-0000-4000-8000-000000000004",
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByTestId("import-undo")).toBeDefined();
  },
};

export const Undone: Story = {
  args: { batch: REVERTED_BATCH, initialPreview: null },
};

export const Expired: Story = {
  args: { batch: EXPIRED_BATCH, initialPreview: null },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText("This import has expired")).toBeDefined();
  },
};
