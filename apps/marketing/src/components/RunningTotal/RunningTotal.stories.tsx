import { css } from "@repo/ui/styled-system/css";
import type { Meta, StoryObj } from "@storybook/react";
import { expect, within } from "storybook/test";
import { EXAMPLE_TAX_YEAR } from "../../utils/selfEmployedExample";
import { RunningTotal } from "./RunningTotal";

const meta: Meta<typeof RunningTotal> = {
  title: "3. Patterns/Marketing/RunningTotal",
  component: RunningTotal,
  parameters: { layout: "padded" },
  decorators: [
    (Story) => (
      <div className={css({ maxWidth: "480px" })}>
        <Story />
      </div>
    ),
  ],
  args: {
    label: "From income to what is left",
    start: { name: "Income", amount: EXAMPLE_TAX_YEAR.income, tone: "sky" },
    takenOff: EXAMPLE_TAX_YEAR.takenOff,
    left: { name: "Left", tone: "teal" },
  },
};

export default meta;
type Story = StoryObj<typeof RunningTotal>;

const assertContent: Story["play"] = async ({ canvasElement }) => {
  const canvas = within(canvasElement);
  await expect(canvas.getByText("£22,508.20")).toBeVisible();
};

export const Light: Story = { globals: { theme: "light" }, play: assertContent };

export const Dark: Story = {
  globals: { theme: "dark" },
  parameters: { backgrounds: { default: "dark" } },
  play: assertContent,
};
