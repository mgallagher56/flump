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

/** Edge to edge, as the app draws it: the canvas's own 24px would leave 272px of a 320px phone. */
const edgeToEdge: Story["decorators"] = [
  (Story) => (
    <div style={{ margin: "-24px" }}>
      <Story />
    </div>
  ),
];

/** The narrowest phone (320px): the words keep to two lines, inside the bar's height. */
export const Phone: Story = {
  globals: { viewport: { value: "mobile1" } },
  decorators: edgeToEdge,
  play: async ({ canvasElement }) => {
    const bar = within(canvasElement).getByTestId("example-bar");
    await expect(bar.clientWidth).toBe(320);
    await expect(bar.scrollWidth).toBeLessThanOrEqual(bar.clientWidth);
    await expect(bar.clientHeight).toBeLessThanOrEqual(52);
  },
};

/** Text at 200% there, as a browser's own setting does it: nothing is cut off. */
export const LargeText: Story = {
  globals: { viewport: { value: "mobile1" } },
  decorators: edgeToEdge,
  play: async ({ canvasElement }) => {
    const page = canvasElement.ownerDocument.documentElement;
    page.style.fontSize = "200%";
    try {
      for (const control of within(canvasElement).getAllByRole("link")) {
        const { left, right } = control.getBoundingClientRect();
        await expect(left).toBeGreaterThanOrEqual(0);
        await expect(right).toBeLessThanOrEqual(page.clientWidth);
      }
    } finally {
      page.style.fontSize = "";
    }
  },
};
