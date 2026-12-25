import type { Meta, StoryObj } from "@storybook/react";
import { expect, screen, userEvent, waitFor, within } from "storybook/test";
import { PageHelp } from "./PageHelp";

const meta: Meta<typeof PageHelp> = {
  title: "3. Patterns/Intro/PageHelp",
  component: PageHelp,
  parameters: { layout: "padded" },
  args: { page: "budget" },
};
export default meta;
type Story = StoryObj<typeof PageHelp>;

export const Closed: Story = {};

export const Open: Story = {
  play: async ({ canvasElement }) => {
    await userEvent.click(
      within(canvasElement).getAllByRole("button", { name: "How this page works" })[0],
    );
    // The dialog fades in (slideUp from opacity 0), so wait for it to be seen.
    const dialog = await screen.findByRole("dialog", { name: "How Budget works" });
    await waitFor(() => expect(dialog).toBeVisible());
    await waitFor(() => expect(dialog.querySelector("svg[data-scene]")).not.toBeNull());
  },
};

export const OpenDark: Story = { globals: { theme: "dark" }, play: Open.play };

export const SectionPage: Story = {
  args: { page: "tax" },
  play: async ({ canvasElement }) => {
    await userEvent.click(
      within(canvasElement).getAllByRole("button", { name: "How this page works" })[0],
    );
    const dialog = await screen.findByRole("dialog", { name: "How Self Assessment works" });
    await waitFor(() => expect(dialog).toBeVisible());
  },
};
