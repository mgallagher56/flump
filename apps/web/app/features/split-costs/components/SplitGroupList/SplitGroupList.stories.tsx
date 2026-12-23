import type { Meta, StoryObj } from "@storybook/react";
import { MemoryRouter } from "react-router";
import { fn } from "storybook/test";
import { IDLE, LISBON, PRIYA, TOM, VERSION } from "../../splitCosts.fixtures";
import { SplitGroupList } from "./SplitGroupList";

const summary = {
  currency: "GBP",
  peopleCount: 3,
  costCount: 2,
  yourCost: 55,
  allSettled: false,
  lastUsedAt: VERSION,
};

const meta: Meta<typeof SplitGroupList> = {
  title: "3. Patterns/Group expenses/SplitGroupList",
  component: SplitGroupList,
  tags: ["visual"],
  args: {
    groups: [
      { ...summary, id: LISBON.id, name: "Lisbon", yourBalance: 35 },
      { ...summary, id: PRIYA, name: "12 Mill Road", yourBalance: -12.5 },
      { ...summary, id: TOM, name: "Peak District", yourBalance: 0, allSettled: true },
    ],
    currency: "GBP",
    yourName: "Sam",
    state: IDLE,
    onCreate: fn(),
  },
  decorators: [
    (Story) => (
      <MemoryRouter>
        <Story />
      </MemoryRouter>
    ),
  ],
};

export default meta;
type Story = StoryObj<typeof SplitGroupList>;

export const Default: Story = {};

export const Dark: Story = { globals: { theme: "dark" } };

export const Empty: Story = { args: { groups: [] } };
