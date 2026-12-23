import type { Meta, StoryObj } from "@storybook/react";
import { expect, fn, waitFor, within } from "storybook/test";
import { RolloutFeaturesContext } from "~/hooks/useRolloutFeatures";
import { AllFeatures } from "./AllFeatures";

/** Full screen on a laptop; `VeryLarge` shows it as a window of its own. */
const meta: Meta<typeof AllFeatures> = {
  title: "3. Patterns/Navigation/AllFeatures",
  component: AllFeatures,
  tags: ["visual"],
  parameters: { layout: "fullscreen" },
  args: { open: true, onOpenChange: fn() },
};
export default meta;
type Story = StoryObj<typeof AllFeatures>;

const showsEveryArea: Story["play"] = async () => {
  const grid = await within(document.body).findByRole("dialog", { name: "All features" });
  const area = within(grid).getByRole("list", { name: "Debt and borrowing" });
  await waitFor(() => expect(area).toBeVisible());
};

export const Default: Story = { play: showsEveryArea };
export const Dark: Story = { globals: { theme: "dark" }, play: showsEveryArea };

export const VeryLarge: Story = {
  globals: { viewport: { value: "veryLarge" } },
  parameters: {
    viewport: {
      options: {
        veryLarge: { name: "Very large", styles: { width: "1920px", height: "1080px" } },
      },
    },
  },
  play: showsEveryArea,
};

/** Areas not open to the person yet say so on their tiles. */
export const ComingSoon: Story = {
  decorators: [
    (Story) => (
      <RolloutFeaturesContext.Provider value={[]}>
        <Story />
      </RolloutFeaturesContext.Provider>
    ),
  ],
  play: async () => {
    const grid = await within(document.body).findByRole("dialog", { name: "All features" });
    await expect(within(grid).getAllByText("Coming soon").length).toBeGreaterThan(1);
  },
};

/** The current page keeps an outline of its own where fills are dropped. */
export const ForcedColours: Story = {
  globals: { theme: "light" },
  parameters: { forcedColors: "active" },
  play: showsEveryArea,
};
