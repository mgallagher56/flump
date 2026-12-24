import { DEFAULT_NET_WORTH_BASIS } from "@flump/finance-engine";
import type { Meta, StoryObj } from "@storybook/react";
import { expect, fn, userEvent, within } from "storybook/test";
import {
  CHECK_IN_ACCOUNTS,
  CHECK_IN_DETAILS,
  EXAMPLE_ACCOUNTS,
  exampleDetails,
  TWO_MONTHS,
} from "../../fixtures";
import { CheckInSheet } from "./CheckInSheet";

const meta: Meta<typeof CheckInSheet> = {
  title: "3. Patterns/Snapshot/CheckInSheet",
  component: CheckInSheet,
  parameters: { layout: "fullscreen" },
  args: {
    open: true,
    onOpenChange: fn(),
    onSave: fn(async () => true),
    accounts: CHECK_IN_ACCOUNTS,
    accountDetails: CHECK_IN_DETAILS,
    currentMonth: "2026-11",
    mode: "checkIn",
    basis: DEFAULT_NET_WORTH_BASIS,
  },
};

export default meta;
type Story = StoryObj<typeof CheckInSheet>;

export const MonthlyCheckIn: Story = {
  play: async ({ args }) => {
    const body = within(document.body);
    const field = await body.findByRole("textbox", { name: /New balance.*Everyday account/ });
    await userEvent.type(field, "3412.50{Enter}");
    await expect(args.onSave).toHaveBeenCalledWith(
      expect.objectContaining({ month: "2026-11", quiet: true }),
    );
    await expect(await body.findByText("Updated £3,412.50")).toBeDefined();
  },
};

export const MonthlyCheckInDark: Story = { ...MonthlyCheckIn, globals: { theme: "dark" } };

export const CompleteCheckIn: Story = {
  play: async ({ args }) => {
    const body = within(document.body);
    const buttons = await body.findAllByRole("button", { name: /^(No change|Keep this figure)$/ });
    for (const button of buttons) {
      await userEvent.click(button);
    }
    await expect(
      await body.findByRole("heading", { name: "November is checked in." }),
    ).toBeDefined();
    await expect(args.onSave).toHaveBeenCalledTimes(buttons.length);
  },
};

export const CompleteCheckInDark: Story = { ...CompleteCheckIn, globals: { theme: "dark" } };

/**
 * The one-press keep (E38 S1, owner approved 20 November 2026): every balance that can repeat its
 * saved figure is kept in one save; a calculated figure stays for its own answer.
 */
export const KeepTheRest: Story = {
  play: async ({ args }) => {
    const body = within(document.body);
    await userEvent.click(
      await body.findByRole("button", { name: /^Keep (all|the other) \d+ balances as they are$/ }),
    );
    await expect(await body.findByText(/balances kept as they are\./)).toBeDefined();
    await expect(args.onSave).toHaveBeenCalledTimes(1);
  },
};

export const KeepTheRestDark: Story = { ...KeepTheRest, globals: { theme: "dark" } };

/** Every account already recorded this month: the short summary in a dialog from md. */
export const AlreadyRecorded: Story = {
  args: {
    accountDetails: [
      ...CHECK_IN_DETAILS,
      ...CHECK_IN_ACCOUNTS.map((a) => ({
        accountId: a.id,
        year: 2026,
        month: 11,
        value: a.balance,
      })),
    ],
    // The summary opens only for a finished check-in (snapshot_checkins), not on rows alone.
    checkedIn: true,
  },
  play: async () => {
    const body = within(document.body);
    await expect(
      await body.findByRole("heading", { name: "November is checked in." }),
    ).toBeDefined();
  },
};

export const AlreadyRecordedDark: Story = { ...AlreadyRecorded, globals: { theme: "dark" } };

export const AddEarlierMonth: Story = {
  args: {
    mode: "backfill",
    accounts: EXAMPLE_ACCOUNTS,
    accountDetails: exampleDetails(TWO_MONTHS),
  },
  play: async () => {
    const body = within(document.body);
    await expect((await body.findAllByRole("combobox", { name: "Year" }))[0]).toBeDefined();
  },
};

export const AddEarlierMonthDark: Story = { ...AddEarlierMonth, globals: { theme: "dark" } };

/** A month that already has balances: the note under the pickers says so. */
export const AddEarlierMonthRecorded: Story = {
  args: AddEarlierMonth.args,
  play: async () => {
    const body = within(document.body);
    // September and October are recorded, so the sheet opens on August.
    const month = (await body.findAllByRole("combobox", { name: "Month" }))[0] as HTMLSelectElement;
    await expect(month.value).toBe("08");
    await userEvent.selectOptions(month, "10");
    await expect(
      await body.findByText("October 2026 already has balances. Saving replaces the ones shown."),
    ).toBeDefined();
  },
};

/** After a save the sheet stays open on the month before, says so, and Cancel reads Done. */
export const AddEarlierMonthSaved: Story = {
  args: AddEarlierMonth.args,
  play: async () => {
    const body = within(document.body);
    const month = await body.findByRole("combobox", { name: "Month" });
    await userEvent.selectOptions(month, "10");
    await userEvent.click(await body.findByRole("button", { name: "Save balances" }));
    await expect(await body.findByText(/^Balances saved for October 2026/)).toBeDefined();
    await expect(await body.findByRole("button", { name: "Done" })).toBeDefined();
  },
};

export const AddEarlierMonthSavedDark: Story = {
  ...AddEarlierMonthSaved,
  globals: { theme: "dark" },
};

export const AddEarlierMonthRecordedDark: Story = {
  ...AddEarlierMonthRecorded,
  globals: { theme: "dark" },
};
