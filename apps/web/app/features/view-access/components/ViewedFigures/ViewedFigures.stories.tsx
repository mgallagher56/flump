import type { Meta, StoryObj } from "@storybook/react";
import { ALL_FIGURES, EMPTY_FIGURES, NO_FIGURES, TAX_ONLY_FIGURES } from "../../fixtures";
import { ViewedFigures } from "./ViewedFigures";

const meta: Meta<typeof ViewedFigures> = {
  title: "6. Pages/View-only access/ViewedFigures",
  component: ViewedFigures,
  args: {
    name: "Alex",
    currency: "GBP",
    figures: ALL_FIGURES,
    figuresOn: "2026-12-25",
    endsOn: "2027-03-25",
  },
};

export default meta;
type Story = StoryObj<typeof ViewedFigures>;

export const Everything: Story = {};
export const EverythingDark: Story = { globals: { theme: "dark" } };
export const OneTaxYear: Story = { args: { figures: TAX_ONLY_FIGURES } };
export const NothingSaved: Story = { args: { figures: EMPTY_FIGURES, name: null } };
export const NothingThere: Story = { args: { figures: NO_FIGURES } };
