import type { Meta, StoryObj } from "@storybook/react";
import { PlusTag } from "./PlusTag";

const meta: Meta<typeof PlusTag> = {
  title: "3. Patterns/Example/PlusTag",
  component: PlusTag,
};

export default meta;
type Story = StoryObj<typeof PlusTag>;

export const Default: Story = {};
export const Dark: Story = { globals: { theme: "dark" } };
