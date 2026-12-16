import type { Meta, StoryObj } from "@storybook/react";
import { expect, fn, userEvent, within } from "storybook/test";
import { ReviewChecklist } from "./ReviewChecklist";

const meta: Meta<typeof ReviewChecklist> = {
  title: "3. Patterns/Rollout/ReviewChecklist",
  component: ReviewChecklist,
  parameters: { layout: "padded" },
  args: {
    featureName: "Budget",
    onDelete: fn(),
    reviews: [
      {
        id: "00000000-0000-4000-8000-000000000001",
        step: "copy",
        checkedBy: "Marc",
        checkedOn: "2026-12-14",
        link: "https://example.com/a/rather/long/link/to/the/pull/request/that/checked/the/copy/12",
        note: "Read every string on the page.",
        createdAt: "2026-12-14T10:00:00.000Z",
      },
      {
        id: "00000000-0000-4000-8000-000000000002",
        step: "walkThrough",
        checkedBy: "Sam",
        checkedOn: "2026-12-02",
        link: null,
        note: null,
        createdAt: "2026-12-02T10:00:00.000Z",
      },
    ],
  },
};

export default meta;
type Story = StoryObj<typeof ReviewChecklist>;

export const Default: Story = {
  play: async ({ canvasElement, args }) => {
    await userEvent.click(
      within(canvasElement).getByRole("button", {
        name: "Delete Copy check record for Budget, 14 Dec 2026",
      }),
    );
    await expect(args.onDelete).toHaveBeenCalledWith("00000000-0000-4000-8000-000000000001");
  },
};

export const NothingRecorded: Story = { args: { reviews: [] } };

export const Dark: Story = { globals: { theme: "dark" } };
