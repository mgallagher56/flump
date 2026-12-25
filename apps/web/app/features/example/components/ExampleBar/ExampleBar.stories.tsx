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
