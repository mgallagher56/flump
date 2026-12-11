import type { Meta, StoryObj } from "@storybook/react";
import { useState } from "react";
import { expect, fn, userEvent, within } from "storybook/test";
import { CHANGE_ROWS, INVOICE_ENTRY_SWAP } from "../../fixtures";
import { initialChangeSelection } from "../../importModel";
import { ChangeReviewTable } from "./ChangeReviewTable";
import type { ChangeReviewTableProps } from "./ChangeReviewTable";

const Stateful = (props: ChangeReviewTableProps) => {
  const [ticked, setTicked] = useState<Set<string>>(new Set(props.ticked));
  return (
    <ChangeReviewTable
      {...props}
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

/** A draft invoice edit that swaps an entry at the same count: the entries row shows the swap. */
export const InvoiceEntrySwap: Story = {
  args: { changes: [INVOICE_ENTRY_SWAP], ticked: new Set(["i3"]) },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText(/3 February 2026: Build the API/)).toBeDefined();
  },
};
