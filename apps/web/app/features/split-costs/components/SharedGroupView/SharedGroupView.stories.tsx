import type { Meta, StoryObj } from "@storybook/react";
import { MemoryRouter } from "react-router";
import { SHARED_LISBON, TOM } from "../../splitCosts.fixtures";
import { SharedGroupView } from "./SharedGroupView";

const meta: Meta<typeof SharedGroupView> = {
  title: "3. Patterns/Group expenses/SharedGroupView",
  component: SharedGroupView,
  tags: ["visual"],
  args: {
    group: SHARED_LISBON,
    me: null,
    offer: { kind: "account", groups: true },
    marketingUrl: "https://flump.example",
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
type Story = StoryObj<typeof SharedGroupView>;

export const Default: Story = {};

export const NameChosen: Story = { args: { me: TOM, offer: { kind: "join", groups: true } } };

/** While Group expenses is not open to everyone. */
export const GroupsClosed: Story = { args: { offer: { kind: "account", groups: false } } };

export const NameChosenDark: Story = {
  args: { me: TOM, offer: { kind: "join", groups: true } },
  globals: { theme: "dark" },
};
