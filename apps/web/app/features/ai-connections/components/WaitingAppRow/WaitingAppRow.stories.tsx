import type { Meta, StoryObj } from "@storybook/react";
import { expect, within } from "storybook/test";
import { WaitingAppRow } from "./WaitingAppRow";

const meta: Meta<typeof WaitingAppRow> = {
  title: "3. Patterns/AI connections/WaitingAppRow",
  component: WaitingAppRow,
  parameters: { layout: "padded" },
  args: { waiting: [{ clientName: "Claude" }] },
};

export default meta;
type Story = StoryObj<typeof WaitingAppRow>;

export const OneApp: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText(/^Claude is waiting/)).toBeVisible();
    await expect(canvas.getByRole("link", { name: "Review in Connect AI" })).toBeVisible();
  },
};

export const OneAppDark: Story = { ...OneApp, globals: { theme: "dark" } };

export const SeveralApps: Story = {
  args: { waiting: [{ clientName: "Claude" }, { clientName: null }] },
};
