import { Button } from "@repo/ui";
import type { Meta, StoryObj } from "@storybook/react";
import { fn } from "storybook/test";
import { TAX_ONLY_FIGURES } from "../../fixtures";
import { ViewAccessPreview } from "./ViewAccessPreview";

const meta: Meta<typeof ViewAccessPreview> = {
  title: "6. Pages/View-only access/ViewAccessPreview",
  component: ViewAccessPreview,
  args: {
    name: "Alex",
    currency: "GBP",
    figuresOn: "2026-12-25",
    endsOn: "2027-03-25",
    figures: TAX_ONLY_FIGURES,
    onBack: fn(),
    children: <Button variant="primary">Make the link</Button>,
  },
};

export default meta;
type Story = StoryObj<typeof ViewAccessPreview>;

export const OneTaxYear: Story = {};
export const OneTaxYearDark: Story = { globals: { theme: "dark" } };
