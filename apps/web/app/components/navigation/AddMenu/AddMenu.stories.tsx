import { Button } from "@repo/ui";
import type { Meta, StoryObj } from "@storybook/react";
import { ADD_BUTTON_ID } from "../AddButton/addButtonId";
import { AddMenu } from "./AddMenu";

const meta: Meta<typeof AddMenu> = {
  title: "3. Patterns/Navigation/AddMenu",
  component: AddMenu,
  args: { trigger: <Button id={ADD_BUTTON_ID}>Add</Button>, initiallyOpen: true },
};
export default meta;
type Story = StoryObj<typeof AddMenu>;

export const Open: Story = {};
export const OpenDark: Story = { globals: { theme: "dark" } };
