import type { Meta, StoryObj } from "@storybook/react";
import { expect, within } from "storybook/test";
import { MoneyHelpList } from "./MoneyHelpList";

/** The Storybook preview renders every story side by side in light and dark. */
const meta: Meta<typeof MoneyHelpList> = {
  title: "3. Patterns/SignedOut/MoneyHelpList",
  component: MoneyHelpList,
  parameters: { layout: "padded" },
  tags: ["visual"],
};

export default meta;
type Story = StoryObj<typeof MoneyHelpList>;

export const Default: Story = {
  play: async ({ canvasElement }) => {
    const [link] = within(canvasElement).getAllByRole("link", {
      name: "National Debtline (opens in a new tab)",
    });
    await expect(link?.getAttribute("rel")).toBe("noopener noreferrer");
  },
};
