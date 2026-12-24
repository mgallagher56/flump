import { initialChangeSelection, toggleAll } from "@flump/finance-engine/imports";
import {
  ACCOUNT_CHANGE_ROWS,
  BUSINESS_DETAILS_ROW,
  CHANGE_ROWS,
  FIRST_LOAD_ROWS,
  INVOICE_ENTRY_SWAP,
  INVOICE_NOTES_WITH_IBAN,
  INVOICE_WITH_OWN_NUMBER,
  PLAN_AND_PROFILE_CHANGE_ROWS,
} from "@flump/finance-engine/imports-fixtures";
import type { Meta, StoryObj } from "@storybook/react";
import { useState } from "react";
import { expect, fn, userEvent, within } from "storybook/test";
import { ChangeReviewTable } from "./ChangeReviewTable";
import type { ChangeReviewTableProps } from "./ChangeReviewTable";

const Stateful = (props: ChangeReviewTableProps) => {
  const [ticked, setTicked] = useState<Set<string>>(new Set(props.ticked));
  return (
    <ChangeReviewTable
      {...props}
      onToggleAll={(rows, checked) => {
        props.onToggleAll(rows, checked);
        setTicked((prev) => toggleAll(props.changes, prev, rows, checked));
      }}
      onToggle={(ref, checked) => {
        props.onToggle(ref, checked);
        setTicked((prev) => {
          const next = new Set(prev);
          if (checked) {
            next.add(ref);
          } else {
            next.delete(ref);
          }
          return next;
        });
      }}
      ticked={ticked}
    />
  );
};

const meta: Meta<typeof ChangeReviewTable> = {
  title: "3. Patterns/Imports/ChangeReviewTable",
  component: ChangeReviewTable,
  render: (args) => <Stateful {...args} />,
  args: {
    changes: CHANGE_ROWS,
    ticked: initialChangeSelection(CHANGE_ROWS),
    onToggle: fn(),
    onToggleAll: fn(),
  },
};

export default meta;
type Story = StoryObj<typeof ChangeReviewTable>;

export const Review: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const duplicate = canvas.getByTestId<HTMLInputElement>("change-tick-c2");
    await expect(duplicate.checked).toBe(false);
    await userEvent.click(duplicate);
    await expect(duplicate.checked).toBe(true);
    const conflict = canvas.getByTestId<HTMLInputElement>("change-tick-c4");
    await expect(conflict.disabled).toBe(true);
  },
};

export const ChangedSinceOpened: Story = {
  args: { changed: new Set(["c3"]) },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText("Changed since you opened this page")).toBeDefined();
  },
};

/**
 * A first load by an AI assistant: plain new records summarised with their total and dates, every
 * row one press away; a repeating record, a possible duplicate and a draft invoice on their own.
 */
export const FirstLoad: Story = {
  tags: ["visual"],
  args: { changes: FIRST_LOAD_ROWS, ticked: initialChangeSelection(FIRST_LOAD_ROWS) },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("button", { name: /^Show all 4 in Rental property/ }));
    await userEvent.click(canvas.getByTestId("change-tick-t2"));
    await expect(canvas.getByText("3 of 4")).toBeVisible();
    await expect(
      canvas.getByRole<HTMLInputElement>("checkbox", { name: "Tick everything" }).indeterminate,
    ).toBe(true);
  },
};

/** A draft invoice edit that swaps an entry at the same count: the entries row shows the swap. */
export const InvoiceEntrySwap: Story = {
  args: { changes: [INVOICE_ENTRY_SWAP], ticked: new Set(["i3"]) },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText(/3 February 2026: Build the API/)).toBeDefined();
  },
};

/** A past invoice that keeps the number it was sent with: the note says so. */
export const DraftWithItsOwnNumber: Story = {
  args: { changes: [INVOICE_WITH_OWN_NUMBER], ticked: new Set(["i5"]) },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText(/keeps its own number, STUDIO-17/)).toBeDefined();
  },
};

/** A draft whose totals use a work log change in the list: both rows say how they go together. */
export const DraftUsesWorkLogChange: Story = {
  args: {
    changes: [{ ...INVOICE_ENTRY_SWAP, requires: ["c3"] }, ...CHANGE_ROWS],
    ticked: new Set(["i3", "c3"]),
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(
      within(canvas.getByTestId("change-row-c3")).getByText(
        "A draft invoice in this list uses this change, so unticking it also unticks the draft.",
      ),
    ).toBeDefined();
    await expect(
      within(canvas.getByTestId("change-row-i3")).getByText(/saved only with that change/),
    ).toBeDefined();
  },
};

/** Account, balance and goal edits together: one table for each kind. */
export const AccountBalanceAndGoalChanges: Story = {
  tags: ["visual"],
  args: {
    changes: ACCOUNT_CHANGE_ROWS,
    ticked: initialChangeSelection(ACCOUNT_CHANGE_ROWS),
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole("heading", { name: "Accounts" })).toBeDefined();
    await expect(canvas.getByRole("heading", { name: "Month-end balances" })).toBeDefined();
    await expect(canvas.getByRole("heading", { name: "Savings goals" })).toBeDefined();
    await expect(canvas.getByText("Month-end balance (from your bank)")).toBeDefined();
  },
};

/**
 * A retirement plan edit and a profile edit: named as the plan form, onboarding and Settings name
 * each field and choice, with "None" for a plan list left empty.
 */
export const RetirementPlanAndProfileChanges: Story = {
  tags: ["visual"],
  args: {
    changes: PLAN_AND_PROFILE_CHANGE_ROWS,
    ticked: initialChangeSelection(PLAN_AND_PROFILE_CHANGE_ROWS),
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(
      canvas.getAllByRole("heading", { name: "Retirement plan" }).length,
    ).toBeGreaterThan(0);
    await expect(canvas.getAllByRole("heading", { name: "Your details" }).length).toBeGreaterThan(
      0,
    );
    await expect(canvas.getByText(/^Budget lines that stop in retirement:/)).toBeDefined();
    await expect(canvas.getByText(/^Accounts that do not count towards retirement:/)).toBeDefined();
    await expect(canvas.getByText(/Paying a mortgage/)).toBeDefined();
    // The profile's mortgage type is never staged: the mortgage account holds the repayment type.
    await expect(canvas.queryByText(/Repayment type/)).toBeNull();
    // A rate reads as saved, to 4 places, so a small change never shows as no change.
    await expect(canvas.getByText(/4\.5625/)).toBeDefined();
    await expect(canvas.getByText(/£1,200\.00/)).toBeDefined();
    await expect(canvas.getAllByText(/None/).length).toBeGreaterThan(0);
  },
};

const BUSINESS_ROWS = [BUSINESS_DETAILS_ROW, INVOICE_NOTES_WITH_IBAN];

/**
 * A change to the business details (owner decision, 11 December 2026): it starts unticked with a
 * note that saving it needs a warning confirmed. Its address and a draft's notes look like bank
 * details, so both carry the note to check payment details.
 */
export const BusinessDetailsChange: Story = {
  tags: ["visual"],
  args: {
    changes: BUSINESS_ROWS,
    ticked: initialChangeSelection(BUSINESS_ROWS),
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByTestId<HTMLInputElement>("change-tick-s1").checked).toBe(false);
    await expect(canvas.getByTestId<HTMLInputElement>("change-tick-i9").checked).toBe(true);
    await expect(canvas.getByText(/business details on every invoice/)).toBeDefined();
    await expect(canvas.getAllByText(/looks like it has bank details in it/)).toHaveLength(2);
  },
};
