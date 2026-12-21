import { MOTION_ATTRIBUTE, OrbGroup } from "@repo/ui";
import { css } from "@repo/ui/styled-system/css";
import type { Meta, StoryObj } from "@storybook/react";
import { expect, userEvent, within } from "storybook/test";
import PauseMotionButton from "./PauseMotionButton";

/**
 * The header's Pause motion button. It shows only on a page whose header has orbs, so each story
 * renders an orb group beside it. Pressing it stops the orbs and is remembered on this device.
 */
const meta: Meta<typeof PauseMotionButton> = {
  title: "3. Patterns/Structure/PauseMotionButton",
  component: PauseMotionButton,
  tags: ["autodocs"],
  decorators: [
    (Story) => (
      <div
        className={css({
          position: "relative",
          minHeight: "140px",
          paddingTop: "2",
        })}
      >
        <Story />
        <OrbGroup area="home" />
      </div>
    ),
  ],
};

export default meta;
type Story = StoryObj<typeof PauseMotionButton>;

const pressPlay: Story["play"] = async ({ canvasElement }) => {
  const root = canvasElement.ownerDocument.documentElement;
  root.removeAttribute(MOTION_ATTRIBUTE);
  const button = within(canvasElement).getByRole("button", {
    name: "Pause motion",
  });
  await expect(button).toHaveAttribute("aria-pressed", "false");
  await expect(button).toHaveAttribute("title", "Pause motion");
  await userEvent.click(button);
  await expect(button).toHaveAttribute("aria-pressed", "true");
  await expect(button).toHaveAttribute("title", "Pause motion");
  await expect(root).toHaveAttribute(MOTION_ATTRIBUTE, "reduce");
  await expect(
    canvasElement.querySelector("[data-orb-group]")?.getAttribute("data-motion-state"),
  ).toBe("still");
  // Put the page back for the next story.
  await userEvent.click(button);
  await expect(button).toHaveAttribute("aria-pressed", "false");
};

export const Light: Story = { globals: { theme: "light" }, play: pressPlay };

export const Dark: Story = { globals: { theme: "dark" }, play: pressPlay };

/** Under 48rem: a 44px round button, its label read but not shown. */
export const Phone: Story = {
  play: async ({ canvasElement }) => {
    const button = within(canvasElement).getByRole("button", {
      name: "Pause motion",
    });
    const box = button.getBoundingClientRect();
    await expect(Math.round(box.width)).toBeGreaterThanOrEqual(44);
    await expect(Math.round(box.height)).toBeGreaterThanOrEqual(44);
  },
  globals: { viewport: { value: "mobile1" } },
};
