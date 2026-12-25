import type { Meta, StoryObj } from "@storybook/react";
import { HelmetProvider } from "react-helmet-async";
import { MemoryRouter } from "react-router";
import { expect, userEvent, waitFor, within } from "storybook/test";
import { StillMotionProvider } from "../../context/StillMotionContext";
import { loadLateParts } from "../../utils/pageChunk";
import { AiConnectionPage } from "./AiConnectionPage";

const meta: Meta<typeof AiConnectionPage> = {
  title: "6. Pages/Marketing/AiConnectionPage",
  tags: ["visual"],
  component: AiConnectionPage,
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
  loaders: [async () => ({ late: await loadLateParts() })],
  parameters: { layout: "fullscreen" },
};

export default meta;
type Story = StoryObj<typeof AiConnectionPage>;

const assertPage: Story["play"] = async ({ canvasElement }) => {
  const canvas = within(canvasElement);
  await expect(canvas.getByRole("heading", { level: 1, name: "Connect AI" })).toBeVisible();
  await expect(canvas.queryByTestId("mcp-technical-details")).not.toBeInTheDocument();
  await userEvent.click(canvas.getByRole("button", { name: /^Technical details/ }));
  await waitFor(() => expect(canvas.getByTestId("mcp-technical-details")).toBeVisible());
};

export const Light: Story = { globals: { theme: "light" }, play: assertPage };

export const Dark: Story = {
  globals: { theme: "dark" },
  parameters: { backgrounds: { default: "dark" } },
  play: assertPage,
};
