import type { Meta, StoryObj } from "@storybook/react";
import { expect, within } from "storybook/test";
import { AppBottomBar } from "./AppBottomBar";

const at = (pathname: string) => ({
  router: {
    location: { pathname, search: "", hash: "", state: null, key: pathname },
  },
});

const meta: Meta<typeof AppBottomBar> = {
  globals: { viewport: { value: "mobile1" } },
  title: "3. Patterns/Navigation/AppBottomBar",
  component: AppBottomBar,
  parameters: { layout: "fullscreen" },
};
export default meta;
type Story = StoryObj<typeof AppBottomBar>;

export const SignedIn: Story = {
  args: { user: { id: "1" } },
  parameters: at("/app/budget"),
  play: async ({ canvasElement }) => {
    await expect(
      within(canvasElement).getByRole("navigation", {
        name: "Main navigation",
      }),
    ).toBeInTheDocument();
  },
};

export const SignedInDark: Story = {
  globals: { theme: "dark" },
  args: { user: { id: "1" } },
  parameters: at("/app/budget"),
};
