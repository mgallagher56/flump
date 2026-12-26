import type { AdminFeatureDto, FeatureKey } from "@flump/api-contract";
import { RECENT_LOGIN } from "@flump/copy/conflict";
import type { Meta, StoryObj } from "@storybook/react";
import { expect, userEvent, waitFor, within } from "storybook/test";
import { FeatureFlagList } from "./FeatureFlagList";

const feature = (key: FeatureKey, state: AdminFeatureDto["state"]): AdminFeatureDto => ({
  key,
  state,
  defaultState: "off",
  saved: false,
  updatedAt: null,
  reviews: [],
});

const meta: Meta<typeof FeatureFlagList> = {
  title: "3. Patterns/Rollout/FeatureFlagList",
  tags: ["visual"],
  component: FeatureFlagList,
  parameters: { layout: "padded" },
  args: {
    features: [
      feature("budget", "on"),
      feature("pension", "on"),
      feature("connectAi", "testers"),
      feature("bankSync", "off"),
    ],
    today: "2026-12-16",
    signInAgain: { message: RECENT_LOGIN, action: <button type="button">Sign in again</button> },
  },
};

export default meta;
type Story = StoryObj<typeof FeatureFlagList>;

export const Default: Story = {};
export const Dark: Story = { globals: { theme: "dark" } };

/** Two areas ticked: the bar to change them together shows at the foot. */
export const Selected: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("checkbox", { name: "Connected banks" }));
    await userEvent.click(canvas.getByRole("checkbox", { name: "Connect AI" }));
    await expect(canvas.getByText("2 areas selected")).toBeVisible();
  },
};

/** One area's review steps open: the rest stay lines. */
export const OneOpen: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(
      canvas.getByRole("button", { name: "0 of 7 steps recorded for Connected banks" }),
    );
    // The form shows once its opening motion ends.
    await waitFor(() => expect(canvas.getByLabelText(/^Checked by/)).toBeVisible());
  },
};
