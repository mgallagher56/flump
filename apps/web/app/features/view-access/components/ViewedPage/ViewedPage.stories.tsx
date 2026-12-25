import { VIEWED } from "@flump/copy/viewAccess";
import type { Meta, StoryObj } from "@storybook/react";
import { fn, within } from "storybook/test";
import { ALL_FIGURES, TAX_ONLY_FIGURES } from "../../fixtures";
import { ViewedPage } from "./ViewedPage";

const meta: Meta<typeof ViewedPage> = {
  title: "6. Pages/View-only access/ViewedPage",
  tags: ["visual"],
  component: ViewedPage,
  parameters: { layout: "fullscreen" },
  args: {
    name: "Alex",
    currency: "GBP",
    figures: ALL_FIGURES,
    figuresOn: "2026-12-25",
    endsOn: "2027-03-25",
    onPrint: fn(),
    onLeave: fn(),
    leaving: false,
    leaveError: null,
  },
};

export default meta;
type Story = StoryObj<typeof ViewedPage>;

export const Everything: Story = {};
export const EverythingDark: Story = { globals: { theme: "dark" } };
export const OneTaxYearNoName: Story = { args: { figures: TAX_ONLY_FIGURES, name: null } };
export const LeaveFailed: Story = {
  args: { leaveError: VIEWED.leaveFailed },
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Stop looking at Alex's finances" }));
    await userEvent.click(within(document.body).getByRole("button", { name: "Stop looking" }));
  },
};
