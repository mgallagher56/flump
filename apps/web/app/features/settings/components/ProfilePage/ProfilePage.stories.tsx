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
    email: "jane.doe@example.com",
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
  },
};

/**
 * Side by side, the two headings have descriptions of different lengths; their rules and their
 * cards still start level.
 */
export const HeadingsLevel: Story = {
  tags: ["!visual"],
  globals: { theme: "light", viewport: { value: "desktop" } },
  parameters: {
    viewport: {
      options: {
        desktop: { name: "Desktop", styles: { width: "1100px", height: "900px" }, type: "desktop" },
      },
    },
  },
  play: async ({ canvasElement }) => {
    const box = (id: string) => {
      const header = canvasElement.querySelector(`#${id}-header`);
      return {
        left: Math.round(header?.getBoundingClientRect().left ?? Number.NaN),
        rule: Math.round(header?.getBoundingClientRect().bottom ?? Number.NaN),
        card: Math.round(header?.nextElementSibling?.getBoundingClientRect().top ?? Number.NaN),
      };
    };
    const details = box("settings-your-details");
    const pay = box("settings-age-and-pay");
    // Two columns, or there is nothing to line up.
    await expect(pay.left).toBeGreaterThan(details.left);
    await expect(details.rule).toBe(pay.rule);
    await expect(details.card).toBe(pay.card);
  },
};
