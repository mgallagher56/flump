import type { Meta, StoryObj } from "@storybook/react";
import { expect, fn, userEvent, within } from "storybook/test";
import { WhatIShareSection } from "./WhatIShareSection";

const meta: Meta<typeof WhatIShareSection> = {
  title: "3. Patterns/Household/WhatIShareSection",
  component: WhatIShareSection,
  parameters: { layout: "padded" },
  args: { sharesJointSummary: false, pending: false, error: null, onChange: fn() },
};

export default meta;
type Story = StoryObj<typeof WhatIShareSection>;

export const Off: Story = {
  play: async ({ canvasElement, args }) => {
    await userEvent.click(within(canvasElement).getByRole("switch"));
    await expect(args.onChange).toHaveBeenCalledWith(true);
  },
};

export const OffDark: Story = { globals: { theme: "dark" } };

export const On: Story = { args: { sharesJointSummary: true } };

export const OnDark: Story = { args: { sharesJointSummary: true }, globals: { theme: "dark" } };

export const WithAccounts: Story = {
  args: {
    accounts: [
      {
        id: "acc-1",
        name: "Bills account",
        type: "Current",
        ownership: "joint",
        balance: 1450.25,
        shared: true,
      },
      {
        id: "acc-2",
        name: "Workplace pension",
        type: "Pension",
        ownership: "sole",
        balance: 42_500,
        shared: false,
      },
    ],
    onAccountShareChange: fn(),
  },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    const pensionSwitch = canvas.getByRole("switch", { name: "Share Workplace pension" });
    await expect(pensionSwitch).not.toBeChecked();
    await userEvent.click(pensionSwitch);
    await expect(args.onAccountShareChange).toHaveBeenCalledWith("acc-2", true);
  },
};

export const WithAccountsDark: Story = { ...WithAccounts, globals: { theme: "dark" } };
