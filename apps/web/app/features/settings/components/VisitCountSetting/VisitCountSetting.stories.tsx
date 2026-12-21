import { setVisitCountingOff, VISIT_COUNTING_STORAGE_KEY } from "@repo/ui/analytics";
import type { Meta, StoryObj } from "@storybook/react";
import { expect, userEvent, within } from "storybook/test";
import {
  VISIT_COUNT_SWITCH_LABEL,
  VISIT_COUNT_SWITCH_OFF,
  VisitCountSetting,
} from "./VisitCountSetting";

const meta: Meta<typeof VisitCountSetting> = {
  title: "3. Patterns/Settings/VisitCountSetting",
  component: VisitCountSetting,
  parameters: { layout: "padded" },
  beforeEach: () => {
    setVisitCountingOff(false);
    return () => setVisitCountingOff(false);
  },
};

export default meta;
type Story = StoryObj<typeof VisitCountSetting>;

const play: Story["play"] = async ({ canvasElement }) => {
  const canvas = within(canvasElement);
  const control = canvas.getByRole("switch", { name: VISIT_COUNT_SWITCH_LABEL });
  await expect(control).toBeChecked();
  await userEvent.click(control);
  await expect(control).not.toBeChecked();
  await expect(canvas.getByText(VISIT_COUNT_SWITCH_OFF)).toBeInTheDocument();
  await expect(window.localStorage.getItem(VISIT_COUNTING_STORAGE_KEY)).toBe("1");
  await userEvent.click(control);
  await expect(window.localStorage.getItem(VISIT_COUNTING_STORAGE_KEY)).toBeNull();
  // The keyboard: Space on the focused switch turns it off and on again.
  control.focus();
  await userEvent.keyboard(" ");
  await expect(control).not.toBeChecked();
  await expect(window.localStorage.getItem(VISIT_COUNTING_STORAGE_KEY)).toBe("1");
  await userEvent.keyboard(" ");
  await expect(control).toBeChecked();
  await expect(window.localStorage.getItem(VISIT_COUNTING_STORAGE_KEY)).toBeNull();
};

export const Light: Story = { globals: { theme: "light" }, play };

export const Dark: Story = {
  globals: { theme: "dark" },
  parameters: { backgrounds: { default: "dark" } },
  play,
};
