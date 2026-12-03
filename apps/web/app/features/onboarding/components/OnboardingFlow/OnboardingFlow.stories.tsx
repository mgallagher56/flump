import type { Meta, StoryObj } from "@storybook/react";
import { expect, userEvent, within } from "storybook/test";
import { OnboardingFlow } from "./OnboardingFlow";

const meta: Meta<typeof OnboardingFlow> = {
  title: "6. Pages/Onboarding/OnboardingFlow",
  component: OnboardingFlow,
  parameters: { layout: "fullscreen" },
};
export default meta;
type Story = StoryObj<typeof OnboardingFlow>;

export const Start: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const panel = canvas.getAllByTestId("onboarding-art-panel")[0] as HTMLElement;
    await expect(panel.getAttribute("aria-hidden")).toBe("true");
    await expect(panel.querySelector('svg[data-scene="feature-pay"]')).not.toBeNull();
    await userEvent.click(canvas.getAllByRole("button", { name: "£45,000" })[0] as HTMLElement);
    await userEvent.selectOptions(
      canvas.getAllByLabelText(/where do you pay tax/i)[0] as HTMLElement,
      "ENGLAND",
    );
    await userEvent.click(canvas.getAllByRole("button", { name: /^next/i })[0] as HTMLElement);
    await expect(canvas.getAllByRole("heading", { level: 2, name: /housing/i })[0]).toBeVisible();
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
    const panel = within(context.canvasElement).getAllByTestId(
      "onboarding-art-panel",
    )[0] as HTMLElement;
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
