import type { Meta, StoryObj } from "@storybook/react";
import { expect, within } from "storybook/test";
import { AdvertReportSection } from "./AdvertReportSection";

const meta: Meta<typeof AdvertReportSection> = {
  title: "3. Patterns/Settings/AdvertReportSection",
  component: AdvertReportSection,
  parameters: { layout: "padded" },
  args: {
    adverts: [
      { advert: "meta-budget-jan", accounts: 1240, setUps: 812, paying: 37 },
      { advert: "google-tax-feb", accounts: 96, setUps: 71, paying: 4 },
    ],
  },
};

export default meta;
type Story = StoryObj<typeof AdvertReportSection>;

const play: Story["play"] = async ({ canvasElement }) => {
  await expect(within(canvasElement).getByText("1,240")).toBeVisible();
};

export const Light: Story = { globals: { theme: "light" }, play };

export const Dark: Story = {
  globals: { theme: "dark" },
  parameters: { backgrounds: { default: "dark" } },
  play,
};

export const Empty: Story = { args: { adverts: [] } };

export const NotLoaded: Story = { args: { adverts: null } };
