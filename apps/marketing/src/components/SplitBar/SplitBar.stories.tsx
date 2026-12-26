import { css } from "@repo/ui/styled-system/css";
import type { Meta, StoryObj } from "@storybook/react";
import { expect, within } from "storybook/test";
import { EXAMPLE_SPLITS } from "../../utils/groupExpensesExample";
import { EXAMPLE_JOINT, EXAMPLE_RETIREMENT } from "../../utils/moreDetailExample";
import { formatGbp } from "../../utils/pounds";
import { SplitBar } from "./SplitBar";

const meta: Meta<typeof SplitBar> = {
  title: "3. Patterns/Marketing/SplitBar",
  component: SplitBar,
  parameters: { layout: "padded" },
  decorators: [
    (Story) => (
      <div className={css({ maxWidth: "480px" })}>
        <Story />
      </div>
    ),
  ],
  args: { label: "Groceries", parts: EXAMPLE_SPLITS[2]?.parts ?? [], list: true },
};

export default meta;
type Story = StoryObj<typeof SplitBar>;

const assertContent: Story["play"] = async ({ canvasElement }) => {
  const canvas = within(canvasElement);
  await expect(canvas.getByText("Chloe")).toBeVisible();
  await expect(canvasElement.querySelectorAll("[data-split-part]")).toHaveLength(3);
};

export const Light: Story = { globals: { theme: "light" }, play: assertContent };

export const Dark: Story = {
  globals: { theme: "dark" },
  parameters: { backgrounds: { default: "dark" } },
  play: assertContent,
};

/** With no list under it, the bar itself carries every name and amount for a screen reader. */
export const BarOnly: Story = {
  args: { list: false },
  play: async ({ canvasElement }) => {
    await expect(
      within(canvasElement).getByRole("img", {
        name: "Groceries: Asha £20.00, Ben £16.50, Chloe £11.50",
      }),
    ).toBeVisible();
  },
};

export const ShortOfTarget: Story = {
  args: {
    label: "Yearly income",
    parts: EXAMPLE_RETIREMENT.parts,
    of: { name: "Target", amount: EXAMPLE_RETIREMENT.target },
    format: formatGbp,
    list: false,
    grow: true,
  },
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getByRole("img", { name: /Target £26,000$/ })).toBeVisible();
  },
};

export const FaintPart: Story = {
  args: { label: "Joint savings", parts: EXAMPLE_JOINT.parts, format: formatGbp, list: false },
  play: async ({ canvasElement }) => {
    await expect(
      within(canvasElement).getByRole("img", {
        name: "Joint savings: Your share £4,000, Other person £4,000",
      }),
    ).toBeVisible();
  },
};
