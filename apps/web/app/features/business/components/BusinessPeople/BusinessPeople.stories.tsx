import type { Meta, StoryObj } from "@storybook/react";
import { fn } from "storybook/test";
import { PEOPLE, PRIYA } from "../../business.fixtures";
import { BusinessPeople } from "./BusinessPeople";

const meta: Meta<typeof BusinessPeople> = {
  title: "3. Patterns/Business/BusinessPeople",
  component: BusinessPeople,
  args: {
    ownerName: "Alex",
    people: PEOPLE,
    memberId: null,
    isOwner: true,
    addPerson: { id: "add", label: "Add a person", onSelect: fn() },
    onOpen: fn(),
    onInvite: fn(),
    onHandOver: fn(),
    onOwnName: fn(),
    onLeave: fn(),
    onClose: fn(),
  },
};

export default meta;
type Story = StoryObj<typeof BusinessPeople>;

export const Owner: Story = {};
export const OnYourOwn: Story = { args: { ownerName: null, people: [] } };
export const SomebodyElse: Story = { args: { isOwner: false, memberId: PRIYA } };
