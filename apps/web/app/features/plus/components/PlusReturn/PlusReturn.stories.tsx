import type { Meta, StoryObj } from "@storybook/react";
import { expect, within } from "storybook/test";
import { PlusReturn } from "./PlusReturn";

const meta: Meta<typeof PlusReturn> = {
  title: "6. Pages/Plus/PlusReturn",
  tags: ["visual"],
  component: PlusReturn,
  parameters: { layout: "fullscreen" },
  args: { status: "checking" },
};

export default meta;
type Story = StoryObj<typeof PlusReturn>;

export const Checking: Story = {
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getByRole("status")).toHaveTextContent(
      "This usually takes a few seconds.",
    );
  },
};

export const CheckingDark: Story = { ...Checking, globals: { theme: "dark" } };

export const HasPlus: Story = {
  args: { status: "plus" },
  play: async ({ canvasElement }) => {
    await expect(
      within(canvasElement).getByRole("link", { name: "Go to the app" }),
    ).toHaveAttribute("href", "/app");
  },
};

export const HasPlusDark: Story = { ...HasPlus, globals: { theme: "dark" } };

export const TakingLonger: Story = {
  args: { status: "timeout" },
  play: async ({ canvasElement }) => {
    await expect(
      within(canvasElement).getByRole("link", { name: "Go to Settings" }),
    ).toHaveAttribute("href", "/app/settings?tab=security");
  },
};

export const TakingLongerDark: Story = { ...TakingLonger, globals: { theme: "dark" } };
