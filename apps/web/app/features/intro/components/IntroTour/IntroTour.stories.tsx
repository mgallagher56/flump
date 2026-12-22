import { SECTION_SWITCH_KEYS, TOUR_AREA_KEYS } from "@flump/api-contract";
import type { Meta, StoryObj } from "@storybook/react";
import { expect, fn, userEvent, within } from "storybook/test";
import { IntroTour } from "./IntroTour";

const meta: Meta<typeof IntroTour> = {
  title: "6. Pages/Intro/IntroTour",
  tags: ["visual"],
  component: IntroTour,
  parameters: { layout: "fullscreen" },
  args: {
    areas: TOUR_AREA_KEYS,
    switches: SECTION_SWITCH_KEYS,
    onSkip: fn(),
    onStart: fn(),
  },
};
export default meta;
type Story = StoryObj<typeof IntroTour>;

export const Welcome: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(
      canvas.getAllByRole("heading", { level: 1, name: "Welcome to Flump" })[0],
    ).toBeVisible();
    await userEvent.click(canvas.getAllByRole("button", { name: "Show me around" })[0]);
    await expect(
      canvas.getAllByRole("heading", { level: 1, name: "Know your take-home pay" })[0],
    ).toBeVisible();
  },
};

export const WelcomeDark: Story = { globals: { theme: "dark" } };

/** The way on stays where it is from one screen to the next, whatever the words' length. */
export const SteadyButtons: Story = {
  tags: ["!visual"],
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const next = () => canvas.getAllByTestId("intro-tour-next")[0];
    const middle = () => {
      const box = next().getBoundingClientRect();
      return box.top + box.height / 2;
    };
    const first = middle();
    for (let step = 1; step <= TOUR_AREA_KEYS.length; step += 1) {
      await userEvent.click(next());
      await expect(Math.abs(middle() - first)).toBeLessThanOrEqual(2);
    }
  },
};

export const PayArrow: Story = { args: { initialScreen: 1 } };

export const DebtToast: Story = { args: { initialScreen: 3 }, globals: { theme: "dark" } };

export const Switches: Story = {
  args: { initialScreen: 6 },
  play: async ({ args, canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getAllByRole("switch", { name: /Self Assessment/ })[0]);
    await userEvent.click(canvas.getAllByRole("button", { name: "Start setting up" })[0]);
    await expect(args.onStart).toHaveBeenCalledWith({
      tax: true,
      mortgage: false,
      landlord: false,
      invoicing: false,
    });
  },
};

export const SwitchesDark: Story = { args: { initialScreen: 6 }, globals: { theme: "dark" } };

export const SaveFailed: Story = {
  args: {
    initialScreen: 6,
    error: "We could not save that change. Nothing has changed. Try again.",
  },
};

export const EarlyAccess: Story = { args: { areas: ["pay", "budget"], switches: [] } };
