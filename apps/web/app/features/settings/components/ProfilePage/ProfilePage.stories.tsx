import { expectPageRules } from "@repo/ui/testing";
import type { Meta, StoryObj } from "@storybook/react";
import { expect, within } from "storybook/test";
import { DEFAULT_PROFILE } from "~/hooks/useUserProfile";
import { ProfilePage } from "./ProfilePage";

const meta: Meta<typeof ProfilePage> = {
  title: "6. Pages/Settings/ProfilePage",
  tags: ["visual"],
  component: ProfilePage,
  parameters: { layout: "padded" },
  args: {
    initialProfile: {
      ...DEFAULT_PROFILE,
      firstName: "Jane",
      lastName: "Doe",
      taxRegion: "ENGLAND",
    },
  },
};

export default meta;
type Story = StoryObj<typeof ProfilePage>;

export const Default: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole("heading", { level: 1, name: "Profile" })).toBeInTheDocument();
    // Scope to one page tree: the side-by-side theme view renders the page twice.
    expectPageRules(canvasElement.querySelector("#profile-page") ?? canvasElement);
    await expect(canvas.getByRole("link", { name: "Settings" })).toHaveAttribute(
      "href",
      "/app/settings",
    );
    await expect(
      canvas.getByRole("switch", { name: "Show joint ownership and your share" }),
    ).toBeInTheDocument();
  },
};
