import type { Meta, StoryObj } from "@storybook/react";
import { createRoutesStub } from "react-router";
import { expect, within } from "storybook/test";
import { NewsConfirmNotice } from "./NewsConfirmNotice";

const meta: Meta<typeof NewsConfirmNotice> = {
  title: "3. Patterns/Email/NewsConfirmNotice",
  component: NewsConfirmNotice,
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
type Story = StoryObj<typeof NewsConfirmNotice>;

export const Ask: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(
      await canvas.findByRole("heading", { name: "Confirm your email address" }),
    ).toBeDefined();
    await expect(canvas.getByRole("button", { name: "Sign me up" })).toBeDefined();
  },
};

export const Done: Story = { args: { outcome: "done" } };

export const Failed: Story = { args: { outcome: "failed" } };

export const LinkNoLongerWorks: Story = { args: { outcome: "invalid" } };

export const AskDark: Story = { globals: { theme: "dark" } };

export const DoneDark: Story = { args: { outcome: "done" }, globals: { theme: "dark" } };
