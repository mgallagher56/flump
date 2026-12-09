import type { Meta, StoryObj } from "@storybook/react";
import { MemoryRouter } from "react-router-dom";
import { expect, within } from "storybook/test";
import { StillMotionProvider } from "../../context/StillMotionContext";
import { HomeMobileApp } from "./HomeMobileApp";

const meta: Meta<typeof HomeMobileApp> = {
  title: "3. Patterns/Marketing/HomeMobileApp",
  tags: ["visual"],
  component: HomeMobileApp,
  parameters: { layout: "fullscreen" },
  decorators: [
    // The rest state, as with reduced motion: axe checks what a reader sees once a moment ends.
    (Story) => (
      <StillMotionProvider>
        <Story />
      </StillMotionProvider>
    ),
    (Story) => (
      <MemoryRouter>
        <Story />
      </MemoryRouter>
    ),
  ],
};

export default meta;
type Story = StoryObj<typeof HomeMobileApp>;

const assertBand: Story["play"] = async ({ canvasElement }) => {
  const canvas = within(canvasElement);
  await expect(
    canvas.getByRole("heading", { level: 2, name: "Flump on your phone" }),
  ).toBeVisible();
  await expect(canvas.getByRole("link", { name: "About the Flump app" })).toBeVisible();
};

export const Light: Story = { globals: { theme: "light" }, play: assertBand };

export const Dark: Story = {
  globals: { theme: "dark" },
  parameters: { backgrounds: { default: "dark" } },
  play: assertBand,
};
