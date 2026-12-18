import type { Meta, StoryObj } from "@storybook/react";
import { expect, fn, within } from "storybook/test";
import { HoursLog } from "./HoursLog";

const meta: Meta<typeof HoursLog> = {
  title: "3. Patterns/Take-home/HoursLog",
  component: HoursLog,
  tags: ["visual"],
  parameters: { layout: "padded" },
  args: {
    list: { entries: [], loggedHoursAWeek: null },
    loadError: null,
    today: "2026-12-18",
    usualHoursAWeek: 20,
    onAdd: fn(async () => undefined),
    onRemove: fn(async () => undefined),
  },
};

export default meta;
type Story = StoryObj<typeof HoursLog>;

// The Storybook decorator renders light and dark side by side, so queries use the first match.
export const NothingLogged: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(
      canvas.getAllByText(/from your usual 20 hours a week until you log some hours/)[0],
    ).toBeDefined();
  },
};

export const WithLoggedHours: Story = {
  args: {
    list: {
      // 40.5 + 120 hours: a week in December and November as a whole month.
      entries: [
        {
          id: "a",
          periodStart: "2026-12-07",
          periodEnd: "2026-12-13",
          hours: 40.5,
          createdAt: "2026-12-14T09:00:00.000Z",
          updatedAt: "2026-12-14T09:00:00.000Z",
        },
        {
          id: "b",
          periodStart: "2026-11-01",
          periodEnd: "2026-11-30",
          hours: 120,
          createdAt: "2026-12-01T09:00:00.000Z",
          updatedAt: "2026-12-01T09:00:00.000Z",
        },
      ],
      loggedHoursAWeek: 30.25,
    },
  },
};

export const LoadFailed: Story = {
  args: { list: null, loadError: "Your logged hours did not load. Try again later." },
};
