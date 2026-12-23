import type { Meta, StoryObj } from "@storybook/react";
import { expect, userEvent, within } from "storybook/test";
import { DEFAULT_PROFILE } from "~/hooks/useUserProfile";
import { ProfileSections } from "./ProfileSections";

const meta: Meta<typeof ProfileSections> = {
  title: "3. Patterns/Settings/ProfileSections",
  component: ProfileSections,
  parameters: { layout: "padded" },
  args: {
    email: "jane.doe@example.com",
    profile: { ...DEFAULT_PROFILE, firstName: "Jane", lastName: "Doe", taxRegion: "ENGLAND" },
  },
};

export default meta;
type Story = StoryObj<typeof ProfileSections>;

export const Default: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    // One save model: every change saves straight away, so there is no save button.
    await expect(canvas.queryByRole("button", { name: "Save changes" })).toBeNull();
    const first = canvas.getByLabelText("First name") as HTMLInputElement;
    await userEvent.type(first, "ie");
    await expect(first.value).toBe("Janeie");
  },
};

export const NoPicture: Story = {
  args: { profile: { ...DEFAULT_PROFILE, firstName: "Jane", avatarUrl: null } },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole("button", { name: "Upload picture" })).toBeDefined();
    await expect(canvas.queryByRole("button", { name: "Delete picture" })).toBeNull();
  },
};

/** The email could not be read: the page says so and everything else still works. */
export const EmailUnavailable: Story = { args: { email: null } };

export const Dark: Story = { globals: { theme: "dark" } };
