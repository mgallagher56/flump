import type { Meta, StoryObj } from "@storybook/react";
import { expect, fn, userEvent, within } from "storybook/test";
import { NewsEmailSetting } from "./NewsEmailSetting";

const meta: Meta<typeof NewsEmailSetting> = {
  title: "3. Patterns/Settings/NewsEmailSetting",
  component: NewsEmailSetting,
  parameters: { layout: "padded" },
  args: { subscribed: false, pending: false, failure: null, onToggle: fn() },
};

export default meta;
type Story = StoryObj<typeof NewsEmailSetting>;

export const Off: Story = {
  play: async ({ canvasElement, args }) => {
    const toggle = within(canvasElement).getByRole("switch");
    await expect(toggle).not.toBeChecked();
    await userEvent.click(toggle);
    await expect(args.onToggle).toHaveBeenCalledWith(true);
  },
};

export const On: Story = { args: { subscribed: true } };

export const Saving: Story = { args: { subscribed: true, pending: true } };

export const SaveFails: Story = { args: { failure: "failed" } };

export const AddressNotVerified: Story = {
  args: { failure: "unverified" },
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getByRole("alert")).toHaveTextContent(
      "Verify the email address you sign in with first, then try again.",
    );
  },
};

export const Dark: Story = { args: { subscribed: true }, globals: { theme: "dark" } };
