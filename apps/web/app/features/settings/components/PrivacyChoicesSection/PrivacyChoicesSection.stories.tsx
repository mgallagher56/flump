import { OPTIONAL_STORAGE_KEY, STORAGE_PREFERENCE_LABEL, setOptionalStorageOff } from "@repo/ui";
import { setVisitCountingOff } from "@repo/ui/analytics";
import type { Meta, StoryObj } from "@storybook/react";
import { expect, userEvent, within } from "storybook/test";
import { VISIT_COUNT_SWITCH_LABEL } from "../VisitCountSetting/VisitCountSetting";
import { PrivacyChoicesSection } from "./PrivacyChoicesSection";

const meta: Meta<typeof PrivacyChoicesSection> = {
  title: "3. Patterns/Settings/PrivacyChoicesSection",
  component: PrivacyChoicesSection,
  parameters: { layout: "padded" },
  beforeEach: () => {
    setOptionalStorageOff(false);
    setVisitCountingOff(false);
    return () => {
      setOptionalStorageOff(false);
      setVisitCountingOff(false);
    };
  },
};

export default meta;
type Story = StoryObj<typeof PrivacyChoicesSection>;

const play: Story["play"] = async ({ canvasElement }) => {
  const canvas = within(canvasElement);
  await expect(
    within(canvas.getByRole("list", { name: "Legal pages" })).getAllByRole("link"),
  ).toHaveLength(4);
  const control = canvas.getByRole("switch", { name: STORAGE_PREFERENCE_LABEL });
  await expect(control).toBeChecked();
  await userEvent.click(control);
  await expect(control).not.toBeChecked();
  await expect(window.localStorage.getItem(OPTIONAL_STORAGE_KEY)).toBe("off");
  const counting = canvas.getByRole("switch", { name: VISIT_COUNT_SWITCH_LABEL });
  await expect(counting).toBeChecked();
  await userEvent.click(counting);
  await expect(counting).not.toBeChecked();
  await expect(window.localStorage.getItem("umami.disabled")).toBe("1");
};

export const Light: Story = { globals: { theme: "light" }, play };

export const Dark: Story = {
  globals: { theme: "dark" },
  parameters: { backgrounds: { default: "dark" } },
  play,
};
