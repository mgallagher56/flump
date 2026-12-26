import {
  BUSINESS_DETAILS_PREVIEW,
  INVOICE_STATUS_PREVIEW,
  INVOICE_INCOME_ROWS,
  MANY_INVOICE_STATUS_ROWS,
  changePreview,
  CHANGE_COMMITTED_BATCH,
  CHANGE_PREVIEW,
  CHANGE_PREVIEW_AFTER_CONFLICT,
  CHANGE_REVERTED_BATCH,
  CHANGE_STAGED_BATCH,
  DISCARDED_BATCH,
  EXISTING_ACCOUNTS,
  JOINED_BATCH,
  JOINED_PREVIEW,
  joinedPreviewFor,
} from "@flump/finance-engine/imports-fixtures";
import type { Meta, StoryObj } from "@storybook/react";
import { expect, fn, userEvent, within } from "storybook/test";
import { BackendError } from "~/services/backend-error";
import type { ImportActions } from "../../useImportActions";
import { OpenImportReview } from "./OpenImportReview";

const conflict = () => {
  const err = new BackendError("client", "/imports/x/commit", 409);
  err.code = "import_conflict";
  return err;
};

const meta: Meta<typeof OpenImportReview> = {
  title: "6. Pages/Imports/OpenImportReview",
  component: OpenImportReview,
  parameters: { layout: "fullscreen" },
  args: {
    batch: CHANGE_STAGED_BATCH,
    initialPreview: CHANGE_PREVIEW,
    existingAccounts: EXISTING_ACCOUNTS,
    onSaved: fn(),
    onDiscarded: fn(),
    now: new Date("2026-12-10T12:00:00Z"),
    actions: {
      preview: fn(async () => CHANGE_PREVIEW),
      commit: fn(async () => CHANGE_COMMITTED_BATCH),
      revert: fn(async () => CHANGE_REVERTED_BATCH),
      discard: fn(async () => DISCARDED_BATCH),
    },
  },
};

export default meta;
type Story = StoryObj<typeof OpenImportReview>;

export const Review: Story = {
  tags: ["visual"],
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByTestId<HTMLInputElement>("change-tick-c2").checked).toBe(false);
    await expect(canvas.getByTestId<HTMLInputElement>("change-tick-c4").disabled).toBe(true);
  },
};

export const DeleteWarning: Story = {
  play: async ({ args, canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByTestId("import-commit"));
    const body = within(canvasElement.ownerDocument.body);
    await expect(await body.findByText("Delete 2 work log entries?")).toBeDefined();
    await expect(args.actions.commit).not.toHaveBeenCalled();
  },
};

/**
 * The warning before a change to the business details is saved: every invoice, issued and sent
 * ones included, prints the new details, and an AI connection proposed them.
 */
export const BusinessDetailsWarning: Story = {
  tags: ["visual"],
  args: { initialPreview: BUSINESS_DETAILS_PREVIEW },
  play: async ({ args, canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByTestId("change-tick-c5"));
    await userEvent.click(canvas.getByTestId("change-tick-c6"));
    await userEvent.click(canvas.getByTestId("change-tick-s1"));
    await userEvent.click(canvas.getByTestId("import-commit"));
    const body = within(canvasElement.ownerDocument.body);
    const dialog = await body.findByRole("alertdialog", { name: "Change your business details?" });
    await expect(within(dialog).getByText("North Studio Ltd")).toBeDefined();
    await expect(args.actions.commit).not.toHaveBeenCalled();
  },
};

export const InvoiceWarning: Story = {
  args: { initialPreview: INVOICE_STATUS_PREVIEW },
  play: async ({ args, canvasElement }) => {
    const canvas = within(canvasElement);
    for (const ref of ["c5", "c6", "p1", "p2", "p3"]) {
      await userEvent.click(canvas.getByTestId(`change-tick-${ref}`));
    }
    await userEvent.click(canvas.getByTestId("import-commit"));
    const body = within(canvasElement.ownerDocument.body);
    await body.findByRole("alertdialog", { name: "Issue or mark 3 invoices as paid?" });
    await expect(args.actions.commit).not.toHaveBeenCalled();
  },
};

export const InvoiceIncomeWarning: Story = {
  args: { initialPreview: changePreview([...INVOICE_INCOME_ROWS]) },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    for (const { ref } of INVOICE_INCOME_ROWS) {
      await userEvent.click(canvas.getByTestId(`change-tick-${ref}`));
    }
    await userEvent.click(canvas.getByTestId("import-commit"));
    const body = within(canvasElement.ownerDocument.body);
    await body.findByRole("alertdialog", { name: "Save changes to 2 invoices?" });
  },
};

export const ManyInvoicesWarning: Story = {
  args: { initialPreview: changePreview([...MANY_INVOICE_STATUS_ROWS]) },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    for (const { ref } of MANY_INVOICE_STATUS_ROWS) {
      await userEvent.click(canvas.getByTestId(`change-tick-${ref}`));
    }
    await userEvent.click(canvas.getByTestId("import-commit"));
    const body = within(canvasElement.ownerDocument.body);
    const warning = within(await body.findByRole("alertdialog"));
    await userEvent.click(warning.getByRole("button", { name: "Show all 12 invoices" }));
    await expect(warning.getByText("INV-112: Harbour Ltd")).toBeDefined();
  },
};

export const ChangedSinceOpened: Story = {
  args: {
    actions: {
      preview: fn(async () => CHANGE_PREVIEW_AFTER_CONFLICT),
      commit: fn(async () => {
        throw conflict();
      }),
      revert: fn(async () => CHANGE_REVERTED_BATCH),
      discard: fn(async () => DISCARDED_BATCH),
    },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByTestId("change-tick-c5"));
    await userEvent.click(canvas.getByTestId("change-tick-c6"));
    await userEvent.click(canvas.getByTestId("import-commit"));
    await expect(await canvas.findByTestId("import-notice")).toBeDefined();
  },
};

const JOINED_ARGS = {
  batch: JOINED_BATCH,
  initialPreview: JOINED_PREVIEW,
  now: new Date("2026-11-14T10:00:00Z"),
  actions: {
    preview: fn<ImportActions["preview"]>(async (ask) => joinedPreviewFor(JOINED_PREVIEW, ask)),
    commit: fn(async () => CHANGE_COMMITTED_BATCH),
    revert: fn(async () => CHANGE_REVERTED_BATCH),
    discard: fn(async () => DISCARDED_BATCH),
  },
};

export const SetUpAnswers: Story = {
  tags: ["visual"],
  args: JOINED_ARGS,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByTestId("import-net-worth").textContent).toContain("9,530");
  },
};

export const Joined: Story = {
  tags: ["visual"],
  args: JOINED_ARGS,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByTestId("import-next-step"));
    await expect(canvas.getByTestId("import-commit")).toBeEnabled();
  },
};
