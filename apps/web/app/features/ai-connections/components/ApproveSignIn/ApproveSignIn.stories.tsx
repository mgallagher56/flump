import type { Meta, StoryObj } from "@storybook/react";
import { ApproveSignIn } from "./ApproveSignIn";

const meta: Meta<typeof ApproveSignIn> = {
  title: "6. Pages/Connect AI/ApproveSignIn",
  tags: ["visual"],
  component: ApproveSignIn,
  args: {
    outcome: "ready",
    appName: "claude.ai",
    email: "sam@example.com",
    sharedNames: ["Accounts and balances", "Budget"],
    sharesDetails: false,
    mark: "mark",
    canAnswer: true,
    sending: null,
  },
};

export default meta;
type Story = StoryObj<typeof ApproveSignIn>;

export const NamedApp: Story = {};
export const UnnamedAppWithDetails: Story = { args: { appName: null, sharesDetails: true } };
export const NotReadyYet: Story = { args: { canAnswer: false }, tags: ["!visual"] };
export const Sending: Story = { args: { sending: "approve" } };
export const Cancelled: Story = { args: { outcome: "cancelled" } };
export const Ended: Story = { args: { outcome: "ended" } };
export const NothingShared: Story = { args: { outcome: "needsData", sharedNames: [] } };
export const NeedsPlus: Story = { args: { outcome: "needsPlus" } };
export const NotAllowed: Story = { args: { outcome: "notAllowed" } };
export const SignInAgain: Story = { args: { outcome: "signInAgain" } };
export const Busy: Story = { args: { outcome: "busy" } };
export const Unavailable: Story = { args: { outcome: "unavailable" } };
