import type { Meta, StoryObj } from "@storybook/react";
import { expect, fn, waitFor, within } from "storybook/test";
import { RolloutFeaturesContext } from "~/hooks/useRolloutFeatures";
import { WaitingImportsContext } from "~/hooks/useWaitingImports";
import { AllFeatures } from "./AllFeatures";

/** Full screen on a phone or a laptop; `VeryLarge` shows it as a window of its own. */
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

/** What More opens on a phone: three pages to a row, two on the narrowest. */
const phone = (width: number): Story => ({
  globals: { viewport: { value: "phone" } },
  parameters: {
    viewport: {
      options: {
        phone: { name: `Phone ${width}`, styles: { width: `${width}px`, height: "844px" } },
      },
    },
  },
  play: showsEveryArea,
});
export const Phone: Story = phone(390);
export const PhoneNarrow: Story = phone(320);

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

/** The one time a signed-in person has a "Your account" card: an import waits for their review. */
export const ImportsWaiting: Story = {
  decorators: [
    (Story) => (
      <WaitingImportsContext.Provider value={2}>
        <Story />
      </WaitingImportsContext.Provider>
    ),
  ],
  play: async () => {
    const grid = await within(document.body).findByRole("dialog", { name: "All features" });
    const account = within(grid).getByRole("list", { name: "Your account" });
    await waitFor(() => expect(account).toBeVisible());
  },
};

/** The current page keeps an outline of its own where fills are dropped. */
export const ForcedColours: Story = {
  globals: { theme: "light" },
  parameters: { forcedColors: "active" },
  play: showsEveryArea,
};
