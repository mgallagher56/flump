import type { Meta, StoryObj } from "@storybook/react";
import { MemoryRouter } from "react-router";
import { fn } from "storybook/test";
import { IDLE, LISBON, LISBON_ACTIVITY, TODAY } from "../../splitCosts.fixtures";
import { SplitGroupView } from "./SplitGroupView";

const meta: Meta<typeof SplitGroupView> = {
  title: "3. Patterns/Group expenses/SplitGroupView",
  component: SplitGroupView,
  tags: ["visual"],
  args: {
    linkToken: null,
    group: LISBON,
    activity: LISBON_ACTIVITY,
    today: TODAY,
    state: IDLE,
    save: fn(),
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
type Story = StoryObj<typeof SplitGroupView>;

export const Default: Story = {};

export const Dark: Story = { globals: { theme: "dark" } };

export const NoCostsYet: Story = { args: { group: { ...LISBON, costs: [] }, activity: [] } };
