import { VISIT_COUNTING_STORAGE_KEY, setVisitCountingOff } from "@repo/ui/analytics";
import type { Meta, StoryObj } from "@storybook/react";
import { expect, userEvent, within } from "storybook/test";
import { VISIT_COUNT_LABEL, VISIT_COUNT_OFF, VisitCountToggle } from "./VisitCountToggle";

const meta: Meta<typeof VisitCountToggle> = {
  title: "3. Patterns/Marketing/VisitCountToggle",
  component: VisitCountToggle,
  parameters: { layout: "padded" },
  beforeEach: () => {
    setVisitCountingOff(false);
    return () => setVisitCountingOff(false);
  },
};

export default meta;
type Story = StoryObj<typeof VisitCountToggle>;

/** Off by keyboard, then back on; the browser is left as it was. */
const play: Story["play"] = async ({ canvasElement }) => {
  const canvas = within(canvasElement);
  const button = canvas.getByRole("button", { name: VISIT_COUNT_LABEL });
  await expect(button).toHaveAttribute("aria-pressed", "false");
  button.focus();
  await userEvent.keyboard("{Enter}");
  await expect(button).toHaveAttribute("aria-pressed", "true");
  await expect(canvas.getByText(VISIT_COUNT_OFF)).toBeInTheDocument();
  await expect(window.localStorage.getItem(VISIT_COUNTING_STORAGE_KEY)).toBe("1");
  await userEvent.keyboard("{Enter}");
  await expect(button).toHaveAttribute("aria-pressed", "false");
  await expect(window.localStorage.getItem(VISIT_COUNTING_STORAGE_KEY)).toBeNull();
};

export const Light: Story = { globals: { theme: "light" }, play };

export const Dark: Story = {
  globals: { theme: "dark" },
  parameters: { backgrounds: { default: "dark" } },
  play,
};
