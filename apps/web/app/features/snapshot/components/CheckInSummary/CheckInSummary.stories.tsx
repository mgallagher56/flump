import type { Meta, StoryObj } from "@storybook/react";
import { expect, fn, userEvent, within } from "storybook/test";
import { CheckInSummary } from "./CheckInSummary";

const meta: Meta<typeof CheckInSummary> = {
  title: "3. Patterns/Snapshot/CheckInSummary",
  component: CheckInSummary,
  parameters: { layout: "padded" },
  args: {
    month: "2026-11",
    onDone: fn(),
    onChangeBalance: fn(),
    summary: {
      changed: [
        {
          accountId: "a",
          name: "Everyday account",
          value: 3412.5,
          previous: 3360,
          calculated: false,
        },
        {
          accountId: "b",
          name: "Residential mortgage",
          value: 185_999.56,
          previous: 186_550,
          calculated: true,
        },
      ],
      netWorth: 231_400,
      change: 1250,
      previousMonth: "2026-10",
      debtsChange: -320,
      accountsAdded: 1,
    },
  },
};

export default meta;
type Story = StoryObj<typeof CheckInSummary>;

export const Saved: Story = {
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText("£3,360 to £3,413")).toBeDefined();
    await expect(canvas.getByText("£231,400")).toBeDefined();
    await expect(canvas.getByText("Up £1,250 on October 2026.")).toBeDefined();
    await userEvent.click(canvas.getByRole("button", { name: "Done" }));
    await expect(args.onDone).toHaveBeenCalled();
  },
};

export const SavedDark: Story = { ...Saved, globals: { theme: "dark" } };

export const NothingChanged: Story = {
  args: {
    summary: { changed: [], netWorth: 231_400, change: 0, previousMonth: "2026-10" },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.queryByRole("heading", { name: "What changed" })).toBeNull();
    await expect(canvas.getByText("The same as October 2026.")).toBeDefined();
  },
};

export const NothingChangedDark: Story = { ...NothingChanged, globals: { theme: "dark" } };

export const ForcedColours: Story = {
  ...Saved,
  parameters: { chromatic: { forcedColors: "active" } },
};
