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
