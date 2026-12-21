import type { Meta, StoryObj } from "@storybook/react";
import { expect, fn, userEvent, within } from "storybook/test";
import { WorkTimerCard } from "./WorkTimerCard";

// A fixed clock, so the running time in each shot is the same: 1 h 5 m 9 s after the start.
const NOW = new Date("2026-12-21T10:00:00.000Z");

const RUNNING = {
  id: "22222222-2222-4222-8222-222222222222",
  startedAt: "2026-12-21T08:54:51.000Z",
  description: "Website copy",
  clientName: "Acme Studio",
  hourlyRate: 36,
  workLogEntryId: null,
  createdAt: "2026-12-21T08:54:51.000Z",
  updatedAt: "2026-12-21T08:54:51.000Z",
};

const meta: Meta<typeof WorkTimerCard> = {
  title: "3. Patterns/Invoicing/WorkTimerCard",
  component: WorkTimerCard,
  args: {
    timer: null,
    entries: [
      {
        id: "11111111-1111-4111-8111-111111111111",
        date: "2026-12-20",
        description: "Logo design",
        clientName: "Acme Studio",
      },
    ],
    defaultRateText: "36",
    now: () => NOW,
    onStart: fn(),
    onStop: fn(),
    onDiscard: fn(),
  },
};

export default meta;
type Story = StoryObj<typeof WorkTimerCard>;

/** No timer running: a short line and the Start timer button. */
export const NotRunning: Story = {};

export const NotRunningDark: Story = {
  parameters: { themes: { themeOverride: "dark" } },
};

/** A timer running for a new task. */
export const Running: Story = {
  args: { timer: RUNNING },
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getByRole("timer")).toHaveTextContent("1:05:09");
  },
};

export const RunningDark: Story = {
  args: { timer: RUNNING },
  parameters: { themes: { themeOverride: "dark" } },
};

/** Left on for over 10 hours: the note to change the hours after saving. */
export const RunningLong: Story = {
  args: { timer: { ...RUNNING, startedAt: "2026-12-20T23:00:00.000Z" } },
};

/** Just stopped: the saved line. */
export const Saved: Story = {
  args: { savedLine: "Saved 1.25 hours to Website copy." },
};

/** The start form, with the unbilled entry to add time to. */
export const StartForm: Story = {
  play: async ({ canvasElement }) => {
    await userEvent.click(within(canvasElement).getByRole("button", { name: "Start timer" }));
    const dialog = within(canvasElement.ownerDocument.body).getByRole("dialog", {
      name: "Start a timer",
    });
    await expect(within(dialog).getByLabelText("Time for")).toBeInTheDocument();
  },
};
