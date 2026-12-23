import type { Meta, StoryObj } from "@storybook/react";
import { expect, within } from "storybook/test";
import { ConvertedFrom } from "./ConvertedFrom";

const meta: Meta<typeof ConvertedFrom> = {
  title: "3. Patterns/Household/ConvertedFrom",
  component: ConvertedFrom,
  parameters: { layout: "padded" },
  args: { original: { amount: 1000, currency: "EUR" }, fractionDigits: 2 },
};

export default meta;
type Story = StoryObj<typeof ConvertedFrom>;

export const Default: Story = {
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getByText("€1,000.00")).toBeInTheDocument();
  },
};

export const Owed: Story = { args: { original: { amount: -250, currency: "EUR" } } };

export const Dark: Story = { globals: { theme: "dark" } };
