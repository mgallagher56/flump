import { INITIAL_CHOICES } from "@flump/finance-engine/imports";
import { PREVIEW } from "@flump/finance-engine/imports-fixtures";
import type { Meta, StoryObj } from "@storybook/react";
import { expect, fn, within } from "storybook/test";
import { FlaggedBalances } from "./FlaggedBalances";

const meta: Meta<typeof FlaggedBalances> = {
  title: "3. Patterns/Imports/FlaggedBalances",
  tags: ["visual"],
  component: FlaggedBalances,
  args: {
    accounts: PREVIEW.accounts,
    rows: PREVIEW.rows.map((r) => ({ ...r, needsTick: r.status === "overwrite" })),
    choices: INITIAL_CHOICES,
    onChoices: fn(),
  },
};

export default meta;
type Story = StoryObj<typeof FlaggedBalances>;

export const Several: Story = {
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getByTestId("import-tick-flagged")).not.toBeChecked();
  },
};

export const OneTicked: Story = {
  args: {
    rows: PREVIEW.rows,
    choices: { ...INITIAL_CHOICES, replace: new Set(["saver:2026-09"]) },
  },
};
