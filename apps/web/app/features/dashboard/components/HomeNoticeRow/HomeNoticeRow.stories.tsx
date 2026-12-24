import { CalendarCheck } from "@flump/icons/web";
import type { Meta, StoryObj } from "@storybook/react";
import { expect, within } from "storybook/test";
import { HomeNoticeRow } from "./HomeNoticeRow";

const meta: Meta<typeof HomeNoticeRow> = {
  title: "3. Patterns/Dashboard/HomeNoticeRow",
  component: HomeNoticeRow,
  parameters: { layout: "padded" },
  args: {
    id: "home-notice",
    heading: "Monthly check-in",
    icon: CalendarCheck,
    line: "Last check-in: October 2026",
    action: "Start monthly check-in",
    to: "/app/accounts/history",
  },
};

export default meta;
type Story = StoryObj<typeof HomeNoticeRow>;

export const Default: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getAllByText("Last check-in: October 2026")[0]).toBeVisible();
  },
};
