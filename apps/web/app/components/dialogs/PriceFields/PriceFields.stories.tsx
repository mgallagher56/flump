import type { Meta, StoryObj } from "@storybook/react";
import type { FC } from "react";
import { expect, within } from "storybook/test";
import { PriceFields } from "./PriceFields";
import { usePrice } from "./usePrice";
import type { PriceOptions } from "./usePrice";

const Demo: FC<PriceOptions> = (options) => (
  <PriceFields
    chargedHint="The figure on the bank statement."
    idPrefix="price"
    price={usePrice(options)}
    shown={(line) => line}
  />
);

const meta: Meta<typeof Demo> = {
  title: "3. Patterns/Dialogs/PriceFields",
  component: Demo,
  args: { ownCurrency: "GBP", saved: { amount: 12.5 } },
};

export default meta;
type Story = StoryObj<typeof Demo>;

export const Default: Story = {};

export const ByRate: Story = {
  args: { saved: { amount: 75, original: { amount: 99, currency: "USD", rate: 1.32 } } },
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getByText("That is £75.00.")).toBeInTheDocument();
  },
};

export const WhatTheBankCharged: Story = {
  args: { saved: { amount: 76.12, original: { amount: 99, currency: "USD", rate: null } } },
};

export const Dark: Story = { ...ByRate, globals: { theme: "dark" } };
