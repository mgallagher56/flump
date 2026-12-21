import type { Meta, StoryObj } from "@storybook/react";
import { expect, fn, userEvent, within } from "storybook/test";
import { RatePeriodsDialog } from "./RatePeriodsDialog";

const meta: Meta<typeof RatePeriodsDialog> = {
  title: "3. Patterns/Tax/RatePeriodsDialog",
  component: RatePeriodsDialog,
  parameters: { layout: "padded" },
  args: {
    open: true,
    onOpenChange: fn(),
    onSave: fn(),
    accountName: "Flat 2 mortgage",
    accountRatePct: 5.1,
    taxYear: "2026/27",
    saved: [
      { startDate: "2024-05-01", endDate: "2026-09-30", ratePct: 2.19 },
      { startDate: "2026-10-01", endDate: "2028-09-30", ratePct: 4.49 },
    ],
  },
};

export default meta;
type Story = StoryObj<typeof RatePeriodsDialog>;

// The dialog renders in a portal, so its content is found from the document body.
const play: Story["play"] = async ({ args }) => {
  const body = within(document.body);
  await expect(body.getByText(/this mortgage's 5\.1% rate/)).toBeTruthy();
  await userEvent.click(body.getByRole("button", { name: "Save rate dates" }));
  await expect(args.onSave).toHaveBeenCalledWith([
    { startDate: "2024-05-01", endDate: "2026-09-30", ratePct: 2.19 },
    { startDate: "2026-10-01", endDate: "2028-09-30", ratePct: 4.49 },
  ]);
};

export const Light: Story = { globals: { theme: "light" }, play };

export const Dark: Story = { globals: { theme: "dark" }, play };

/** Nothing saved yet: one blank row to fill in. */
export const Empty: Story = {
  args: { saved: [], accountRatePct: null },
  play: async () => {
    const body = within(document.body);
    await expect(body.getByText(/cover every day from 1 April 2026 to 31 March 2027/)).toBeTruthy();
    await expect(body.getAllByRole("listitem")).toHaveLength(1);
  },
};

/** Two rates that share a day are refused before anything is sent. */
export const Overlap: Story = {
  args: {
    saved: [
      { startDate: "2026-01-01", endDate: "2026-06-30", ratePct: 3 },
      { startDate: "2026-06-30", endDate: "2026-12-31", ratePct: 4 },
    ],
  },
  play: async ({ args }) => {
    const body = within(document.body);
    await userEvent.click(body.getByRole("button", { name: "Save rate dates" }));
    await expect(body.getByRole("alert").textContent).toContain("cannot cover the same day");
    await expect(args.onSave).not.toHaveBeenCalled();
  },
};
