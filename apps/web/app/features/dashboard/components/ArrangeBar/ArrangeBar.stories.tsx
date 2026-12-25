import type { Meta, StoryObj } from "@storybook/react";
import { fn } from "storybook/test";
import { ArrangeBar } from "./ArrangeBar";

const meta: Meta<typeof ArrangeBar> = {
  title: "3. Patterns/Dashboard/ArrangeBar",
  component: ArrangeBar,
  parameters: { layout: "padded" },
  args: { canReset: false, onAdd: fn(), onReset: fn(), onDone: fn() },
};

export default meta;
type Story = StoryObj<typeof ArrangeBar>;

export const Default: Story = {};

/** The order was changed, so the default one can be put back. */
export const OrderChanged: Story = { args: { canReset: true } };
