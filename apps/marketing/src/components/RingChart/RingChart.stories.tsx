import { css } from "@repo/ui/styled-system/css";
import type { Meta, StoryObj } from "@storybook/react";
import { expect, within } from "storybook/test";
import { EXAMPLE_GOING_OUT } from "../../utils/areaChartsExample";
import { RingChart } from "./RingChart";

const meta: Meta<typeof RingChart> = {
  title: "3. Patterns/Marketing/RingChart",
  component: RingChart,
  parameters: { layout: "padded" },
  decorators: [
    (Story) => (
      <div className={css({ maxWidth: "480px" })}>
        <Story />
      </div>
    ),
  ],
  args: { parts: EXAMPLE_GOING_OUT, per: "a month", totalName: "Costs" },
};

export default meta;
type Story = StoryObj<typeof RingChart>;

const assertContent: Story["play"] = async ({ canvasElement }) => {
  await expect(within(canvasElement).getByText("£1,820")).toBeVisible();
};

export const Light: Story = { globals: { theme: "light" }, play: assertContent };

export const Dark: Story = {
  globals: { theme: "dark" },
  parameters: { backgrounds: { default: "dark" } },
  play: assertContent,
};
