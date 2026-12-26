import { css } from "@repo/ui/styled-system/css";
import type { Meta, StoryObj } from "@storybook/react";
import { expect, within } from "storybook/test";
import { EXAMPLE_TAX_BARS } from "../../utils/moreDetailExample";
import {
  EXAMPLE_HOURS,
  EXAMPLE_POT_BARS,
  EXAMPLE_TAX_POT,
  hoursInWords,
} from "../../utils/selfEmployedExample";
import { BarChart } from "./BarChart";

const meta: Meta<typeof BarChart> = {
  title: "3. Patterns/Marketing/BarChart",
  component: BarChart,
  parameters: { layout: "padded" },
  decorators: [
    (Story) => (
      <div className={css({ maxWidth: "480px" })}>
        <Story />
      </div>
    ),
  ],
  args: { label: "Hours in a week", bars: EXAMPLE_HOURS, format: hoursInWords },
};

export default meta;
type Story = StoryObj<typeof BarChart>;

const assertContent: Story["play"] = async ({ canvasElement }) => {
  const canvas = within(canvasElement);
  await expect(
    canvas.getByRole("img", { name: "Hours in a week: Mon 6h, Tue 4h, Wed 0h, Thu 7h, Fri 3h" }),
  ).toBeVisible();
};

export const Light: Story = { globals: { theme: "light" }, play: assertContent };

export const Dark: Story = {
  globals: { theme: "dark" },
  parameters: { backgrounds: { default: "dark" } },
  play: assertContent,
};

/** A long run: one bar for now, estimates after it, and the line they reach. */
export const Target: Story = {
  args: {
    label: "Tax pot",
    bars: EXAMPLE_POT_BARS,
    format: undefined,
    names: "ends",
    tone: "sage",
    target: { value: EXAMPLE_TAX_POT.bill, label: "Estimated bill: £3,492" },
  },
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getByText("Estimated bill: £3,492")).toBeVisible();
    await expect(canvasElement.querySelectorAll("[data-bar]")).toHaveLength(14);
  },
};

export const Stacked: Story = {
  args: { label: "Income by tax year", bars: EXAMPLE_TAX_BARS, format: undefined },
  play: async ({ canvasElement }) => {
    await expect(
      within(canvasElement).getByRole("img", {
        name: /^Income by tax year: 2024\/25 £22,000 \(costs/,
      }),
    ).toBeVisible();
    await expect(canvasElement.querySelectorAll("[data-part]")).toHaveLength(9);
  },
};
