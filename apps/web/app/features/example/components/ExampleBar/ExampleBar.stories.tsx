import type { Meta, StoryObj } from "@storybook/react";
import { MemoryRouter } from "react-router";
import { expect, within } from "storybook/test";
import { ExampleBar } from "./ExampleBar";

const meta: Meta<typeof ExampleBar> = {
  title: "3. Patterns/Example/ExampleBar",
  component: ExampleBar,
  parameters: { layout: "fullscreen" },
  decorators: [
    (Story) => (
      <MemoryRouter>
        <Story />
      </MemoryRouter>
    ),
  ],
};

export default meta;
type Story = StoryObj<typeof ExampleBar>;

export const Wide: Story = {
  tags: ["visual"],
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getByRole("link", { name: "Create account" })).toBeVisible();
  },
};

/** Light over the dark theme, as it is dark over the light one. */
export const Dark: Story = { ...Wide, globals: { theme: "dark" } };

/** The narrowest phone: the words keep to two lines, inside the bar's height. */
export const Phone: Story = {
  decorators: [
    (Story) => (
      <div style={{ width: 320 }}>
        <Story />
      </div>
    ),
  ],
  play: async ({ canvasElement }) => {
    const bar = within(canvasElement).getByTestId("example-bar");
    await expect(bar.scrollWidth).toBeLessThanOrEqual(bar.clientWidth);
    await expect(bar.clientHeight).toBeLessThanOrEqual(52);
  },
};

/** Text at 200% on the narrowest phone, as a browser's own setting does it: nothing is cut off. */
export const LargeText: Story = {
  play: async ({ canvasElement }) => {
    const root = canvasElement.ownerDocument.documentElement;
    root.style.fontSize = "200%";
    try {
      canvasElement.style.width = "320px";
      const box = canvasElement.getBoundingClientRect();
      for (const control of within(canvasElement).getAllByRole("link")) {
        const { left, right } = control.getBoundingClientRect();
        await expect(left).toBeGreaterThanOrEqual(box.left);
        await expect(right).toBeLessThanOrEqual(box.right);
      }
    } finally {
      root.style.fontSize = "";
      canvasElement.style.width = "";
    }
  },
};
