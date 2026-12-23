import type { Meta, StoryObj } from "@storybook/react";
import { fn } from "storybook/test";
import { IDLE, LINK_TOKEN } from "../../splitCosts.fixtures";
import { ShareDialog } from "./ShareDialog";

const meta: Meta<typeof ShareDialog> = {
  title: "3. Patterns/Group expenses/ShareDialog",
  component: ShareDialog,
  args: {
    open: true,
    group: "Lisbon",
    token: LINK_TOKEN,
    state: IDLE,
    onClose: fn(),
    onMake: fn(),
    onTurnOff: fn(),
  },
};

export default meta;
type Story = StoryObj<typeof ShareDialog>;

export const Default: Story = {};

export const NoLinkYet: Story = { args: { token: null } };
