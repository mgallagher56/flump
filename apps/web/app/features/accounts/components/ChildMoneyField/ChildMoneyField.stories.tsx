import type { Meta, StoryObj } from "@storybook/react";
import { useState } from "react";
import { expect, userEvent, within } from "storybook/test";
import { ChildMoneyField } from "./ChildMoneyField";

const Interactive = ({ initial, fixedOn }: { initial: boolean; fixedOn: boolean }) => {
  const [checked, setChecked] = useState(initial);
  return <ChildMoneyField checked={checked} fixedOn={fixedOn} onChange={setChecked} />;
};

const meta: Meta<typeof Interactive> = {
  title: "3. Patterns/Accounts/ChildMoneyField",
  component: Interactive,
  parameters: { layout: "padded" },
  args: { initial: false, fixedOn: false },
};

export default meta;
type Story = StoryObj<typeof Interactive>;

export const Off: Story = {
  play: async ({ canvasElement }) => {
    const control = within(canvasElement).getByRole("switch", { name: "This is a child's money" });
    await expect(control).not.toBeChecked();
    await userEvent.click(control);
    await expect(control).toBeChecked();
    await userEvent.click(control);
  },
};

export const On: Story = { args: { initial: true } };

/** A Junior ISA is always a child's money, so the switch is on and cannot be turned off. */
export const JuniorIsa: Story = {
  args: { fixedOn: true },
  play: async ({ canvasElement }) => {
    const control = within(canvasElement).getByRole("switch", { name: "This is a child's money" });
    await expect(control).toBeChecked();
    await expect(control).toBeDisabled();
  },
};
