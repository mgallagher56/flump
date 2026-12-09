import { expectPageRules } from "@repo/ui/testing";
import type { Meta, StoryObj } from "@storybook/react";
import { expect, userEvent, within } from "storybook/test";
import { DEFAULT_PROFILE } from "~/hooks/useUserProfile";
import { SettingsPage } from "./SettingsPage";

const meta: Meta<typeof SettingsPage> = {
  title: "6. Pages/Settings/SettingsPage",
  tags: ["visual"],
  component: SettingsPage,
  parameters: { layout: "padded" },
  args: {
    initialProfile: {
      ...DEFAULT_PROFILE,
      firstName: "Jane",
      lastName: "Doe",
      taxRegion: "ENGLAND",
    },
    user: { email: "jane.doe@example.com" },
  },
};

export default meta;
type Story = StoryObj<typeof SettingsPage>;

export const Default: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole("heading", { level: 1, name: "Settings" })).toBeDefined();
    await expect(canvasElement.querySelector('[data-tone="hero"]')).toBeNull();
    // Scope to one page tree: the side-by-side theme view renders the page twice.
    expectPageRules(canvasElement.querySelector("#settings-page") ?? canvasElement);
    await expect(canvas.queryByRole("button", { name: "Save changes" })).toBeNull();
    await expect(canvas.getByRole("link", { name: "Your profile" })).toHaveAttribute(
      "href",
      "/app/profile",
    );
    await userEvent.click(canvas.getByRole("tab", { name: "Connect AI" }));
    await expect(
      canvas.getByRole("heading", { level: 2, name: "Connect AI (preview)" }),
    ).toBeInTheDocument();
    await userEvent.click(canvas.getByRole("tab", { name: "Data" }));
    await expect(canvas.getByTestId("reset-financial-data-trigger")).toBeDefined();
  },
};

/** The page as first opened, on the General tab. */
export const GeneralTabOpen: Story = {};
