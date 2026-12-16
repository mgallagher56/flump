import type { Meta, StoryObj } from "@storybook/react";
import { MemoryRouter } from "react-router-dom";
import { expect, within } from "storybook/test";
import { StillMotionProvider } from "../../context/StillMotionContext";
import { HomeRoughFigures } from "./HomeRoughFigures";

const meta: Meta<typeof HomeRoughFigures> = {
  title: "3. Patterns/Marketing/HomeRoughFigures",
  component: HomeRoughFigures,
  // The rest state, as with reduced motion: axe checks what a reader sees once a moment ends.
  decorators: [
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
  parameters: { layout: "fullscreen" },
};

export default meta;
type Story = StoryObj<typeof HomeRoughFigures>;

const assertSteps: Story["play"] = async ({ canvasElement }) => {
  const canvas = within(canvasElement);
  await expect(canvas.getAllByRole("heading", { level: 3 })).toHaveLength(4);
  await expect(canvas.getByText("Add detail when you're ready")).toBeVisible();
  await expect(canvas.getByText("Check in once a month")).toBeVisible();
  // The first two steps are done here: the five fields, then the three figures.
  await expect(canvas.getAllByRole("textbox")).toHaveLength(5);
  await expect(canvas.getByTestId("where-net-worth")).toHaveTextContent("£14,000");
};

export const Light: Story = { globals: { theme: "light" }, play: assertSteps };

export const Dark: Story = {
  globals: { theme: "dark" },
  parameters: { backgrounds: { default: "dark" } },
  play: assertSteps,
};
