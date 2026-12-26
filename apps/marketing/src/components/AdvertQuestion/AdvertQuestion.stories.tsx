import type { Meta, StoryObj } from "@storybook/react";
import { expect, fn, userEvent, within } from "storybook/test";
import { AdvertQuestion } from "./AdvertQuestion";

const meta: Meta<typeof AdvertQuestion> = {
  title: "3. Patterns/Marketing/AdvertQuestion",
  component: AdvertQuestion,
  parameters: { layout: "fullscreen" },
  args: { onAccept: fn(), onReject: fn() },
};

export default meta;
type Story = StoryObj<typeof AdvertQuestion>;

const play: Story["play"] = async ({ args, canvasElement }) => {
  const canvas = within(canvasElement);
  const reject = canvas.getByRole("button", { name: "Reject" });
  const accept = canvas.getByRole("button", { name: "Accept" });
  await expect(reject.offsetWidth).toBe(accept.offsetWidth);
  await expect(reject.offsetHeight).toBeGreaterThanOrEqual(44);
  await userEvent.click(reject);
  await expect(args.onReject).toHaveBeenCalledOnce();
  await userEvent.click(accept);
  await expect(args.onAccept).toHaveBeenCalledOnce();
};

export const Light: Story = { globals: { theme: "light" }, play };

export const Dark: Story = {
  globals: { theme: "dark" },
  parameters: { backgrounds: { default: "dark" } },
  play,
};
