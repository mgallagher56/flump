import type { Meta, StoryObj } from "@storybook/react";
import { expect, userEvent, waitFor, within } from "storybook/test";
import { AppPhoneTour, TOUR_SCREENS } from "./AppPhoneTour";

const meta: Meta<typeof AppPhoneTour> = {
  title: "3. Patterns/Marketing/AppPhoneTour",
  tags: ["visual"],
  component: AppPhoneTour,
  parameters: { layout: "centered" },
};

export default meta;
type Story = StoryObj<typeof AppPhoneTour>;

/** Picking a screen stops the tour there, so the picture is the same each time. */
const pick =
  (key: string): Story["play"] =>
  async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const picked = TOUR_SCREENS.find((entry) => entry.key === key);
    await userEvent.click(canvas.getByText(picked?.label ?? ""));
    const screen = await canvas.findByRole<HTMLImageElement>("img", { name: picked?.shot.alt });
    // It fades in, and its picture is fetched only as the phone comes near the page's view.
    await waitFor(
      () => expect(getComputedStyle(screen.parentElement ?? screen).opacity).toBe("1"),
      {
        timeout: 3000,
      },
    );
    await waitFor(() => expect(screen.naturalWidth).toBe(720), { timeout: 3000 });
  };

export const Light: Story = { globals: { theme: "light" }, play: pick("budget") };

export const Dark: Story = {
  globals: { theme: "dark" },
  parameters: { backgrounds: { default: "dark" } },
  play: pick("check-in"),
};
