import type { Meta, StoryObj } from "@storybook/react";
import { fn } from "storybook/test";
import { EMPTY_VIEW, HOUSEHOLD_VIEW } from "../../fixtures";
import { ClearViewPage } from "./ClearViewPage";

const meta: Meta<typeof ClearViewPage> = {
  title: "6. Pages/Home/ClearViewPage",
  tags: ["visual"],
  component: ClearViewPage,
  parameters: { layout: "fullscreen" },
  args: {
    view: HOUSEHOLD_VIEW,
    date: "25 Dec 2026",
    checkIn: { to: "/app/accounts/history", label: "Start monthly check-in" },
    settingsAt: "/app/settings",
    contactAt: "https://flump.example/contact",
    updateAt: { accounts: "/app/accounts", budget: "/app/budget" },
    onPrint: fn(),
    onSwitch: fn(),
    switching: false,
    switchFailed: false,
  },
};

export default meta;
type Story = StoryObj<typeof ClearViewPage>;

export const Household: Story = {};
export const HouseholdDark: Story = { globals: { theme: "dark" } };
export const NothingSaved: Story = { args: { view: EMPTY_VIEW } };
export const SwitchFailed: Story = { args: { switchFailed: true } };
