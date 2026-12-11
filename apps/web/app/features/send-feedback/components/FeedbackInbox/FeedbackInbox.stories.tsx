import type { FeedbackReportDto } from "@flump/api-contract";
import type { Meta, StoryObj } from "@storybook/react";
import { expect, userEvent, within } from "storybook/test";
import { FeedbackInbox } from "./FeedbackInbox";

const report = (
  n: number,
  kind: FeedbackReportDto["kind"],
  status: FeedbackReportDto["status"],
  message: string,
): FeedbackReportDto => ({
  id: `00000000-0000-4000-8000-00000000000${n}`,
  kind,
  message,
  source: "app.budget",
  appVersion: "1.4.0",
  platform: "web",
  status,
  githubIssueUrl: null,
  trelloCardUrl: null,
  senderEmail: "sam.patel@example.com",
  createdAt: `2026-12-1${n}T09:00:00.000Z`,
  updatedAt: `2026-12-1${n}T09:00:00.000Z`,
});

const meta: Meta<typeof FeedbackInbox> = {
  title: "3. Patterns/Send feedback/FeedbackInbox",
  component: FeedbackInbox,
  tags: ["visual"],
  parameters: { layout: "padded" },
  args: {
    reports: [
      report(3, "idea", "new", "A way to see the budget by week as well as by month."),
      report(2, "problem", "accepted", "It took me a while to find where to add a pension."),
      report(1, "bug", "new", "The check-in button did nothing the first time I pressed it."),
    ],
  },
};

export default meta;
type Story = StoryObj<typeof FeedbackInbox>;

export const Default: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getAllByRole("listitem")).toHaveLength(2);
    await userEvent.selectOptions(canvas.getByLabelText("Show"), "all");
    await expect(canvas.getAllByRole("listitem")).toHaveLength(3);
  },
};

export const Empty: Story = { args: { reports: [] } };

export const Dark: Story = { globals: { theme: "dark" } };
