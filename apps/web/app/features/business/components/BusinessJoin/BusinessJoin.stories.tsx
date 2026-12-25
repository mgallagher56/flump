import type { Meta, StoryObj } from "@storybook/react";
import { BusinessJoin } from "./BusinessJoin";

const meta: Meta<typeof BusinessJoin> = {
  title: "3. Patterns/Business/BusinessJoin",
  component: BusinessJoin,
  parameters: { layout: "fullscreen" },
  args: {
    outcome: "ready",
    invitation: { business: "Acme Ltd", ownerName: "Alex", name: "Priya", role: "bookkeeper" },
    linkMark: "",
    joining: false,
  },
};

export default meta;
type Story = StoryObj<typeof BusinessJoin>;

export const Ready: Story = { tags: ["visual"] };
export const Unusable: Story = { args: { outcome: "unusable", invitation: null } };
export const AlreadyInABusiness: Story = { args: { outcome: "already", invitation: null } };
