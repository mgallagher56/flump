import type { Meta, StoryObj } from "@storybook/react";
import { MemoryRouter } from "react-router";
import { expect, within } from "storybook/test";
import { LivingCostsHelp } from "./LivingCostsHelp";

/** The Storybook preview renders every story side by side in light and dark. */
const meta: Meta<typeof LivingCostsHelp> = {
  title: "3. Patterns/Budget/LivingCostsHelp",
  component: LivingCostsHelp,
  parameters: { layout: "padded" },
  decorators: [
    (Story) => (
      <MemoryRouter>
        <Story />
      </MemoryRouter>
    ),
  ],
};

export default meta;
type Story = StoryObj<typeof LivingCostsHelp>;

export const Default: Story = {
  play: async ({ canvasElement }) => {
    const links = within(canvasElement).getAllByRole("link", {
      name: /GOV\.UK.*opens in a new tab/,
    });
    await expect(links[0]?.getAttribute("target")).toBe("_blank");
    await expect(links[0]?.getAttribute("rel")).toContain("noopener");
  },
};
