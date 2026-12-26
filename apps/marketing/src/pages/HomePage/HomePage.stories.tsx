import type { Meta, StoryObj } from "@storybook/react";
import { HelmetProvider } from "react-helmet-async";
import { MemoryRouter } from "react-router";
import { expect, within } from "storybook/test";
import { StillMotionProvider } from "../../context/StillMotionContext";
import { loadLateParts } from "../../utils/pageChunk";
import { HomePage } from "./HomePage";

const meta: Meta<typeof HomePage> = {
  title: "6. Pages/Marketing/HomePage",
  tags: ["visual"],
  component: HomePage,
  loaders: [async () => ({ late: await loadLateParts() })],
  parameters: { layout: "fullscreen" },
  decorators: [
    // The rest state, as with reduced motion: axe checks what a reader sees once a moment ends.
    (Story) => (
      <StillMotionProvider>
        <Story />
      </StillMotionProvider>
    ),
    (Story) => (
      <HelmetProvider>
        <MemoryRouter>
          <Story />
        </MemoryRouter>
      </HelmetProvider>
    ),
  ],
};

export default meta;
type Story = StoryObj<typeof HomePage>;

const assertHome: Story["play"] = async ({ canvasElement }) => {
  const canvas = within(canvasElement);
  await expect(
    canvas.getByRole("heading", { level: 1, name: "All your money. One clear picture." }),
  ).toBeVisible();
  const main = within(canvas.getByRole("main"));
  // No invite request (owner, 28 Nov 2026): the preview at the last stop and the close; the hero's
  // call to action goes to Start in minutes (owner, 16 Dec 2026).
  await expect(main.queryByRole("link", { name: /request an invite/i })).toBeNull();
  await expect(main.getAllByRole("link", { name: "Get started" })).toHaveLength(3);
  await expect(main.getByRole("link", { name: "Try your ballpark figures" })).toHaveAttribute(
    "href",
    "#start",
  );
};

export const Light: Story = { globals: { theme: "light" }, play: assertHome };

export const Dark: Story = {
  globals: { theme: "dark" },
  parameters: { backgrounds: { default: "dark" } },
  play: assertHome,
};
