import { css } from "@repo/ui/styled-system/css";
import type { Meta, StoryObj } from "@storybook/react";
import { expect, within } from "storybook/test";
import { EXAMPLE_COMPANY } from "../../utils/selfEmployedExample";
import { AmountBars } from "./AmountBars";

const meta: Meta<typeof AmountBars> = {
  title: "3. Patterns/Marketing/AmountBars",
  component: AmountBars,
  parameters: { layout: "padded" },
  decorators: [
    (Story) => (
      <div className={css({ maxWidth: "480px" })}>
        <Story />
      </div>
    ),
  ],
  args: { label: "Regular costs a month", bars: EXAMPLE_COMPANY.costs },
};

export default meta;
type Story = StoryObj<typeof AmountBars>;

const assertContent: Story["play"] = async ({ canvasElement }) => {
  const canvas = within(canvasElement);
  const list = canvas.getByRole("list", { name: "Regular costs a month" });
  await expect(within(list).getAllByRole("listitem")).toHaveLength(3);
};

export const Light: Story = { globals: { theme: "light" }, play: assertContent };

export const Dark: Story = {
  globals: { theme: "dark" },
  parameters: { backgrounds: { default: "dark" } },
  play: assertContent,
};
