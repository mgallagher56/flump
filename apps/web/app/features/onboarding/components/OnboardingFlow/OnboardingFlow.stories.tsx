import type { Meta, StoryObj } from "@storybook/react";
import { expect, userEvent, within } from "storybook/test";
import { OnboardingFlow } from "./OnboardingFlow";

const meta: Meta<typeof OnboardingFlow> = {
  title: "6. Pages/Onboarding/OnboardingFlow",
  tags: ["visual"],
  component: OnboardingFlow,
  parameters: { layout: "fullscreen" },
};
export default meta;
type Story = StoryObj<typeof OnboardingFlow>;

export const Start: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const panel = canvas.getByTestId("onboarding-art-panel");
    await expect(panel.getAttribute("aria-hidden")).toBe("true");
    await expect(panel.querySelector('svg[data-scene="feature-pay"]')).not.toBeNull();
    // The header h1 is never smaller than the step's h2 (pageTitle against heading.xl from md).
    const h1 = canvas.getByRole("heading", { level: 1, name: "Set up Flump" });
    const h2 = canvas.getByRole("heading", { level: 2, name: "You and income" });
    await expect(Number.parseFloat(getComputedStyle(h1).fontSize)).toBeGreaterThanOrEqual(
      Number.parseFloat(getComputedStyle(h2).fontSize),
    );
    // A framing panel never crops the picture (STYLE-GUIDE 8.3): nothing between the picture and
    // the page clips; only the orbs' own layer may.
    const picture = panel.querySelector<Element>('svg[data-variant="document"]');
    for (let el = picture.parentElement; el && el !== canvasElement; el = el.parentElement) {
      await expect(getComputedStyle(el).overflow).not.toMatch(/hidden|clip/);
    }
    await userEvent.click(canvas.getByRole("button", { name: "£45,000" }));
    await userEvent.selectOptions(canvas.getByLabelText(/where do you pay tax/i), "ENGLAND");
    await userEvent.click(canvas.getByRole("button", { name: /^next/i }));
    await expect(canvas.getByRole("heading", { level: 2, name: /housing/i })).toBeVisible();
    await expect(panel.querySelector('svg[data-scene="feature-budget"]')).not.toBeNull();
  },
};

export const StartDark: Story = {
  globals: { theme: "dark" },
  parameters: { backgrounds: { default: "dark" } },
  play: Start.play,
};

export const StartForcedColours: Story = {
  parameters: { chromatic: { forcedColors: "active" } },
  play: async (context) => {
    await Start.play?.(context);
    const forced = window.matchMedia("(forced-colors: active)").matches;
    const panel = within(context.canvasElement).getByTestId("onboarding-art-panel");
    for (const orb of panel.querySelectorAll<HTMLElement>("[data-orb-emphasis]")) {
      await expect(getComputedStyle(orb).display === "none").toBe(forced);
    }
  },
};

export const SkipEverything: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("button", { name: /^next/i }));
    await userEvent.click(canvas.getByRole("button", { name: "Skip this step" }));
    await userEvent.click(canvas.getByRole("button", { name: "Skip this step" }));
    // Skipping savings lands on the review: there is no bank step.
    await expect(canvas.getByRole("heading", { name: "Review what will be saved" })).toBeVisible();
    await expect(canvas.getByRole("button", { name: /finish and open dashboard/i })).toBeDisabled();
    // Skipped steps are never shown as complete; only income was left with Next.
    const progress = canvas.getByRole("list", { name: "Setup progress" });
    await expect(within(progress).getAllByText("Complete")).toHaveLength(1);
    await expect(within(progress).getAllByText("Skipped")).toHaveLength(2);
    await expect(within(progress).queryByText(/bank/i)).toBeNull();
  },
};

export const ActionError: Story = {
  args: { actionError: "We could not reach the server. Try again." },
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getByRole("alert")).toBeVisible();
  },
};
