import { css } from "@repo/ui/styled-system/css";
import type { Meta, StoryObj } from "@storybook/react";
import { expect, within } from "storybook/test";
import { SharingCard } from "./SharingCard";

const meta: Meta<typeof SharingCard> = {
  title: "3. Patterns/Marketing/SharingCard",
  component: SharingCard,
  parameters: { layout: "padded" },
  decorators: [
    (Story) => (
      <div className={css({ maxWidth: "480px", color: "text.primary" })}>
        <Story />
      </div>
    ),
  ],
  args: {
    title: "What the other person sees",
    kind: "shown",
    items: ["Whether it is joint", "A shared account's name, type and monthly balances"],
  },
};

export default meta;
type Story = StoryObj<typeof SharingCard>;

const assertContent: Story["play"] = async ({ canvasElement }) => {
  const canvas = within(canvasElement);
  await expect(
    canvas.getByRole("heading", { level: 3, name: "What the other person sees" }),
  ).toBeVisible();
  await expect(canvas.getAllByRole("listitem")).toHaveLength(2);
};

export const Light: Story = { globals: { theme: "light" }, play: assertContent };

export const Dark: Story = {
  globals: { theme: "dark" },
  parameters: { backgrounds: { default: "dark" } },
  play: assertContent,
};

export const Kept: Story = {
  args: { title: "What stays with you", kind: "kept", items: ["How much you earn"] },
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getByText("How much you earn")).toBeVisible();
  },
};
