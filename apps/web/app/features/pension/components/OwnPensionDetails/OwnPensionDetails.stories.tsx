import type { Meta, StoryObj } from "@storybook/react";
import { expect, within } from "storybook/test";
import { OwnPensionDetails } from "./OwnPensionDetails";

const meta: Meta<typeof OwnPensionDetails> = {
  title: "3. Patterns/Pension/OwnPensionDetails",
  tags: ["visual"],
  component: OwnPensionDetails,
  parameters: { layout: "padded" },
  args: { income: 60_000, savedPercent: 0 },
};

export default meta;
type Story = StoryObj<typeof OwnPensionDetails>;

export const Saved: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getAllByText("£60,000 a year")[0]).toBeDefined();
    await expect(
      canvas.getAllByRole("link", { name: "Open Self Assessment" })[0]?.getAttribute("href"),
    ).toBe("/app/self-assessment");
  },
};

/** A rate saved in the profile, which this page leaves out. */
export const PercentInProfile: Story = {
  args: { savedPercent: 5 },
  play: async ({ canvasElement }) => {
    await expect(
      within(canvasElement).getAllByText(/The 5% contribution in your profile is left out/)[0],
    ).toBeDefined();
  },
};

export const NoIncome: Story = { args: { income: null } };
