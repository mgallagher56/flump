import { JOINED_PREVIEW } from "@flump/finance-engine/imports-fixtures";
import type { Meta, StoryObj } from "@storybook/react";
import { fn } from "storybook/test";
import { MatchReview } from "./MatchReview";

const meta: Meta<typeof MatchReview> = {
  title: "6. Pages/Imports/MatchReview",
  component: MatchReview,
  args: {
    matches: JOINED_PREVIEW.matches,
    netWorth: JOINED_PREVIEW.netWorth,
    picks: {},
    onPick: fn(),
  },
};

export default meta;
type Story = StoryObj<typeof MatchReview>;

export const Suggested: Story = { tags: ["visual"] };

export const KeepBoth: Story = { args: { picks: { cash: "both", living: "both" } } };

export const NoNetWorth: Story = { args: { netWorth: null } };

export const WorkingOut: Story = { args: { loading: true } };
