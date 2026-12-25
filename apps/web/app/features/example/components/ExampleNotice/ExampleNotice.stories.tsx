import type { Meta, StoryObj } from "@storybook/react";
import { MemoryRouter } from "react-router";
import { expect, screen } from "storybook/test";
import { ExampleNotice } from "./ExampleNotice";

const meta: Meta<typeof ExampleNotice> = {
  title: "3. Patterns/Example/ExampleNotice",
  component: ExampleNotice,
  args: { open: true, onOpenChange: () => undefined },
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
type Story = StoryObj<typeof ExampleNotice>;

export const Open: Story = {
  tags: ["visual"],
  play: async () => {
    await expect(
      await screen.findByRole("dialog", { name: "This is an example" }),
    ).toBeInTheDocument();
  },
};

export const OpenDark: Story = { ...Open, globals: { theme: "dark" } };
