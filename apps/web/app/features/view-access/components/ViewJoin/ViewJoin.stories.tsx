import type { Meta, StoryObj } from "@storybook/react";
import { ViewJoin } from "./ViewJoin";

const meta: Meta<typeof ViewJoin> = {
  title: "6. Pages/View-only access/ViewJoin",
  tags: ["visual"],
  component: ViewJoin,
  args: {
    outcome: "ready",
    email: "sam@example.com",
    signedIn: true,
    linkMark: "mark",
    opening: false,
    supportEmail: "help@example.com",
    privacyHref: "https://flump.example/privacy",
  },
};

export default meta;
type Story = StoryObj<typeof ViewJoin>;

export const SignedIn: Story = {};
export const SignedInDark: Story = { globals: { theme: "dark" } };
export const SignedOut: Story = { args: { signedIn: false, email: null } };
export const WrongEmail: Story = { args: { outcome: "wrongEmail" } };
export const Unusable: Story = { args: { outcome: "unusable" } };
export const Busy: Story = { args: { outcome: "busy" } };
export const Unavailable: Story = { args: { outcome: "unavailable" } };
