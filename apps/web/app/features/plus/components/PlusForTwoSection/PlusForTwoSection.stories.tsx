import type { Meta, StoryObj } from "@storybook/react";
import { expect, screen, userEvent, waitFor, within } from "storybook/test";
import { RolloutFeaturesContext } from "~/hooks/useRolloutFeatures";
import { PlusForTwoSection } from "./PlusForTwoSection";

const NOTHING = {
  paysForTwo: false,
  canMoveTo: [],
  secondPerson: null,
  invitation: null,
  paidForByOther: null,
};

const meta: Meta<typeof PlusForTwoSection> = {
  title: "3. Patterns/Plus/PlusForTwoSection",
  tags: ["visual"],
  component: PlusForTwoSection,
  parameters: { layout: "padded" },
  decorators: [
    (Story) => (
      <RolloutFeaturesContext.Provider value={["plus", "plusForTwo"]}>
        <Story />
      </RolloutFeaturesContext.Provider>
    ),
  ],
  args: { sharing: { ...NOTHING, paysForTwo: true } },
};

export default meta;
type Story = StoryObj<typeof PlusForTwoSection>;

export const NobodyYet: Story = {};
export const NobodyYetDark: Story = { globals: { theme: "dark" } };

export const LinkOpen: Story = {
  args: {
    sharing: {
      ...NOTHING,
      paysForTwo: true,
      invitation: { expiresAt: "2027-01-16T12:00:00.000Z" },
    },
  },
};

export const PlaceTaken: Story = {
  args: {
    sharing: {
      ...NOTHING,
      paysForTwo: true,
      secondPerson: { joinedAt: "2027-01-16T12:00:00.000Z", endsAt: null },
    },
  },
  play: async ({ canvasElement }) => {
    await userEvent.click(within(canvasElement).getByRole("button", { name: "Remove them" }));
    // The dialog fades in.
    await waitFor(() => expect(screen.getByText("Remove the other person?")).toBeVisible());
    await userEvent.click(screen.getByRole("button", { name: "Keep them" }));
  },
};

export const PlanEnded: Story = {
  args: {
    sharing: { ...NOTHING, secondPerson: { joinedAt: "2027-01-16T12:00:00.000Z", endsAt: null } },
  },
};

export const PaidByOther: Story = {
  args: { sharing: { ...NOTHING, paidForByOther: { endsAt: null } } },
};

export const CanMove: Story = { args: { sharing: { ...NOTHING, canMoveTo: ["monthly"] } } };

export const NotLoaded: Story = { args: { sharing: null } };
