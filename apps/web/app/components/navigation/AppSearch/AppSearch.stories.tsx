import type { Meta, StoryObj } from "@storybook/react";
import { expect, userEvent, waitFor, within } from "storybook/test";
import { RolloutFeaturesContext } from "~/hooks/useRolloutFeatures";
import { AppSearch } from "./AppSearch";

const meta: Meta<typeof AppSearch> = {
  title: "3. Patterns/Navigation/AppSearch",
  component: AppSearch,
  args: { open: true, theme: "light", onOpenChange: () => {} },
  decorators: [
    (Story) => (
      <RolloutFeaturesContext.Provider
        value={["helpCentre", "accountsList", "checkIn", "budget", "calculators"]}
      >
        <Story />
      </RolloutFeaturesContext.Provider>
    ),
  ],
};
export default meta;
type Story = StoryObj<typeof AppSearch>;

const field = () => within(document.body).findByRole("combobox", { name: "Search pages and help" });
const isShown = async () => {
  const dialog = await within(document.body).findByRole("dialog", { name: "Search" });
  await waitFor(() => expect(dialog).toBeVisible());
};

export const Opened: Story = { play: isShown };
export const OpenedDark: Story = { ...Opened, globals: { theme: "dark" } };

export const Results: Story = {
  play: async () => {
    await userEvent.type(await field(), "close old card");
    await expect(
      within(document.body).getByRole("option", { name: /Close an account/ }),
    ).toHaveAttribute("aria-selected", "true");
  },
};

export const Nothing: Story = {
  play: async () => {
    await isShown();
    await userEvent.type(await field(), "zzqqxx");
    await expect(
      within(document.body).getByRole("heading", { name: "Nothing matches “zzqqxx”" }),
    ).toBeVisible();
  },
};
