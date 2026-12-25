import type { Meta, StoryObj } from "@storybook/react";
import { fn } from "storybook/test";
import { ENDED_ACCESS, ENDS, OPEN_ACCESS, TAX_YEARS } from "../../fixtures";
import { ChangeViewAccessPage } from "./ChangeViewAccessPage";

const IDLE = { pending: false, problem: null, error: null };
const meta: Meta<typeof ChangeViewAccessPage> = {
  title: "6. Pages/View-only access/ChangeViewAccessPage",
  tags: ["visual"],
  component: ChangeViewAccessPage,
  args: {
    person: { name: "Alex", currency: "GBP" },
    access: OPEN_ACCESS,
    taxYears: TAX_YEARS,
    ends: ENDS,
    draft: null,
    preview: { ...IDLE, shown: null },
    onPreview: fn(),
    save: { ...IDLE, saved: false },
    onSave: fn(),
    stop: { ...IDLE, stopped: false },
    onStop: fn(),
    onSignInAgain: fn(),
  },
};

export default meta;
type Story = StoryObj<typeof ChangeViewAccessPage>;

export const Changing: Story = {};
export const ChangingDark: Story = { globals: { theme: "dark" } };
export const SignInAgain: Story = {
  args: { save: { pending: false, problem: "recent-login", error: "x", saved: false } },
};
export const NothingLeft: Story = {
  args: { save: { pending: false, problem: "nothing-left", error: "x", saved: false } },
};
export const Saved: Story = { args: { save: { ...IDLE, saved: true } } };
export const Stopped: Story = { args: { stop: { ...IDLE, stopped: true } } };
export const Ended: Story = { args: { access: ENDED_ACCESS } };
