import type { Meta, StoryObj } from "@storybook/react";
import { expect, userEvent, within } from "storybook/test";
import { MotionSetting } from "./MotionSetting";

const meta: Meta<typeof MotionSetting> = {
  title: "3. Patterns/Settings/MotionSetting",
  component: MotionSetting,
  parameters: { layout: "padded" },
};

export default meta;
type Story = StoryObj<typeof MotionSetting>;

export const Default: Story = {
  play: async ({ canvasElement }) => {
    localStorage.removeItem("flump-motion");
    document.documentElement.removeAttribute("data-motion");
    const canvas = within(canvasElement);
    const toggle = canvas.getByRole("switch", { name: "Reduce motion" }) as HTMLInputElement;
    await userEvent.click(toggle);
    await expect(toggle.checked).toBe(true);
    await expect(document.documentElement.getAttribute("data-motion")).toBe("reduce");
    await userEvent.click(toggle);
    await expect(toggle.checked).toBe(false);
  },
};

export const DefaultDark: Story = { ...Default, globals: { theme: "dark" } };

export const ForcedColours: Story = {
  parameters: { chromatic: { forcedColors: "active" } },
};
