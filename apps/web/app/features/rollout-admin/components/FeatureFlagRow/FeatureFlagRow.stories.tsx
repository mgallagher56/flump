import type { AdminFeatureDto } from "@flump/api-contract";
import { RECENT_LOGIN } from "@flump/copy/conflict";
import type { Meta, StoryObj } from "@storybook/react";
import { expect, fn, screen, userEvent, within } from "storybook/test";
import { FeatureFlagRow } from "./FeatureFlagRow";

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

const meta: Meta<typeof FeatureFlagRow> = {
  title: "3. Patterns/Rollout/FeatureFlagRow",
  component: FeatureFlagRow,
  parameters: { layout: "padded" },
  args: {
    feature: FEATURE,
    today: "2026-12-16",
    signInAgain: { message: RECENT_LOGIN, action: <button type="button">Sign in again</button> },
    selected: false,
    open: false,
    onOpenChange: fn(),
    onSelectedChange: fn(),
  },
  decorators: [
    (Story) => (
      <ul style={{ listStyle: "none", margin: 0, padding: 0 }}>
        <Story />
      </ul>
    ),
  ],
};

export default meta;
type Story = StoryObj<typeof FeatureFlagRow>;

export const Default: Story = {};

/** Switching on for everyone asks first, and names the steps not recorded. */
export const AskBeforeOn: Story = {
  play: async ({ canvasElement }) => {
    await userEvent.click(within(canvasElement).getByRole("radio", { name: "On" }));
    const dialog = await screen.findByRole("alertdialog", {
      name: "Switch Connected banks on for everyone?",
    });
    await expect(within(dialog).getByText(/^Not recorded yet/)).toBeInTheDocument();
    await expect(within(dialog).getByRole("button", { name: "Set to On" })).toBeEnabled();
  },
};

/** The review steps and the form to record one. */
export const Open: Story = { args: { open: true } };

export const OpenDark: Story = { args: { open: true }, globals: { theme: "dark" } };
