import { css } from "@repo/ui/styled-system/css";
import type { Meta, StoryObj } from "@storybook/react";
import { expect, within } from "storybook/test";
import { AccountTiles } from "./AccountTiles";

const meta: Meta<typeof AccountTiles> = {
  title: "3. Patterns/Marketing/AccountTiles",
  component: AccountTiles,
  parameters: { layout: "padded" },
  decorators: [
    (Story) => (
      <div className={css({ maxWidth: "640px" })}>
        <Story />
      </div>
    ),
  ],
  args: {
    // The mortgage sample household (packages/finance-engine/src/sample-households/homeowner.ts):
    // 5,000 + 21,000 + 175,000 - 155,000 - 1,200 - 4,800 = 40,000.
    tiles: [
      { id: "cash", name: "Cash and savings", amount: 5000, owed: false },
      { id: "pension", name: "Pension", amount: 21_000, owed: false },
      { id: "home", name: "Home (your estimate)", amount: 175_000, owed: false },
      { id: "mortgage", name: "Mortgage", amount: 155_000, owed: true },
      { id: "card", name: "Credit card", amount: 1200, owed: true },
      { id: "loan", name: "Personal loan", amount: 4800, owed: true },
    ],
    netWorth: 40_000,
  },
};

export default meta;
type Story = StoryObj<typeof AccountTiles>;

const assertTiles: Story["play"] = async ({ canvasElement }) => {
  const canvas = within(canvasElement);
  await expect(canvas.getAllByRole("listitem")).toHaveLength(6);
  await expect(canvas.getByRole("list", { name: "What you have" })).toBeVisible();
  await expect(canvas.getByRole("list", { name: "What you owe" })).toBeVisible();
  await expect(canvas.getByText("Example")).toBeVisible();
};

export const Light: Story = { globals: { theme: "light" }, play: assertTiles };

export const Dark: Story = {
  globals: { theme: "dark" },
  parameters: { backgrounds: { default: "dark" } },
  play: assertTiles,
};
