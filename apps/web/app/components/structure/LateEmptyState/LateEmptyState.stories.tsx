import { Button, OrbAreaProvider } from "@repo/ui";
import type { Meta, StoryObj } from "@storybook/react";
import { expect, waitFor } from "storybook/test";
import { LateEmptyState } from "./LateEmptyState";

const meta: Meta<typeof LateEmptyState> = {
  title: "3. Patterns/Feedback/LateEmptyState",
  component: LateEmptyState,
  parameters: { layout: "padded" },
  args: {
    action: <Button>Add a savings account</Button>,
    description: "Add an account to see how your savings could grow.",
    id: "late-empty",
    scene: "empty-savings",
    title: "No savings accounts yet",
  },
  decorators: [
    (Story) => (
      <OrbAreaProvider value="savings">
        <Story />
      </OrbAreaProvider>
    ),
  ],
  play: async ({ canvasElement }) => {
    await waitFor(() => expect(canvasElement.querySelector("svg[data-scene]")).not.toBeNull());
  },
};
export default meta;
type Story = StoryObj<typeof LateEmptyState>;

export const Savings: Story = {};

export const Budget: Story = {
  args: {
    action: <Button>Go to Budget</Button>,
    description: "Your year is worked out from your budget.",
    scene: "feature-budget",
    title: "No budget yet",
  },
};

export const Dark: Story = { globals: { theme: "dark" } };
