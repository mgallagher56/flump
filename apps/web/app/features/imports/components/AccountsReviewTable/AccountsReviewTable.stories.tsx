import { initialAccountMap, INITIAL_CHOICES } from "@flump/finance-engine/imports";
import { EXISTING_ACCOUNTS, PREVIEW } from "@flump/finance-engine/imports-fixtures";
import type { Meta, StoryObj } from "@storybook/react";
import { expect, fn, userEvent, within } from "storybook/test";
import { AccountsReviewTable } from "./AccountsReviewTable";

const meta: Meta<typeof AccountsReviewTable> = {
  title: "3. Patterns/Imports/AccountsReviewTable",
  tags: ["visual"],
  component: AccountsReviewTable,
  args: {
    preview: PREVIEW,
    existing: EXISTING_ACCOUNTS,
    map: initialAccountMap(PREVIEW.accounts),
    choices: INITIAL_CHOICES,
    onMatch: fn(),
    onChoices: fn(),
  },
};

export default meta;
type Story = StoryObj<typeof AccountsReviewTable>;

export const OneRowAnAccount: Story = {};

export const MonthsOpen: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByTestId("import-show-saver"));
    await expect(canvas.getByTestId("import-month-saver:2026-09")).toBeVisible();
  },
};

/** An account left out keeps its row, so it can be ticked again. */
export const AccountLeftOut: Story = {
  args: { choices: { ...INITIAL_CHOICES, leftAccounts: new Set(["isa"]) } },
};
