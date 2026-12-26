import { HELP_ARTICLES } from "@flump/copy/help/articles";
import type { Meta, StoryObj } from "@storybook/react";
import { MemoryRouter } from "react-router";
import { expect, userEvent, within } from "storybook/test";
import { HelpSearch } from "./HelpSearch";

const meta: Meta<typeof HelpSearch> = {
  title: "3. Patterns/Marketing/HelpSearch",
  component: HelpSearch,
  parameters: { layout: "padded" },
  args: { articles: HELP_ARTICLES, placeholder: "Search help", size: "lg" },
  decorators: [
    (Story) => (
      <MemoryRouter>
        <Story />
      </MemoryRouter>
    ),
  ],
};

export default meta;
type Story = StoryObj<typeof HelpSearch>;

const play: Story["play"] = async ({ canvasElement }) => {
  const canvas = within(canvasElement);
  await userEvent.type(canvas.getByRole("searchbox", { name: "Search help" }), "bill");
  await expect(await canvas.findByRole("link", { name: /Add a bill/ })).toBeVisible();
};

export const Light: Story = { globals: { theme: "light" }, play };

export const Dark: Story = {
  globals: { theme: "dark" },
  parameters: { backgrounds: { default: "dark" } },
  play,
};
