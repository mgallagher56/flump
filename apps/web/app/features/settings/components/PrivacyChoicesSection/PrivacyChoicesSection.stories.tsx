import { setVisitCountingOff } from "@repo/ui/analytics";
import type { Meta, StoryObj } from "@storybook/react";
import { expect, screen, userEvent, waitFor, within } from "storybook/test";
import { VISIT_COUNT_SWITCH_LABEL } from "../VisitCountSetting/VisitCountSetting";
import { PRIVACY_CHOICES, PrivacyChoicesSection } from "./PrivacyChoicesSection";

const meta: Meta<typeof PrivacyChoicesSection> = {
  title: "3. Patterns/Settings/PrivacyChoicesSection",
  component: PrivacyChoicesSection,
  parameters: { layout: "padded" },
  beforeEach: () => {
    setVisitCountingOff(false);
    return () => setVisitCountingOff(false);
  },
};

export default meta;
type Story = StoryObj<typeof PrivacyChoicesSection>;

const play: Story["play"] = async ({ canvasElement }) => {
  const canvas = within(canvasElement);
  await expect(
    within(canvas.getByRole("list", { name: "Legal pages" })).getAllByRole("link"),
  ).toHaveLength(4);
  const choices = canvas.getByRole("button", { name: PRIVACY_CHOICES });
  await userEvent.click(choices);
  const counting = await screen.findByRole("switch", { name: VISIT_COUNT_SWITCH_LABEL });
  await expect(counting).toBeChecked();
  await userEvent.click(counting);
  await expect(counting).not.toBeChecked();
  await expect(window.localStorage.getItem("umami.disabled")).toBe("1");
  await userEvent.keyboard("{Escape}");
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  await waitFor(() => expect(choices).toHaveFocus());
};

export const Light: Story = { globals: { theme: "light" }, play };

export const Dark: Story = {
  globals: { theme: "dark" },
  parameters: { backgrounds: { default: "dark" } },
  play,
};
