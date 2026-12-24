import { CONNECTED_APPS } from "@flump/copy/connectAi";
import type { Meta, StoryObj } from "@storybook/react";
import { expect, fn, userEvent, within } from "storybook/test";
import { LoadFailed } from "./LoadFailed";

const meta: Meta<typeof LoadFailed> = {
  title: "3. Patterns/AI connections/LoadFailed",
  component: LoadFailed,
  parameters: { layout: "padded" },
  args: {
    id: "load-failed",
    message: CONNECTED_APPS.loadFailed,
    retryLabel: CONNECTED_APPS.tryAgain,
    onRetry: fn(),
  },
};

export default meta;
type Story = StoryObj<typeof LoadFailed>;

export const Default: Story = {
  play: async ({ canvasElement, args }) => {
    await userEvent.click(within(canvasElement).getByRole("button", { name: "Try again" }));
    await expect(args.onRetry).toHaveBeenCalledTimes(1);
  },
};

export const Dark: Story = { globals: { theme: "dark" } };
