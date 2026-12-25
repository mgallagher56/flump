import type { Meta, StoryObj } from "@storybook/react";
import { HeaderPlusTag } from "./HeaderPlusTag";

const meta: Meta<typeof HeaderPlusTag> = {
  title: "3. Patterns/Navigation/HeaderPlusTag",
  component: HeaderPlusTag,
  parameters: { layout: "padded" },
};

export default meta;
type Story = StoryObj<typeof HeaderPlusTag>;

export const Default: Story = {};
export const Dark: Story = { globals: { theme: "dark" } };
