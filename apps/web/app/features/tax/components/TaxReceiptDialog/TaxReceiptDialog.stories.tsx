import type { Meta, StoryObj } from "@storybook/react";
import { expect, fn, waitFor, within } from "storybook/test";
import { taxRecordsFixture } from "../../__fixtures__/taxRecords";
import { TaxReceiptDialog } from "./TaxReceiptDialog";

/** A stored PDF receipt that was copied from Google Drive (sample id). */
const fromDrive = { ...taxRecordsFixture[3], receiptDriveFileId: "sample-drive-file-id" };

const meta: Meta<typeof TaxReceiptDialog> = {
  title: "3. Patterns/Tax/TaxReceiptDialog",
  component: TaxReceiptDialog,
  parameters: { layout: "fullscreen" },
  args: { record: fromDrive, onClose: fn() },
};
export default meta;
type Story = StoryObj<typeof TaxReceiptDialog>;

const play: Story["play"] = async () => {
  const scope = within(within(document.body).getByRole("dialog"));
  // The dialog fades in, so wait for it to be shown before checking what is visible.
  await waitFor(() => expect(scope.getByRole("link", { name: "Download PDF" })).toBeVisible());
  const drive = scope.getByRole("link", { name: "Open in Google Drive (opens in a new tab)" });
  await expect(drive.getAttribute("href")).toBe(
    "https://drive.google.com/file/d/sample-drive-file-id/view",
  );
};

export const FromGoogleDrive: Story = { globals: { theme: "light" }, play };

export const FromGoogleDriveDark: Story = { globals: { theme: "dark" }, play };
