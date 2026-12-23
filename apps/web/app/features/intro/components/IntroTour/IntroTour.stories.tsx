import { SETUP_PICK_KEYS } from "@flump/api-contract";
import { SETUP_QUESTION } from "@flump/copy/onboarding";
import type { Meta, StoryObj } from "@storybook/react";
import { expect, fn, userEvent, within } from "storybook/test";
import { IntroTour } from "./IntroTour";

const meta: Meta<typeof IntroTour> = {
  title: "6. Pages/Intro/IntroTour",
  tags: ["visual"],
  component: IntroTour,
  parameters: { layout: "fullscreen" },
  args: {
    features: null,
    offered: SETUP_PICK_KEYS,
    onFinish: fn(),
    onGoStraightTo: fn(),
  },
};
export default meta;
type Story = StoryObj<typeof IntroTour>;

export const Welcome: Story = {};

export const WelcomeDark: Story = { globals: { theme: "dark" } };

export const Question: Story = { args: { initialScreen: 1, initialPicks: ["debt", "splitCosts"] } };

export const QuestionDark: Story = { ...Question, globals: { theme: "dark" } };

/** Only Group expenses picked: it needs no figures, so there is a way straight in. */
export const StraightIn: Story = {
  args: { initialScreen: 1, initialPicks: ["splitCosts"] },
  play: async ({ args, canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(
      canvas.getAllByRole("button", { name: SETUP_QUESTION.goStraightTo("Group expenses") })[0],
    );
    await expect(args.onGoStraightTo).toHaveBeenCalledWith(
      "splitCosts",
      ["splitCosts"],
      ["splitCosts"],
    );
  },
};

/** The way on stays where it is from one tour screen to the next, whatever the words' length. */
export const SteadyButtons: Story = {
  tags: ["!visual"],
  args: { initialScreen: 2, initialPicks: ["debt", "pension"] },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const next = () => canvas.getAllByTestId("intro-tour-next")[0];
    const middle = () => {
      const box = next().getBoundingClientRect();
      return box.top + box.height / 2;
    };
    const first = middle();
    for (let step = 1; step <= 2; step += 1) {
      await userEvent.click(next());
      await expect(Math.abs(middle() - first)).toBeLessThanOrEqual(2);
    }
  },
};

export const BudgetArrow: Story = { args: { initialScreen: 2 } };

export const DebtToast: Story = {
  args: { initialScreen: 3, initialPicks: ["debt"] },
  globals: { theme: "dark" },
};

export const SaveFailed: Story = {
  args: {
    initialScreen: 2,
    error: "We could not save that change. Nothing has changed. Try again.",
  },
};
