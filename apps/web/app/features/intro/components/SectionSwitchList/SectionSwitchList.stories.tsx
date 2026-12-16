import { SECTION_SWITCH_KEYS } from "@flump/api-contract";
import type { Meta, StoryObj } from "@storybook/react";
import { expect, fn, userEvent, within } from "storybook/test";
import { SectionSwitchList } from "./SectionSwitchList";

const meta: Meta<typeof SectionSwitchList> = {
  title: "3. Patterns/Intro/SectionSwitchList",
  component: SectionSwitchList,
  parameters: { layout: "padded" },
  args: {
    switches: SECTION_SWITCH_KEYS,
    isOn: (key) => key === "tax",
    onChange: fn(),
    idPrefix: "story-switch",
  },
};
export default meta;
type Story = StoryObj<typeof SectionSwitchList>;

export const Default: Story = {
  play: async ({ args, canvasElement }) => {
    const toggle = within(canvasElement).getAllByRole("switch", {
      name: /Landlord and buy to let/,
    })[0];
    await userEvent.click(toggle);
    await expect(args.onChange).toHaveBeenCalledWith("landlord", true);
  },
};

export const Disabled: Story = { args: { disabled: true } };

export const Dark: Story = { globals: { theme: "dark" } };
