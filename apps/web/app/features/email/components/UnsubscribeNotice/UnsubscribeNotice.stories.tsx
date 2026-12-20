import type { Meta, StoryObj } from "@storybook/react";
import { createRoutesStub } from "react-router";
import { expect, within } from "storybook/test";
import { UnsubscribeNotice } from "./UnsubscribeNotice";

const meta: Meta<typeof UnsubscribeNotice> = {
  title: "3. Patterns/Email/UnsubscribeNotice",
  component: UnsubscribeNotice,
  tags: ["visual"],
  parameters: { layout: "fullscreen" },
  args: { token: "sample-token", outcome: null },
  // The notice holds a router Form, so each story renders inside a one-route stub.
  decorators: [
    (Story) => {
      const Stub = createRoutesStub([{ path: "/", Component: Story, action: async () => null }]);
      return <Stub initialEntries={["/"]} />;
    },
  ],
};

export default meta;
type Story = StoryObj<typeof UnsubscribeNotice>;

export const Ask: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(
      await canvas.findByRole("heading", { name: "Stop check-in reminder emails" }),
    ).toBeDefined();
    await expect(canvas.getByRole("button", { name: "Stop reminder emails" })).toBeDefined();
  },
};

export const Done: Story = { args: { outcome: "done" } };

export const Failed: Story = { args: { outcome: "failed" } };

export const NoToken: Story = { args: { token: null } };

export const AskDark: Story = { globals: { theme: "dark" } };

export const DoneDark: Story = { args: { outcome: "done" }, globals: { theme: "dark" } };
