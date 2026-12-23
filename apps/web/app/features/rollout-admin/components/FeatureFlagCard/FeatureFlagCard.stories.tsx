import type { AdminFeatureDto } from "@flump/api-contract";
import type { Meta, StoryObj } from "@storybook/react";
import { expect, fn, userEvent, within } from "storybook/test";
import { FeatureFlagCard } from "./FeatureFlagCard";

const FEATURE: AdminFeatureDto = {
  key: "bankSync",
  state: "testers",
  defaultState: "off",
  saved: true,
  updatedAt: "2026-12-15T09:30:00.000Z",
  reviews: [
    {
      id: "00000000-0000-4000-8000-000000000001",
      step: "walkThrough",
      checkedBy: "Marc",
      checkedOn: "2026-12-14",
      link: "https://example.com/notes/walk-through",
      note: "Web and Android.",
      createdAt: "2026-12-14T10:00:00.000Z",
    },
    {
      id: "00000000-0000-4000-8000-000000000002",
      step: "automatedTests",
      checkedBy: "Marc",
      checkedOn: "2026-12-13",
      link: null,
      note: null,
      createdAt: "2026-12-13T10:00:00.000Z",
    },
  ],
};

const meta: Meta<typeof FeatureFlagCard> = {
  title: "3. Patterns/Rollout/FeatureFlagCard",
  component: FeatureFlagCard,
  parameters: { layout: "padded" },
  args: { feature: FEATURE, today: "2026-12-16", open: true, onOpenChange: fn() },
};

export default meta;
type Story = StoryObj<typeof FeatureFlagCard>;

/** Choosing On with steps missing names them, and saving is still allowed. */
export const Default: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.selectOptions(canvas.getByLabelText("State of Connected banks"), "on");
    await expect(canvas.getByText(/^Not recorded yet/)).toBeInTheDocument();
    await expect(
      canvas.getByRole("button", { name: /^Save state of Connected banks/ }),
    ).toBeEnabled();
  },
};

/** As the list shows it until it is opened. */
export const Closed: Story = { args: { open: false } };

export const NotSetYet: Story = {
  args: {
    feature: {
      ...FEATURE,
      state: "on",
      defaultState: "on",
      saved: false,
      updatedAt: null,
      reviews: [],
    },
  },
};

export const Dark: Story = { globals: { theme: "dark" } };
