import "@repo/ui/app-colours.css";
import type { Meta, StoryObj } from "@storybook/react";
import { fn } from "storybook/test";
import { RolloutFeaturesContext } from "~/hooks/useRolloutFeatures";
import { AppColourSetting } from "./AppColourSetting";

const meta: Meta<typeof AppColourSetting> = {
  title: "3. Patterns/Settings/AppColourSetting",
  component: AppColourSetting,
  parameters: { layout: "padded" },
  args: { colour: "sky", hasPlus: true, onSave: fn(async () => undefined) },
  decorators: [
    (Story) => (
      <RolloutFeaturesContext.Provider value={["appColours", "plus"]}>
        <Story />
      </RolloutFeaturesContext.Provider>
    ),
  ],
};

export default meta;
type Story = StoryObj<typeof AppColourSetting>;

export const WithPlus: Story = {};
export const WithPlusDark: Story = { globals: { theme: "dark" } };
export const FreePlan: Story = { args: { colour: null, hasPlus: false } };
