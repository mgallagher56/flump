import type { Meta, StoryObj } from "@storybook/react";
import { expect, within } from "storybook/test";
import { ExampleSwitch } from "./ExampleSwitch";

const meta: Meta<typeof ExampleSwitch> = {
  title: "3. Patterns/Example/ExampleSwitch",
  component: ExampleSwitch,
  args: { chosen: "mortgage", offered: ["renting", "mortgage"], onPick: () => undefined },
  parameters: { layout: "fullscreen" },
  decorators: [
    (Story) => (
      <div style={{ minHeight: 640 }}>
        <Story />
      </div>
    ),
  ],
};

export default meta;
type Story = StoryObj<typeof ExampleSwitch>;

export const Closed: Story = {
  tags: ["visual"],
  play: async ({ canvasElement }) => {
    const chosen = within(canvasElement).getByRole("button", { name: "Mortgage" });
    await expect(chosen).toHaveAttribute("aria-expanded", "false");
  },
};

export const ClosedDark: Story = { ...Closed, globals: { theme: "dark" } };

export const Details: Story = {
  tags: ["visual"],
  args: { initiallyOpen: true },
  play: async ({ canvasElement }) => {
    const heading = { name: "Employed with a mortgage" };
    await expect(within(canvasElement).getByRole("heading", heading)).toBeVisible();
  },
};

export const DetailsDark: Story = { ...Details, globals: { theme: "dark" } };

/**
 * Text at 200% on the narrowest phone, as a browser's own setting does it: nothing is cut off. The
 * switch is fixed to the window, and a transform makes the 320px box stand in for it.
 */
export const LargeText: Story = {
  play: async ({ canvasElement }) => {
    const root = canvasElement.ownerDocument.documentElement;
    root.style.fontSize = "200%";
    try {
      canvasElement.style.width = "320px";
      canvasElement.style.transform = "translateX(0)";
      const box = canvasElement.getBoundingClientRect();
      for (const control of within(canvasElement).getAllByRole("button")) {
        const { left, right } = control.getBoundingClientRect();
        await expect(left).toBeGreaterThanOrEqual(box.left);
        await expect(right).toBeLessThanOrEqual(box.right);
      }
    } finally {
      root.style.fontSize = "";
      canvasElement.style.width = "";
      canvasElement.style.transform = "";
    }
  },
};
