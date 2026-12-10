import type { Meta, StoryObj } from "@storybook/react";
import { expect, within } from "storybook/test";
import { WorkLogRow } from "./WorkLogRow";

const meta: Meta<typeof WorkLogRow> = {
  title: "3. Patterns/Dashboard/WorkLogRow",
  component: WorkLogRow,
  parameters: { layout: "padded" },
};

export default meta;
type Story = StoryObj<typeof WorkLogRow>;

// The Storybook decorator renders light and dark side by side, so queries use the first match.
export const Default: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(
      canvas.getAllByText("Log hours as you go, then invoice from them.")[0],
    ).toBeVisible();
    const link = canvas.getAllByRole("link", { name: "Log work" })[0];
    await expect(link).toBeVisible();
    await expect(link.getAttribute("href")).toBe("/app/invoicing#log-work");
  },
};
