import { FEATURE_KEYS } from "@flump/api-contract";
import type { Meta, StoryObj } from "@storybook/react";
import { expect, fn, userEvent, within } from "storybook/test";
import { WhatYouUseTab } from "./WhatYouUseTab";

const meta: Meta<typeof WhatYouUseTab> = {
  title: "3. Patterns/Settings/WhatYouUseTab",
  component: WhatYouUseTab,
  parameters: { layout: "padded" },
  args: {
    profile: {
      enabledPages: ["accounts", "budget", "mortgage", "pension", "splitCosts"],
      dashboardWidgets: ["accounts"],
      partnerMode: false,
      country: "GB",
    },
    features: FEATURE_KEYS,
    onSave: fn(async () => undefined),
  },
};

export default meta;
type Story = StoryObj<typeof WhatYouUseTab>;

export const Default: Story = {
  play: async ({ args, canvasElement }) => {
    await userEvent.click(
      within(canvasElement).getAllByRole("switch", { name: "Self Assessment" })[0],
    );
    await expect(args.onSave).toHaveBeenCalledWith({
      enabledPages: ["accounts", "budget", "mortgage", "pension", "splitCosts", "tax"],
      dashboardWidgets: ["accounts", "tax"],
    });
  },
};

export const OutsideTheUk: Story = {
  args: {
    profile: { enabledPages: [], dashboardWidgets: [], partnerMode: true, country: "IE" },
  },
};

export const Dark: Story = { globals: { theme: "dark" } };
