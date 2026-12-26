import type { Meta, StoryObj } from "@storybook/react";
import { createRoutesStub } from "react-router";
import { expect, screen, waitFor } from "storybook/test";
import { SignOutWarning } from "./SignOutWarning";

const meta: Meta<typeof SignOutWarning> = {
  title: "3. Patterns/Sign in/SignOutWarning",
  component: SignOutWarning,
  args: { kind: "unused", onStay: () => undefined },
  parameters: { layout: "fullscreen" },
  decorators: [
    (Story) => {
      const Stub = createRoutesStub([{ path: "/", Component: Story }]);
      return <Stub initialEntries={["/"]} />;
    },
  ],
};

export default meta;
type Story = StoryObj<typeof SignOutWarning>;

export const Unused: Story = {
  tags: ["visual"],
  play: async () => {
    const stay = await screen.findByRole("button", { name: "Stay signed in" });
    await waitFor(() => expect(stay).toBeVisible());
  },
};

export const UnusedDark: Story = { ...Unused, globals: { theme: "dark" } };

export const Longest: Story = { args: { kind: "longest" } };
