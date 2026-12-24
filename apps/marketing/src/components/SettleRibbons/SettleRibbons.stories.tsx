import { css } from "@repo/ui/styled-system/css";
import type { Meta, StoryObj } from "@storybook/react";
import { expect, within } from "storybook/test";
import { EXAMPLE_TRIP } from "../../utils/groupExpensesExample";
import { SettleRibbons } from "./SettleRibbons";

const meta: Meta<typeof SettleRibbons> = {
  title: "3. Patterns/Marketing/SettleRibbons",
  component: SettleRibbons,
  parameters: { layout: "padded" },
  decorators: [
    (Story) => (
      <div className={css({ maxWidth: "480px" })}>
        <Story />
      </div>
    ),
  ],
  args: { payments: EXAMPLE_TRIP.payments },
};

export default meta;
type Story = StoryObj<typeof SettleRibbons>;

const assertContent: Story["play"] = async ({ canvasElement }) => {
  const canvas = within(canvasElement);
  await expect(
    canvas.getByText("Chloe pays Asha £130.00. Ben pays Asha £70.00."),
  ).toBeInTheDocument();
  await expect(canvasElement.querySelectorAll("[data-ribbon]")).toHaveLength(2);
};

export const Light: Story = { globals: { theme: "light" }, play: assertContent };

export const Dark: Story = {
  globals: { theme: "dark" },
  parameters: { backgrounds: { default: "dark" } },
  play: assertContent,
};
