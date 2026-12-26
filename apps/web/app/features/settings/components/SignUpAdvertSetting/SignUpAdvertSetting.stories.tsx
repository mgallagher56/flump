import { SIGN_UP_ADVERT } from "@flump/copy/settings";
import type { Meta, StoryObj } from "@storybook/react";
import { createRoutesStub } from "react-router";
import { expect, userEvent, waitFor, within } from "storybook/test";
import { SignUpAdvertSetting } from "./SignUpAdvertSetting";

const meta: Meta<typeof SignUpAdvertSetting> = {
  title: "3. Patterns/Settings/SignUpAdvertSetting",
  component: SignUpAdvertSetting,
  parameters: { layout: "padded" },
  args: { advert: "meta-budget-jan" },
};

export default meta;
type Story = StoryObj<typeof SignUpAdvertSetting>;

const play: Story["play"] = async ({ canvasElement }) => {
  const canvas = within(canvasElement);
  await expect(canvas.getByText(/meta-budget-jan/)).toBeVisible();
  await expect(canvas.getByRole("button", { name: SIGN_UP_ADVERT.remove })).toBeEnabled();
};

export const Light: Story = { globals: { theme: "light" }, play };

export const Dark: Story = {
  globals: { theme: "dark" },
  parameters: { backgrounds: { default: "dark" } },
  play,
};

const RemovingStub = createRoutesStub([
  {
    path: "/",
    action: () => ({ ok: true }),
    Component: () => <SignUpAdvertSetting advert="meta-budget-jan" />,
  },
]);

export const Removed: Story = {
  render: () => <RemovingStub />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(await canvas.findByRole("button", { name: SIGN_UP_ADVERT.remove }));
    const removed = await canvas.findByText(SIGN_UP_ADVERT.removed);
    await waitFor(() => expect(removed).toHaveFocus());
  },
};
