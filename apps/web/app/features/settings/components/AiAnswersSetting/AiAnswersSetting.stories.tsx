import type { AskStatusResponse } from "@flump/api-contract";
import type { Meta, StoryObj } from "@storybook/react";
import { expect, userEvent, within } from "storybook/test";
import type { AskClient } from "~/features/ask/askClient";
import { RolloutFeaturesContext } from "~/hooks/useRolloutFeatures";
import { AiAnswersSetting } from "./AiAnswersSetting";

const clientFor = (optedIn: boolean): AskClient => {
  let status: AskStatusResponse = {
    enabled: true,
    optedIn,
    used: 0,
    limit: 3,
    resetsOn: "2027-01-01",
  };
  return {
    status: async () => status,
    ask: () => Promise.reject(new Error("Not in this story")),
    setConsent: async (enabled) => {
      status = { ...status, optedIn: enabled };
      return status;
    },
  };
};

const meta: Meta<typeof AiAnswersSetting> = {
  title: "3. Patterns/Settings/AiAnswersSetting",
  component: AiAnswersSetting,
  parameters: { layout: "padded" },
  decorators: [
    (Story) => (
      <RolloutFeaturesContext.Provider value={["ask"]}>
        <Story />
      </RolloutFeaturesContext.Provider>
    ),
  ],
};
export default meta;
type Story = StoryObj<typeof AiAnswersSetting>;

export const On: Story = {
  args: { client: clientFor(true) },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(await canvas.findByRole("switch", { name: "AI answers" }));
    await expect(
      await canvas.findByText("AI answers turned off. Your saved answers were deleted."),
    ).toBeVisible();
  },
};

export const OnDark: Story = {
  ...On,
  args: { client: clientFor(true) },
  globals: { theme: "dark" },
};

export const Off: Story = { args: { client: clientFor(false) } };
