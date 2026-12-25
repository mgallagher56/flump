import { exampleDetails } from "@flump/example/details";
import type { Meta, StoryObj } from "@storybook/react";
import { expect, within } from "storybook/test";
import { ExampleSwitch } from "./ExampleSwitch";

const meta: Meta<typeof ExampleSwitch> = {
  title: "3. Patterns/Example/ExampleSwitch",
  component: ExampleSwitch,
  args: {
    chosen: "mortgage",
    details: exampleDetails("mortgage"),
    offered: ["renting", "mortgage"],
    onPick: () => undefined,
  },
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

/** Text at 200% on the narrowest phone (320px): one example under the other, none cut off. */
export const LargeText: Story = {
  globals: { viewport: { value: "mobile1" } },
  play: async ({ canvasElement }) => {
    const page = canvasElement.ownerDocument.documentElement;
    page.style.fontSize = "200%";
    try {
      for (const control of within(canvasElement).getAllByRole("button")) {
        const { left, right } = control.getBoundingClientRect();
        await expect(left).toBeGreaterThanOrEqual(0);
        await expect(right).toBeLessThanOrEqual(page.clientWidth);
      }
    } finally {
      page.style.fontSize = "";
    }
  },
};
