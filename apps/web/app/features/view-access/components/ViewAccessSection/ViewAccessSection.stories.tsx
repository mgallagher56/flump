import type { Meta, StoryObj } from "@storybook/react";
import { RolloutFeaturesContext } from "~/hooks/useRolloutFeatures";
import { ENDED_ACCESS, OPEN_ACCESS, WAITING_ACCESS } from "../../fixtures";
import { ViewAccessSection } from "./ViewAccessSection";

const ITEMS = [OPEN_ACCESS, WAITING_ACCESS, ENDED_ACCESS];

const meta: Meta<typeof ViewAccessSection> = {
  title: "6. Pages/View-only access/ViewAccessSection",
  component: ViewAccessSection,
  args: { viewAccess: { items: ITEMS, taxYears: ["2026/27"] } },
  decorators: [
    (Story) => (
      <RolloutFeaturesContext value={["viewAccess"]}>
        <Story />
      </RolloutFeaturesContext>
    ),
  ],
};

export default meta;
type Story = StoryObj<typeof ViewAccessSection>;

export const Given: Story = {};
export const GivenDark: Story = { globals: { theme: "dark" } };
export const Nobody: Story = { args: { viewAccess: { items: [], taxYears: [] } } };
export const NotLoaded: Story = { args: { viewAccess: null } };
/** View-only access is off: the list and Stop stay. */
export const SwitchedOff: Story = {
  decorators: [
    (Story) => (
      <RolloutFeaturesContext value={[]}>
        <Story />
      </RolloutFeaturesContext>
    ),
  ],
};
