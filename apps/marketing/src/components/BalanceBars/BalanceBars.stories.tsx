import { css } from "@repo/ui/styled-system/css";
import type { Meta, StoryObj } from "@storybook/react";
import { expect, within } from "storybook/test";
import { EXAMPLE_TRIP } from "../../utils/groupExpensesExample";
import { BalanceBars } from "./BalanceBars";

const meta: Meta<typeof BalanceBars> = {
  title: "3. Patterns/Marketing/BalanceBars",
  component: BalanceBars,
  parameters: { layout: "padded" },
  decorators: [
    (Story) => (
      <div className={css({ maxWidth: "480px" })}>
        <Story />
      </div>
    ),
  ],
  args: { label: "Who owes what", balances: EXAMPLE_TRIP.balances },
};

export default meta;
type Story = StoryObj<typeof BalanceBars>;

const assertContent: Story["play"] = async ({ canvasElement }) => {
  const canvas = within(canvasElement);
  const rows = within(canvas.getByRole("list", { name: "Who owes what" })).getAllByRole("listitem");
  await expect(rows).toHaveLength(3);
  await expect(rows[0]).toHaveTextContent("Asha is owed £200.00");
};

export const Light: Story = { globals: { theme: "light" }, play: assertContent };

export const Dark: Story = {
  globals: { theme: "dark" },
  parameters: { backgrounds: { default: "dark" } },
  play: assertContent,
};
