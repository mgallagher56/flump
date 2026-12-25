import type { Meta, StoryObj } from "@storybook/react";
import { ThingsToTry } from "./ThingsToTry";

const meta: Meta<typeof ThingsToTry> = {
  title: "3. Patterns/Plan a change/ThingsToTry",
  component: ThingsToTry,
};

export default meta;
type Story = StoryObj<typeof ThingsToTry>;

export const Default: Story = { tags: ["visual"] };
