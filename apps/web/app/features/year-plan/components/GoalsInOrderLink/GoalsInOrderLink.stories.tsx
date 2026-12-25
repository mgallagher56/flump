import { FEATURE_KEYS } from "@flump/api-contract";
import type { Meta, StoryObj } from "@storybook/react";
import { expect, within } from "storybook/test";
import { RolloutFeaturesContext } from "~/hooks/useRolloutFeatures";
import { GoalsInOrderLink } from "./GoalsInOrderLink";

const meta: Meta<typeof GoalsInOrderLink> = {
  title: "3. Patterns/Budget/GoalsInOrderLink",
  component: GoalsInOrderLink,
  parameters: { layout: "padded" },
  decorators: [
    (Story) => (
      <RolloutFeaturesContext value={[...FEATURE_KEYS]}>
        <Story />
      </RolloutFeaturesContext>
    ),
  ],
};

export default meta;
type Story = StoryObj<typeof GoalsInOrderLink>;

const play: Story["play"] = async ({ canvasElement }) => {
  await expect(
    within(canvasElement).getByRole("link", { name: "See your goals and debts in order" }),
  ).toHaveAttribute("href", "/app/year-plan#goals-in-order");
};

export const Light: Story = { globals: { theme: "light" }, play };

export const Dark: Story = { globals: { theme: "dark" }, play };
