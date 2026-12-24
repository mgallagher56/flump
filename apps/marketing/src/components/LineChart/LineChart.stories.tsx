import { css } from "@repo/ui/styled-system/css";
import type { Meta, StoryObj } from "@storybook/react";
import { expect, within } from "storybook/test";
import { EXAMPLE_YEAR } from "../../utils/areaChartsExample";
import { LineChart } from "./LineChart";

const meta: Meta<typeof LineChart> = {
  title: "3. Patterns/Marketing/LineChart",
  component: LineChart,
  parameters: { layout: "padded" },
  decorators: [
    (Story) => (
      <div className={css({ maxWidth: "480px" })}>
        <Story />
      </div>
    ),
  ],
  args: {
    label: "Net worth in 2026",
    lines: [{ id: "year", points: EXAMPLE_YEAR.points, tone: "teal" }],
    min: 35_500,
    max: 40_800,
    ticks: ["Jan", "Dec"],
  },
};

export default meta;
type Story = StoryObj<typeof LineChart>;

const assertContent: Story["play"] = async ({ canvasElement }) => {
  await expect(within(canvasElement).getByRole("img", { name: "Net worth in 2026" })).toBeVisible();
};

export const Light: Story = { globals: { theme: "light" }, play: assertContent };

export const Dark: Story = {
  globals: { theme: "dark" },
  parameters: { backgrounds: { default: "dark" } },
  play: assertContent,
};
