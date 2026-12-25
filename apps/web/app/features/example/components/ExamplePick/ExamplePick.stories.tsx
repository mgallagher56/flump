import type { Meta, StoryObj } from "@storybook/react";
import { createRoutesStub } from "react-router";
import { expect, within } from "storybook/test";
import { ExamplePick } from "./ExamplePick";

const meta: Meta<typeof ExamplePick> = {
  title: "3. Patterns/Example/ExamplePick",
  component: ExamplePick,
  args: { offered: ["renting", "mortgage"] },
  parameters: { layout: "fullscreen" },
  decorators: [
    (Story) => {
      const Stub = createRoutesStub([{ path: "/", Component: Story, action: async () => null }]);
      return <Stub initialEntries={["/"]} />;
    },
  ],
};

export default meta;
type Story = StoryObj<typeof ExamplePick>;

export const Default: Story = {
  tags: ["visual"],
  play: async ({ canvasElement }) => {
    await expect(
      await within(canvasElement).findByRole("button", { name: "Renting" }),
    ).toBeVisible();
  },
};

export const Dark: Story = { ...Default, globals: { theme: "dark" } };
