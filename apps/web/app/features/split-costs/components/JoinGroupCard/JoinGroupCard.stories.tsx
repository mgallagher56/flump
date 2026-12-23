import { SPLIT_JOIN } from "@flump/copy/splitCosts";
import type { Meta, StoryObj } from "@storybook/react";
import { JoinGroupCard } from "./JoinGroupCard";

const meta: Meta<typeof JoinGroupCard> = {
  title: "3. Patterns/Group expenses/JoinGroupCard",
  component: JoinGroupCard,
  args: { group: "Lisbon", name: "Priya", pending: false, error: null },
};

export default meta;
type Story = StoryObj<typeof JoinGroupCard>;

export const Default: Story = {};

export const NameTaken: Story = { args: { error: SPLIT_JOIN.taken } };
