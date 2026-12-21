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
    const toggle = canvas.getByRole<HTMLInputElement>("switch", {
      name: "Reduce motion",
    });
    await userEvent.click(toggle);
    await expect(toggle.checked).toBe(true);
    await expect(document.documentElement.getAttribute("data-motion")).toBe("reduce");
    await userEvent.click(toggle);
    await expect(toggle.checked).toBe(false);
  },
};

export const DefaultDark: Story = { ...Default, globals: { theme: "dark" } };

/**
 * A 320px phone (mobile1): the heading sits above the switch, and the card, its long hint included,
 * fits the screen with no sideways scroll.
 */
export const Phone320: Story = {
  play: async ({ canvasElement }) => {
    await expect(window.innerWidth).toBeLessThanOrEqual(320);
    const canvas = within(canvasElement);
    const section = canvas.getByRole("region", { name: "Motion" });
    const heading = canvas.getByRole("heading", { name: "Motion" });
    const toggle = canvas.getByRole("switch", { name: "Reduce motion" });
    await expect(section.scrollWidth).toBeLessThanOrEqual(section.clientWidth);
    await expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(window.innerWidth);
    await expect(section.getBoundingClientRect().right).toBeLessThanOrEqual(window.innerWidth);
    await expect(toggle.getBoundingClientRect().top).toBeGreaterThanOrEqual(
      heading.getBoundingClientRect().bottom,
    );
  },
  globals: { viewport: { value: "mobile1" } },
};

export const Phone320Dark: Story = {
  ...Phone320,
  globals: { ...Phone320.globals, theme: "dark" },
};
