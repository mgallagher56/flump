import type { Meta, StoryObj } from "@storybook/react";
import { expect, userEvent, within } from "storybook/test";
import { TaxEstimateNotice } from "./TaxEstimateNotice";

/** The Storybook preview renders every story side by side in light and dark. */
const meta: Meta<typeof TaxEstimateNotice> = {
  title: "3. Patterns/Tax/TaxEstimateNotice",
  component: TaxEstimateNotice,
  tags: ["autodocs"],
  args: { scottish: false, shareNotice: null },
};

export default meta;
type Story = StoryObj<typeof TaxEstimateNotice>;

export const Light: Story = {
  globals: { theme: "light" },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole("note", { name: "Unverified estimate" })).toBeTruthy();
  },
};

export const Dark: Story = { globals: { theme: "dark" } };

/** The popover open: the fixed caveat and the full guidance notice. */
export const DetailOpen: Story = {
  globals: { theme: "light" },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("button", { name: "About this estimate" }));
    await expect(
      within(canvasElement.ownerDocument.body).getByText(/Guidance, not advice\./),
    ).toBeTruthy();
  },
};

/** A Scottish taxpayer with rental records not yet linked to a property. */
export const WithNotes: Story = {
  globals: { theme: "light" },
  args: { scottish: true, shareNotice: "no-rental-property" },
};
