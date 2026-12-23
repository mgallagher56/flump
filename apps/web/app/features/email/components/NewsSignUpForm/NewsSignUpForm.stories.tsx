import type { Meta, StoryObj } from "@storybook/react";
import { createRoutesStub } from "react-router";
import { expect, within } from "storybook/test";
import { NewsSignUpForm } from "./NewsSignUpForm";

const meta: Meta<typeof NewsSignUpForm> = {
  title: "3. Patterns/Email/NewsSignUpForm",
  component: NewsSignUpForm,
  parameters: { layout: "fullscreen" },
  args: { privacyUrl: "https://flump.example/privacy", result: null },
  // The page holds a router Form, so each story renders inside a one-route stub.
  decorators: [
    (Story) => {
      const Stub = createRoutesStub([{ path: "/", Component: Story, action: async () => null }]);
      return <Stub initialEntries={["/"]} />;
    },
  ],
};

export default meta;
type Story = StoryObj<typeof NewsSignUpForm>;

export const Ask: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(await canvas.findByRole("textbox", { name: "Email address" })).toBeDefined();
    await expect(canvas.getByRole("link", { name: "privacy notice" })).toBeDefined();
  },
};

export const Sent: Story = { args: { result: { outcome: "sent" } } };

export const Mistyped: Story = { args: { result: { outcome: "invalid" } } };

export const Failed: Story = { args: { result: { outcome: "failed" } } };

export const AskDark: Story = { globals: { theme: "dark" } };

export const SentDark: Story = {
  args: { result: { outcome: "sent" } },
  globals: { theme: "dark" },
};
