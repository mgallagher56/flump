import type { Meta, StoryObj } from "@storybook/react";
import { useState } from "react";
import { expect, userEvent, within } from "storybook/test";
import { HeldBeforeField } from "./HeldBeforeField";

const Interactive = ({ type, editing }: { type: string; editing: boolean }) => {
  const [checked, setChecked] = useState(true);
  return <HeldBeforeField checked={checked} editing={editing} type={type} onChange={setChecked} />;
};

const meta: Meta<typeof Interactive> = {
  title: "3. Patterns/Accounts/HeldBeforeField",
  component: Interactive,
  parameters: { layout: "padded" },
  args: { type: "Saving", editing: false },
};

export default meta;
type Story = StoryObj<typeof Interactive>;

export const Money: Story = {
  play: async ({ canvasElement }) => {
    const control = within(canvasElement).getByRole("switch", {
      name: "I already had this money before this month",
    });
    await expect(control).toBeChecked();
    await userEvent.click(control);
    await expect(control).not.toBeChecked();
    await userEvent.click(control);
  },
};

export const Debt: Story = { args: { type: "Credit Card" } };

export const Home: Story = { args: { type: "Property" } };

export const OwedToYou: Story = { args: { type: "Owed" } };

export const Editing: Story = { args: { editing: true } };
