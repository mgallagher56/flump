import type { Meta, StoryObj } from "@storybook/react";
import { expect, within } from "storybook/test";
import { StillMotionProvider } from "../../context/StillMotionContext";
import { HomeClose } from "./HomeClose";

const meta: Meta<typeof HomeClose> = {
  title: "3. Patterns/Marketing/HomeClose",
  component: HomeClose,
  // The rest state, as with reduced motion: axe checks what a reader sees once a moment ends.
  decorators: [
    (Story) => (
      <StillMotionProvider>
        <Story />
      </StillMotionProvider>
    ),
  ],
  parameters: { layout: "fullscreen" },
};

export default meta;
type Story = StoryObj<typeof HomeClose>;

const assertClose: Story["play"] = async ({ canvasElement }) => {
  const canvas = within(canvasElement);
  await expect(
    canvas.getByRole("heading", { level: 2, name: "Ready to see where you stand?" }),
  ).toBeVisible();
  await expect(canvas.getByRole("link", { name: "Get started" })).toBeVisible();
};

export const Light: Story = { globals: { theme: "light" }, play: assertClose };

export const Dark: Story = {
  globals: { theme: "dark" },
  parameters: { backgrounds: { default: "dark" } },
  play: assertClose,
};

/** Once people can look around with an example: both buttons and the line under them. */
export const WithExample: Story = {
  beforeEach: () => {
    Object.assign(globalThis, {
      __FLUMP_OPEN_AREAS__: ["exampleView", "budget", "savings", "accountsList"],
    });
    return () => {
      Object.assign(globalThis, { __FLUMP_OPEN_AREAS__: null });
    };
  },
  play: async (context) => {
    await assertClose(context);
    const canvas = within(context.canvasElement);
    await expect(canvas.getByRole("link", { name: "Look around with an example" })).toBeVisible();
  },
};
